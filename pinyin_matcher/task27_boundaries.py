"""Follow-up boundary ablation. Use known *assembly* cuts, never natural phone boundaries."""

import argparse
import hashlib
import json
import wave
from collections import defaultdict
from pathlib import Path

from pinyin_matcher.catalog import fingerprint

GAP = 1920
PAD = 4000


def cuts(lengths):
    offset = PAD
    result = []
    for n in lengths[:-1]:
        offset += n + GAP
        result.append(offset - GAP // 2)
    return result


def standard_lengths(folder):
    # Uses the root environment, which also owns the material decoder.
    from pinyin_matcher.task27_prompts import decode

    rows = json.loads((folder / "manifest.json").read_text())["items"]
    lengths = {key: len(decode(key)[0]) // 2 for r in rows for key in r["audioIds"]}
    (folder / "lengths.json").write_text(json.dumps(lengths, sort_keys=True))


def standard_rows(folder):
    from pinyin_matcher.task27_evaluate import PROMPT_SHA

    if fingerprint(folder / "manifest.json") != PROMPT_SHA:
        raise ValueError("Unexpected prompt manifest")
    if (
        fingerprint(folder / "lengths.json")
        != "a263416f2f466b9ba845be824031937f0bff04b14202310ea1f4339ae89bf767"
    ):
        raise ValueError("Unexpected clip lengths")
    lengths = json.loads((folder / "lengths.json").read_text())
    for r in json.loads((folder / "manifest.json").read_text())["items"]:
        if r["case"] != "all" or len(r["actual"]) < 2:
            continue
        sizes = [lengths[k] for k in r["audioIds"]]
        path = folder / r["file"]
        with wave.open(str(path)) as w:
            if w.getnframes() != 2 * PAD + sum(sizes) + GAP * (len(sizes) - 1):
                raise ValueError("Unexpected assembly length")
        yield dict(
            task=r["task"],
            file=path,
            sha256=r["sha256"],
            speaker=None,
            parents=r["sourceSha256"],
            pinyin=r["actual"],
            cuts=cuts(sizes),
            tones=r["toneRequired"],
        )


def groups(rows):
    by_speaker = defaultdict(list)
    for r in rows:
        if (
            r["split"] == "calibration"
            and r["label"] == "unanimous-correct"
            and not (r["alignmentWarning"] or r["invalid"])
        ):
            by_speaker[r["speaker"]].append(r)
    for _, group in sorted(by_speaker.items()):
        group.sort(
            key=lambda r: hashlib.sha256(("spec027-ablate:" + r["sha256"]).encode()).hexdigest()
        )
        size = 2
        while len(group) >= 2:
            n = min(size, len(group))
            yield group[:n]
            del group[:n]
            size = 2 if size == 4 else size + 1


def assembled(root, folder):
    from pinyin_matcher.task27_features import corpus

    folder.mkdir(parents=True, exist_ok=True)
    records = []
    for group in groups(corpus(root)):
        audio = []
        for r in group:
            if fingerprint(r["file"]) != r["sha256"]:
                raise ValueError("Changed clip")
            with wave.open(str(r["file"])) as f:
                if f.getparams()[:3] != (1, 2, 16000):
                    raise ValueError("Unexpected audio format")
                audio.append(f.readframes(f.getnframes()))
        parents = [r["sha256"] for r in group]
        key = hashlib.sha256("".join(parents).encode()).hexdigest() + ".wav"
        with wave.open(str(folder / key), "wb") as f:
            f.setparams((1, 2, 16000, 0, "NONE", ""))
            f.writeframes(bytes(PAD * 2) + bytes(GAP * 2).join(audio) + bytes(PAD * 2))
        records.append(
            dict(
                task="assembled",
                file=key,
                sha256=fingerprint(folder / key),
                speaker=group[0]["speaker"],
                parents=parents,
                originalSentences=[r["parent"] for r in group],
                pinyin=[r["pinyin"][0] for r in group],
                cuts=cuts([len(x) // 2 for x in audio]),
                tones=[True] * len(group),
            )
        )
    (folder / "manifest.json").write_text(json.dumps(records, sort_keys=True))
    return [dict(r, file=folder / r["file"]) for r in records]


def inspect_row(row, logits, alphabet, vocab):
    from pinyin_matcher.task27_evaluate import changes, decide, greedy, score
    from pinyin_matcher.task27_features import tokens

    expected = tokens(row)
    path, peak = greedy(logits, alphabet)
    bounds = [0, *[(v + 479) // 480 for v in row["cuts"]], len(logits)]
    segments = [logits[a:b] for a, b in zip(bounds[:-1], bounds[1:], strict=True)]
    local = [greedy(segment, alphabet) for segment in segments]
    states = [
        decide(seq, p, expected[3 * i : 3 * i + 3], [row["tones"][i]])
        for i, (seq, p) in enumerate(local)
    ]
    known = "uncertain" if "uncertain" in states else "retry" if "retry" in states else "matched"
    outcomes = dict(free=decide(path, peak, expected, row["tones"]), known=known)
    alternatives = list(dict.fromkeys(changes(expected)))
    free = score(logits, [expected] + [s for _, s in alternatives], vocab)
    known_scores = defaultdict(list)
    # A dropped step competes against all blanks in its own window.
    # A repeat competes against two identical phones in that window.
    last = {}
    previous = None
    for j, segment in enumerate(segments):
        index = 3 * j
        current = expected[index : index + 3]
        options = [current, (), current * 2]
        for k in (index - 3, index + 3):
            if 0 <= k < len(expected):
                options.append(expected[k : k + 3])
        tone_start = len(options)
        options.extend(current[:2] + ("T:" + t,) for t in "1234" if "T:" + t != current[-1])
        probs = score(segment, options, vocab)
        known_scores["delete"].append(probs[1] >= probs[0])
        known_scores["repeat"].append(probs[2] >= probs[0])
        known_scores["tone"].append(any(b >= probs[0] for b in probs[tone_start:]))
        if j > 0 and current != previous:
            prev = options.index(previous)
            known_scores["swap"].append(probs[prev] + last[current] >= probs[0] + last[previous])
        last = dict(zip(options, probs, strict=True))
        previous = current
    for kind, trials in known_scores.items():
        outcomes["known/" + kind] = any(trials)
        outcomes["free/" + kind] = any(
            b >= free[0] for (k, _), b in zip(alternatives, free[1:], strict=True) if k == kind
        )
    return outcomes


def compare(root, prompts, model_folder):
    import torch

    from pinyin_matcher.task27_evaluate import infer, rate, summary
    from pinyin_matcher.task27_features import features
    from pinyin_matcher.task27_train import Acoustic

    torch.set_num_threads(4)
    context = json.loads((model_folder / "diagnostic.json").read_text())
    if fingerprint(model_folder / "best.pt") != context["model"]["model"]:
        raise ValueError("Unexpected model")
    vocab = json.loads((model_folder / "config.json").read_text())["vocab"]
    alphabet = {v: k for k, v in vocab.items()}
    model = Acoustic(len(vocab) + 1)
    model.load_state_dict(
        torch.load(model_folder / "best.pt", map_location="cpu", weights_only=True)
    )
    model.eval()
    data = root / "boundary-probes"
    rows = [*standard_rows(prompts), *assembled(root, data)]
    for row in rows:
        if fingerprint(row["file"]) != row["sha256"]:
            raise ValueError("Wrong audio digest")
        row["x"], _ = features(row["file"])
    result = defaultdict(lambda: defaultdict(list))
    with torch.inference_mode():
        outputs = infer(model, rows)
        for row in rows:
            events = inspect_row(row, outputs[row["sha256"]], alphabet, vocab)
            for k, v in events.items():
                result[row["task"]][k].append(
                    dict(
                        outcome=v,
                        speaker=row["speaker"],
                        sha256=row["sha256"],
                        parents=row["parents"],
                    )
                )
    report = {
        task: {
            k: rate(records, True) if "/" in k else summary(records)
            for k, records in values.items()
        }
        for task, values in result.items()
    }
    report["inputs"] = {
        p.name: fingerprint(p)
        for p in [
            model_folder / "best.pt",
            prompts / "lengths.json",
            data / "manifest.json",
            Path(__file__),
        ]
    }
    (model_folder / "boundaries.json").write_text(json.dumps(report, indent=2, sort_keys=True))
    print("Assembly diagnostics", len(rows))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("prompts", type=Path)
    p.add_argument("--model", type=Path)
    p.add_argument("--root", type=Path, default=Path("private/task27data"))
    args = p.parse_args()
    if args.model:
        compare(args.root, args.prompts, args.model)
    else:
        standard_lengths(args.prompts)
