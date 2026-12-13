"""Project the same UI data contract from original and household content."""

import json
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException

from server import daily_pronunciation, daily_reading, learning_audio, source_audio, word_practice
from server.content import load_curriculum

ROOT = Path(__file__).resolve().parents[1]
ORIGINAL = ROOT / "content/ios-original-practice.json"
GENERATED = ROOT / "resources/audio/ios-practice"
WORD_SOURCE = word_practice.CONTENT


def original_packs(standard_ids: set[str]) -> tuple[dict, dict, dict[str, str]]:
    data = json.loads(ORIGINAL.read_text())
    curriculum = load_curriculum()
    voice = {}

    def speak(text: str) -> str:
        asset_id = "original-" + learning_audio.text_digest(text)[:24]
        voice[asset_id] = text
        return asset_id

    # The teaching target and its availability come from the actual installed audio bank.
    by_text = {}
    for item in curriculum["audioRequirements"]:
        if item["id"] in standard_ids:
            by_text.setdefault(item["transcript"], item["id"])
    days = []
    daily_aliases = {}
    word_building = data["dailyWordBuilding"]
    word_examples = daily_reading.word_examples()
    for lesson, groups in zip(curriculum["lessons"], data["daily"], strict=True):
        number = lesson["order"]
        day_id = f"day-{number:02}"
        sections = []
        sections_to_build = [
            (title, data["dailyInstruction"], group, False)
            for title, group in zip(("听音跟读", "对比与拼读", "两音连读"), groups, strict=True)
        ]
        if day_id in word_building["targets"]:
            sections_to_build.append(
                (
                    word_building["title"],
                    word_building["instruction"],
                    word_building["targets"][day_id],
                    True,
                )
            )
        for index, (title, instruction, group, group_words) in enumerate(sections_to_build, 1):
            section_id = f"original-{day_id}-{index}"
            items = []
            for position, text in enumerate(group, 1):
                syllables = text.split()
                audio_ids = []
                for syllable in syllables:
                    audio_id = by_text.get(syllable)
                    if audio_id is None:
                        raise ValueError(f"No standard audio for original practice: {syllable}")
                    daily_aliases[audio_id] = audio_id
                    audio_ids.append(audio_id)
                items.append(
                    {
                        "id": f"{section_id}-{position}",
                        "display": text,
                        "original": text,
                        "syllables": syllables,
                        "audioIds": audio_ids,
                        "audioNotes": [],
                        "missingSyllables": [],
                        "narrationId": None,
                        "spokenText": None,
                        "available": True,
                    }
                )
                if group_words:
                    example = word_examples[text]
                    items[-1]["wordExample"] = {**example, "id": speak(example["spokenText"])}
            sections.append(
                {
                    "id": section_id,
                    "kind": "phonics",
                    "title": title,
                    "instruction": instruction,
                    "instructionId": speak(instruction),
                    "items": items,
                }
            )
        days.append(
            {
                "id": day_id,
                "number": number,
                "title": lesson["title"],
                "sourcePage": 0,
                "sections": sections,
            }
        )

    daily = {
        "version": 1,
        "ui": json.loads((ROOT / "content/daily-reading.json").read_text())["ui"],
        "source": {
            "filename": "爱拼音自编材料",
            "sha256": learning_audio.text_digest(ORIGINAL.read_text()),
            "pages": 0,
            "practiceCount": len(days),
        },
        "days": days,
        "assessment": {"available": False, "mode": "asr-syllable-match", "toneAssessed": False},
    }
    words = json.loads(WORD_SOURCE.read_text())
    passages = data["wordPassages"]
    if passages.keys() != {lesson["id"] for lesson in words["lessons"]}:
        raise ValueError("Expected one original reading extension per textbook lesson")
    for lesson in words["lessons"]:
        passage = passages[lesson["id"]]
        lesson["passages"] = [
            {
                "title": passage["title"],
                "page": 0,
                "required": False,
                "readingOnly": True,
                "paragraphs": [{"text": passage["text"], "audioId": speak(passage["text"])}],
            }
        ]
        lesson.pop("reading")
        lesson.pop("reciteRequirement")
    return (
        {
            "daily": daily,
            "words": words,
            "audioPrefix": ORIGINAL_PREFIX,
            "lessons": original_lessons(),
        },
        daily_aliases,
        voice,
    )


def reusable_voice() -> dict[str, tuple[Path, str]]:
    """Reuse only identical input text from the locked open TTS inventory."""
    manifest = learning_audio.read_manifest()
    result = {}
    for asset_id, expected in learning_audio.expected_assets().items():
        asset = manifest.get(asset_id, {})
        if (
            expected["sourceType"] != "local-open-tts"
            or asset.get("sourceType") != "local-open-tts"
        ):
            continue
        if expected["textSha256"] not in result:
            path, _, digest = learning_audio.registered_file(asset, expected)
            result[expected["textSha256"]] = (path, digest)
    return result


def original_voice(scripts: dict[str, str]):
    generated = json.loads((GENERATED / "manifest.json").read_text())
    reuse = reusable_voice()
    for asset_id, text in scripts.items():
        text_sha = learning_audio.text_digest(text)
        if text_sha in reuse:
            yield asset_id, *reuse[text_sha]
        else:
            asset = generated[asset_id]
            if asset["textSha256"] != text_sha:
                raise ValueError(f"Stale original practice audio: {asset_id}")
            yield asset_id, GENERATED / f"{asset_id}.wav", asset["sha256"]


COURSE_AUDIO = ROOT / "resources/audio/ios-lessons"
STANDARD_AUDIO = ROOT / "resources/audio/ios-standard"
ORIGINAL_PREFIX = "original-"


@lru_cache(maxsize=1)
def standard_manifest() -> dict:
    return json.loads((STANDARD_AUDIO / "manifest.json").read_text())


@lru_cache(maxsize=1)
def bundled_readings() -> set[str]:
    return set(daily_pronunciation.policy()["preferBundledReadings"])


def standard_recording(key: str, *, public: bool = False) -> tuple[Path, str]:
    """Resolve an allowlisted teaching ID or spelling key for HTTP and offline packs."""
    course = key.startswith("audio-")
    clip = standard_manifest()["clips" if course else "spelling"].get(key)
    if not clip:
        raise HTTPException(404, detail={"code": "AUDIO_NOT_FOUND"})
    if not public and source_audio.installed():
        source = source_audio.catalog()
        if course:
            target = next(a for a in load_curriculum()["audioRequirements"] if a["id"] == key)
            return source_audio.registered_path(target)
        name = key.removeprefix("final-")
        if name not in bundled_readings():
            digest = source["spelling"].get(name)
            if not digest:
                digest = next(
                    (a["sha256"] for a in source["assets"] if a["filename"] == f"{name}.mp3"),
                    None,
                )
            if digest:
                return source_audio.clip_path(digest), digest
    return STANDARD_AUDIO / clip["file"], clip["sha256"]


@lru_cache(maxsize=1)
def original_content() -> tuple[dict, dict, dict[str, str]]:
    return original_packs(set(standard_manifest()["clips"]))


@lru_cache(maxsize=1)
def original_courses() -> dict:
    manifest = json.loads((COURSE_AUDIO / "manifest.json").read_text())["lessons"]
    scripts = json.loads((ROOT / "content/ios-lesson-narration.json").read_text())["lessons"]
    courses = {}
    for lesson in load_curriculum()["lessons"]:
        lesson_id = lesson["id"]
        asset = manifest[lesson_id]
        filename = f"{lesson_id}.mp3"
        if asset["file"] != filename or asset["textSha256"] != learning_audio.text_digest(
            "\n".join(scripts[lesson_id])
        ):
            raise ValueError(f"Stale course recording: {lesson_id}")
        courses[lesson_id] = (
            {
                "audioId": f"lesson-original-{lesson_id}",
                "title": f"{lesson['title']} · 爱拼音原创课程",
                "available": True,
                "sourceType": "local-open-tts",
            },
            COURSE_AUDIO / filename,
            asset["sha256"],
        )
    return courses


def original_lessons() -> dict:
    return {key: row[0] for key, row in original_courses().items()}


def household_content(*, offline: bool = False) -> dict:
    daily = daily_reading.status()
    if offline:
        daily["assessment"]["available"] = False
    hanzi = json.loads((ROOT / "content/daily-reading-hanzi.json").read_text())
    for day in daily["days"]:
        for section in day["sections"]:
            for item in section["items"]:
                if item["id"] in hanzi:
                    item["hanzi"] = hanzi[item["id"]]
    return {
        "daily": daily,
        "words": json.loads(WORD_SOURCE.read_text()),
        "audioPrefix": ORIGINAL_PREFIX,
        "lessons": learning_audio.learning_audio_status()["lessons"],
    }


def payload(selected: str) -> dict:
    from server.qwen_recognition import status

    original, _, _ = original_content()
    original = {**original, "daily": {**original["daily"], "assessment": status()}}
    result = {
        "selected": selected,
        "original": original,
        "standardSources": list(standard_manifest()["sources"].values()),
        "spellingSyllables": list(standard_manifest()["spelling"]),
    }
    if source_audio.installed():
        result["household"] = household_content()
    return result


@lru_cache(maxsize=1)
def original_voice_assets() -> dict:
    _, _, scripts = original_content()
    return {
        **{key: (path, digest) for key, path, digest in original_voice(scripts)},
        **{row[0]["audioId"]: (row[1], row[2]) for row in original_courses().values()},
    }


def audio_response(kind: str, asset_id: str, byte_range: str | None):
    """Return None when the ID belongs to the existing household bank."""
    from server.audio_assets import file_audio_response

    if kind == "daily-audio" and asset_id.startswith("spelling-"):
        key = asset_id.removeprefix("spelling-")
        if key not in standard_manifest()["spelling"]:
            raise HTTPException(404, detail={"code": "AUDIO_NOT_FOUND"})
    elif kind == "audio" and asset_id.startswith(ORIGINAL_PREFIX):
        key = asset_id.removeprefix(ORIGINAL_PREFIX)
        if key not in standard_manifest()["clips"]:
            raise HTTPException(404, detail={"code": "AUDIO_NOT_FOUND"})
    elif kind == "daily-audio" and asset_id in original_content()[1]:
        key = original_content()[1][asset_id]
    elif kind == "voice" and asset_id.startswith((ORIGINAL_PREFIX, "lesson-original-")):
        entry = original_voice_assets().get(asset_id)
        if not entry:
            raise HTTPException(404, detail={"code": "AUDIO_NOT_FOUND"})
        path, digest = entry
        return file_audio_response(path, media_type(path), digest, byte_range)
    else:
        return None
    path, digest = standard_recording(key)
    response = file_audio_response(path, media_type(path), digest, byte_range)
    response.headers["Cache-Control"] = "no-store"
    return response


def media_type(path: Path) -> str:
    return "audio/mpeg" if path.suffix == ".mp3" else "audio/wav"
