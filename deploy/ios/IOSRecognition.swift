import AVFoundation
import CryptoKit
import MLX
import MLXAudioSTT
import Foundation
import OSLog
import UIKit

private let recognitionLog = Logger(subsystem: "app.lovepinyin.ios", category: "Recognition")

private struct IOSModelManifest: Decodable {
    struct File: Decodable {
        let bytes: Int
        let sha256: String
    }
    let repository: String
    let revision: String
    let modelScopeRevision: String
    let files: [String: File]
}

private enum IOSRecognitionError: Error {
    case unavailable, storage, download, integrity, microphone, cancelled
}

private final class ModelDownloadLimit: NSObject, URLSessionDownloadDelegate {
    let limit: Int64
    init(_ bytes: Int) { limit = Int64(bytes) }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didFinishDownloadingTo location: URL) {}

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask,
                    didWriteData bytesWritten: Int64, totalBytesWritten: Int64,
                    totalBytesExpectedToWrite: Int64) {
        if totalBytesExpectedToWrite > limit || totalBytesWritten > limit { downloadTask.cancel() }
    }
}

actor IOSRecognition {
    private typealias Asset = (path: String, bytes: Int, sha256: String)
    private let manifest: IOSModelManifest
    private let directory: URL
    private let entries: [Asset]
    private var downloadTask: Task<Void, Never>?
    private var failed = false
    private var received = 0
    private var busy = false
    private var manager: Qwen3ASRModel?
    private var total: Int { entries.reduce(0) { $0 + $1.bytes } }

    init(manifestData: Data, directory: URL) throws {
        manifest = try JSONDecoder().decode(IOSModelManifest.self, from: manifestData)
        self.directory = directory
        entries = manifest.files.sorted { $0.key < $1.key }.map { ($0.key, $0.value.bytes, $0.value.sha256) }
    }

    func status() -> [String: any Sendable] {
        let state = downloadTask != nil ? "downloading" : installed ? "installed" : failed ? "failed" : "idle"
        return ["state": state, "bytes": total, "received": received]
    }

    func startDownload() -> [String: any Sendable] {
        if downloadTask == nil && !installed {
            failed = false
            received = 0
            downloadTask = Task { await download() }
        }
        return status()
    }

    func cancelDownload() async -> [String: any Sendable] {
        let task = downloadTask
        task?.cancel()
        await task?.value
        return status()
    }

    private var staging: URL {
        directory.deletingLastPathComponent().appendingPathComponent(".qwen-\(manifest.revision)", isDirectory: true)
    }

    func removeModel() throws -> [String: any Sendable] {
        guard !busy, downloadTask == nil else { throw IOSRecognitionError.unavailable }
        let files = FileManager.default
        for path in [directory, staging] where files.fileExists(atPath: path.path) {
            try files.removeItem(at: path)
        }
        manager = nil
        failed = false
        received = 0
        return status()
    }

    func waitForDownload() async {
        await downloadTask?.value
    }

    private var installed: Bool {
        guard (try? String(contentsOf: directory.appendingPathComponent("verified"), encoding: .utf8)) ==
            manifest.revision else { return false }
        return entries.allSatisfy { entry in
            let url = directory.appendingPathComponent(entry.path)
            return (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) == entry.bytes
        }
    }

    private func verify(_ file: URL, entry: Asset) throws {
        guard try file.resourceValues(forKeys: [.fileSizeKey]).fileSize == entry.bytes else {
            throw IOSRecognitionError.integrity
        }
        let handle = try FileHandle(forReadingFrom: file)
        defer { try? handle.close() }
        var hash = SHA256()
        while let data = try handle.read(upToCount: 1_048_576), !data.isEmpty {
            hash.update(data: data)
        }
        guard hash.finalize().map({ String(format: "%02x", $0) }).joined() == entry.sha256 else {
            throw IOSRecognitionError.integrity
        }
    }

    private func download() async {
        let files = FileManager.default
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 12
        configuration.timeoutIntervalForResource = 90
        configuration.httpMaximumConnectionsPerHost = 6
        configuration.urlCache = nil
        let session = URLSession(configuration: configuration)
        defer {
            session.finishTasksAndInvalidate()
            downloadTask = nil
        }
        do {
            try files.createDirectory(at: staging, withIntermediateDirectories: true)
            var excluded = staging
            var properties = URLResourceValues()
            properties.isExcludedFromBackup = true
            try excluded.setResourceValues(properties)
            var remaining: [Asset] = []
            for entry in entries {
                try Task.checkCancellation()
                let staged = staging.appendingPathComponent(entry.path)
                do {
                    try verify(staged, entry: entry)
                    received += entry.bytes
                } catch {
                    try? files.removeItem(at: staged)
                    remaining.append(entry)
                }
            }
            var hosts = ["huggingface.co", "modelscope.cn", "hf-mirror.com"]
            if Locale.current.region?.identifier == "CN" { hosts.swapAt(0, 1) }
            for (index, entry) in remaining.enumerated() {
                let destination = staging.appendingPathComponent(entry.path)
                try files.createDirectory(at: destination.deletingLastPathComponent(),
                                          withIntermediateDirectories: true)
                let preferred = try await transfer(entry, to: destination, using: session, hosts: hosts, probe: index == 0)
                hosts = [preferred] + hosts.filter { $0 != preferred }
            }
            try Task.checkCancellation()
            try manifest.revision.write(to: staging.appendingPathComponent("verified"),
                                        atomically: true, encoding: .utf8)
            if files.fileExists(atPath: directory.path) {
                try files.removeItem(at: directory)
            }
            try files.moveItem(at: staging, to: directory)
        } catch {
            failed = !Task.isCancelled
        }
    }

    private func transfer(
        _ entry: Asset, to destination: URL, using session: URLSession, hosts: [String], probe: Bool
    ) async throws -> String {
        // Old builds saved a contiguous prefix in multiples of 8 MiB.
        let size = 4 * 1024 * 1024
        let partial = destination.appendingPathExtension("partial")
        let files = FileManager.default
        var offset = (try? partial.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        if offset > entry.bytes || (offset != entry.bytes && offset % size != 0) {
            try files.removeItem(at: partial)
            offset = 0
        }
        if offset == 0 { files.createFile(atPath: partial.path, contents: nil) }
        received += offset
        let ranges = stride(from: offset, to: entry.bytes, by: size).map { $0..<min($0 + size, entry.bytes) }
        func part(_ start: Int) -> URL { partial.appendingPathExtension(String(start)) }
        var missing: [Range<Int>] = []
        for range in ranges {
            if (try? part(range.lowerBound).resourceValues(forKeys: [.fileSizeKey]).fileSize) == range.count {
                received += range.count
            } else {
                missing.append(range)
            }
        }
        // Count only missing bytes on resume, plus space to append one part.
        if let capacity = try? staging.resourceValues(
            forKeys: [.volumeAvailableCapacityForImportantUsageKey]
        ).volumeAvailableCapacityForImportantUsage,
           capacity < missing.reduce(0, { $0 + $1.count }) + 100_000_000 {
            throw IOSRecognitionError.storage
        }
        var preferred = hosts
        try await withThrowingTaskGroup(of: (Int, Data, String).self) { group in
            var next = 0
            var active = 0
            while next < missing.count || active > 0 {
                // Measure the first real request and first weight range rather than trusting locale.
                let race = next == 0 && (probe || entry.bytes > size)
                while next < missing.count && active < (race ? 1 : 6) {
                    let range = missing[next]
                    let candidates = preferred
                    group.addTask {
                        let (data, host) = try await self.fetch(
                            entry, range: entry.bytes > size ? range : nil,
                            using: session, hosts: candidates, race: race
                        )
                        return (range.lowerBound, data, host)
                    }
                    next += 1
                    active += 1
                }
                guard let (start, data, host) = try await group.next() else { break }
                active -= 1
                try data.write(to: part(start), options: .atomic)
                received += data.count
                preferred = [host] + preferred.filter { $0 != host }
            }
        }
        // Append in order, releasing each part immediately. No second full-size model copy.
        do {
            let handle = try FileHandle(forWritingTo: partial)
            defer { try? handle.close() }
            try handle.seekToEnd()
            for range in ranges {
                try Task.checkCancellation()
                let url = part(range.lowerBound)
                do {
                    try handle.write(contentsOf: Data(contentsOf: url))
                } catch {
                    try handle.truncate(atOffset: UInt64(range.lowerBound))
                    throw error
                }
                try files.removeItem(at: url)
            }
        }
        do {
            // The earlier fileSize query may still be cached on the partial URL.
            try verify(URL(fileURLWithPath: partial.path), entry: entry)
        } catch {
            try? files.removeItem(at: partial)
            throw error
        }
        try files.moveItem(at: partial, to: destination)
        return preferred[0]
    }

    private func fetch(
        _ entry: Asset, range: Range<Int>?, using session: URLSession, hosts: [String], race: Bool
    ) async throws -> (Data, String) {
        if race {
            return try await withThrowingTaskGroup(of: (Data, String)?.self) { group in
                for host in hosts {
                    group.addTask {
                        try? await self.fetch(entry, range: range, using: session, hosts: [host], race: false)
                    }
                }
                for try await result in group {
                    if let result {
                        group.cancelAll()
                        return result
                    }
                }
                throw IOSRecognitionError.download
            }
        }
        for (attempt, host) in (hosts + hosts).enumerated() {
            try Task.checkCancellation()
            var components = URLComponents()
            components.scheme = "https"
            components.host = host
            let modelScope = host == "modelscope.cn"
            components.path = modelScope
                ? "/models/\(manifest.repository)/resolve/\(manifest.modelScopeRevision)/\(entry.path)"
                : "/\(manifest.repository)/resolve/\(manifest.revision)/\(entry.path)"
            var query = modelScope ? [] : [URLQueryItem(name: "download", value: "true")]
            if attempt >= hosts.count { query.append(URLQueryItem(name: "request", value: UUID().uuidString)) }
            components.queryItems = query
            guard let url = components.url else { throw IOSRecognitionError.download }
            var request = URLRequest(url: url)
            if let range {
                request.setValue("bytes=\(range.lowerBound)-\(range.upperBound - 1)", forHTTPHeaderField: "Range")
            }
            do {
                if range != nil {
                    // Bound the transfer even if a mirror ignores Range and sends the whole model.
                    request.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
                }
                let (temp, response) = try await session.download(for: request, delegate: ModelDownloadLimit(range?.count ?? entry.bytes))
                defer { try? FileManager.default.removeItem(at: temp) }
                guard let http = response as? HTTPURLResponse, http.url?.scheme == "https" else {
                    throw IOSRecognitionError.download
                }
                if let range {
                    let expected = "bytes \(range.lowerBound)-\(range.upperBound - 1)/\(entry.bytes)"
                    guard http.statusCode == 206, http.value(forHTTPHeaderField: "Content-Range") == expected else {
                        recognitionLog.notice("Model range \(entry.path, privacy: .public) from \(host, privacy: .public): HTTP \(http.statusCode)")
                        continue
                    }
                } else if http.statusCode != 200 {
                    recognitionLog.notice("Model file \(entry.path, privacy: .public) from \(host, privacy: .public): HTTP \(http.statusCode)")
                    continue
                }
                guard try temp.resourceValues(forKeys: [.fileSizeKey]).fileSize == (range?.count ?? entry.bytes)
                else { throw IOSRecognitionError.integrity }
                let data = try Data(contentsOf: temp)
                if range == nil {
                    let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
                    guard digest == entry.sha256 else { throw IOSRecognitionError.integrity }
                }
                return (data, host)
            } catch {
                let failure = error as NSError
                recognitionLog.notice("Model download from \(host, privacy: .public): \(failure.domain, privacy: .public) \(failure.code)")
            }
        }
        throw IOSRecognitionError.download
    }

    func prepare() async throws {
        if manager != nil { return }
        guard installed && !busy else { throw IOSRecognitionError.unavailable }
        busy = true
        defer { busy = false }
        do {
            for entry in entries {
                try verify(directory.appendingPathComponent(entry.path), entry: entry)
            }
        } catch {
            try? FileManager.default.removeItem(at: directory.appendingPathComponent("verified"))
            failed = true
            throw error
        }
        Memory.cacheLimit = 64 * 1024 * 1024
        let loaded = try await Qwen3ASRModel.fromModelDirectory(directory)
        // Compile the first Metal kernels before starting the shop's five-second window.
        _ = loaded.generate(audio: MLXArray([Float](repeating: 0, count: 12_800)),
                            maxTokens: 2, language: "Chinese")
        manager = loaded
    }

    func recognize(_ data: Data, forShop: Bool) async throws -> [String: String] {
        guard let samples = IOSPCM.decode(data, maxFrames: (forShop ? 5 : 30) * 16_000) else {
            return ["status": "uncertain"]
        }
        let rms = sqrt(samples.reduce(Float(0)) { $0 + $1 * $1 } / Float(samples.count))
        guard rms >= 0.002, samples.lazy.filter({ abs($0) > 0.005 }).prefix(1600).count == 1600 else {
            return ["status": "uncertain"]
        }
        try await prepare()
        guard !busy, let manager else { throw IOSRecognitionError.unavailable }
        busy = true
        defer { busy = false }
        let output = manager.generate(
            audio: MLXArray(samples), maxTokens: forShop ? 24 : 192, language: "Chinese"
        )
        let transcript = output.text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !transcript.isEmpty,
              let pinyin = transcript.applyingTransform(.mandarinToLatin, reverse: false) else {
            return ["status": "uncertain"]
        }
        return ["status": "recognized", "transcript": transcript, "pinyin": pinyin]
    }
}

enum IOSPCM {
    static func encode(_ samples: [Float], rate: Double) -> Data {
        let frames = Int(Double(samples.count) * 16_000 / rate)
        var data = Data(capacity: 44 + 2 * frames)
        func append<T: FixedWidthInteger>(_ value: T) {
            var little = value.littleEndian
            withUnsafeBytes(of: &little) { data.append(contentsOf: $0) }
        }
        data.append(contentsOf: "RIFF".utf8)
        append(UInt32(36 + frames * 2))
        data.append(contentsOf: "WAVEfmt ".utf8)
        append(UInt32(16))
        append(UInt16(1))
        append(UInt16(1))
        append(UInt32(16_000))
        append(UInt32(32_000))
        append(UInt16(2))
        append(UInt16(16))
        data.append(contentsOf: "data".utf8)
        append(UInt32(frames * 2))
        for index in 0..<frames {
            let start = Int(Double(index) * rate / 16_000)
            let end = min(samples.count, max(start + 1, Int(Double(index + 1) * rate / 16_000)))
            let average = samples[start..<end].reduce(0, +) / Float(end - start)
            let value = average.isFinite ? min(1, max(-1, average)) : 0
            append(Int16(value * (value < 0 ? 32_768 : 32_767)))
        }
        return data
    }

    static func decode(_ data: Data, maxFrames: Int) -> [Float]? {
        guard data.count >= 44 + 4_800, data.count <= 44 + maxFrames * 2,
              (data.count - 44).isMultiple(of: 2),
              data.prefix(4) == Data("RIFF".utf8),
              data[8..<16] == Data("WAVEfmt ".utf8),
              data[36..<40] == Data("data".utf8) else { return nil }
        return data.withUnsafeBytes { bytes in
            func read<T: FixedWidthInteger>(_ offset: Int, as type: T.Type) -> T {
                T(littleEndian: bytes.loadUnaligned(fromByteOffset: offset, as: type))
            }
            guard read(4, as: UInt32.self) == data.count - 8,
                  read(16, as: UInt32.self) == 16, read(20, as: UInt16.self) == 1,
                  read(22, as: UInt16.self) == 1, read(24, as: UInt32.self) == 16_000,
                  read(34, as: UInt16.self) == 16, read(40, as: UInt32.self) == data.count - 44
            else { return nil }
            return stride(from: 44, to: data.count, by: 2).map {
                Float(read($0, as: Int16.self)) / 32_768
            }
        }
    }
}

private final class IOSPCMBuffer: @unchecked Sendable {
    private let lock = NSLock()
    private var samples = [Float]()
    let rate: Double
    let limit: Int

    init(rate: Double, maximumMs: Int) {
        self.rate = rate
        limit = Int(rate * Double(maximumMs) / 1000)
        samples.reserveCapacity(limit)
    }

    func append(_ buffer: AVAudioPCMBuffer) {
        guard let channel = buffer.floatChannelData?[0] else { return }
        lock.lock()
        defer { lock.unlock() }
        let count = min(Int(buffer.frameLength), limit - samples.count)
        samples.append(contentsOf: UnsafeBufferPointer(start: channel, count: count))
    }

    func snapshot() -> Data? {
        lock.lock()
        let copy = samples
        lock.unlock()
        return copy.isEmpty ? nil : IOSPCM.encode(copy, rate: rate)
    }

    func level() -> Double {
        lock.lock()
        defer { lock.unlock() }
        let window = samples.suffix(2048)
        guard !window.isEmpty else { return 0 }
        return sqrt(window.reduce(0) { $0 + Double($1) * Double($1) } / Double(window.count))
    }
}

@MainActor
final class IOSRecognitionRecorder {
    private var engine: AVAudioEngine?
    private var buffer: IOSPCMBuffer?
    private var current: String?
    private var watchdog: Task<Void, Never>?
    private(set) var requestingPermission = false

    func start(_ id: String, maximumMs: Int) async throws {
        discard()
        current = id
        let permitted: Bool
        if #available(iOS 17.0, *) {
            requestingPermission = AVAudioApplication.shared.recordPermission == .undetermined
            permitted = await AVAudioApplication.requestRecordPermission()
            requestingPermission = false
        } else {
            permitted = false
        }
        guard current == id else { throw IOSRecognitionError.cancelled }
        guard permitted else { discard(); throw IOSRecognitionError.microphone }
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
            try session.setActive(true)
            let engine = AVAudioEngine()
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate >= 16_000, format.channelCount > 0 else {
                throw IOSRecognitionError.microphone
            }
            let buffer = IOSPCMBuffer(rate: format.sampleRate, maximumMs: maximumMs)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { samples, _ in
                buffer.append(samples)
            }
            self.engine = engine
            self.buffer = buffer
            try engine.start()
            watchdog = Task { [weak self] in
                try? await Task.sleep(for: .milliseconds(maximumMs + 150))
                if !Task.isCancelled { self?.stopEngine() }
            }
        } catch {
            discard()
            try? session.setActive(false, options: .notifyOthersOnDeactivation)
            throw error
        }
    }

    func snapshot(_ id: String, stop: Bool) -> String? {
        guard current == id else { return nil }
        if stop { stopEngine() }
        let snapshot = buffer?.snapshot()?.base64EncodedString()
        if stop { discard(id) }
        return snapshot
    }

    func level(_ id: String) -> Double {
        current == id && engine != nil ? buffer?.level() ?? 0 : 0
    }

    func discard(_ id: String? = nil) {
        guard id == nil || current == id else { return }
        stopEngine()
        current = nil
        buffer = nil
    }

    private func stopEngine() {
        watchdog?.cancel()
        watchdog = nil
        if let engine {
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
            self.engine = nil
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
}
