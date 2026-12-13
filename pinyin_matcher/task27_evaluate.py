"""Locked offline acoustic diagnostics for SPEC-027. No product decision or feedback."""

import argparse
import json
from collections import defaultdict
from functools import cache
from itertools import groupby
from pathlib import Path

import torch
from pypinyin.contrib.tone_convert import to_tone3
from torch.nn import functional as F

from pinyin_matcher.catalog import ROOT, fingerprint
from pinyin_matcher.pretrained_metrics import _cluster_interval, wilson
from pinyin_matcher.task27_features import corpus, features, load_features, parts, tokens
from pinyin_matcher.task27_train import Acoustic, batches, inputs

PROMPT_SHA = "a5638e19660b41ebc18d55909e7756e78b90b3b8133be636b3c290ead2558c05"


def greedy(logits, alphabet):
    values, indices = logits.softmax(-1).max(-1)
    path = []
    floor = 1.0
    for ix, run in groupby(zip(indices.tolist(), values.tolist(), strict=True), key=lambda a: a[0]):
        if ix:
            floor = min(floor, max(p for _, p in run))
            path.append(alphabet[ix])
    return tuple(path), floor


def decide(path, peak, expected, tones=None):
    if (
        not path
        or peak < 0.5
        or len(path) % 3
        or any(t[:2] != ("I:", "F:", "T:")[j % 3] for j, t in enumerate(path))
    ):
        return "uncertain"
    if len(expected) != len(path):
        return "retry"
    for j, (a, b) in enumerate(zip(path, expected, strict=True)):
        if a != b and (j % 3 != 2 or tones is None or tones[j // 3]):
            return "retry"
    return "matched"


def distance(a, b):
    cost = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nxt = [i]
        for j, y in enumerate(b, 1):
            nxt.append(min(nxt[-1] + 1, cost[j] + 1, cost[j - 1] + int(x != y)))
        cost = nxt
    return cost[-1]


def score(logits, paths, vocab):
    """Unnormalised CTC sequence probabilities, not a score calibrated for feedback."""
    lens = torch.tensor([len(p) for p in paths])
    targets = torch.tensor([vocab[s] for p in paths for s in p], dtype=torch.long)
    inp = logits.log_softmax(-1)[:, None, :].expand(-1, len(paths), -1)
    return -F.ctc_loss(inp, targets, torch.full_like(lens, len(logits)), lens, reduction="none")


def changes(seq):
    for i in range(0, len(seq), 3):
        first, phone, last = seq[:i], seq[i : i + 3], seq[i + 3 :]
        for t in ("T:1", "T:2", "T:3", "T:4"):
            if t != phone[-1]:
                yield "tone", first + phone[:2] + (t,) + last
        if len(seq) > 3:
            yield "delete", first + last
        yield "repeat", first + phone + phone + last
        if last and phone != last[:3]:
            yield "swap", first + last[:3] + phone + last[3:]


def infer(model, rows):
    results = {}
    for group, edge in batches([r for r in rows if "x" in r]):
        x, lens = inputs(group, edge)
        logits = model(x, lens)
        if not torch.isfinite(logits).all():
            raise ValueError("Invalid predictions")
        for r, t, k in zip(group, logits, lens, strict=True):
            results[r["sha256"]] = t[:k].clone()
    return results


def rate(rows, event):
    result = wilson(sum(r["outcome"] == event for r in rows), len(rows))
    result["speaker95"] = _cluster_interval(rows, event)
    return result


def summary(rows):
    grouped = defaultdict(list)
    for r in rows:
        grouped[r["sha256"]].append(r)
    collapsed = []
    for group in grouped.values():
        states = {r["outcome"] for r in group}
        # Negative queries: any match is a false acceptance. The positive
        # groups have one query per distinct WAV.
        decision = next(s for s in ("matched", "uncertain", "retry") if s in states)
        collapsed.append(dict(speaker=group[0]["speaker"], outcome=decision))
    return dict(
        queries=len(rows),
        wavs=len(collapsed),
        speakers=len({r["speaker"] for r in rows if r["speaker"]}),
        parents=len({v for r in rows for v in r.get("parents", [])}),
        **{s: rate(collapsed, s) for s in ("matched", "uncertain", "retry")},
    )


def competition(rows):
    by_wav = defaultdict(set)
    for row in rows:
        by_wav[row["sha256"]].add(row["outcome"])
    roots = {row["sha256"]: row for row in rows}
    counts = {}
    for event in ("win", "tie", "winOrTie"):
        labels = {"win", "tie"} if event == "winOrTie" else {event}
        trials = [
            dict(speaker=roots[k]["speaker"], outcome=bool(states & labels))
            for k, states in by_wav.items()
        ]
        counts[event] = rate(trials, True)
    return dict(comparisons=len(rows), wavs=len(roots), **counts)


def ranking(a, b):
    if not torch.isfinite(a) or not torch.isfinite(b):
        raise ValueError("Non-finite CTC competition")
    return "win" if b > a else "tie" if b == a else "loss"


def sentence_results(rows, outputs, alphabet, vocab):
    utterances = []
    comparisons = defaultdict(list)
    edits = total = correct = 0
    per_type = defaultdict(lambda: [0, 0])
    for row in rows:
        expected = tokens(row)
        logits = outputs[row["sha256"]]
        path, peak = greedy(logits, alphabet)
        edits += distance(path, expected)
        total += len(expected)
        correct += path == expected
        for kind in ("I:", "F:", "T:"):
            ref = [t for t in expected if t.startswith(kind)]
            per_type[kind][0] += distance([t for t in path if t.startswith(kind)], ref)
            per_type[kind][1] += len(ref)
        info = dict(sha256=row["sha256"], speaker=row["speaker"])
        utterances.append(dict(**info, outcome=decide(path, peak, expected)))
        alternatives = list(dict.fromkeys(changes(expected)))
        scores = score(logits, [expected] + [s for _, s in alternatives], vocab)
        for (kind, _), s in zip(alternatives, scores[1:], strict=True):
            comparisons[kind].append(dict(**info, outcome=ranking(scores[0], s)))
    return dict(
        decisions=summary(utterances),
        edits=edits,
        tokens=total,
        exact=correct,
        byType=per_type,
        competitorWins={k: competition(v) for k, v in comparisons.items()},
    )


@cache
def lesson_targets():
    catalog = json.loads((ROOT / "content/pronunciation-targets.json").read_text())
    return {
        parts(to_tone3(i["pinyin"]))
        for i in catalog["targets"]
        if i["form"] != "initial-reading" and 1 <= i["tone"] <= 4
    }


@cache
def nearby(triple):
    return sorted(
        target
        for target in lesson_targets()
        if sum(a != b for a, b in zip(triple, target, strict=True)) == 1
    )


def learner_results(rows, outputs, alphabet):
    groups = defaultdict(list)
    for r in rows:
        expected = tokens(r)
        logits = outputs.get(r["sha256"])
        path, peak = greedy(logits, alphabet) if logits is not None else ((), 0.0)
        status = decide(path, peak, expected)
        info = dict(speaker=r["speaker"], sha256=r["sha256"], parents=[r["parent"]])
        groups[r["label"]].append(dict(**info, outcome=status))
        layer = "warn" if r["alignmentWarning"] else "clean"
        groups[r["label"] + "/" + layer].append(dict(**info, outcome=status))
        if r["label"] == "unanimous-correct":
            for target in nearby(expected):
                groups["lessonNeighbor"].append(dict(**info, outcome=decide(path, peak, target)))
            # Superset: any off-by-one triple, even unattested syllable combinations.
            single = (
                len(path) == 3 and sum(a != b for a, b in zip(path, expected, strict=True)) == 1
            )
            near = "uncertain" if status == "uncertain" else "matched" if single else "retry"
            groups["oneDifference"].append(dict(**info, outcome=near))
        if r["label"] == "unanimous-error":
            for name, value in r["components"].items():
                if value == "unanimous-error":
                    groups["error-" + name].append(dict(**info, outcome=status))
    return {k: summary(v) for k, v in groups.items()}


def prompt_results(model, folder, alphabet, vocab):
    manifest = folder / "manifest.json"
    if fingerprint(manifest) != PROMPT_SHA:
        raise ValueError("Unexpected standard prompts")
    cases = [r for r in json.loads(manifest.read_text())["items"] if r["usable"]]
    unique = {r["sha256"]: r for r in cases}
    for sha, r in unique.items():
        path = folder / r["file"]
        if fingerprint(path) != sha:
            raise ValueError("Unexpected prompt waveform")
        r["x"], _ = features(path)
    predictions = infer(model, list(unique.values()))
    groups = defaultdict(list)
    fixed_tones = defaultdict(list)
    for r in cases:
        expected = tuple(t for s in r["expected"] for t in parts(s))
        actual = tuple(t for s in r["actual"] for t in parts(s))
        logits = predictions[r["sha256"]]
        decoded, peak = greedy(logits, alphabet)
        info = dict(speaker=None, sha256=r["sha256"], parents=r["sourceSha256"])
        outcome = decide(decoded, peak, expected, r["toneRequired"])
        label = "positive" if r["case"] == "all" else "negative"
        for k in {label, r["task"] + "/" + label, r["task"] + "/" + r["case"]}:
            groups[k].append(dict(**info, outcome=outcome))
        if label == "negative":
            a, b = score(logits, [actual, expected], vocab)
            fixed_tones[r["case"]].append(dict(**info, outcome=ranking(a, b)))
    return (
        {k: summary(v) for k, v in groups.items()},
        {k: competition(v) for k, v in fixed_tones.items()},
    )


@torch.inference_mode()
def evaluate(root, folder, prompts):
    torch.set_num_threads(4)
    meta = json.loads((folder / "config.json").read_text())
    history = json.loads((folder / "history.json").read_text())
    best = min(history, key=lambda a: a["dev"])
    path = folder / "best.pt"
    if (
        best["model"] != fingerprint(path)
        or len(history) != meta["epochs"]
        or meta["selection"] != fingerprint(root / "aishell3/selection.json")
    ):
        raise ValueError("Checkpoint or selection mismatch")
    all_hashes = root / "features-v1/hashes.json"
    if meta["data"] != fingerprint(all_hashes):
        base = root / "features-v1/baseline.json"
        if fingerprint(base) != meta["data"]:
            raise ValueError("Training manifest mismatch")
        check = json.loads(all_hashes.read_text())
        if any(check.get(k) != v for k, v in json.loads(base.read_text()).items()):
            raise ValueError("Different features for shared audio")
    if "extra" in meta and meta["extra"] != fingerprint(root / "adapt-wave/manifest.json"):
        raise ValueError("Incorrect wave augmentation")
    vocab = meta["vocab"]
    alphabet = {v: k for k, v in vocab.items()}
    model = Acoustic(len(vocab) + 1)
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    model.eval()
    rows = load_features(
        root, [r for r in corpus(root) if r["split"] in ("holdout", "calibration")]
    )
    outputs = infer(model, rows)
    standards, competition_fixed = prompt_results(model, prompts, alphabet, vocab)
    paths = [
        folder / "config.json",
        folder / "history.json",
        all_hashes,
        prompts / "manifest.json",
        ROOT / "content/pronunciation-rules.json",
        ROOT / "content/pronunciation-targets.json",
        *sorted(Path(__file__).parent.glob("task27_*.py")),
    ]
    results = dict(
        digests={p.name: fingerprint(p) for p in paths},
        model=best,
        childQualityEstablished=False,
        automaticFeedbackAllowed=False,
        holdout=sentence_results(
            [r for r in rows if r["split"] == "holdout"], outputs, alphabet, vocab
        ),
        learner=learner_results(
            [r for r in rows if r["split"] == "calibration"], outputs, alphabet
        ),
        standards=standards,
        fixedToneCompetition=competition_fixed,
    )
    (folder / "diagnostic.json").write_text(
        json.dumps(results, indent=2, sort_keys=True, allow_nan=False)
    )
    print("Evaluated", best["model"], len(rows))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("folder", type=Path)
    p.add_argument("prompts", type=Path)
    args = p.parse_args()
    evaluate(args.root, args.folder, args.prompts)
