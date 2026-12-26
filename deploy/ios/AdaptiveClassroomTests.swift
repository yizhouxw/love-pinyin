import XCTest
import UIKit

final class AdaptiveClassroomTests: XCTestCase {
    @MainActor
    func testHouseholdWholeSyllableDirectory() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        XCUIDevice.shared.orientation = .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        app.launch()
        let parent = app.buttons["家长设置"]
        XCTAssertTrue(parent.waitForExistence(timeout: 25))
        parent.tap()
        app.buttons["我是家长，继续"].tap()
        let advanced = labeled("高级设置", in: app)
        reveal(advanced, in: app)
        advanced.tap()
        let source = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ AND value CONTAINS %@", "学习素材", "新版素材")).firstMatch
        XCTAssertTrue(source.waitForExistence(timeout: 5), app.debugDescription)
        reveal(source, in: app)
        source.tap()
        labeled("旧版家庭素材", in: app).tap()
        openTrack("拼音天天练", in: app)
        labeled("选择练习，当前", in: app).tap()
        let day = app.buttons["第 14 份"]
        reveal(day, in: app)
        day.tap()
        let section = labeled("读整体认读并组词", in: app)
        reveal(section, in: app)
        section.tap()
        let help = labeled("跟读帮助", in: app)
        XCTAssertTrue(help.waitForExistence(timeout: 8))
        XCTAssertGreaterThan(help.frame.midX, app.frame.midX)
        addScreenshot("第14份第4节竖屏")
        XCUIDevice.shared.orientation = .landscapeLeft
        waitForRotation(app, landscape: true)
        XCTAssertTrue(app.buttons["yīng"].exists, app.debugDescription)
        addScreenshot("第14份第4节横屏")
    }

    @MainActor
    func testDailyReadingHelpAndRotation() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        XCUIDevice.shared.orientation = .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        app.launch()
        openTrack("拼音天天练", in: app)
        let start = labeled("开始第 1 份跟读", in: app)
        reveal(start, in: app)
        start.tap()
        let help = labeled("跟读帮助", in: app)
        XCTAssertTrue(help.waitForExistence(timeout: 10))
        XCTAssertGreaterThan(help.frame.midX, app.frame.midX)
        help.tap()
        app.buttons["完成"].tap()
        let play = labeled("🔊 开始跟读", in: app)
        reveal(play, in: app)
        play.tap()
        XCTAssertTrue(labeled("■ 停止示范", in: app).waitForExistence(timeout: 5))
        addScreenshot("天天练竖屏播放")
        XCUIDevice.shared.orientation = .landscapeLeft
        waitForRotation(app, landscape: true)
        let next = app.buttons["下一节"]
        reveal(next, in: app)
        next.tap()
        XCTAssertTrue(app.buttons["上一节"].isEnabled)
        addScreenshot("天天练横屏切节")
        app.buttons["返回首页"].tap()
        XCTAssertTrue(labeled("继续上次学习", in: app).waitForExistence(timeout: 10))
    }

    @MainActor
    func testPoetryCatalogSelectionAndCancel() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        XCUIDevice.shared.orientation = .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        app.launch()
        openTrack("诗词积累", in: app)
        let picker = labeled("选择篇目，当前", in: app)
        XCTAssertTrue(picker.waitForExistence(timeout: 10))
        picker.tap()
        labeled("课外", in: app).tap()
        app.buttons["关闭选篇"].tap()
        picker.tap()
        XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "江南")).firstMatch.exists)
        XCUIDevice.shared.orientation = .landscapeLeft
        waitForRotation(app, landscape: true)
        let poem = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "江南")).firstMatch
        reveal(poem, in: app)
        poem.tap()
        XCTAssertTrue(labeled("选择篇目，当前江南", in: app).waitForExistence(timeout: 10))
        addScreenshot("横屏选篇后阅读")
    }

    @MainActor
    func testLongPressOnHomeTextKeepsLearningControlsAvailable() {
        let app = XCUIApplication()
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()
        let title = app.staticTexts.firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: 25))
        title.press(forDuration: 1.3)
        XCTAssertFalse(app.menuItems.firstMatch.exists)
        XCTAssertFalse(app.buttons.matching(NSPredicate(format: "label IN %@", ["复制", "Copy", "查询", "Look Up"])).firstMatch.exists)
        let parent = app.buttons["家长设置"]
        parent.tap()
        XCTAssertTrue(app.buttons["我是家长，继续"].waitForExistence(timeout: 10))
    }

    @MainActor
    func testQuickSettingsDismissAndRotate() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        XCUIDevice.shared.orientation = .portrait
        app.launch()
        openTrack("词语练习", in: app)
        let settings = labeled("播放设置", in: app)
        XCTAssertTrue(settings.waitForExistence(timeout: 15), app.debugDescription)
        reveal(settings, in: app)
        settings.tap()
        let done = app.buttons["完成"]
        XCTAssertTrue(done.waitForExistence(timeout: 10), app.debugDescription)
        XCTAssertTrue(done.isHittable)
        addScreenshot("快捷设置竖屏")
        done.tap()
        XCTAssertFalse(done.exists)
        reveal(settings, in: app)
        settings.tap()
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(done.waitForExistence(timeout: 10))
        reveal(done, in: app)
        XCTAssertTrue(done.isHittable)
        addScreenshot("快捷设置横屏")
        done.tap()
        XCUIDevice.shared.orientation = .portrait
    }

    @MainActor
    func testHomeShowsLearningDestinations() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()

        let start = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "开始今天的练习")).firstMatch
        XCTAssertTrue(start.waitForExistence(timeout: 25), app.debugDescription)
        let destinations = ["拼音天天练", "拼音课堂", "词语练习", "课文背诵", "诗词积累"]
        for label in destinations + ["家长设置"] {
            let entry = app.buttons[label]
            XCTAssertTrue(entry.isHittable, app.debugDescription)
            assertTouchTarget(entry, within: app)
        }
        XCTAssertTrue(start.isHittable)
        assertTouchTarget(start, within: app)
        addScreenshot("学习首页")

        var selectedLesson = ""
        for label in destinations {
            openTrack(label, in: app)
            let backButton = app.buttons["返回首页"]
            XCTAssertTrue(backButton.waitForExistence(timeout: 15), app.debugDescription)
            if label == "拼音课堂" {
                XCTAssertTrue(app.buttons["本课天天练"].exists, app.debugDescription)
            } else if label == "词语练习" || label == "课文背诵" {
                let picker = labeled("选择课程，当前", in: app)
                XCTAssertTrue(picker.waitForExistence(timeout: 10), app.debugDescription)
                XCTAssertFalse(app.buttons["诗词积累"].exists, app.debugDescription)
                if label == "词语练习" {
                    let firstLesson = picker.label
                    app.buttons["下一课"].tap()
                    selectedLesson = picker.label
                    XCTAssertNotEqual(selectedLesson, firstLesson)
                } else {
                    XCTAssertEqual(picker.label, selectedLesson)
                    XCTAssertTrue(app.buttons["听第1段"].exists, app.debugDescription)
                }
            }
            backButton.tap()
            XCTAssertTrue(app.buttons["诗词积累"].waitForExistence(timeout: 15), app.debugDescription)
            XCTAssertTrue(app.buttons[label].isHittable, app.debugDescription)
        }
    }

    @MainActor
    func testParentVersionFollowsSettingsAndCredits() {
        continueAfterFailure = false
        let app = XCUIApplication()
        XCUIDevice.shared.orientation = .portrait
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()

        let parent = app.buttons["家长设置"]
        XCTAssertTrue(parent.waitForExistence(timeout: 25), app.debugDescription)
        parent.tap()
        let confirm = app.buttons["我是家长，继续"]
        XCTAssertTrue(confirm.waitForExistence(timeout: 12))
        confirm.tap()

        let version = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "版本 ")).firstMatch
        XCTAssertTrue(version.waitForExistence(timeout: 12), app.debugDescription)
        let credits = labeled("音频来源与许可", in: app)
        reveal(credits, in: app)
        XCTAssertLessThan(credits.frame.midY, version.frame.midY)
        let advanced = labeled("高级设置", in: app)
        if advanced.exists {
            XCTAssertLessThan(advanced.frame.midY, credits.frame.midY)
            XCTAssertFalse(labeled("学习素材", in: app).exists)
        }
        XCTAssertFalse(labeled("CC-BY-SA-3.0", in: app).exists)
        addScreenshot("家长设置顺序")

        credits.tap()
        let license = labeled("CC-BY-SA-3.0", in: app)
        XCTAssertTrue(license.waitForExistence(timeout: 12), app.debugDescription)
        reveal(license, in: app)
        addScreenshot("新版音源许可")
    }

    @MainActor
    func testOfflineGameScenes() {
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: "app.lovepinyin.ios.play")
        let device = XCUIDevice.shared
        device.orientation = .portrait
        defer { device.orientation = .portrait }
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()
        waitForRotation(app, landscape: false)

        let skip = flightButton("跳过", in: app)
        addScreenshot("飞行岛-栗栗开场")
        skip.tap()
        let start = flightButton("开始飞行", in: app)
        addScreenshot("飞行岛-竖屏首页")
        start.tap()
        _ = flightButton("暂停飞行", in: app)
        flightButton("关闭提示音", in: app).tap()
        _ = flightButton("开启提示音", in: app)
        let partner = flightButton("伙伴 a", in: app)
        addScreenshot("飞行岛-竖屏伙伴")
        partner.tap()
        let second = labeled("第 2 步", in: app)
        XCTAssertTrue(second.waitForExistence(timeout: 35), app.debugDescription)

        device.orientation = .landscapeLeft
        waitForRotation(app, landscape: true)
        let pause = flightButton("暂停飞行", in: app)
        XCTAssertTrue(second.exists, app.debugDescription)
        addScreenshot("飞行岛-横屏第二步")
        pause.tap()
        let resume = flightButton("继续飞行", in: app)
        addScreenshot("飞行岛-暂停")
        resume.tap()
        _ = flightButton("暂停飞行", in: app)
        XCTAssertTrue(second.waitForExistence(timeout: 15), app.debugDescription)

        app.terminate()
        device.orientation = .portrait
        app.launch()
        waitForRotation(app, landscape: false)
        flightButton("继续飞行", in: app).tap()
        _ = flightButton("暂停飞行", in: app)
        XCTAssertTrue(second.waitForExistence(timeout: 35), app.debugDescription)
        addScreenshot("飞行岛-冷启动恢复第二步")
    }

    @MainActor
    func testWordReadingWorkspace() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        let device = XCUIDevice.shared
        device.orientation = .portrait
        defer { device.orientation = .portrait }
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()
        openTrack("词语练习", in: app)
        let list = labeled("本课词语", in: app)
        XCTAssertTrue(list.waitForExistence(timeout: 15), app.debugDescription)
        let words = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "听读"))
        XCTAssertTrue(words.firstMatch.waitForExistence(timeout: 15), app.debugDescription)
        XCTAssertGreaterThan(words.count, 2, app.debugDescription)
        let mark = labeled("这部分我练习过了", in: app)
        let home = app.buttons["返回首页"]
        let viewport = app.webViews.firstMatch.frame
        XCTAssertTrue(mark.isHittable)
        XCTAssertTrue(viewport.contains(mark.frame))
        XCTAssertLessThanOrEqual(home.frame.height, app.buttons["下一课"].frame.height + 2)
        addScreenshot("词语首屏操作")
        let last = words.element(boundBy: words.count - 1)
        for _ in 0..<5 where !last.isHittable { list.swipeUp() }
        XCTAssertTrue(last.isHittable, app.debugDescription)
        XCTAssertTrue(mark.isHittable)
        mark.tap()
        XCTAssertTrue(labeled("本部分已练习", in: app).waitForExistence(timeout: 5))
        addScreenshot("词语保存成功")
        last.tap()
        let illustration = labeled("词语图片：", in: app)
        XCTAssertTrue(illustration.exists, app.debugDescription)
        XCTAssertTrue(illustration.frame.intersects(app.windows.firstMatch.frame))
        addScreenshot("词语拼读独立滚动")
        let read = labeled("连读本课", in: app)
        reveal(read, in: app)
        read.tap()
        XCTAssertTrue(words.firstMatch.waitForExistence(timeout: 10))
        device.orientation = .landscapeLeft
        waitForRotation(app, landscape: true)
        addScreenshot("词语连读横屏跟随")
        let stop = app.buttons["停止播放"]
        reveal(stop, in: app)
        stop.tap()
        device.orientation = .portrait
        waitForRotation(app, landscape: false)
        let nextLesson = app.buttons["下一课"]
        reveal(nextLesson, in: app)
        nextLesson.tap()
        nextLesson.tap()
        labeled("词语听写", in: app).tap()
        let revealAnswer = app.buttons["揭晓答案"]
        XCTAssertTrue(revealAnswer.waitForExistence(timeout: 10), app.debugDescription)
        reveal(revealAnswer, in: app)
        revealAnswer.tap()
        addScreenshot("听写逐字拼音对齐")
    }

    @MainActor
    func testClassroomAcrossRotationAndRelaunch() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        let device = XCUIDevice.shared
        device.orientation = .portrait
        defer { device.orientation = .portrait }
        app.launchEnvironment["LP_UI_TEST_PROFILE"] = UUID().uuidString
        app.launch()

        let start = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "开始今天的练习")).firstMatch
        XCTAssertTrue(start.waitForExistence(timeout: 25), app.debugDescription)
        assertTouchTarget(start, within: app)
        addScreenshot("学习首页")
        start.tap()

        let first = labeled("第 1 / 6 关", in: app)
        if !first.waitForExistence(timeout: 4), start.exists { start.tap() }
        XCTAssertTrue(first.waitForExistence(timeout: 12), app.debugDescription)
        let listen = app.buttons["听拼音"]
        XCTAssertTrue(listen.waitForExistence(timeout: 12), app.debugDescription)
        assertTouchTarget(listen, within: app)
        listen.tap()
        let correct = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@", "，a")).firstMatch
        XCTAssertTrue(correct.exists)
        // An automatic prompt can already be playing when the first tap lands.
        if !waitUntil(correct, predicate: "enabled == true"), listen.exists { listen.tap() }
        XCTAssertTrue(waitUntil(correct, predicate: "enabled == true"), app.debugDescription)

        device.orientation = .landscapeLeft
        let landscape = XCTNSPredicateExpectation(predicate: NSPredicate { object, _ in
            guard let element = object as? XCUIElement else { return false }
            return element.frame.width > element.frame.height
        }, object: app)
        XCTAssertEqual(XCTWaiter.wait(for: [landscape], timeout: 12), .completed, app.debugDescription)
        XCTAssertTrue(first.exists, "Rotation must preserve the current question")
        reveal(correct, in: app)
        assertTouchTarget(correct, within: app)
        addScreenshot("横屏课堂")
        correct.tap()
        let next = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "继续")).firstMatch
        XCTAssertTrue(next.waitForExistence(timeout: 12), app.debugDescription)
        reveal(next, in: app)
        next.tap()
        let second = labeled("第 2 / 6 关", in: app)
        XCTAssertTrue(second.waitForExistence(timeout: 12), app.debugDescription)

        app.terminate()
        device.orientation = .portrait
        app.launch()
        XCTAssertTrue(second.waitForExistence(timeout: 25), app.debugDescription)
        addScreenshot("重启恢复第二题")

        app.buttons["退出练习"].tap()
        let parent = app.buttons["家长设置"]
        XCTAssertTrue(parent.waitForExistence(timeout: 12))
        parent.tap()
        let confirm = app.buttons["我是家长，继续"]
        XCTAssertTrue(confirm.waitForExistence(timeout: 12), app.debugDescription)
        confirm.tap()
        let count = app.descendants(matching: .any).matching(NSPredicate(
            format: "label BEGINSWITH %@", "已作答 1 题"
        )).firstMatch
        XCTAssertTrue(count.waitForExistence(timeout: 12), app.debugDescription)
    }

    @MainActor
    private func waitForRotation(_ app: XCUIApplication, landscape: Bool) {
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            let frame = app.windows.firstMatch.frame
            return landscape ? frame.width > frame.height : frame.height > frame.width
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 12), .completed)
    }

    @MainActor
    private func flightButton(_ label: String, in app: XCUIApplication,
                              file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let button = app.buttons[label]
        // The target can appear before the spoken prompt has finished.
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            button.exists && button.isEnabled && button.isHittable
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 35), .completed,
                       app.debugDescription, file: file, line: line)
        assertTouchTarget(button, within: app, file: file, line: line)
        return button
    }

    @MainActor
    private func openTrack(_ label: String, in app: XCUIApplication) {
        let track = app.buttons[label]
        XCTAssertTrue(track.waitForExistence(timeout: 25), app.debugDescription)
        reveal(track, in: app)
        track.tap()
    }

    @MainActor
    private func labeled(_ name: String, in app: XCUIApplication) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
    }

    @MainActor
    private func waitUntil(_ element: XCUIElement, predicate: String) -> Bool {
        XCTWaiter.wait(for: [XCTNSPredicateExpectation(
            predicate: NSPredicate(format: predicate), object: element
        )], timeout: 12) == .completed
    }

    @MainActor
    private func reveal(_ element: XCUIElement, in app: XCUIApplication) {
        for _ in 0..<3 where !element.isHittable { app.swipeUp() }
        XCTAssertTrue(element.isHittable, app.debugDescription)
    }

    @MainActor
    private func assertTouchTarget(_ element: XCUIElement, within app: XCUIApplication,
                                   file: StaticString = #filePath, line: UInt = #line) {
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            let frame = element.frame
            return frame.width >= 44 && frame.height >= 44 && app.frame.contains(frame)
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 12), .completed, file: file, line: line)
        let frame = element.frame
        XCTAssertGreaterThanOrEqual(frame.width, 44, file: file, line: line)
        XCTAssertGreaterThanOrEqual(frame.height, 44, file: file, line: line)
        XCTAssertTrue(app.frame.contains(frame), file: file, line: line)
    }

    @MainActor
    private func addScreenshot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
