"""PRON-05/06 research intake. No downloads, audio exports, or blind-set reads."""

import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from pinyin_matcher.audio import MAX_BYTES, AudioRejected, decode_wav, quality_check
from pinyin_matcher.pretrained_metrics import MIN_ROOTS, MIN_SPEAKERS

TASKS = ("single", "blend", "sequence")
FEATURES = ("aspiration", "frication", "nasal", "tone")
SPLITS = ("train", "calibration", "blind")
DIGEST = re.compile(r"[0-9a-f]{64}")
CODE = re.compile(r"[a-zA-Z0-9_-]{1,80}")
TOKEN = re.compile(r"[a-z]{1,7}[1-5]")


class InvalidIntake(ValueError):
    """Safe diagnostic code, with no identifiers or paths."""


def _require(condition, reason):
    if not condition:
        raise InvalidIntake(reason)


def _unique_fields(pairs):
    record = dict(pairs)
    _require(len(record) == len(pairs), "DUPLICATE_FIELD")
    return record


def _matches(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def _units(value):
    return isinstance(value, list) and bool(value) and all(_matches(TOKEN, v) for v in value)


def _preflight(data):
    """Check the entire inventory before opening the first non-blind WAV."""
    _require(
        type(data["schemaVersion"]) is int
        and data["schemaVersion"] == 1
        and isinstance(data["sources"], dict)
        and isinstance(data["items"], list),
        "INVALID_SCHEMA",
    )
    assignments, owners, populations = {}, {}, {}
    pcm_seen, wav_seen = set(), set()
    for row in data["items"]:
        source = data["sources"].get(row["source"])
        split = row["split"]
        _require(
            source
            and source["researchAuthorized"] is True
            and _matches(DIGEST, source["authorizationSha256"])
            and isinstance(source["license"], str)
            and source["license"].strip()
            and source["population"] in ("grade1", "adult", "other", "synthetic", "standard")
            and split in SPLITS
            and isinstance(source["allowedSplits"], list)
            and all(s in SPLITS for s in source["allowedSplits"])
            and split in source["allowedSplits"],
            "RESEARCH_AUTHORIZATION_REQUIRED",
        )
        if split == "blind":
            _require(
                set(row)
                == {
                    "source",
                    "speakerId",
                    "device",
                    "split",
                    "targetId",
                    "task",
                    "origin",
                    "expected",
                    "wavSha256",
                    "pcmSha256",
                    "rootSha256",
                },
                "BLIND_METADATA_ONLY",
            )
        speaker = row["speakerId"]
        _require(
            all(_matches(CODE, row[k]) for k in ("speakerId", "targetId", "source", "device"))
            and row["task"] in TASKS
            and row["origin"] in ("natural", "acted", "derived", "counterfactual")
            and _units(row["expected"]),
            "INVALID_METADATA",
        )
        size = len(row["expected"])
        _require(
            {"single": size == 1, "blend": size in (3, 4), "sequence": size >= 2}[row["task"]],
            "STEP_COUNT",
        )
        digests = [row[k] for k in ("rootSha256", "wavSha256", "pcmSha256")]
        _require(all(_matches(DIGEST, value) for value in digests), "INVALID_SHA256")
        # File and parent share a namespace so an original cannot reappear as a derivative.
        for key in [("speaker", speaker), *(("audio", value) for value in digests)]:
            _require(assignments.setdefault(key, split) == split, "SPLIT_LEAK")
            _require(owners.setdefault(key, speaker) == speaker, "CONFLICTING_SPEAKER")
        population = source["population"]
        _require(
            populations.setdefault(speaker, population) == population, "CONFLICTING_POPULATION"
        )
        _require(row["pcmSha256"] not in pcm_seen, "DUPLICATE_PCM")
        _require(row["wavSha256"] not in wav_seen, "DUPLICATE_WAV")
        pcm_seen.add(row["pcmSha256"])
        wav_seen.add(row["wavSha256"])


def _read(directory, row):
    path = directory / (row["wavSha256"] + ".wav")
    _require(path.is_file() and not path.is_symlink(), "LOCAL_WAV_REQUIRED")
    with path.open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    _require(hashlib.sha256(raw).hexdigest() == row["wavSha256"], "WAV_SHA256_MISMATCH")
    samples = decode_wav(raw)
    pcm = (samples * 32768).astype("<i2").tobytes()
    _require(hashlib.sha256(pcm).hexdigest() == row["pcmSha256"], "PCM_SHA256_MISMATCH")
    return samples


def _vote(listener, expected, frames):
    actual, issues, severity = listener["actual"], listener["issues"], listener["severity"]
    _require(severity in ("correct", "minor", "contrast", "uncertain"), "INVALID_SEVERITY")
    _require(isinstance(issues, list), "INVALID_ISSUES")
    if severity == "uncertain":
        _require(not issues and (actual is None or _units(actual)), "UNCERTAIN_DIAGNOSIS")
        return None
    _require(_units(actual), "ACTUAL_PINYIN_REQUIRED")
    _require(
        (actual == expected) == (severity != "contrast")
        and bool(issues) == (severity != "correct"),
        "INCONSISTENT_LABEL",
    )
    spans = listener["spans"]
    _require(isinstance(spans, list) and len(spans) == len(actual), "STEP_SPANS_REQUIRED")
    last = 0
    for start, end in spans:
        _require(
            type(start) is int and type(end) is int and last <= start < end <= frames,
            "INVALID_SPAN",
        )
        last = end
    labels = []
    for issue in issues:
        step, feature, direction = issue["step"], issue["feature"], issue["direction"]
        _require(
            type(step) is int
            and 1 <= step <= len(expected)
            and feature in (*FEATURES, "structure", "other")
            and _matches(CODE, direction),
            "INVALID_ISSUE",
        )
        if feature == "structure":
            _require(severity == "contrast", "STRUCTURE_REQUIRES_CONTRAST")
        labels.append((step, feature, direction))
    _require(len(labels) == len(set(labels)), "DUPLICATE_ISSUE")
    if len(actual) != len(expected):
        _require(any(f == "structure" for _, f, _ in labels), "MISSING_STRUCTURE_LABEL")
    elif severity == "contrast" and len(labels) == 1 and labels[0][1] != "structure":
        step, feature, _ = labels[0]
        changed = [i for i, (a, b) in enumerate(zip(actual, expected, strict=True), 1) if a != b]
        _require(changed == [step], "INCONSISTENT_STEP")
        heard, target = actual[step - 1], expected[step - 1]
        if feature == "tone":
            _require(heard[:-1] == target[:-1], "INCONSISTENT_TONE")
        elif feature in FEATURES:
            _require(heard[:-1] != target[:-1] and heard[-1] == target[-1], "INCONSISTENT_FEATURE")
    return severity, tuple(actual), tuple(sorted(labels))


def _consensus(row, frames):
    listeners = row["listeners"]
    _require(isinstance(listeners, list), "INVALID_LISTENERS")
    ids = [v["id"] for v in listeners]
    _require(
        all(_matches(CODE, i) for i in ids) and len(set(ids)) == len(ids),
        "INDEPENDENT_LISTENERS_REQUIRED",
    )
    votes = [_vote(v, row["expected"], frames) for v in listeners]
    if len(votes) < 2:
        return "underAnnotated"
    if None in votes:
        return "uncertain"
    if len(set(votes)) != 1:
        return "disagreement"
    for spans in zip(*(v["spans"] for v in listeners), strict=True):
        if max(s for s, _ in spans) >= min(e for _, e in spans):
            return "boundaryDisagreement"
    severity, _, labels = votes[0]
    if not labels:
        return "correct"
    if len(labels) > 1:
        return "multiple"
    return f"{severity}.{labels[0][1]}"


def _coverage(group):
    n = len(group)
    speakers = len({speaker for speaker, _ in group.values()})
    return {
        "devices": len({device for _, device in group.values()}),
        "roots": n,
        "speakers": speakers,
        "missingRoots": max(0, MIN_ROOTS - n),
        "missingSpeakers": max(0, MIN_SPEAKERS - speakers),
    }


def audit(manifest: Path | None = None) -> dict:
    """Return aggregate counts only. Meeting the sampling floor cannot certify a model."""
    payload = manifest.read_bytes() if manifest else None
    data = (
        json.loads(payload, object_pairs_hook=_unique_fields)
        if manifest
        else {"schemaVersion": 1, "sources": {}, "items": []}
    )
    _preflight(data)
    outcomes = defaultdict(Counter)
    coverage = defaultdict(dict)
    for row in data["items"]:
        population = data["sources"][row["source"]]["population"]
        split, task = row["split"], row["task"]
        counts = outcomes[f"{population}.{split}.{task}.{row['origin']}"]
        if split == "blind":
            counts["sealedMetadataOnly"] += 1
            continue
        samples = _read(manifest.parent, row)
        result = _consensus(row, len(samples))
        try:
            quality_check(samples)
        except AudioRejected as error:
            counts[str(error)] += 1
            continue
        counts[result] += 1
        if population == "grade1" and split == "calibration" and row["origin"] == "natural":
            coverage[f"{task}.{result}"][row["rootSha256"]] = (row["speakerId"], row["device"])
    required = ["correct", *(f"{s}.{f}" for s in ("minor", "contrast") for f in FEATURES)]
    strata = {
        f"{task}.{label}": _coverage(coverage[f"{task}.{label}"])
        for task in TASKS
        for label in required + ([] if task == "single" else ["contrast.structure"])
    }
    return {
        "manifestSha256": hashlib.sha256(payload).hexdigest() if payload else None,
        "records": len(data["items"]),
        "outcomes": dict(outcomes),
        "grade1Calibration": strata,
        "calibrationSampleFloorMet": all(
            not (v["missingRoots"] or v["missingSpeakers"]) for v in strata.values()
        ),
        "blindAudioOpened": False,
        "qualityPassed": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path, nargs="?")
    args = parser.parse_args()
    try:
        result = audit(args.manifest)
    except (InvalidIntake, AudioRejected) as error:
        parser.error(str(error))
    except (ValueError, OSError, KeyError, TypeError, AttributeError):
        parser.error("Invalid or unauthorized intake. No samples imported.")
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0 if result["calibrationSampleFloorMet"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
