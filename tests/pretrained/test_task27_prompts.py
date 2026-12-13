"""SPEC-027 engineering diagnostics, using only tiny numeric PCM fixtures."""

import hashlib
import wave

import pytest

from pinyin_matcher import task27_prompts as task
from pinyin_matcher.task27_prompts import Prompt, Step


def test_single_contrasts_keep_other_components_fixed():
    labels = ["ba1", "pa1", "bi1", "ba2", "pi3", "yi1", "i1", "zi1", "shi1", "si1"]
    prompts = [Prompt(x, "single", (Step(x, x, True),)) for x in labels]
    contrasts = {
        (prompt.id, case): actual[0].label
        for prompt, case, actual in task.probes(prompts)
        if case != "all"
    }
    assert contrasts["ba1", "initial"] == "pa1"
    assert contrasts["ba1", "final"] == "bi1"
    assert contrasts["ba1", "tone"] == "ba2"
    assert task.components("yi1") == task.components("i1")
    assert task.components("yu1") == task.components("v1")
    assert task.components("ju1") == task.components("jv1")
    assert task.components("zi1")[1] != task.components("shi1")[1]
    assert contrasts["zi1", "initial"] == "si1"
    with pytest.raises(ValueError, match="Invalid task label"):
        task.components("ji")


def test_reassigning_pair_uses_original_steps_and_keeps_new_target():
    a, b = Step("ma", "ma1", True), Step("pa", "pa2", True)
    first = Prompt("a", "pair", (a, a))
    second = Prompt("b", "pair", (b, a))
    plans = {(p.id, case): steps for p, case, steps in task.probes([first, second])}
    assert ("a", "reverse") not in plans
    assert plans["a", "wrong-target"] == second.steps
    assert plans["b", "wrong-target"] == first.steps
    assert plans["b", "reverse"] == (a, b)
    assert plans["b", "drop"] == (a,)
    assert plans["b", "extra"] == (b, b, a)


@pytest.fixture
def diagnostic(tmp_path, monkeypatch):
    # Calling the consonant and reading the final syllable yield identical PCM.
    clips = {"j": b"\x01\x00", "i": b"\x02\x00", "ji": b"\x01\x00", "a": b"\x03\x00"}

    def decode(key):
        pcm = clips[key]
        return pcm, hashlib.sha256(pcm).hexdigest(), hashlib.sha256(key.encode()).hexdigest()

    j, i = Step("j", "ji1", False), Step("i", "i1", False)
    a, ji = Step("a", "a1", True), Step("ji", "ji1", False)
    prompts = [Prompt("blend", "blend", (j, i, ji)), Prompt("word", "sequence", (j, i, a, ji))]
    monkeypatch.setattr(task, "decode", decode)
    monkeypatch.setattr(task, "prompts", lambda: iter(prompts))
    (tmp_path / "wav").mkdir()
    baseline = {
        ("blend", "blend", case): (
            hashlib.sha256(task.assemble(steps)[0]).hexdigest(),
            case != "reverse",
        )
        for case, steps in {
            "all": (j, i, ji),
            "reverse": (ji, i, j),
            "drop": (i, ji),
            "extra": (j, j, i, ji),
        }.items()
    }
    return tmp_path, baseline


def test_diagnostic_marks_equivalent_reversal_and_preserves_source_identity(diagnostic):
    folder, baseline = diagnostic
    rows = {q["id"]: q for q in task.queries(folder, baseline)}
    positive = rows["blend-all"]
    equivalent = rows["blend-reverse"]
    assert positive["usable"] and not equivalent["usable"]
    assert positive["file"] == equivalent["file"]
    assert positive["clipSha256"] == equivalent["clipSha256"]
    assert positive["sourceSha256"] == equivalent["sourceSha256"][::-1]
    assert positive["expected"] == ["ji1", "i1", "ji1"]
    assert rows["blend-last-only"]["actual"] == ["ji1"]
    assert rows["word-drop-middle"]["actual"] == ["ji1", "a1", "ji1"]
    assert rows["word-all"]["toneRequired"] == [False, False, True, False]
    path = folder / positive["file"]
    assert task.fingerprint(path) == positive["sha256"]
    with wave.open(str(path)) as f:
        assert (f.getnchannels(), f.getsampwidth(), f.getframerate()) == (1, 2, 16000)
        # 250 ms head/tail, two 120 ms pauses and three PCM samples.
        assert f.getnframes() == 4000 * 2 + 1920 * 2 + 3


def test_rejects_baseline_drift_and_corrupt_wav(diagnostic):
    folder, baseline = diagnostic
    key = ("blend", "blend", "all")
    with pytest.raises(ValueError, match="Baseline mismatch"):
        list(task.queries(folder, {**baseline, key: ("0" * 64, True)}))
    with pytest.raises(ValueError, match="Missing historical"):
        list(task.queries(folder, {**baseline, ("pair", "extra", "all"): ("0" * 64, True)}))
    (folder / "wav" / f"{baseline[key][0]}.wav").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="Damaged task output"):
        list(task.queries(folder, baseline))


def test_prompt_step_binds_source_and_distinguishes_tone_mask():
    calls = {"j": ["j", "ji"]}
    assert task.prompt_step("j", "daily-j", calls, {}) == Step("daily-j", "ji1", False)
    assert task.prompt_step("ü", "daily-v1", calls, {}) == Step("daily-v1", "v1", False)
    assert task.prompt_step("üé", "daily-ve2", calls, {}) == Step("daily-ve2", "ve2", True)
    clips = {"sample": {"sourceFile": "cmn-yu2.mp3"}}
    assert task.prompt_step("ǘ", "sample", {}, clips) == Step("sample", "v2", True)
    with pytest.raises(ValueError, match="Inconsistent daily reference"):
        task.prompt_step("ǘ", "daily-v1", calls, {})
    with pytest.raises(ValueError, match="Inconsistent standard reference"):
        task.prompt_step("ǜ", "sample", {}, clips)
