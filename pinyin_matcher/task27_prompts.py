"""SPEC-027 diagnostic inventory. Root .venv, installed standard clips only.

Run python -m pinyin_matcher.task27_prompts. No training or held-out speech.
'actual' describes the assembly recipe, never an expert pronunciation label.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import subprocess
import wave
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from pypinyin.contrib.tone_convert import to_tone3
from pypinyin.style._utils import get_finals, get_initials

from pinyin_matcher.catalog import ROOT, fingerprint

BASELINE = ROOT / "docs/research/target-reading-diagnostic.json"
OUTPUT = ROOT / "private/task27-prompts"
RULES = ROOT / "content/pronunciation-rules.json"


@dataclass(frozen=True)
class Step:
    clip: str
    label: str
    marked: bool


@dataclass(frozen=True)
class Prompt:
    id: str
    task: str
    steps: tuple[Step, ...]


@cache
def apical_rimes() -> dict[str, str]:
    return json.loads(RULES.read_text())["apicalRimes"]


@cache
def components(label: str) -> tuple[str, str, str]:
    if not re.fullmatch("[a-z]+[1-4]", label):
        raise ValueError(f"Invalid task label: {label}")
    base = label[:-1].replace("v", "ü")
    initial = get_initials(base, strict=True)
    final = get_finals(base, strict=True)
    if not final:
        raise ValueError(f"Invalid task label: {label}")
    return initial, apical_rimes().get(f"{initial}:{final}", final), label[-1]


def prompt_step(syllable: str, key: str, calls: dict, clips: dict) -> Step:
    label = to_tone3(syllable)
    marked = label[-1].isdigit()
    if key.startswith("daily-"):
        base = key.removeprefix("daily-")
        if base != label and (marked or base != label + "1"):
            raise ValueError(f"Inconsistent daily reference {key}")
        # The installed unmarked examples use first-tone demonstration clips.
        # The target still carries a separate mask for instructional tone.
        label = calls[base][-1] + "1" if base in calls else base
    else:
        source = Path(clips[key]["sourceFile"]).stem.removeprefix("cmn-")
        if components(label) != components(source):
            raise ValueError(f"Inconsistent standard reference {key}")
    components(label)
    return Step(key, label, marked)


def prompts():
    from server import daily_reading, materials, reading_recognition

    calls = reading_recognition.config()["initialReadingAliases"]
    clips = materials.standard_manifest()["clips"]
    seen = set()
    for task, pack in [
        ("blend", daily_reading.load()),
        ("pair", materials.original_content()[0]["daily"]),
    ]:
        for day in pack["days"]:
            for section in day["sections"]:
                for row in section["items"]:
                    syllables = row["syllables"]
                    refs = row["audioIds"]
                    kind = task
                    if task == "blend" and section["kind"] != "spelling":
                        if (
                            section["kind"] not in {"words", "comparison"}
                            or len(syllables) not in (3, 4)
                            or row["missingSyllables"]
                        ):
                            continue
                        kind = "sequence"
                    if task == "pair" and len(syllables) == 1:
                        if not to_tone3(syllables[0])[-1].isdigit():
                            continue
                        digest = clips[refs[0]]["sha256"]
                        if digest in seen:
                            continue
                        seen.add(digest)
                        kind = "single"
                    if row["narrationId"] or len(refs) != len(syllables):
                        raise ValueError("Incomplete prompt")
                    steps = tuple(
                        prompt_step(syllable, key, calls, clips)
                        for syllable, key in zip(syllables, refs, strict=True)
                    )
                    yield Prompt(row["id"], kind, steps)


def probes(catalog: list[Prompt]):
    singles = [p for p in catalog if p.task == "single"]
    pairs = [p for p in catalog if p.task == "pair"]
    for prompt in catalog:
        steps = prompt.steps
        yield prompt, "all", steps
        if prompt.task == "single":
            # One minimal contrast per available dimension. Keep its parent hash
            # so repeated queries are never counted as independent recordings.
            dims = components(steps[0].label)
            contrasts = {}
            for other in singles:
                candidate = components(other.steps[0].label)
                differs = [
                    k
                    for k, a, b in zip(("initial", "final", "tone"), dims, candidate, strict=True)
                    if a != b
                ]
                if len(differs) == 1:
                    contrasts.setdefault(differs[0], other.steps)
            for key, other_steps in contrasts.items():
                yield prompt, key, other_steps
            continue
        yield prompt, "drop", steps[1:]
        yield prompt, "extra", steps[:1] + steps
        if steps != steps[::-1]:
            yield prompt, "reverse", steps[::-1]
        if prompt.task == "blend":
            yield prompt, "last-only", steps[-1:]
        if len(steps) > 2:
            yield prompt, "drop-middle", steps[:1] + steps[2:]
    for i, actual in enumerate(pairs):
        yield pairs[(i + 1) % len(pairs)], "wrong-target", actual.steps


@cache
def decode(key: str) -> tuple[bytes, str, str]:
    from server import daily_reading, materials

    if key.startswith("daily-"):
        path, digest = daily_reading.registered(key)
        source = digest
    else:
        clip = materials.standard_manifest()["clips"][key]
        path = (materials.STANDARD_AUDIO / clip["file"]).resolve()
        if path.parent != materials.STANDARD_AUDIO.resolve():
            raise ValueError("Invalid prompt clip path")
        digest, source = clip["sha256"], clip["sourceSha256"]
    if fingerprint(path) != digest:
        raise ValueError(f"Task clip digest mismatch: {key}")
    pcm = subprocess.check_output(
        [
            "ffmpeg",
            "-nostdin",
            "-loglevel",
            "error",
            "-i",
            str(path),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-f",
            "s16le",
            "-",
        ]
    )
    if not pcm or len(pcm) % 2:
        raise ValueError(f"Invalid clip {key}")
    return pcm, digest, source


def assemble(steps: tuple[Step, ...]) -> tuple[bytes, list[str], list[str]]:
    pcm, digests, sources = zip(*(decode(t.clip) for t in steps), strict=True)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((1, 2, 16000, 0, "NONE", ""))
        # Reproduce historical queries with 250 ms padding and 120 ms gaps.
        out.writeframes(bytes(8000) + bytes(3840).join(pcm) + bytes(8000))
    return buf.getvalue(), list(digests), list(sources)


def queries(folder: Path, baseline: dict):
    canonical = {}
    seen = set()
    for prompt, case, steps in probes(list(prompts())):
        payload, parents, sources = assemble(steps)
        digest = hashlib.sha256(payload).hexdigest()
        key = (prompt.task, prompt.id, case)
        if key in seen:
            raise ValueError(f"Duplicate task query {key}")
        seen.add(key)
        expected = [t.label for t in prompt.steps]
        actual = [t.label for t in steps]
        if case == "all":
            canonical[prompt.id] = digest
        equivalent = digest == canonical[prompt.id] or list(map(components, actual)) == list(
            map(components, expected)
        )
        usable = case == "all" or not equivalent
        if prompt.task in {"blend", "pair"} and case in {"all", "drop", "extra", "reverse"}:
            if baseline.pop(key, None) != (digest, usable):
                raise ValueError(f"Baseline mismatch: {key}")
        rel = f"wav/{digest}.wav"
        path = folder / rel
        if not path.exists():
            path.write_bytes(payload)
        if fingerprint(path) != digest:
            raise ValueError(f"Damaged task output {rel}")
        yield dict(
            id=f"{prompt.id}-{case}",
            itemId=prompt.id,
            task=prompt.task,
            case=case,
            file=rel,
            sha256=digest,
            expected=expected,
            actual=actual,
            usable=usable,
            toneRequired=[t.marked for t in prompt.steps],
            audioIds=[t.clip for t in steps],
            clipSha256=parents,
            sourceSha256=sources,
        )
    if baseline:
        raise ValueError("Missing historical comparisons")


def prepare():
    records = json.loads(BASELINE.read_text())["rows"]
    expected = {
        (task, ident, case): (digest, top is not None)
        for task, ident, case, digest, _, _, top in records
    }
    if len(expected) != 215 or len(records) != len(expected):
        raise ValueError("Unexpected historical diagnostic inventory")
    (OUTPUT / "wav").mkdir(parents=True, exist_ok=True)
    rows = list(queries(OUTPUT, expected))
    sources = [
        BASELINE,
        RULES,
        ROOT / "resources/audio/ios-standard/manifest.json",
        *[
            ROOT / "content" / f"{name}.json"
            for name in (
                "daily-reading",
                "curriculum",
                "ios-original-practice",
                "reading-recognition",
            )
        ],
    ]
    result = dict(
        version=1,
        scope="engineering-standard-clip-diagnostic",
        childQualityEstablished=False,
        blindTest=False,
        trainingAllowed=False,
        labelSource="clip assembly only",
        inputSha256={str(p.relative_to(ROOT)): fingerprint(p) for p in sources},
        items=rows,
    )
    manifest = OUTPUT / "manifest.json"
    raw = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if manifest.exists():
        if manifest.read_text() != raw:
            raise ValueError("Refusing to replace a different diagnostic manifest")
    else:
        manifest.write_text(raw)
    print(manifest, len(rows), fingerprint(manifest))


if __name__ == "__main__":
    prepare()
