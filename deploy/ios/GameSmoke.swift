import Foundation
import SQLite3

@main
enum GameSmoke {
    static func main() throws {
        let content = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
        let fixture = try json(JSONSerialization.jsonObject(with: content))
        let game = try json(fixture["game"])
        let rules = try json(game["rules"])
        let games = try rows(rules["games"])
        let questions = try rows(fixture["eligible"]).map { try json($0["exercise"]) }
        let byId = try Dictionary(uniqueKeysWithValues: questions.map { (try text($0["id"]), $0) })
        let lesson = try text(rows(fixture["lessons"])[0]["id"])
        let folder = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
        let clock = ISO8601DateFormatter().date(from: "2026-11-06T15:59:57Z")!
        try skyStart(content: content, url: folder.appendingPathComponent("start.sqlite"), clock: clock)
        try sky(content: content, url: folder.appendingPathComponent("sky.sqlite"), clock: clock)
        var samples: [Classroom.JSON] = []
        for definition in games {
            let gameId = try text(definition["id"])
            let url = folder.appendingPathComponent("\(gameId).sqlite")
            var time = clock.addingTimeInterval(-20)
            var service = try Classroom(content: content, database: url, now: { time })
            func call(_ method: String, _ path: String, _ body: Classroom.JSON = [:]) throws -> Classroom.JSON {
                try json(service.request(method: method, path: path, body: body))
            }

            _ = try call("PUT", "/household/game-limits", ["gameSessionMinutes": 1, "gameDailyMinutes": 2])
            let round = try call("POST", "/sessions", ["lessonId": lesson, "gameId": gameId, "gameTaskCount": 7])
            _ = try call("PUT", "/household/game-limits", ["gameSessionMinutes": 1, "gameDailyMinutes": 2])
            let roundId = try text(round["id"])
            let tasks = try rows(round["tasks"])
            try check(tasks.count == 7 && round["gameId"] as? String == gameId, "frozen game round")
            let route = try json(round["gameRun"])
            let settings = try json(round["gameSettings"])
            let first = try text(tasks[0]["instanceId"])
            let firstQuestion = try text(json(tasks[0]["exercise"])["id"])
            let firstAnswer = try text(json(json(byId[firstQuestion])["answer"])["optionId"])
            let request = ["requestId": "game-smoke-answer-0", "answerOptionId": firstAnswer]

            let prepared = try json(call("GET", "/games")["clock"])
            try check(prepared["leaseSeconds"] as? Double == 0, "preparing a game grants no play time")
            try expect("GAME_PAUSED") { _ = try call("POST", "/instances/\(first)/answer", request) }
            time = clock
            let started = try call("POST", "/games/heartbeat")
            try check(started["sessionSeconds"] as? Double == 0 && started["dailySeconds"] as? Double == 0,
                      "waiting on the start screen costs no time")
            try check((started["leaseSeconds"] as? Double ?? 0) > 0, "explicit start authorizes play")
            time = time.addingTimeInterval(5)
            try service.pauseGameOnInterruption()
            try expect("GAME_PAUSED") { _ = try call("POST", "/instances/\(first)/answer", request) }
            let paused = try json(call("GET", "/games")["clock"])
            try check(paused["sessionSeconds"] as? Double == 5, "bounded foreground time")
            try check(paused["dailySeconds"] as? Double == 2, "Shanghai midnight split")
            time = time.addingTimeInterval(10)
            let afterPause = try json(call("GET", "/games")["clock"])
            try check(afterPause["sessionSeconds"] as? Double == 5, "paused time does not accrue")

            service = try Classroom(content: content, database: url, now: { time })
            let restored = try call("GET", "/sessions/current")
            try check(restored["id"] as? String == roundId, "round survives reopen")
            try check(NSDictionary(dictionary: try json(restored["gameRun"])).isEqual(to: route), "route survives reopen")
            let settingsPath = "/sessions/\(roundId)/game-settings"
            _ = try call("PATCH", settingsPath, ["difficulty": "steady", "speed": "normal"])
            try expect("GAME_PAUSED") { _ = try call("POST", "/instances/\(first)/hint") }
            time = time.addingTimeInterval(20)
            let resumed = try call("POST", "/games/heartbeat")
            try check((resumed["leaseSeconds"] as? Double ?? 0) > 0, "resume")
            try check(resumed["sessionSeconds"] as? Double == 5 && resumed["dailySeconds"] as? Double == 2,
                      "editing settings while paused preserves both budgets")
            time = time.addingTimeInterval(3)
            let edited = try call("PATCH", settingsPath, ["difficulty": "steady", "speed": "fast"])
            try check(edited["level"] as? String == "steady" && edited["speed"] as? String == "fast", "in-game settings")
            let firstReceipt = try call("POST", "/instances/\(first)/answer", request)
            try check(firstReceipt["correct"] as? Bool == true, "first answer")
            time = time.addingTimeInterval(20)
            let expired = try json(call("GET", "/games")["clock"])
            try check(expired["sessionSeconds"] as? Double == 17, "changing settings does not extend the original lease")
            let replay = try call("POST", "/instances/\(first)/answer", request)
            try check(replay["attemptId"] as? String == firstReceipt["attemptId"] as? String, "receipt after lease expiry")
            let previous = time
            time = clock
            let rollback = try call("POST", "/games/heartbeat")
            try check(rollback["reason"] as? String == "GAME_CLOCK_ROLLBACK", "time rollback")
            try expect("GAME_CLOCK_ROLLBACK") {
                _ = try call("PATCH", settingsPath, ["difficulty": "gentle", "speed": "normal"])
            }
            time = previous

            _ = try call("POST", "/games/heartbeat")
            let skipId = try text(tasks[1]["instanceId"])
            _ = try call("POST", "/instances/\(skipId)/skip")
            for (index, task) in tasks.enumerated().dropFirst(2) {
                let instance = try text(task["instanceId"])
                let exercise = try text(json(task["exercise"])["id"])
                let answer = try text(json(json(byId[exercise])["answer"])["optionId"])
                _ = try call("POST", "/instances/\(instance)/answer", [
                    "requestId": "game-smoke-answer-\(index)", "answerOptionId": answer,
                ])
            }
            let finished = try call("POST", "/sessions/\(roundId)/finish")
            try check(finished["completedRound"] as? Bool == true, "whole level completed")
            let report = try json(call("GET", "/games")["report"])
            try check(report["answered"] as? Int == 6 && report["skipped"] as? Int == 1, "game report")
            samples.append(["game": gameId, "lesson": lesson, "run": route, "settings": settings,
                            "selected": try tasks.map { try text(json($0["exercise"])["id"]) }])

            for _ in 0..<4 {
                _ = try call("POST", "/games/heartbeat")
                time = time.addingTimeInterval(12)
            }
            let limited = try call("POST", "/games/heartbeat")
            try check(limited["reason"] as? String == "GAME_SESSION_LIMIT", "one-minute session limit")
            try expect("GAME_SESSION_LIMIT") {
                _ = try call("POST", "/sessions", ["lessonId": lesson, "gameId": gameId])
            }
            time = time.addingTimeInterval(600)
            let afterBreak = try call("POST", "/games/heartbeat")
            try check(afterBreak["sessionSeconds"] as? Double == 0, "rest restores session budget")
            _ = try call("PUT", "/household/game-limits", ["gameSessionMinutes": 1, "gameDailyMinutes": 1])
            let lastLease = try call("POST", "/games/heartbeat")
            try check(lastLease["leaseSeconds"] as? Double == 3, "lease ends at the daily budget")
            time = time.addingTimeInterval(3)
            let dailyLimit = try call("POST", "/games/heartbeat")
            try check(dailyLimit["reason"] as? String == "GAME_DAILY_LIMIT", "daily limit persists through a break")
            try expect("GAME_DAILY_LIMIT") {
                _ = try call("POST", "/sessions", ["lessonId": lesson, "gameId": gameId])
            }
            time = time.addingTimeInterval(86400)
            let nextDay = try call("POST", "/games/heartbeat")
            try check(nextDay["dailySeconds"] as? Double == 0 && nextDay["leaseSeconds"] as? Double == 12,
                      "the next Shanghai day restores the daily budget")
        }
        FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: samples))
    }

    static func skyStart(content: Data, url: URL, clock: Date) throws {
        var time = clock
        var service = try Classroom(content: content, database: url, now: { time })
        @discardableResult
        func set(_ body: Classroom.JSON) throws -> Classroom.JSON {
            try json(service.request(method: "PUT", path: "/household/sky-start", body: body))
        }
        func snapshot(_ response: Classroom.JSON) throws -> NSDictionary {
            let data = Data(try text(response["save"]).utf8)
            return try json(JSONSerialization.jsonObject(with: data)) as NSDictionary
        }
        let invalid: [Classroom.JSON] = [
            ["revision": 0], ["level": 0], ["revision": false, "level": 1],
            ["revision": 0.5, "level": 1], ["revision": 0, "level": 0, "save": "{}"],
            ["revision": 0, "level": 0, "medals": [3]],
        ]
        for body in invalid {
            try expect("SKY_SAVE_INVALID") { try set(body) }
        }
        for level: Any in [-1, 42, 1.5, true, "1"] as [Any] {
            try expect("SKY_SAVE_INVALID") { try set(["revision": 0, "level": level]) }
        }
        let first = try set(["revision": 0, "level": 41])
        let initial: Classroom.JSON = ["version": 1, "medals": [], "history": Classroom.JSON(),
                                       "flights": 0, "nextLevel": 41, "unlocked": 41]
        try check(first["revision"] as? Int == 1 && snapshot(first).isEqual(to: initial), "choose final leg on empty profile")
        try expect("REVISION_CONFLICT") { try set(["revision": 0, "level": 0]) }
        time.addTimeInterval(10)
        let budget = try json(json(service.request(method: "GET", path: "/games", body: [:]))["clock"])
        for key in ["sessionSeconds", "dailySeconds", "leaseSeconds"] {
            try check(budget[key] as? Double == 0, "choosing a leg neither grants nor uses time")
        }
        let save = #"{"version":1,"medals":[2],"history":{"ǚ":[false,true]},"flights":2,"active":{"index":3},"unlocked":9}"#
        let body: Classroom.JSON = ["revision": 1, "save": save]
        try expect("GAME_PAUSED") { _ = try service.request(method: "PUT", path: "/sky", body: body) }
        _ = try service.request(method: "POST", path: "/games/heartbeat", body: [:])
        _ = try service.request(method: "PUT", path: "/sky", body: body)
        try service.pauseGameOnInterruption()
        let changed = try set(["revision": 2, "level": 0])
        var expected = try json(JSONSerialization.jsonObject(with: Data(save.utf8)))
        expected["nextLevel"] = 0
        try check(snapshot(changed).isEqual(to: expected), "rewind preserves unlocks, progress and history")
        service = try Classroom(content: content, database: url, now: { time })
        let reopened = try json(service.request(method: "GET", path: "/sky", body: [:]))
        try check(reopened["revision"] as? Int == 3 && (reopened as NSDictionary).isEqual(to: changed), "persistent start")
    }

    static func sky(content: Data, url: URL, clock: Date) throws {
        var time = clock
        var service = try Classroom(content: content, database: url, now: { time })
        @discardableResult
        func call(_ method: String, _ path: String = "/sky", _ body: Classroom.JSON = [:]) throws -> Classroom.JSON {
            try json(service.request(method: method, path: path, body: body))
        }
        func restore(_ data: Data) throws {
            try service.restoreBackup(data, expectedRevision: service.previewBackup(data).revision)
        }
        let empty = try call("GET")
        try check(empty["revision"] as? Int == 0 && empty["save"] as? String == "", "new flight profile")
        let legacy = try service.exportBackup()
        let first: Classroom.JSON = ["revision": 0, "save": #"{"target":"ǚ"}"#]
        try expect("GAME_PAUSED") { try call("PUT", "/sky", first) }
        try call("POST", "/games/heartbeat")
        let full = #"{"a":""# + String(repeating: "a", count: Classroom.skySaveLimit - 8) + #""}"#
        for invalid in ["", "[]", "null", "{", full + " "] {
            try expect("SKY_SAVE_INVALID") { try call("PUT", "/sky", ["revision": 0, "save": invalid]) }
        }
        try expect("SKY_SAVE_INVALID") { try call("PUT", "/sky", ["revision": false, "save": "{}"]) }
        time.addTimeInterval(4)
        let saved = try call("PUT", "/sky", first)
        try check(saved["revision"] as? Int == 1 && saved["save"] as? String == first["save"] as? String, "flight save")
        try expect("REVISION_CONFLICT") { try call("PUT", "/sky", first) }
        let backup = try service.exportBackup()
        let second: Classroom.JSON = ["revision": 1, "save": full]
        time.addTimeInterval(8)
        try expect("GAME_PAUSED") { try call("PUT", "/sky", second) }
        try call("POST", "/games/heartbeat")
        try call("PUT", "/sky", second)
        try service.pauseGameOnInterruption()
        service = try Classroom(content: content, database: url, now: { time })
        try check(call("GET")["save"] as? String == full, "max-sized save survives interruption and reopen")
        try expect("SKY_SAVE_INVALID") { try call("PUT", "/household/sky-start", ["revision": 2, "level": 1]) }
        try restore(legacy)
        try check(call("GET")["save"] as? String == full, "legacy backup preserves flights")
        try restore(backup)
        let restored = try call("GET")
        try check(restored["revision"] as? Int == 3 && restored["save"] as? String == first["save"] as? String,
                  "backup restores content with fresh revision")
        let next: Classroom.JSON = ["revision": 3, "save": "{}"]
        try expect("GAME_PAUSED") { try call("PUT", "/sky", next) }
        try call("POST", "/games/heartbeat")
        var db: OpaquePointer?
        defer { sqlite3_close(db) }
        let sql = "CREATE TRIGGER fail BEFORE UPDATE ON classroom BEGIN SELECT RAISE(ABORT, 'failed'); END;"
        try check(sqlite3_open(url.path, &db) == SQLITE_OK && sqlite3_exec(db, sql, nil, nil, nil) == SQLITE_OK,
                  "install write failure trigger")
        try expect("IOS_STORAGE_UNAVAILABLE") { try call("PUT", "/sky", next) }
        try check(call("GET")["revision"] as? Int == 3, "failed write keeps revision")
        service = try Classroom(content: content, database: url, now: { time })
        try check(call("GET")["save"] as? String == first["save"] as? String, "failed write keeps previous save")
    }

    static func check(_ passed: @autoclosure () throws -> Bool, _ message: String) throws {
        if try !passed() { throw ClassroomError("game test: \(message)") }
    }

    static func expect(_ code: String, _ run: () throws -> Void) throws {
        do {
            try run()
            throw ClassroomError("game test: expected \(code)")
        } catch let error as ClassroomError where error.code == code {}
    }

    static func text(_ value: Any?) throws -> String {
        guard let value = value as? String else { throw ClassroomError("game test: missing string") }
        return value
    }

    static func json(_ value: Any?) throws -> Classroom.JSON {
        guard let value = value as? Classroom.JSON else { throw ClassroomError("game test: missing object") }
        return value
    }

    static func rows(_ value: Any?) throws -> [Classroom.JSON] {
        guard let value = value as? [Classroom.JSON] else { throw ClassroomError("game test: missing array") }
        return value
    }
}
