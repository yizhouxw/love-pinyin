"""DAILY-12: a changed source is reviewed, never mistaken for missing duplicate rows."""

import copy
import hashlib
import json
import math

import pytest
from fastapi import HTTPException

from scripts.build_first_tones import clean_vowel, level_tone, pitch_period, tracked_tone
from scripts.daily_reading_rules import unique_items
from scripts.validate_daily_reading import validate_normalization
from server import daily_pronunciation, daily_reading, source_audio
from server.content import load_curriculum


def catalogues():
    root = daily_reading.CONTENT.parent
    return (
        copy.deepcopy(daily_reading.load()),
        json.loads((root / "daily-reading-source.json").read_text()),
        daily_pronunciation.policy(),
        load_curriculum()["inventory"],
    )


def test_all_source_occurrences_accounted_for_within_each_section():
    data, ledger, policy, inventory = catalogues()
    validate_normalization(data, ledger, policy, inventory)
    assert sum(len(s["items"]) for s in ledger["sections"]) == 840
    duplicates = [len(s["items"]) - len(unique_items(s["items"])) for s in ledger["sections"]]
    assert sum(duplicates) == 55
    assert sum(n > 0 for n in duplicates) == 11
    # Identical pinyin across sections is retained. Tone and word-internal repetition matter.
    for section_id in ["day-08-section-1", "day-08-section-3"]:
        section = next(s for d in data["days"] for s in d["sections"] if s["id"] == section_id)
        assert any(i["display"] == "zhi" for i in section["items"])
    assert (
        len(
            unique_items(
                [
                    {"syllables": ["ā"]},
                    {"syllables": ["á"]},
                    {"syllables": ["ā"]},
                    {"syllables": ["mā", "ma"]},
                ]
            )
        )
        == 3
    )
    assert len(unique_items([{"syllables": ["ǖ"]}, {"syllables": ["u\u0308\u0304"]}])) == 1


def test_new_source_repetitions_do_not_change_expected_unique_items():
    data, ledger, policy, inventory = catalogues()
    ledger["sections"][0]["items"].append({**ledger["sections"][0]["items"][0], "id": "new-repeat"})
    validate_normalization(data, ledger, policy, inventory)
    ledger["sections"][0]["items"].append(
        {"id": "new-pinyin", "original": "ēi", "display": "ēi", "syllables": ["ēi"]}
    )
    with pytest.raises(ValueError, match="deduplication"):
        validate_normalization(data, ledger, policy, inventory)
    ledger["sourceSha256"] = "0" * 64
    with pytest.raises(ValueError, match="source ledger digest"):
        validate_normalization(data, ledger, policy, inventory)


@pytest.mark.parametrize("damage", ["duplicate", "wrong-tone", "neutral", "marked"])
def test_duplicate_wrong_tone_and_lost_light_tone_are_rejected(damage):
    data, ledger, policy, inventory = catalogues()
    if damage == "duplicate":
        data["days"][0]["sections"][0]["items"].append(data["days"][0]["sections"][0]["items"][0])
    elif damage == "wrong-tone":
        data["days"][3]["sections"][1]["items"][11]["audioIds"] = ["daily-nu2"]
    elif damage == "marked":
        data["days"][0]["sections"][0]["items"][1]["audioIds"] = ["daily-a1"]
    else:
        policy["neutralSyllableIndices"]["day-03-s3-i1"] = []
    with pytest.raises(ValueError):
        validate_normalization(data, ledger, policy, inventory)


def test_light_tone_words_sentences_and_marked_tones_keep_original_audio():
    data, _, _, _ = catalogues()
    words = [
        i
        for d in data["days"]
        for s in d["sections"]
        if s["kind"] in {"words", "sentences"}
        for i in s["items"]
    ]
    # Fixed reviewed baseline covers all remaining words/sentences and their full audio metadata.
    digest = hashlib.sha256(
        json.dumps(words, ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    assert digest == "40631ec89069258633920d011390efff73c9104ef894b8ae3ae490b8eaed2609"


def test_local_first_tone_registration_rejects_stale_recipes_and_disabled_source(
    tmp_path, monkeypatch
):
    recipe = next(iter(daily_pronunciation.policy()["derivedFirstTones"].items()))
    asset_id, definition = recipe
    monkeypatch.setattr(source_audio, "SOURCE_DIR", tmp_path)
    monkeypatch.setattr(source_audio, "installed", lambda: True)
    entry = {"sha256": "a" * 64, "recipeSha256": daily_pronunciation.signature(definition)}
    manifest = tmp_path / "daily-first-tones.json"
    manifest.write_text(json.dumps({asset_id: entry}))
    assert daily_pronunciation.registered(asset_id) == (
        tmp_path / "clips" / f"{'a' * 64}.wav",
        "a" * 64,
    )
    entry["recipeSha256"] = "stale"
    manifest.write_text(json.dumps({asset_id: entry}))
    with pytest.raises(HTTPException):
        daily_pronunciation.registered(asset_id)
    monkeypatch.setattr(source_audio, "installed", lambda: False)
    with pytest.raises(HTTPException):
        daily_pronunciation.registered(asset_id)


def test_derived_audio_range_digest_and_source_disable(paired_client, monkeypatch):
    asset_id, recipe = next(iter(daily_pronunciation.policy()["derivedFirstTones"].items()))
    root = source_audio.SOURCE_DIR
    (root / "clips").mkdir(parents=True)
    # Transport fixture only; not a demonstration or pronunciation proof.
    payload = b"RIFF-synthetic-transport-fixture"
    digest = hashlib.sha256(payload).hexdigest()
    path = root / "clips" / f"{digest}.wav"
    path.write_bytes(payload)
    (root / "daily-first-tones.json").write_text(
        json.dumps(
            {asset_id: {"sha256": digest, "recipeSha256": daily_pronunciation.signature(recipe)}}
        )
    )
    monkeypatch.setattr(source_audio, "installed", lambda: True)
    url = f"/api/v1/daily-audio/{asset_id}"
    # Even if an old installation still has a WAV, the course no longer serves it.
    assert paired_client.get(url).status_code == 200
    assert paired_client.get(url).headers["content-type"] == "audio/wav"
    assert paired_client.get(url).content != payload
    archived = copy.deepcopy(daily_reading.load())
    archived["derivedAssets"] = [asset_id]
    monkeypatch.setattr(daily_reading, "load", lambda: archived)
    response = paired_client.get(url, headers={"Range": "bytes=2-7"})
    assert response.status_code == 206
    assert response.headers["content-type"] == "audio/wav"
    assert response.content == payload[2:8]
    path.write_bytes(b"corrupt")
    assert paired_client.get(url).status_code == 404
    path.write_bytes(payload)
    monkeypatch.setattr(source_audio, "installed", lambda: False)
    assert paired_client.get(url).status_code == 404


def test_psola_levels_periods_without_changing_duration_or_unvoiced_edges():
    # Synthetic signal checks the DSP only, not pronunciation or children's assessment.
    rate = 16000
    voice = [
        0.2 * math.sin(2 * math.pi * (170 * n / rate + 60 * (n / rate) ** 2))
        for n in range(rate // 2)
    ]
    samples = [0.0] * 1600 + voice + [0.0] * 1600
    leveled, stats = level_tone(samples, rate, 300)
    assert len(leveled) == len(samples)
    assert leveled[:1500] == samples[:1500]
    assert leveled[-1500:] == samples[-1500:]
    assert stats["voicedSeconds"] > 0.3
    for center in [3000, 4500, 6000, 7500]:
        period = pitch_period(leveled[center - 320 : center + 320], rate)
        assert period is not None
        assert rate / period == pytest.approx(300, abs=12)
    with pytest.raises(ValueError, match="periodic speech"):
        level_tone([0.0] * 4000, rate, 300)


@pytest.mark.parametrize("name", ["ze", "ce", "se"])
def test_whole_syllable_preserves_attack_and_ignores_decoder_padding(name):
    recipe = daily_pronunciation.policy()["derivedFirstTones"][f"daily-{name}1"]
    assert recipe["method"] == "tracked-psola-v2"
    assert "finalId" not in recipe
    prefix = [0.01, -0.01] * 1600
    phase = 0.0
    voice = []
    for hz in recipe["sourceHzEvery20Ms"]:
        for _ in range(320):
            phase += 2 * math.pi * hz / recipe["sampleRate"]
            voice.append(0.2 * math.sin(phase))
    original = prefix + voice
    result = tracked_tone(original, recipe)
    assert tracked_tone([0.0] * 192 + original, recipe)[192:] == result
    assert result[:3100] == [x * recipe["gain"] for x in prefix[:3100]]
    for i in range(3200, 7600, 160):
        assert max(abs(x) for x in result[i : i + 160]) > 0.08
    with pytest.raises(ValueError, match="Missing vowel"):
        tracked_tone([0.0] * 8000, recipe)


def test_first_tone_noise_reduction_preserves_harmonics_and_attack():
    rate = 16000
    period = rate / 305
    clean = [
        0.2 * math.sin(2 * math.pi * n / period) + 0.1 * math.sin(6 * math.pi * n / period)
        for n in range(5400)
    ]
    noisy = [
        value + 0.02 + 0.03 * math.cos(2 * math.pi * 1370 * n / rate)
        for n, value in enumerate(clean)
    ]
    result = clean_vowel(noisy, period)
    assert result[:300] == noisy[:300]
    # Compare to the original clean signal, so muting the vowel cannot pass.
    region = range(800, 4600)
    assert sum((result[i] - clean[i]) ** 2 for i in region) < 0.01 * sum(
        (noisy[i] - clean[i]) ** 2 for i in region
    )


def test_supplemental_first_tones_are_distinct_from_marked_originals():
    data, ledger, policy, inventory = catalogues()
    validate_normalization(data, ledger, policy, inventory)
    assert data["derivedAssets"] == []
    reading, groups = data["days"][6]["sections"][2:4]
    assert reading["items"][21]["audioIds"] == ["daily-se1"]
    assert groups["items"][12]["audioIds"] == ["daily-se4"]
    recordings = [a for a in data["assets"] if a.get("standardKey")]
    assert len(recordings) == 612
    recordings[0].pop("standardKey")
    with pytest.raises(ValueError, match="Missing original"):
        validate_normalization(data, ledger, policy, inventory)


def test_word_neutrals_are_available_as_independent_recordings():
    from scripts.prepare_ios_standard import spelling_targets
    from server.materials import STANDARD_AUDIO, standard_manifest

    bank = standard_manifest()
    targets = spelling_targets(set(bank["clips"]))
    assert {"ze1", "ce1", "se1", "se4", "zi5", "ma5"} <= targets
    assert not {"ze5", "ce5", "se5"} & targets
    neutral = {key for key in targets if key.endswith("5")}
    assert {"ba5", "bei5"} <= neutral
    for key, clip in bank["spelling"].items():
        if key.endswith("5"):
            assert clip["source"] == "neutral"
    for key in neutral:
        clip = bank["spelling"][key]
        assert clip["sha256"] != bank["spelling"].get(key[:-1] + "1", {}).get("sha256")
        assert (
            hashlib.sha256((STANDARD_AUDIO / clip["file"]).read_bytes()).hexdigest()
            == clip["sha256"]
        )
        if clip["source"] == "neutral":
            assert clip["sourceFile"].startswith("Qwen3-TTS/Serena/")
            assert clip["file"].endswith(".wav")
    for day in daily_reading.load()["days"]:
        for section in day["sections"]:
            if section["kind"] == "words":
                for item in section["items"]:
                    assert all(f"{s}5" in neutral for s in item["missingSyllables"])


def test_initials_serve_complete_call_readings_in_both_packs(
    paired_client, registered_audio_catalog
):
    from server.materials import standard_manifest, standard_recording

    policy = json.loads((daily_reading.CONTENT.parent / "ios-standard-audio.json").read_text())
    bank = standard_manifest()
    assert set(policy["initialReadings"]) == set(load_curriculum()["inventory"]["initials"])
    for initial, reading in policy["initialReadings"].items():
        key = f"audio-initial-{initial}"
        clip = bank["clips"][key]
        replacement = policy["hskReadings"].get(reading)
        if replacement:
            assert clip["sourceFile"] == f"64k/hsk/cmn-{replacement['character']}.mp3"
            assert clip["sourceSha256"] == replacement["sha256"]
        else:
            assert clip["sourceFile"] == f"64k/syllabs/cmn-{reading}.mp3"
        assert clip["sha256"] == clip["sourceSha256"]
        path, digest = standard_recording(key, public=True)
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest == clip["sha256"]
        for route in (
            f"audio/original-{key}",
            f"daily-audio/{key}",
            f"daily-audio/daily-{initial}",
        ):
            response = paired_client.get(f"/api/v1/{route}")
            assert response.status_code == 200, route
            assert response.headers["content-type"] == "audio/mpeg"
            assert response.content == registered_audio_catalog.read_bytes()
    assert bank["clips"]["audio-initial-b"]["sourceFile"].endswith("/cmn-bo1.mp3")
    assert bank["clips"]["audio-final-o"]["sourceFile"].endswith("/cmn-o1.mp3")


def test_household_spelling_exceptions_and_damage(paired_client, registered_audio_catalog):
    from server.materials import standard_recording

    for key in ("ze1", "nv1", "ba5", "me5"):
        assert standard_recording(key) == standard_recording(key, public=True)
    assert standard_recording("audio-final-o")[0] == registered_audio_catalog
    for tone in "1234":
        for key in (f"audio-tone-o{tone}", f"final-o{tone}", f"o{tone}"):
            assert standard_recording(key)[0] == registered_audio_catalog
        response = paired_client.get(f"/api/v1/daily-audio/daily-o{tone}")
        assert response.content == registered_audio_catalog.read_bytes()
    assert standard_recording("audio-initial-b")[0] == registered_audio_catalog
    assert standard_recording("audio-syllable-ge1")[0] == registered_audio_catalog
    assert standard_recording("ge1")[0] == registered_audio_catalog
    # A corrupt local recording must not silently change voices or tones.
    key = "ai2"
    data = b"synthetic-registered-transport"
    digest = hashlib.sha256(data).hexdigest()
    source_audio.catalog()["spelling"][key] = digest
    path = source_audio.clip_path(digest)
    path.write_bytes(data)
    urls = ("/api/v1/daily-audio/spelling-final-ai2", "/api/v1/daily-audio/daily-ai2")
    for url in urls:
        assert paired_client.get(url).content == data
    path.write_bytes(b"damaged")
    for url in urls:
        assert paired_client.get(url).status_code == 404
    for url in ("audio/original-ai2", "daily-audio/spelling-audio-initial-b"):
        assert paired_client.get(f"/api/v1/{url}").status_code == 404
