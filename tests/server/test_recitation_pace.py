import json
import re
import wave
from array import array

from scripts.build_recitation_pace import CONTENT, ROOT, measure, passages, speed


def test_every_passage_uses_its_recording_and_only_inserts_at_quiet_boundaries():
    policy = json.loads((CONTENT / "recitation-pace.json").read_text())
    plans = policy["passages"]
    assert plans.keys() == {key for key, _, _ in passages()}
    for key, text, path in passages():
        plan = plans[key]
        count = len(re.findall("[一-鿿]", text))
        duration = measure(path)
        assert plan["rate"] == speed(duration, count, 3)
        assert 0.62 <= plan["rate"] <= 1
        pauses = plan["pauses"]
        assert sorted(set(pauses)) == pauses
        with wave.open(str(path)) as wav:
            for pause in pauses:
                frame = round(pause * wav.getframerate())
                wav.setpos(frame - 120)
                samples = array("h", wav.readframes(240))
                assert len(samples) == 240 and max(map(abs, samples)) < 500, key
        seconds = (duration + len(pauses) * policy["extraPause"]) / plan["rate"]
        assert count / seconds < 3.4, key
        if key.startswith("word-text-word-38-"):
            assert len(pauses) == 1
            assert 3.4 < seconds < 4


def test_poem_pacing_tracks_each_line_including_short_fast_verses():
    rates = json.loads((CONTENT / "recitation-pace.json").read_text())["verses"]
    expected = {}
    for poem in json.loads((CONTENT / "poetry.json").read_text()):
        for i, line in enumerate(poem["lines"], 1):
            key = f"{poem['id']}-{i}"
            duration = measure(ROOT / "public/poetry" / f"{key}.wav")
            expected[key] = speed(duration, len(line["pinyin"]), 2.6)
            assert 0.62 <= rates[key] <= 1
            assert len(line["pinyin"]) * rates[key] / duration < 3.1
    assert rates == expected
