"""No private data, no devices, no downloads. These test invariants, not acoustic accuracy."""

import json
import wave
from random import Random

import numpy as np
import pytest
import torch

from pinyin_matcher.task27_evaluate import (
    changes,
    competition,
    decide,
    distance,
    greedy,
    learner_results,
    nearby,
    score,
    summary,
)
from pinyin_matcher.task27_features import features, load_features, parts, tokens
from pinyin_matcher.task27_source import plan
from pinyin_matcher.task27_train import Acoustic, alignment_loss, inputs, make_sequences


def test_orthography():
    assert parts("ju1") == ("I:j", "F:ü", "T:1")
    assert parts("ve2") == parts("yue2")
    assert parts("i1")[1] not in (parts("si1")[1], parts("shi1")[1])
    assert parts("zi1")[1] != parts("zhi1")[1]
    assert parts("wanr2")[1] == "F:uan+r"
    assert parts("er2")[1] == "F:er"
    with pytest.raises(ValueError):
        parts("ma0")


def test_cache_and_index_guard(tmp_path):
    (tmp_path / "revision-api.json").write_text(json.dumps({"siblings": []}))
    with pytest.raises(ValueError, match="index"):
        plan(tmp_path)
    folder = tmp_path / "features-v1"
    folder.mkdir()
    np.save(folder / "a.npy", np.ones((8, 68)))
    (folder / "hashes.json").write_text(json.dumps({"a.npy": "wrong"}))
    with pytest.raises(ValueError, match="digest"):
        load_features(tmp_path, [{"sha256": "a"}])


def test_truncated_recording(tmp_path):
    wav = tmp_path / "bad.wav"
    with wave.open(str(wav), "wb") as f:
        f.setparams((1, 2, 16000, 0, "NONE", ""))
        f.writeframes(bytes(8000))
    wav.write_bytes(wav.read_bytes()[:-32])
    with pytest.raises(ValueError, match="Incomplete"):
        features(wav)


def test_same_speaker_training_only():
    rows = [
        dict(
            split="train",
            origin="ompal",
            x=np.ones((30, 68)),
            speaker=s,
            sha256=s + str(i),
            pinyin=["ma1"],
        )
        for s in ("u", "v")
        for i in range(3)
    ]
    samples = make_sequences(rows, Random(42), 35)
    for r in samples:
        assert {p[0] for p in r["parents"]} == {r["speaker"]}
        assert len(r["parents"]) == len(r["pinyin"])
        assert 2 <= len(r["parents"]) <= 4
    rows[0]["split"] = "dev"
    with pytest.raises(ValueError):
        make_sequences(rows, Random(42), 1)


def test_masked_input_and_cpu_ctc_gradients():
    torch.manual_seed(270013)
    rows = [dict(x=np.random.default_rng(n).normal(size=(n, 68)), pinyin=["ma1"]) for n in (23, 40)]
    x, lengths = inputs(rows, 45)
    model = Acoustic(4, width=16, layers=2).eval()
    vocab = {t: i for i, t in enumerate(tokens(rows[0]), 1)}
    output = model(x, lengths)
    assert output.shape == (2, 15, 4)
    longer = model(torch.nn.functional.pad(x, (0, 0, 0, 15)), lengths)
    for a, b, n in zip(output, longer, lengths, strict=True):
        torch.testing.assert_close(a[:n], b[:n], atol=1e-5, rtol=1e-5)
    loss = alignment_loss(output, lengths, rows, vocab)
    loss.backward()
    assert torch.isfinite(loss)
    assert model.front.weight.grad.abs().sum() > 0
    with pytest.raises(ValueError):
        alignment_loss(output, torch.tensor([1, 1]), rows, vocab)


def test_blank_repeats_and_no_forced_match():
    expected = parts("ma1")
    vocab = {t: i for i, t in enumerate(expected + ("T:3",), 1)}
    alphabet = {v: k for k, v in vocab.items()}
    logits = torch.full((7, 5), -5.0)
    logits[torch.arange(7), [1, 1, 0, 2, 0, 3, 3]] = 5
    path, peak = greedy(logits, alphabet)
    assert path == expected
    assert decide(path, peak, expected) == "matched"
    assert decide(path, peak, parts("ma3")) == "retry"
    assert decide(path, peak, parts("ma3"), [False]) == "matched"
    assert decide(path, peak, expected * 2) == "retry"
    assert decide(path, 0.49, expected) == "uncertain"
    assert decide(path[:-1], 1.0, expected) == "uncertain"
    assert decide((), 1.0, expected) == "uncertain"
    scores = score(logits, [expected, parts("ma3")], vocab)
    assert scores[0] > scores[1]
    assert distance(path, expected * 2) == 3


def test_wrong_queries_are_collapsed_by_wav():
    data = [dict(speaker="a", sha256="same", outcome=s) for s in ["matched", "uncertain", "retry"]]
    result = summary(data)
    assert result["matched"]["count"] == result["wavs"] == 1
    assert result["queries"] == 3
    trials = [dict(speaker="a", sha256="same", outcome=s) for s in ["win", "tie", "loss"]]
    assert competition(trials)["winOrTie"]["count"] == 1
    repeated = parts("ma1") * 2
    assert "swap" not in {k for k, _ in changes(repeated)}
    assert all(s != repeated for _, s in changes(repeated))


def test_learner_invalid_remains_and_group_is_reported():
    item = dict(
        speaker="A",
        sha256="id",
        pinyin=["ma1"],
        parent="root",
        alignmentWarning=True,
        label="unanimous-error",
        components={"tone": "unanimous-error"},
    )
    result = learner_results([item], {}, {})
    for group in ["unanimous-error", "error-tone", "unanimous-error/warn"]:
        assert result[group]["uncertain"]["count"] == 1
    assert all(
        sum(a != b for a, b in zip(t, parts("ma1"), strict=True)) == 1 for t in nearby(parts("ma1"))
    )
    assert parts("ma3") in nearby(parts("ma1"))


def test_adaptation_caps_and_segmentation():
    from pinyin_matcher.task27_adapt import mix, segmented_loss

    clip = dict(
        split="train",
        origin="ompal",
        label="unanimous-correct",
        alignmentWarning=False,
        invalid=False,
        pcm=np.full(2400, 30000),
    )
    audio, bounds = mix([clip, clip], Random(32))
    assert audio.dtype == np.int16 and len(bounds) == 1 and 0 < bounds[0] < len(audio)
    assert 0 <= audio.min() <= audio.max() <= 32767
    assert audio[bounds[0]] == 0
    with pytest.raises(ValueError):
        mix([dict(clip, split="calibration")], Random(4))
    vocab = {t: i for i, t in enumerate(parts("ma1"), 1)}
    logits = torch.randn(1, 20, 4, requires_grad=True)
    loss = segmented_loss(
        logits, torch.tensor([20]), [dict(cuts=[4800], pinyin=["ma1", "ma1"])], vocab
    )
    loss.backward()
    assert torch.isfinite(loss) and logits.grad[:, :10].abs().sum() > 0
    assert logits.grad[:, 10:].abs().sum() > 0


def test_boundary_controls_are_separated_from_training():
    from pinyin_matcher.task27_boundaries import cuts, groups, inspect_row

    assert cuts([1600, 3200, 4000]) == [6560, 11680]
    pool = [
        dict(
            split="calibration",
            label="unanimous-correct",
            alignmentWarning=False,
            invalid=False,
            speaker=str(i % 2),
            sha256=str(i),
        )
        for i in range(23)
    ]
    bad = [
        dict(pool[0], sha256="train", split="train"),
        dict(pool[0], sha256="weak", alignmentWarning=True),
    ]
    selected = list(groups(pool + bad))
    keys = [r["sha256"] for g in selected for r in g]
    assert len(set(keys)) == len(keys)
    assert "train" not in keys and "weak" not in keys
    assert all(len({r["speaker"] for r in g}) == 1 and 2 <= len(g) <= 4 for g in selected)

    vocab = {t: i for i, t in enumerate(parts("ma1") + ("T:2", "T:3", "T:4"), 1)}
    alphabet = {v: k for k, v in vocab.items()}
    logits = torch.full((16, 7), -9.0)
    logits[torch.arange(16), [0, 1, 2, 3, 0, 0, 0, 0, 0, 1, 2, 4, 0, 0, 0, 0]] = 9
    result = inspect_row(
        dict(pinyin=["ma1", "ma2"], tones=[True, True], cuts=[3840]), logits, alphabet, vocab
    )
    assert result["free"] == result["known"] == "matched"
    assert not any(v for k, v in result.items() if "/" in k)
