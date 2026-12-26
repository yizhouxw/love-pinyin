import AVFoundation
import UIKit
import UniformTypeIdentifiers
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        config.delegateClass = LearningSceneDelegate.self
        return config
    }
}

final class LearningSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(
        _ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = LearningViewController()
        window.makeKeyAndVisible()
        self.window = window
    }
}

@MainActor
final class LearningViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandlerWithReply, UIDocumentPickerDelegate {
    private var flightApp: Bool { OfflineAssets.entry.lastPathComponent == "sky.html" }
    override var prefersStatusBarHidden: Bool { flightApp }
    override var prefersHomeIndicatorAutoHidden: Bool { flightApp }
    private var webView: WKWebView?
    private var recoveryPanel: UIView?
    private var exportFolder: URL?
    private var backupReply: ((Any?, String?) -> Void)?
    private var importingBackup = false
    private var assets: OfflineAssets?
    private var classroom: Classroom?
    private let skyAudio = SkyAudio()
    private var player: AVPlayer?
    private var playbackId: Int?
    private var lessonId: String?
    private let recognitionRecorder = IOSRecognitionRecorder()
    private var recognitionStore: Any?
    private var recognitionPending: String?
    #if DEBUG
    private var recognitionTestWav: String?
    #endif

    private let testProfile: UUID? = {
        #if DEBUG
        if let value = ProcessInfo.processInfo.environment["LP_UI_TEST_PROFILE"] {
            return UUID(uuidString: value)
        }
        #endif
        return nil
    }()

    private var typographyScript: String {
        let size = UIFont.preferredFont(forTextStyle: .body, compatibleWith: traitCollection).pointSize
        let largeText = traitCollection.preferredContentSizeCategory.isAccessibilityCategory
        return """
            document.documentElement.style.setProperty('--ios-body-size', '\(size)px');
            document.documentElement.toggleAttribute('data-ios-large-text', \(largeText));
            """
    }

    @objc private func updateTypography() {
        webView?.evaluateJavaScript(typographyScript)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        do {
            guard let resources = Bundle.main.resourceURL else { throw CocoaError(.fileNoSuchFile) }
            let assets = try OfflineAssets(root: resources.appendingPathComponent("Offline"))
            self.assets = assets
            let config = WKWebViewConfiguration()
            if testProfile != nil { config.websiteDataStore = .nonPersistent() }
            config.setURLSchemeHandler(assets, forURLScheme: OfflineAssets.scheme)
            config.mediaTypesRequiringUserActionForPlayback = []
            config.userContentController.addUserScript(WKUserScript(
                source: "Object.defineProperty(window, '__lovePinyinIOS', { value: true });",
                injectionTime: .atDocumentStart, forMainFrameOnly: true
            ))
            config.userContentController.addUserScript(WKUserScript(
                source: typographyScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true
            ))
            config.userContentController.addScriptMessageHandler(
                LearningBridge(controller: self), contentWorld: .page, name: "learning"
            )
            let webView = WKWebView(frame: .zero, configuration: config)
            if flightApp {
                webView.scrollView.contentInsetAdjustmentBehavior = .never
                webView.scrollView.bounces = false
            }
            webView.allowsLinkPreview = false
            webView.navigationDelegate = self
            self.webView = webView
            install(webView)
            webView.load(URLRequest(url: OfflineAssets.entry))
            NotificationCenter.default.addObserver(
                self, selector: #selector(updateTypography),
                name: UIContentSizeCategory.didChangeNotification, object: nil
            )
            NotificationCenter.default.addObserver(
                self, selector: #selector(sceneWillDeactivate),
                name: UIScene.willDeactivateNotification, object: nil
            )
            NotificationCenter.default.addObserver(
                self, selector: #selector(stopPlayback),
                name: UIScene.didEnterBackgroundNotification, object: nil
            )
            NotificationCenter.default.addObserver(
                self, selector: #selector(stopPlayback),
                name: AVAudioSession.interruptionNotification, object: nil
            )
            NotificationCenter.default.addObserver(
                self, selector: #selector(audioRouteChanged),
                name: AVAudioSession.routeChangeNotification, object: nil
            )
        } catch {
            showFailure("离线资源读取失败，请重新构建测试版。")
        }
    }

    private func install(_ child: UIView) {
        child.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(child)
        // Sky fills the display. Its HTML buttons use CSS safe-area insets.
        if flightApp && child is WKWebView {
            NSLayoutConstraint.activate([
                child.topAnchor.constraint(equalTo: view.topAnchor),
                child.bottomAnchor.constraint(equalTo: view.bottomAnchor),
                child.leadingAnchor.constraint(equalTo: view.leadingAnchor),
                child.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            ])
            return
        }
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            child.topAnchor.constraint(equalTo: area.topAnchor),
            child.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            child.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            child.trailingAnchor.constraint(equalTo: area.trailingAnchor),
        ])
    }

    private func showFailure(_ message: String) {
        webView?.isHidden = true
        recoveryPanel?.removeFromSuperview()
        let label = UILabel()
        label.text = message
        label.numberOfLines = 0
        label.textAlignment = .center
        label.font = .preferredFont(forTextStyle: .body)
        label.adjustsFontForContentSizeCategory = true
        let stack = UIStackView(arrangedSubviews: [label])
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 16
        stack.layoutMargins = .init(top: 20, left: 24, bottom: 20, right: 24)
        stack.isLayoutMarginsRelativeArrangement = true
        if webView != nil {
            let retry = UIButton(type: .system)
            retry.setTitle("恢复学习", for: .normal)
            retry.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true
            retry.addAction(UIAction { [weak self] _ in
                guard let self, let webView = self.webView else { return }
                self.recoveryPanel?.removeFromSuperview()
                self.recoveryPanel = nil
                webView.isHidden = false
                webView.load(URLRequest(url: OfflineAssets.entry))
            }, for: .touchUpInside)
            stack.addArrangedSubview(retry)
        }
        let panel = UIView()
        install(panel)
        stack.translatesAutoresizingMaskIntoConstraints = false
        panel.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: panel.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: panel.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: panel.trailingAnchor),
        ])
        recoveryPanel = panel
        UIAccessibility.post(notification: .screenChanged, argument: label)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        stopPlayback()
        showFailure("学习页面已暂停。点恢复学习，可以从已保存的位置继续。")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            showFailure("离线页面加载失败，请重试。")
        }
    }

    @objc private func sceneWillDeactivate() {
        // The system microphone permission sheet also deactivates the scene.
        if !recognitionRecorder.requestingPermission { stopPlayback() }
    }

    @objc private func stopPlayback() {
        skyAudio.stop()
        recognitionPending = nil
        recognitionRecorder.discard()
        #if DEBUG
        recognitionTestWav = nil
        #endif
        player?.pause()
        do {
            try classroom?.pauseGameOnInterruption()
        } catch {
            // A stored lease expires on its own if saving the pause fails.
            NSLog("Could not persist the game pause")
        }
        webView?.evaluateJavaScript("window.dispatchEvent(new Event('lp-ios-audio-interrupted'))")
    }

    @objc private func audioRouteChanged(_ notification: Notification) {
        if notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
            == AVAudioSession.RouteChangeReason.oldDeviceUnavailable.rawValue {
            stopPlayback()
        }
    }

    func webView(
        _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        var url = navigationAction.request.url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }
        url?.fragment = nil
        let allowed = navigationAction.targetFrame?.isMainFrame == true && url?.url == OfflineAssets.entry
        decisionHandler(allowed ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        updateTypography()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled {
            showFailure("离线页面启动失败，请重试。")
        }
    }

    func userContentController(
        _ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        var url = message.frameInfo.request.url.flatMap { URLComponents(url: $0, resolvingAgainstBaseURL: false) }
        url?.fragment = nil
        guard message.frameInfo.isMainFrame,
              url?.url == OfflineAssets.entry,
              let assets,
              let body = message.body as? [String: Any], body.count <= 5,
              body["version"] as? Int == 1,
              let operation = body["operation"] as? String
        else {
            replyHandler(nil, "INVALID_BRIDGE_REQUEST")
            return
        }
        do {
            switch operation {
            case "modelStatus", "modelDownload", "modelCancel", "modelRemove":
                guard body.count == 2 else { throw ClassroomError("INVALID_BRIDGE_REQUEST") }
                let store = try recognition(assets)
                Task {
                    if operation == "modelDownload" {
                        let status = await store.startDownload()
                        replyHandler(status, nil)
                        if status["state"] as? String == "downloading" {
                            UIApplication.shared.isIdleTimerDisabled = true
                            await store.waitForDownload()
                            UIApplication.shared.isIdleTimerDisabled = false
                        }
                    } else if operation == "modelCancel" {
                        replyHandler(await store.cancelDownload(), nil)
                    } else if operation == "modelRemove" {
                        do { replyHandler(try await store.removeModel(), nil) }
                        catch { replyHandler(nil, "MODEL_REMOVE_FAILED") }
                    } else {
                        replyHandler(await store.status(), nil)
                    }
                }
            case "recordStart" where body.count == 4:
                guard let id = recordingID(body),
                      let limit = body["limit"] as? Int, [5000, 30000].contains(limit),
                      view.window?.windowScene?.activationState == .foregroundActive
                else { throw ClassroomError("MICROPHONE_UNAVAILABLE") }
                let store = try recognition(assets)
                recognitionPending = id
                Task {
                    do {
                        try await store.prepare()
                        guard recognitionPending == id,
                              view.window?.windowScene?.activationState == .foregroundActive
                        else { throw ClassroomError("RECORDING_CANCELLED") }
                        #if DEBUG
                        if testProfile != nil, limit == 5000,
                           ProcessInfo.processInfo.environment["LP_UI_TEST_RECOGNITION_SAMPLE"] == "1",
                           let source = assets.recognitionTestAsset() {
                            let audio = try AVAudioFile(forReading: source)
                            let count = AVAudioFrameCount(min(audio.length, 4 * Int64(audio.processingFormat.sampleRate)))
                            guard let buffer = AVAudioPCMBuffer(pcmFormat: audio.processingFormat, frameCapacity: count)
                            else { throw ClassroomError("TEST_SAMPLE_UNAVAILABLE") }
                            try audio.read(into: buffer)
                            guard let mono = buffer.floatChannelData?[0] else {
                                throw ClassroomError("TEST_SAMPLE_UNAVAILABLE")
                            }
                            let samples = Array(UnsafeBufferPointer(start: mono, count: Int(buffer.frameLength)))
                            recognitionTestWav = IOSPCM.encode(samples, rate: audio.processingFormat.sampleRate)
                                .base64EncodedString()
                            replyHandler(true, nil)
                            return
                        }
                        #endif
                        try await recognitionRecorder.start(id, maximumMs: limit)
                        replyHandler(true, nil)
                    } catch {
                        replyHandler(nil, "MICROPHONE_UNAVAILABLE")
                    }
                }
            case "recordLevel":
                guard body.count == 3, let id = recordingID(body) else { throw ClassroomError("INVALID_BRIDGE_REQUEST") }
                replyHandler(recognitionRecorder.level(id), nil)
            case "recordSnapshot", "recordStop", "recordDiscard":
                guard body.count == 3, let id = recordingID(body) else { throw ClassroomError("INVALID_BRIDGE_REQUEST") }
                if operation == "recordDiscard" {
                    if recognitionPending == id {
                        recognitionPending = nil
                        #if DEBUG
                        recognitionTestWav = nil
                        #endif
                    }
                    recognitionRecorder.discard(id)
                    replyHandler(true, nil)
                } else {
                    #if DEBUG
                    if recognitionPending == id, let wav = recognitionTestWav {
                        if operation == "recordStop" { recognitionTestWav = nil }
                        replyHandler(wav, nil)
                        return
                    }
                    #endif
                    replyHandler(recognitionRecorder.snapshot(id, stop: operation == "recordStop"), nil)
                }
            case "recognizeAudio" where body.count == 4:
                guard let forShop = body["forShop"] as? Bool,
                      let audio = body["audio"] as? String,
                      audio.utf8.count <= (forShop ? 213_392 : 1_280_060),
                      let wav = Data(base64Encoded: audio),
                      view.window?.windowScene?.activationState == .foregroundActive
                else { throw ClassroomError("RECOGNITION_UNAVAILABLE") }
                let store = try recognition(assets)
                Task {
                    do {
                        let result = try await store.recognize(wav, forShop: forShop)
                        replyHandler(result, nil)
                    } catch {
                        replyHandler(["status": "unavailable"], nil)
                    }
                }
            case "classroom" where body.count == 5:
                guard let method = body["method"] as? String, ["GET", "POST", "PUT", "PATCH"].contains(method),
                      let path = body["path"] as? String, path.count < 240,
                      let payload = body["payload"] as? String,
                      // The outer JSON string can double the escaped snapshot size.
                      payload.utf8.count <= (method == "PUT" && path == "/sky" ? 2 * Classroom.skySaveLimit + 128 : 4096),
                      let input = try JSONSerialization.jsonObject(with: Data(payload.utf8)) as? [String: Any]
                else {
                    replyHandler(nil, "INVALID_BRIDGE_REQUEST")
                    return
                }
                let requiresForeground = (method == "PUT" && path == "/sky")
                    || path == "/games/heartbeat" || path.hasSuffix("/game-settings")
                    || (path == "/sessions" && input["gameId"] != nil)
                if requiresForeground && view.window?.windowScene?.activationState != .foregroundActive {
                    throw ClassroomError("GAME_PAUSED")
                }
                switch (method, path) {
                case ("GET", "/curriculum"):
                    replyHandler(try assets.responseData("curriculum"), nil)
                case ("GET", "/learning-audio"):
                    replyHandler(try assets.responseData("learning-audio"), nil)
                default:
                    let classroom = try openClassroom(assets)
                    replyHandler(try classroom.request(method: method, path: path, body: input), nil)
                }
            case "backupExport", "backupImport":
                guard body.count == 2, presentedViewController == nil, backupReply == nil else {
                    throw ClassroomError("IOS_BACKUP_UNAVAILABLE")
                }
                try chooseBackup(operation == "backupImport", service: openClassroom(assets), reply: replyHandler)
            case "classroomReady" where body.count == 2:
                #if DEBUG
                FileHandle.standardOutput.write(Data("Offline classroom mounted\n".utf8))
                #endif
                replyHandler(true, nil)
            case "practicePacks" where body.count == 2:
                replyHandler(try assets.responseData("practice-packs"), nil)
            case "skyStop" where flightApp && body.count == 2:
                skyAudio.stop()
                replyHandler(true, nil)
            case "skyPlay", "skyEffect":
                guard flightApp, body.count == 3,
                      view.window?.windowScene?.activationState == .foregroundActive
                else { throw ClassroomError("AUDIO_UNAVAILABLE") }
                if operation == "skyPlay", let key = body["clip"] as? String,
                   key.utf8.count <= 160, let file = assets.skyClip(key) {
                    try skyAudio.play(AVAudioPlayer(contentsOf: file), reply: replyHandler)
                } else if operation == "skyEffect", let event = body["event"] as? String,
                          let data = SkyAudio.tone(event) {
                    try skyAudio.play(AVAudioPlayer(data: data), reply: nil)
                    replyHandler(true, nil)
                } else {
                    throw ClassroomError("AUDIO_UNAVAILABLE")
                }
            case "playLesson" where body.count == 4:
                guard let id = body["id"] as? Int, id > 0,
                      let audioId = body["audioId"] as? String, audioId.count < 128,
                      let file = assets.lesson(audioId),
                      view.window?.windowScene?.activationState == .foregroundActive
                else {
                    replyHandler(nil, "AUDIO_UNAVAILABLE")
                    return
                }
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback)
                try session.setActive(true)
                if playbackId != id || lessonId != audioId || player?.currentItem?.status == .failed {
                    player?.pause()
                    player = AVPlayer(url: file)
                    playbackId = id
                    lessonId = audioId
                }
                if let player, player.currentTime().seconds >= duration(player), duration(player) > 0 {
                    player.seek(to: .zero)
                }
                player?.play()
                replyHandler(playbackState(), nil)
            case "lessonState", "pauseLesson":
                guard body.count == 3, let id = body["id"] as? Int, id == playbackId else {
                    replyHandler(["playing": false, "position": 0, "duration": 0], nil)
                    return
                }
                if operation == "pauseLesson" { player?.pause() }
                if player?.currentItem?.status == .failed {
                    replyHandler(nil, "AUDIO_UNAVAILABLE")
                } else {
                    replyHandler(playbackState(), nil)
                }
            case "seekLesson" where body.count == 4:
                guard let id = body["id"] as? Int, id == playbackId, let player,
                      let seconds = body["seconds"] as? Double,
                      seconds.isFinite, seconds >= 0, seconds <= duration(player)
                else {
                    replyHandler(nil, "INVALID_AUDIO_POSITION")
                    return
                }
                player.seek(to: CMTime(seconds: seconds, preferredTimescale: 600)) { [weak self] finished in
                    DispatchQueue.main.async {
                        guard finished, let self, self.playbackId == id else {
                            replyHandler(nil, "SEEK_INTERRUPTED")
                            return
                        }
                        replyHandler(self.playbackState(), nil)
                    }
                }
            default:
                replyHandler(nil, "UNKNOWN_OPERATION")
            }
        } catch let error as ClassroomError {
            replyHandler(nil, error.code)
        } catch {
            replyHandler(nil, "IOS_RESOURCE_UNAVAILABLE")
        }
    }

    private func recordingID(_ body: [String: Any]) -> String? {
        guard let id = body["id"] as? String, !id.isEmpty, id.utf8.count <= 64 else { return nil }
        return id
    }

    private func recognition(_ assets: OfflineAssets) throws -> IOSRecognition {
        if let store = recognitionStore as? IOSRecognition { return store }
        var root = try FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
        )
        if testProfile != nil {
            #if DEBUG
            let seeded = ProcessInfo.processInfo.environment["LP_UI_TEST_RECOGNITION_SEEDED"] == "1"
            root.appendPathComponent(seeded ? "RecognitionSeededUITests" : "RecognitionUITests", isDirectory: true)
            #endif
        }
        let store = try IOSRecognition(
            manifestData: assets.dataFile("qwen-asr"),
            directory: root.appendingPathComponent("Models/Qwen3-ASR-0.6B-MLX", isDirectory: true)
        )
        recognitionStore = store
        return store
    }

    private func chooseBackup(
        _ importing: Bool, service: Classroom, reply: @escaping (Any?, String?) -> Void
    ) throws {
        let picker: UIDocumentPickerViewController
        if importing {
            picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: true)
        } else {
            let data = try service.exportBackup()
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let file = folder.appendingPathComponent("爱拼音-iOS-学习备份.json")
            do { try data.write(to: file, options: [.atomic, .completeFileProtection]) }
            catch {
                try? FileManager.default.removeItem(at: folder)
                throw error
            }
            exportFolder = folder
            picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        }
        importingBackup = importing
        backupReply = reply
        picker.delegate = self
        present(picker, animated: true)
    }

    private func finishBackup(_ state: String, error: String? = nil) {
        if let exportFolder { try? FileManager.default.removeItem(at: exportFolder) }
        exportFolder = nil
        let reply = backupReply
        backupReply = nil
        reply?(error == nil ? ["state": state] : nil, error)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishBackup("cancelled")
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard importingBackup else { finishBackup("exported"); return }
        guard let file = urls.first, let classroom else { finishBackup("cancelled"); return }
        defer { try? FileManager.default.removeItem(at: file) } // The picker provided a sandbox copy.
        do {
            let handle = try FileHandle(forReadingFrom: file)
            defer { try? handle.close() }
            let data = try handle.read(upToCount: Classroom.backupLimit + 1) ?? Data()
            let summary = try classroom.previewBackup(data)
            let confirmation = UIAlertController(
                title: "替换此设备的学习档案？", message: summary.text, preferredStyle: .alert
            )
            confirmation.addAction(UIAlertAction(title: "取消", style: .cancel) { [weak self] _ in
                self?.finishBackup("cancelled")
            })
            confirmation.addAction(UIAlertAction(title: "替换档案", style: .destructive) { [weak self] _ in
                do {
                    try classroom.restoreBackup(data, expectedRevision: summary.revision)
                    self?.finishBackup("restored")
                } catch {
                    self?.finishBackup("failed", error: (error as? ClassroomError)?.code ?? "IOS_BACKUP_UNAVAILABLE")
                }
            })
            let show: () -> Void = { [weak self] in self?.present(confirmation, animated: true) }
            if let transition = controller.transitionCoordinator, controller.isBeingDismissed {
                transition.animate(alongsideTransition: nil) { _ in show() }
            } else if presentedViewController === controller {
                controller.dismiss(animated: true) { show() }
            } else {
                show()
            }
        } catch {
            finishBackup("failed", error: (error as? ClassroomError)?.code ?? "IOS_BACKUP_INVALID")
        }
    }

    private func openClassroom(_ assets: OfflineAssets) throws -> Classroom {
        if let classroom { return classroom }
        let files = FileManager.default
        var folder = try files.url(
            for: testProfile == nil ? .applicationSupportDirectory : .cachesDirectory,
            in: .userDomainMask, appropriateFor: nil, create: true
        )
        if let testProfile {
            folder.appendPathComponent("UITests", isDirectory: true)
            folder.appendPathComponent(testProfile.uuidString, isDirectory: true)
        } else {
            folder.appendPathComponent("Classroom", isDirectory: true)
        }
        do {
            try files.createDirectory(at: folder, withIntermediateDirectories: true, attributes: [
                .protectionKey: FileProtectionType.completeUntilFirstUserAuthentication,
            ])
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try folder.setResourceValues(values)
        } catch {
            throw ClassroomError("IOS_STORAGE_UNAVAILABLE")
        }
        let service = try Classroom(
            content: assets.dataFile("classroom"), database: folder.appendingPathComponent("classroom.sqlite")
        )
        classroom = service
        return service
    }

    private func duration(_ player: AVPlayer) -> Double {
        let seconds = player.currentItem?.duration.seconds ?? 0
        return seconds.isFinite && seconds >= 0 ? seconds : 0
    }

    private func playbackState() -> [String: Any] {
        guard let player else { return ["playing": false, "position": 0, "duration": 0] }
        let position = player.currentTime().seconds
        let duration = duration(player)
        return [
            "playing": player.timeControlStatus != .paused && (duration == 0 || position < duration),
            "position": position.isFinite ? position : 0,
            "duration": duration,
        ]
    }

}

@MainActor
private final class LearningBridge: NSObject, WKScriptMessageHandlerWithReply {
    private weak var controller: LearningViewController?

    init(controller: LearningViewController) {
        self.controller = controller
    }

    func userContentController(
        _ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
        replyHandler: @escaping (Any?, String?) -> Void
    ) {
        guard let controller else {
            replyHandler(nil, "BRIDGE_UNAVAILABLE")
            return
        }
        controller.userContentController(userContentController, didReceive: message, replyHandler: replyHandler)
    }
}

// Keep feedback on a separate channel so it cannot truncate a teaching clip.
@MainActor
private final class SkyAudio: NSObject, AVAudioPlayerDelegate {
    private var speech: AVAudioPlayer?
    private var effect: AVAudioPlayer?
    private var pending: ((Any?, String?) -> Void)?
    private var active = false

    func play(_ next: AVAudioPlayer, reply: ((Any?, String?) -> Void)?) throws {
        if !active {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
            try session.setActive(true)
            active = true
        }
        if let reply {
            finishSpeech(false)
            speech = next
            pending = reply
        } else {
            effect?.stop()
            effect = next
        }
        next.delegate = self
        guard next.duration.isFinite, next.duration > 0, next.play() else {
            finish(next, success: false)
            if reply == nil { throw ClassroomError("AUDIO_UNAVAILABLE") }
            return
        }
        // Some route changes can leave a player without a delegate callback.
        DispatchQueue.main.asyncAfter(deadline: .now() + next.duration + 2) { [weak self, weak next] in
            if let next { self?.finish(next, success: false) }
        }
    }

    func stop() {
        finishSpeech(false)
        effect?.stop()
        effect = nil
        deactivateIfIdle()
    }

    private func finishSpeech(_ success: Bool) {
        speech?.stop()
        speech = nil
        let reply = pending
        pending = nil
        if success { reply?(true, nil) }
        else { reply?(nil, "AUDIO_INTERRUPTED") }
    }

    private func finish(_ player: AVAudioPlayer, success: Bool) {
        if player === speech { finishSpeech(success) }
        else if player === effect {
            effect?.stop()
            effect = nil
        } else { return }
        // Consecutive syllables share one session across the WebKit round trip.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { [weak self] in
            self?.deactivateIfIdle()
        }
    }

    private func deactivateIfIdle() {
        guard active, speech == nil, effect == nil else { return }
        try? AVAudioSession.sharedInstance().setActive(false)
        active = false
    }

    func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        finish(player, success: flag)
    }

    func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        finish(player, success: false)
    }

    // Mono 16-bit WAV effects, generated locally like the Web Audio feedback.
    static func tone(_ event: String) -> Data? {
        enum Wave {
            static let rate = 22050

            static func header(_ count: Int) -> Data {
                var wav = Data("RIFF".utf8)
                func append<T: FixedWidthInteger>(_ value: T) {
                    withUnsafeBytes(of: value.littleEndian) { wav.append(contentsOf: $0) }
                }
                append(UInt32(36 + count * 2))
                wav.append(contentsOf: "WAVEfmt ".utf8)
                append(UInt32(16))
                append(UInt16(1))
                append(UInt16(1))
                append(UInt32(rate))
                append(UInt32(rate * 2))
                append(UInt16(2))
                append(UInt16(16))
                wav.append(contentsOf: "data".utf8)
                append(UInt32(count * 2))
                return wav
            }

            // One cached pass through the clouds. Open the low-pass filters at
            // closest approach, then let the high frequencies recede first.
            static let cruise: Data = {
                let count = Int(Double(rate) * 3.15)
                var samples = [Int16](repeating: 0, count: count)
                var seed: UInt32 = 5175
                var fast = 0.0, body = 0.0, low = 0.0
                for i in 0..<count {
                    let u = Double(i) / Double(count - 1)
                    let distance = (u - 0.46) * 9
                    let near = 1 / (1 + distance * distance)
                    let fade = 4 * u * (1 - u)
                    seed = seed &* 1664525 &+ 1013904223
                    let noise = Double(seed) / 2147483648 - 1
                    fast += (0.12 + 0.19 * near) * (noise - fast)
                    body += (0.23 + 0.25 * near) * (fast - body)
                    low += 0.034 * (body - low)
                    let gain = 0.12 * fade * fade * (0.36 + 0.64 * near)
                    samples[i] = Int16((body - low) * gain * 32767).littleEndian
                }
                var wav = header(count)
                samples.withUnsafeBytes { wav.append(contentsOf: $0) }
                return wav
            }()
        }
        let low: Double, high: Double, duration: Double
        switch event {
        case "cruise": return Wave.cruise
        case "pickup": (low, high, duration) = (870, 1430, 0.093)
        case "start": (low, high, duration) = (90, 320, 0.54)
        case "win": (low, high, duration) = (450, 1100, 0.32)
        case "wind": (low, high, duration) = (145, 45, 0.24)
        default: return nil
        }
        let rate = Wave.rate
        let count = Int(Double(rate) * duration)
        var wav = Wave.header(count)
        func append(_ sample: Int16) {
            withUnsafeBytes(of: sample.littleEndian) { wav.append(contentsOf: $0) }
        }
        var phase = 0.0
        for i in 0..<count {
            let t = Double(i) / Double(rate)
            let gain = min(t / 0.017, exp(-6 * (t - 0.017) / (duration - 0.017)))
            append(Int16(1540 * gain * sin(phase)))
            phase += 2 * Double.pi * low * pow(high / low, t / duration) / Double(rate)
        }
        return wav
    }
}
