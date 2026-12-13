"""Synthetic noise and fictitious labels in temporary directories only."""

import hashlib
import json
import sys

import numpy as np
import pytest

from pinyin_matcher.audio import encode_wav
from pinyin_matcher.task27_import import MIN_ROOTS, MIN_SPEAKERS, audit, main


def sha(value):
    return hashlib.sha256(value).hexdigest()


def manifest(tmp_path, rows, population="synthetic", **kwargs):
    source = {
        "researchAuthorized": True,
        "authorizationSha256": sha(b"test only"),
        "license": "fixture",
        "population": population,
        "allowedSplits": ["train", "calibration", "blind"],
        **kwargs,
    }
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps({"schemaVersion": 1, "sources": {"test": source}, "items": rows}))
    return path


def item(tmp_path, seed=1, *, expected=None, actual=None, severity="correct", issue=None, **kwargs):
    expected = expected or ["pa1"]
    actual = actual or expected
    wav = encode_wav(np.random.default_rng(seed).normal(0, 0.05 if seed else 0, 4000))
    if kwargs.get("split") != "blind":
        (tmp_path / f"{sha(wav)}.wav").write_bytes(wav)
    row = {
        "source": "test",
        "speakerId": f"fixture-{seed % 5}",
        "device": f"device-{seed % 2}",
        "targetId": "fake",
        "task": "single",
        "split": "calibration",
        "origin": "natural",
        "expected": expected,
        "wavSha256": sha(wav),
        "rootSha256": sha(wav),
        "pcmSha256": sha(wav[44:]),
        **kwargs,
    }
    if row["split"] != "blind":
        row["listeners"] = [
            {
                "id": name,
                "actual": actual,
                "severity": severity,
                "issues": [dict(zip(("step", "feature", "direction"), issue, strict=True))]
                if issue
                else [],
                "spans": [[i * 1000, (i + 1) * 1000] for i in range(len(actual))],
            }
            for name in ("x", "y")
        ]
    return row


def test_no_manifest_fails_closed(monkeypatch, capsys):
    monkeypatch.setattr(sys, "argv", ["task27_import"])
    assert main() == 1
    report = json.loads(capsys.readouterr().out)
    assert report["records"] == 0
    assert not report["qualityPassed"] and not report["calibrationSampleFloorMet"]
    assert len(report["grade1Calibration"]) == 29
    for group in report["grade1Calibration"].values():
        assert (group["missingRoots"], group["missingSpeakers"]) == (100, 5)


@pytest.mark.parametrize(
    "bad",
    [
        {"researchAuthorized": False},
        {"license": "  "},
        {"authorizationSha256": "unknown"},
        {"allowedSplits": ["train"]},
    ],
)
def test_reject_unauthorized_before_file_access(tmp_path, bad):
    path = manifest(tmp_path, [item(tmp_path, wavSha256=sha(b"absent"))], **bad)
    with pytest.raises(ValueError, match="RESEARCH_AUTHORIZATION_REQUIRED"):
        audit(path)


@pytest.mark.parametrize("key", ["speakerId", "rootSha256", "wavSha256", "pcmSha256"])
def test_split_conflicts_checked_before_any_wav_access(tmp_path, key):
    a = item(tmp_path, split="train", wavSha256=sha(b"missing"))
    b = item(tmp_path, 2, split="blind", **{key: a[key]})
    with pytest.raises(ValueError, match="SPLIT_LEAK"):
        audit(manifest(tmp_path, [a, b]))


def test_duplicate_and_conflicting_lineage(tmp_path):
    a = item(tmp_path)
    b = item(tmp_path, 2, rootSha256=a["rootSha256"])
    with pytest.raises(ValueError, match="CONFLICTING_SPEAKER"):
        audit(manifest(tmp_path, [a, b]))
    with pytest.raises(ValueError, match="DUPLICATE_PCM"):
        audit(manifest(tmp_path, [a, a]))


def test_blind_metadata_only(tmp_path):
    row = item(tmp_path, split="blind")
    report = audit(manifest(tmp_path, [row]))
    assert report["outcomes"]["synthetic.blind.single.natural"] == {"sealedMetadataOnly": 1}
    assert not report["blindAudioOpened"]
    for key in ("listeners", "actual"):
        with pytest.raises(ValueError, match="BLIND_METADATA_ONLY"):
            audit(manifest(tmp_path, [dict(row, **{key: []})]))


def test_hash_and_symlink_guards(tmp_path):
    a = item(tmp_path)
    wav = tmp_path / (a["wavSha256"] + ".wav")
    with pytest.raises(ValueError, match="PCM_SHA256_MISMATCH"):
        audit(manifest(tmp_path, [dict(a, pcmSha256=sha(b"bad"))]))
    wav.write_bytes(b"damaged")
    with pytest.raises(ValueError, match="WAV_SHA256_MISMATCH"):
        audit(manifest(tmp_path, [a]))
    target = wav.rename(tmp_path / "other.wav")
    wav.symlink_to(target)
    with pytest.raises(ValueError, match="LOCAL_WAV_REQUIRED"):
        audit(manifest(tmp_path, [a]))


def test_consensus_by_step_and_feature(tmp_path):
    rows = [
        item(tmp_path, severity="minor", issue=(1, "aspiration", "increase")),
        item(
            tmp_path,
            2,
            task="blend",
            expected=["ji1", "v1", "ju1"],
            actual=["ju1"],
            severity="contrast",
            issue=(1, "structure", "missing"),
        ),
        item(
            tmp_path,
            3,
            task="sequence",
            expected=["ma1", "ma1"],
            actual=["ma1", "ma4"],
            severity="contrast",
            issue=(2, "tone", "to1"),
        ),
    ]
    result = audit(manifest(tmp_path, rows, population="grade1"))
    for key in ("single.minor.aspiration", "blend.contrast.structure", "sequence.contrast.tone"):
        assert result["grade1Calibration"][key]["roots"] == 1
    assert "fixture-" not in json.dumps(result)
    assert rows[0]["wavSha256"] not in json.dumps(result)


def test_separate_uncertainty_and_disagreement(tmp_path):
    rows = [item(tmp_path, i) for i in range(6)]
    rows[1]["listeners"].pop()
    rows[2]["listeners"][1].update(severity="uncertain", actual=None)
    rows[3]["listeners"][1].update(spans=[[1000, 2000]])
    rows[4]["listeners"][1].update(
        actual=["ba1"],
        severity="contrast",
        issues=[{"step": 1, "feature": "aspiration", "direction": "increase"}],
    )
    for listener in rows[5]["listeners"]:
        listener.update(
            severity="minor",
            issues=[
                {"step": 1, "feature": "aspiration", "direction": "increase"},
                {"step": 1, "feature": "tone", "direction": "raise"},
            ],
        )
    result = audit(manifest(tmp_path, rows, population="grade1"))
    assert result["outcomes"]["grade1.calibration.single.natural"] == {
        "SILENCE_OR_TOO_QUIET": 1,
        "underAnnotated": 1,
        "uncertain": 1,
        "boundaryDisagreement": 1,
        "disagreement": 1,
        "multiple": 1,
    }
    assert not any(group["roots"] for group in result["grade1Calibration"].values())


@pytest.mark.parametrize(
    "changes,reason",
    [
        ({"id": "x"}, "INDEPENDENT_LISTENERS_REQUIRED"),
        ({"spans": [[0, 4001]]}, "INVALID_SPAN"),
        ({"actual": None}, "ACTUAL_PINYIN_REQUIRED"),
        ({"actual": ["pa2"]}, "INCONSISTENT_LABEL"),
        (
            {"severity": "minor", "issues": [{"step": 1, "feature": "tone", "direction": ""}]},
            "INVALID_ISSUE",
        ),
    ],
)
def test_invalid_annotation(tmp_path, changes, reason):
    row = item(tmp_path)
    row["listeners"][1].update(changes)
    with pytest.raises(ValueError, match=reason):
        audit(manifest(tmp_path, [row]))


def test_contrast_must_point_to_actual_changed_step(tmp_path):
    row = item(
        tmp_path,
        expected=["ma1", "ma1"],
        actual=["ma1", "ma2"],
        task="sequence",
        severity="contrast",
        issue=(1, "tone", "to1"),
    )
    with pytest.raises(ValueError, match="INCONSISTENT_STEP"):
        audit(manifest(tmp_path, [row]))


def test_independence_and_sampling_floor(tmp_path):
    rows = [item(tmp_path, i + 1) for i in range(MIN_ROOTS)]
    rows.append(item(tmp_path, 101, rootSha256=rows[0]["rootSha256"]))
    rows.append(item(tmp_path, 102, origin="acted"))
    rows.append(item(tmp_path, 103, origin="derived"))
    rows.append(item(tmp_path, 104, split="train", speakerId="outside"))
    rows.append(item(tmp_path, 105, origin="counterfactual"))
    for population in ("synthetic", "adult", "standard"):
        report = audit(manifest(tmp_path, rows, population))
        assert not report["grade1Calibration"]["single.correct"]["roots"]
    report = audit(manifest(tmp_path, rows, "grade1"))
    assert report["grade1Calibration"]["single.correct"] == {
        "roots": MIN_ROOTS,
        "speakers": MIN_SPEAKERS,
        "devices": 2,
        "missingRoots": 0,
        "missingSpeakers": 0,
    }
    assert not report["calibrationSampleFloorMet"] and not report["qualityPassed"]


def test_duplicate_authorization_field_is_rejected_without_logging_paths(
    tmp_path, monkeypatch, capsys
):
    path = manifest(tmp_path, [item(tmp_path)])
    path.write_text(
        path.read_text().replace(
            '"researchAuthorized": true', '"researchAuthorized": false, "researchAuthorized": true'
        )
    )
    monkeypatch.setattr(sys, "argv", ["task27_import", str(path)])
    with pytest.raises(SystemExit) as error:
        main()
    assert error.value.code == 2
    message = capsys.readouterr().err
    assert "DUPLICATE_FIELD" in message
    assert str(tmp_path) not in message and "fixture-" not in message


def test_different_correction_directions_cannot_build_consensus(tmp_path):
    row = item(tmp_path, severity="minor", issue=(1, "aspiration", "increase"))
    row["listeners"][0]["issues"][0]["direction"] = "decrease"
    report = audit(manifest(tmp_path, [row], population="grade1"))
    assert report["outcomes"]["grade1.calibration.single.natural"] == {"disagreement": 1}
    assert report["grade1Calibration"]["single.minor.aspiration"]["roots"] == 0
