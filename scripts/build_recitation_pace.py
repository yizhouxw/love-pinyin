"""Measure local recitations. Only the maintenance command loads the locked aligner."""

import hashlib
import json
import os
import re
import wave
from array import array
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTENT = ROOT / "content"
AUDIO = ROOT / "resources/audio"


def passages():
    files = {
        a["id"]: AUDIO / a["file"]
        for a in json.loads((AUDIO / "manifest.json").read_text())["assets"]
    }
    for lesson in json.loads((CONTENT / "word-practice/lessons.json").read_text())["lessons"]:
        for passage in lesson["passages"]:
            for row in passage["paragraphs"]:
                key = row["audioId"]
                yield key, row["text"], files[key]
    for item in json.loads((CONTENT / "ios-original-practice.json").read_text())[
        "wordPassages"
    ].values():
        text = item["text"]
        key = "original-" + hashlib.sha256(text.encode()).hexdigest()[:24]
        yield key, text, AUDIO / "ios-practice" / f"{key}.wav"


def measure(path):
    with wave.open(str(path)) as pcm:
        return pcm.getnframes() / pcm.getframerate()


def speed(duration, count, target):
    return round(max(0.62, min(1, target * duration / count)), 2)


def short_pauses(path, text, words):
    # The aligner's 80 ms bins are too coarse to cut directly. Search for a
    # quiet 50 ms span near punctuation, and leave long breaths intact.
    with wave.open(str(path)) as pcm:
        assert pcm.getsampwidth() == 2 and pcm.getnchannels() == 1
        samples = array("h", pcm.readframes(pcm.getnframes()))
        step = pcm.getframerate() // 100
    quiet = [max(map(abs, samples[i : i + step])) < 500 for i in range(0, len(samples), step)]
    spans = list(re.finditer("1{5,}", "".join("1" if v else "0" for v in quiet)))
    letters = list(re.finditer("[一-鿿]", text))
    if "".join(m.group() for m in letters) != "".join(w.text for w in words):
        raise ValueError(path)
    pauses = []
    for i, letter in enumerate(letters[:-1]):
        if not re.search("[，。；！？：、]", text[letter.end() : letters[i + 1].start()]):
            continue
        center = (words[i].end_time + words[i + 1].start_time) * 50
        candidates = [s for s in spans if s.start() - 6 <= center <= s.end() + 6]
        if not candidates:
            continue
        span = min(candidates, key=lambda s: abs((s.start() + s.end()) / 2 - center))
        if span.start() == 0 or span.end() == len(quiet) or len(span.group()) >= 30:
            continue
        mid = (span.start() + span.end()) // 2
        # Pick a near-zero crossing inside the silence.
        sample = min(
            range((mid - 1) * step, (mid + 1) * step),
            key=lambda j: abs(samples[j]) + abs(samples[j - 1]),
        )
        pauses.append(round(sample / (100 * step), 6))
    return sorted(set(pauses))


def build():
    os.environ["HF_HUB_OFFLINE"] = "1"
    from mlx_audio.stt.utils import load_model

    from scripts.fetch_tts_model import verify_files

    config = json.loads((CONTENT / "reading-alignment-build.json").read_text())
    path = ROOT / "models/qwen3-aligner" / config["directory"]
    verify_files(path, config)
    model = load_model(path, strict=True)
    result = {}
    for key, text, audio in passages():
        words = model.generate(audio=str(audio), text=text, language="Chinese").items
        pauses = short_pauses(audio, text, words)
        result[key] = {"rate": speed(measure(audio), len(words), 3), "pauses": pauses}
    poems = {}
    for poem in json.loads((CONTENT / "poetry.json").read_text()):
        for i, line in enumerate(poem["lines"], 1):
            key = f"{poem['id']}-{i}"
            poems[key] = speed(
                measure(ROOT / "public/poetry" / f"{key}.wav"), len(line["pinyin"]), 2.6
            )
    data = {"paragraphGap": 0.65, "extraPause": 0.16, "passages": result, "verses": poems}
    (CONTENT / "recitation-pace.json").write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    build()
