import AppKit
import WebKit

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    var window: NSWindow!
    var web: WKWebView!
    var server: Process?
    var port: UInt16 = 0
    let play = Bundle.main.bundleIdentifier == "app.lovepinyin.play"
    let instanceID = UUID().uuidString

    func applicationDidFinishLaunching(_ notification: Notification) {
        let socketFD = socket(AF_INET, SOCK_STREAM, 0)
        var address = sockaddr_in()
        address.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        address.sin_family = sa_family_t(AF_INET)
        address.sin_port = 0
        address.sin_addr = in_addr(s_addr: in_addr_t(0x0100007f))
        let bound = withUnsafePointer(to: &address) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { Darwin.bind(socketFD, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) }
        }
        var size = socklen_t(MemoryLayout<sockaddr_in>.size)
        _ = withUnsafeMutablePointer(to: &address) { ptr in
            ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { getsockname(socketFD, $0, &size) }
        }
        close(socketFD)
        guard bound == 0 else { fail("无法分配本机端口，请重新打开应用。") ; return }
        port = UInt16(bigEndian: address.sin_port)
        let root = Bundle.main.resourceURL!.appendingPathComponent("app")
        let data = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent(play ? "PlayPinyin" : "LovePinyin")
        do { try FileManager.default.createDirectory(at: data, withIntermediateDirectories: true) }
        catch { fail("无法创建应用数据目录：\(error.localizedDescription)"); return }
        let process = Process()
        process.executableURL = Bundle.main.resourceURL!.appendingPathComponent("python/bin/python3")
        process.currentDirectoryURL = root
        process.arguments = ["-m", "uvicorn", "server.main:app", "--host", "127.0.0.1", "--port", String(port), "--no-proxy-headers"]
        var env = ProcessInfo.processInfo.environment
        env["LOVE_PINYIN_DATA_DIR"] = data.appendingPathComponent("data").path
        env["LOVE_PINYIN_INSTANCE_ID"] = instanceID
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        process.environment = env
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        do { try process.run(); server = process } catch { fail("无法启动本地服务：\(error.localizedDescription)"); return }
        let config = WKWebViewConfiguration()
        let controller = config.userContentController
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "preferences")
        configurePreferences(controller)
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 800), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = play ? "拼音游戏 · Play Pinyin" : "爱拼音"
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        awaitReady(attempt: 0)
    }
    private func configurePreferences(_ controller: WKUserContentController) {
        controller.removeAllUserScripts()
        let saved = UserDefaults.standard.dictionary(forKey: "playback") as? [String: String] ?? [:]
        let encoded = (try? JSONEncoder().encode(saved)) ?? Data("{}".utf8)
        let script = """
        if (location.origin === 'http://127.0.0.1:\(port)') {
            window.__LOVE_PINYIN_MAC_APP__ = true;
            window.devicePreferences = \(String(decoding: encoded, as: UTF8.self));
        }
        """
        controller.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.protocol == "http",
              origin.host == "127.0.0.1", origin.port == Int(port),
              let body = message.body as? [String: String],
              let key = body["key"], let value = body["value"],
              ["resume", "guidance", "gap", "dailyMode", "wordMode", "poem", "words.household", "words.original",
               "scene.sound", "scene.shape", "scene.tone", "scene.blend"].contains(key),
              value.utf8.count <= (key.hasPrefix("words.") ? 16384 : key == "resume" ? 1024 : 256) else {
            replyHandler(false, nil)
            return
        }
        let defaults = UserDefaults.standard
        var saved = defaults.dictionary(forKey: "playback") as? [String: String] ?? [:]
        saved[key] = value
        defaults.set(saved, forKey: "playback")
        configurePreferences(userContentController)
        replyHandler(true, nil)
    }

    func awaitReady(attempt: Int) {
        guard let server = server, server.isRunning else { fail("本地服务启动失败，请重新打开应用。"); return }
        let url = URL(string: "http://127.0.0.1:\(port)/api/v1/health")!
        URLSession.shared.dataTask(with: url) { data, response, _ in
            let payload = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
            DispatchQueue.main.async {
                if (response as? HTTPURLResponse)?.statusCode == 200 && payload?["instanceId"] as? String == self.instanceID {
                    self.web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(self.port)/\(self.play ? "play.html" : "")")!))
                } else if attempt < 100 {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.awaitReady(attempt: attempt + 1) }
                } else { self.fail("本地服务未能就绪，请重新打开应用。") }
            }
        }.resume()
    }
    func fail(_ message: String) { let alert = NSAlert(); alert.messageText = play ? "拼音游戏无法启动" : "爱拼音无法启动"; alert.informativeText = message; alert.runModal(); NSApp.terminate(nil) }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { if server?.isRunning == true { server?.terminate(); server?.waitUntilExit() } }
}
let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
