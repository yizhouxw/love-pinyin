import json
import wave
from array import array
from pathlib import Path


def test_each_poetry_line_has_synchronized_audio_and_a_spoken_explanation():
    root = Path(__file__).resolve().parents[2]
    poems = json.loads((root / "content/poetry.json").read_text())
    for poem in poems:
        base = root / "public/poetry" / str(poem["id"])
        with wave.open(str(base.with_suffix(".wav"))) as full:
            rate = full.getframerate()
            duration = full.getnframes() / rate
            lines = poem["lines"]
            ends = [line["start"] for line in lines[1:]] + [duration]
            for index, (line, end) in enumerate(zip(lines, ends, strict=True), 1):
                assert line["explanation"].strip()
                assert 0 <= line["start"] < end <= duration
                with wave.open(f"{base}-{index}.wav") as clip:
                    assert clip.getframerate() == rate
                    assert abs(clip.getnframes() / rate - (end - line["start"])) < 0.002
                    full.setpos(round(line["start"] * rate))
                    pcm = clip.readframes(clip.getnframes())
                    assert full.readframes(clip.getnframes()) == pcm
                    assert len(line["pinyin"]) / (end - line["start"]) < 3.1
                    guard = rate // 10 * 2
                    assert max(map(abs, array("h", pcm[:guard] + pcm[-guard:]))) < 800
                with wave.open(f"{base}-{index}-meaning.wav") as meaning:
                    assert meaning.getnframes() > meaning.getframerate() / 2
                    assert any(meaning.readframes(meaning.getnframes()))
