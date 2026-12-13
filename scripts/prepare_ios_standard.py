"""Build the redistributable iOS audio bank from a fixed mainland Mandarin recording bank."""

import argparse
import hashlib
import io
import json
import re
import subprocess
import unicodedata
import wave
from array import array
from pathlib import Path

from server import daily_reading, source_audio
from server.content import load_curriculum
from server.materials import original_packs

ROOT = Path(__file__).resolve().parents[1]
POLICY = ROOT / "content/ios-standard-audio.json"
OUTPUT = ROOT / "resources/audio/ios-standard"


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def chen_recording(root: Path, name: str) -> bytes:
    file = root / f"cmn-{name}.mp3"
    tags = json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_entries", "format_tags", "-of", "json", file]
        )
    )["format"]["tags"]
    if tags.get("SWAC_COLL_LICENSE") != "CC-BY-SA-3.0" or tags.get("SWAC_TEXT") != name:
        raise ValueError(f"Unexpected original recording label or license: {name}")
    return file.read_bytes()


def install_clip(output: Path, recording: bytes, extension: str) -> tuple[str, str]:
    sha = digest(recording)
    filename = f"{sha}.{extension}"
    destination = output / filename
    if not destination.exists():
        destination.write_bytes(recording)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-xerror", "-i", destination, "-f", "null", "-"],
            check=True,
        )
    elif digest(destination.read_bytes()) != sha:
        raise ValueError(f"Existing clip has a different digest: {destination}")
    return filename, sha


def crop_recording(source: bytes, start: float, end: float) -> bytes:
    samples = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "mp3",
            "-i",
            "pipe:0",
            "-af",
            f"atrim=start={start}:end={end},asetpts=PTS-STARTPTS,"
            f"afade=t=in:d=0.012,afade=t=out:st={end - start - 0.02:.3f}:d=0.02",
            "-ac",
            "1",
            "-ar",
            "24000",
            "-f",
            "s16le",
            "pipe:1",
        ],
        input=source,
    )
    if max(map(abs, array("h", samples)), default=0) < 500:
        raise ValueError("Extracted clip is silent")
    output = io.BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        wav.writeframes(samples)
    return output.getvalue()


def recording_entry(
    chen_dir: Path, output: Path, name: str, crop: tuple[float, float] | None = None
) -> dict:
    original = chen_recording(chen_dir, name)
    if crop:
        clip = crop_recording(original, *crop)
        extension = "wav"
        change = f"裁切 {crop[0]}–{crop[1]} 秒，短淡入淡出"
    else:
        clip, extension, change = original, "mp3", "filename only"
    filename, sha = install_clip(output, clip, extension)
    return {
        "source": "chen",
        "sourceFile": f"64k/syllabs/cmn-{name}.mp3",
        "sourceSha256": digest(original),
        "file": filename,
        "sha256": sha,
        "changes": change,
    }


def spelling_targets(standard_ids: set[str]) -> set[str]:
    original, _, _ = original_packs(standard_ids)
    words = original["words"]["lessons"]
    readings = [(item["pinyin"], True) for lesson in words for item in lesson["read"]]
    readings.extend(
        (" ".join(item["syllables"]), section["kind"] == "words")
        for daily in (original["daily"], json.loads(daily_reading.CONTENT.read_text()))
        for day in daily["days"]
        for section in day["sections"]
        if section["kind"] != "sentences"
        for item in section["items"]
    )
    readings.extend(
        (example["pinyin"], True)
        for entry in daily_reading.word_examples().values()
        for example in entry["examples"]
    )
    tones = {"\u0304": 1, "\u0301": 2, "\u030c": 3, "\u0300": 4}
    targets = set()
    for reading, is_word in readings:
        previous_marked = False
        for value in re.split(r"[\s'’·-]+", reading.lower()):
            decomposed = unicodedata.normalize("NFD", value)
            marked = next((tones[mark] for mark in decomposed if mark in tones), None)
            tone = marked or (5 if is_word and previous_marked else 1)
            previous_marked = marked is not None
            plain = unicodedata.normalize(
                "NFC", "".join(char for char in decomposed if char not in tones)
            ).replace("ü", "v")
            if re.fullmatch(r"[a-z]+", plain):
                targets.add(f"{plain}{tone}")
    return targets


def prepare(chen_repo: Path, output: Path) -> None:
    policy = json.loads(POLICY.read_text())
    sources = policy["sources"]
    revision = subprocess.check_output(
        ["git", "-C", chen_repo, "rev-parse", "HEAD"], text=True
    ).strip()
    if any(revision != source["revision"] for source in sources.values()):
        raise ValueError("audio-cmn checkout must match the pinned revision")
    chen_dir = chen_repo / "64k/syllabs"
    curriculum = load_curriculum()
    targets = {row["id"]: row for row in curriculum["audioRequirements"]}
    final_spellings = policy["finalSyllableSpellings"]
    output.mkdir(parents=True, exist_ok=True)
    # The hsk originals lack SWAC labels. Pin each selected recording by digest.
    hsk = {}
    for key, entry in policy["hskReadings"].items():
        relative = f"64k/hsk/cmn-{entry['character']}.mp3"
        raw = (chen_repo / relative).read_bytes()
        if digest(raw) != entry["sha256"]:
            raise ValueError(f"Unexpected audio-cmn recording for {key}")
        filename, sha = install_clip(output, raw, "mp3")
        hsk[key] = {
            "source": "tan",
            "sourceFile": relative,
            "sourceSha256": sha,
            "file": filename,
            "sha256": sha,
            "changes": "filename only",
        }
    clips = {}
    for row in source_audio.catalog()["assets"]:
        asset_id = row["id"]
        kind = targets[asset_id]["kind"]
        spelling = row["filename"].removesuffix(".mp3").replace("ü", "v")
        crop = None
        if kind == "initial":
            name = policy["initialReadings"][spelling]
        elif kind == "final" and spelling == "ong":
            recipe = policy["ong"]
            name = recipe["source"]
            crop = (recipe["startSeconds"], recipe["endSeconds"])
        elif kind == "final":
            name = f"{final_spellings.get(spelling, spelling)}1"
        else:
            vowel = re.fullmatch(r"([iuv])([1-4])", spelling)
            name = final_spellings[vowel[1]] + vowel[2] if vowel else spelling

        clips[asset_id] = hsk.get(name) or recording_entry(chen_dir, output, name, crop)
    curated = json.loads((OUTPUT / "manifest.json").read_text())
    spelling = {}
    for name in sorted(spelling_targets(set(clips)) | set(policy["retainedSpellingSyllables"])):
        # All seven tone-5 files in this revision contain unrelated French
        # conversation despite matching SWAC tags. Use only curated extracts.
        if name.endswith("5"):
            continue
        recorded_name = policy["spellingAliases"].get(name, name)
        if not (chen_dir / f"cmn-{recorded_name}.mp3").is_file():
            continue
        if curated["spelling"].get(name, {}).get("file", "").endswith(".wav"):
            continue
        spelling[name] = hsk.get(recorded_name) or recording_entry(chen_dir, output, recorded_name)
    for final in curriculum["inventory"]["finals"]:
        key = final.replace("ü", "v")
        for tone in "1234":
            name = f"{final_spellings.get(key, key)}{tone}"
            crop = None
            if key == "ong":
                name, start, end = policy["ongToneCrops"][tone]
                crop = (start, end)
            spelling[f"final-{key}{tone}"] = recording_entry(chen_dir, output, name, crop)
    # Keep the checked-in same-tone cleanups and word-final extracts when
    # refreshing the raw recording bank. Never substitute a different tone.
    sources["neutral"] = curated["sources"]["neutral"]
    for key, clip in curated["spelling"].items():
        if key.startswith("final-") or not clip["file"].endswith(".wav"):
            continue
        if (
            clip["source"] == "chen"
            and digest(chen_recording(chen_dir, key)) != clip["sourceSha256"]
        ):
            raise ValueError(f"Changed source recording for {key}")
        data = (OUTPUT / clip["file"]).read_bytes()
        if digest(data) != clip["sha256"]:
            raise ValueError(f"Damaged curated clip for {key}")
        install_clip(output, data, "wav")
        spelling[key] = clip
    (output / "manifest.json").write_text(
        json.dumps(
            {"version": 1, "sources": sources, "clips": clips, "spelling": spelling},
            ensure_ascii=False,
            indent=2,
        )
        + "\n"
    )
    print(f"{len(clips)} standard targets, {len(spelling)} spelling targets")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chen-repo", required=True, type=Path)
    args = parser.parse_args()
    prepare(args.chen_repo, OUTPUT)


if __name__ == "__main__":
    main()
