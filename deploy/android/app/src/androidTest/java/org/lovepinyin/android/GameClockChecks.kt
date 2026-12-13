package org.lovepinyin.android

import org.json.JSONObject

/** Exercise the same start, pause, settings and resume requests as the play WebView. */
internal object GameClockChecks {
    fun run(service: Classroom, lessonId: String, advance: (Int) -> Unit) {
        fun call(method: String, path: String, body: JSONObject = JSONObject()) =
            service.request(method, path, body) as JSONObject

        var spent = 0.0
        for (gameId in listOf("sound", "tone", "shape", "blend")) {
            val game = call("POST", "/sessions", obj("lessonId" to lessonId, "gameId" to gameId))
            val tasks = game.getJSONArray("tasks")
            check(game.getJSONObject("gameRun").getJSONArray("bindings").length() == tasks.length())
            val round = "/sessions/${game.getString("id")}"
            val item = "/instances/${tasks.getJSONObject(0).getString("instanceId")}"

            fun checkPaused() {
                val clock = call("GET", "/games").getJSONObject("clock")
                check(clock.getDouble("leaseSeconds") == 0.0)
                check(clock.getDouble("dailySeconds") == spent)
                check(clock.getDouble("sessionSeconds") == spent)
                val error = runCatching { call("POST", "$item/skip") }.exceptionOrNull()
                check(error is IllegalArgumentException && error.message == "GAME_PAUSED")
            }

            advance(5)
            checkPaused()
            check(call("POST", "/games/heartbeat").getDouble("leaseSeconds") > 0)
            check(call("POST", "$item/hint").getBoolean("hintUsed"))
            advance(4)
            service.pause()
            spent += 4
            checkPaused()

            val settings = call("PATCH", "$round/game-settings", obj("difficulty" to "steady", "speed" to "fast"))
            check(settings.getString("level") == "steady")
            advance(3)
            checkPaused()
            check(call("POST", "/games/heartbeat").getDouble("leaseSeconds") > 0)
            advance(2)
            call("POST", "/games/pause")
            spent += 2
            checkPaused()
            call("POST", "$round/finish")
        }
    }
}
