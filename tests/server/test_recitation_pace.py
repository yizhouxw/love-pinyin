import hashlib
import json
import re
import wave
from pathlib import Path

import numpy as np

from scripts.voice_mastering import RATE, levels, register
from server import learning_audio

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content"
AUDIO = ROOT / "resources/audio"


def samples(path):
    with wave.open(str(path)) as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (RATE, 1, 2)
        return np.frombuffer(wav.readframes(wav.getnframes()), "<i2") / 32768


def check_voice(path, text, limit):
    x = samples(path)
    first, last, rms = levels(x)
    assert first >= 0.05 * RATE and len(x) - last >= 0.1 * RATE, path
    assert 0.042 < rms < 0.08 and np.max(abs(x)) <= 0.92, path
    assert len(re.findall("[一-鿿]", text)) * RATE / len(x) <= limit, path


def test_words_and_sentences_have_complete_edges_and_consistent_levels():
    voices = learning_audio.read_manifest()
    for key, text in learning_audio.narration_scripts().items():
        if key.startswith(
            (
                "word-say-",
                "word-title-",
                "word-text-",
                "daily-example-",
                "daily-word-",
                "daily-sentence-",
                "ui-shop-sentence-",
            )
        ):
            item = voices[key]
            assert item["file"] == f"narration/{item['sha256']}.wav"
            check_voice(AUDIO / item["file"], text, 3.5)
    for item in json.loads((CONTENT / "ios-original-practice.json").read_text())[
        "wordPassages"
    ].values():
        text = item["text"]
        key = "original-" + hashlib.sha256(text.encode()).hexdigest()[:24]
        check_voice(AUDIO / "ios-practice" / f"{key}.wav", text, 3.4)


def test_textbook_and_poetry_use_the_same_complete_take():
    poems = {
        p["title"]: p
        for p in json.loads((CONTENT / "poetry.json").read_text())
        if p["category"] == "课内"
    }
    voices = learning_audio.read_manifest()
    for lesson in json.loads((CONTENT / "word-practice/lessons.json").read_text())["lessons"]:
        for passage in lesson["passages"]:
            poem = poems.pop(passage["title"], None)
            if not poem:
                continue
            full = samples(ROOT / f"public/poetry/{poem['id']}.wav")
            paragraphs = [
                samples(AUDIO / voices[p["audioId"]]["file"]) for p in passage["paragraphs"]
            ]
            start = round(poem["lines"][0]["start"] * RATE)
            np.testing.assert_array_equal(full[start:], np.concatenate(paragraphs))
            if poem["title"] == "风":
                first, second = paragraphs
                assert abs(register(first) - register(second)) < 15
                assert abs(len(first) - len(second)) < RATE * 0.18
                # Audible final vowel well into the last half second, then release.
                final = samples(ROOT / f"public/poetry/{poem['id']}-4.wav")
                assert levels(final)[1] >= RATE * 1.65
                assert np.std(final[int(RATE * 1.5) : int(RATE * 1.65)]) > 0.015
    assert not poems


def test_every_paragraph_keeps_its_first_and_last_sounds_at_a_stable_pace():
    voices = learning_audio.read_manifest()
    for lesson in json.loads((CONTENT / "word-practice/lessons.json").read_text())["lessons"]:
        for passage in lesson["passages"]:
            for paragraph in passage["paragraphs"]:
                key = paragraph["audioId"]
                audio = samples(AUDIO / voices[key]["file"])
                first, last, _ = levels(audio)
                assert first >= RATE * 0.12 and len(audio) - last >= RATE * 0.29, key
                count = len(re.findall("[一-鿿]", paragraph["text"]))
                assert count * RATE / (last - first) <= 3.5, key
                if paragraph["text"] == "四是四，十是十。":
                    assert (last - first) / RATE >= 2.5


def test_sky_guidance_keeps_one_voice_and_a_steady_pace():
    voices = learning_audio.read_manifest()
    profile = json.loads((CONTENT / "voice-build.json").read_text())
    positions = []
    for key, text in learning_audio.narration_scripts().items():
        # ui-sky-word-* contains the words to be taught, with their own pronunciation and pace.
        if not key.startswith("ui-sky_"):
            continue
        item = voices[key]
        assert (
            item["speaker"] == profile["speaker"] and item["modelRevision"] == profile["revision"]
        )
        assert item["file"] == f"narration/{item['sha256']}.wav"
        x = samples(AUDIO / item["file"])
        first, last, rms = levels(x)
        assert (
            0.05 * RATE <= first <= 0.15 * RATE and 0.09 * RATE <= len(x) - last <= 0.20 * RATE
        ), key
        assert 0.045 <= rms <= 0.075 and np.max(abs(x)) <= 0.93, key
        # Include internal pauses. Several old prompts had seconds of silence between clauses.
        syllables = len(re.findall("[一-鿿]", text))
        assert 3.8 <= syllables * RATE / (last - first) <= 4.9, key
        if key.startswith("ui-sky_gap_"):
            positions.append(len(x) / RATE)
    assert len(positions) >= 5
    assert max(positions) - min(positions) <= 0.2
