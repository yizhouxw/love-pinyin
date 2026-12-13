"""Exploratory second-stage training. Only the training partition can supply PCM."""

import argparse
import json
import time
import wave
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from random import Random

import numpy as np
import torch
from torch.nn.utils.rnn import pad_sequence

from pinyin_matcher.catalog import fingerprint
from pinyin_matcher.task27_features import corpus, features, load_features
from pinyin_matcher.task27_train import Acoustic, alignment_loss, batches, inputs

SEED = 270014


def mix(clips, rng):
    vectors = [np.zeros(rng.randint(0, 5200))]
    bounds = []
    for i, c in enumerate(clips):
        if (
            c["split"] != "train"
            or c["origin"] != "ompal"
            or c["label"] != "unanimous-correct"
            or c["alignmentWarning"]
            or c["invalid"]
        ):
            raise ValueError("Ineligible waveform")
        if i:
            gap = rng.randint(640, 3880)
            bounds.append(sum(map(len, vectors)) + gap // 2)
            vectors.append(np.zeros(gap))
        pcm = c["pcm"]
        vectors.append(pcm * rng.uniform(0.65, 1.2))
    vectors.append(np.zeros(rng.randint(0, 5200)))
    return np.rint(np.concatenate(vectors)).clip(-32768, 32767).astype("<i2"), bounds


def generate(root, training):
    rng = Random(SEED)
    pools = defaultdict(list)
    for r in training:
        if r["split"] != "train":
            raise ValueError("Wrong split")
        if r["origin"] == "ompal":
            if fingerprint(r["file"]) != r["sha256"]:
                raise ValueError("Invalid original")
            with wave.open(str(r["file"])) as reader:
                if reader.getparams()[:3] != (1, 2, 16000):
                    raise ValueError("Invalid PCM format")
                pcm = np.frombuffer(reader.readframes(reader.getnframes()), dtype="<i2")
            pools[r["speaker"]].append(dict(r, pcm=pcm))
    folder = root / "adapt-wave"
    folder.mkdir(exist_ok=False)

    def create(i):
        local = Random(rng_seeds[i])
        speaker = local.choice(sorted(pools))
        clips = local.choices(pools[speaker], k=1 + i % 4)
        if len(clips) > 1 and local.random() < 0.20:
            k = local.randint(1, len(clips) - 1)
            clips[k] = clips[k - 1]
        audio, cuts = mix(clips, local)
        path = folder / (str(i) + ".wav")
        with wave.open(str(path), "wb") as wav:
            wav.setparams((1, 2, 16000, 0, "NONE", ""))
            wav.writeframes(audio.tobytes())
        return dict(
            pinyin=[r["pinyin"][0] for r in clips],
            cuts=cuts,
            speaker=speaker,
            file=path.name,
            sha256=fingerprint(path),
            parents=[r["sha256"] for r in clips],
        )

    rng_seeds = [rng.getrandbits(64) for _ in range(6000)]
    with ThreadPoolExecutor(6) as workers:
        rows = list(workers.map(create, range(6000)))
    if len(set(r["sha256"] for r in rows)) != len(rows):
        raise ValueError("Duplicate augmentation")
    (folder / "manifest.json").write_text(json.dumps(rows, sort_keys=True))


def prepared(root, training):
    folder = root / "adapt-wave"
    if (
        fingerprint(folder / "manifest.json")
        != "9281845d9d1fd085c01c818bcd54d343f7f7957e2b972d8e584fecba26544ac0"
    ):
        raise ValueError("Unexpected adaptation manifest")
    valid = {r["sha256"]: r for r in training if r["origin"] == "ompal" and r["split"] == "train"}

    def load(row):
        originals = [valid[sha] for sha in row["parents"]]
        if {o["speaker"] for o in originals} != {row["speaker"]} or [
            o["pinyin"][0] for o in originals
        ] != row["pinyin"]:
            raise ValueError("Lineage mismatch")
        path = folder / row["file"]
        if fingerprint(path) != row["sha256"]:
            raise ValueError("Augmentation digest mismatch")
        row["x"], _ = features(path)
        return row

    with ThreadPoolExecutor(6) as workers:
        return list(workers.map(load, json.loads((folder / "manifest.json").read_text())))


def segmented_loss(logits, lengths, batch, vocab):
    whole = alignment_loss(logits, lengths, batch, vocab)
    chunks, labels = [], []
    for i, r in enumerate(batch):
        if not r.get("cuts"):
            continue
        ends = [0, *[(n + 479) // 480 for n in r["cuts"]], int(lengths[i])]
        for a, b, p in zip(ends[:-1], ends[1:], r["pinyin"], strict=True):
            chunks.append(logits[i, a:b])
            labels.append({"pinyin": [p]})
    if not chunks:
        return whole
    local = alignment_loss(
        pad_sequence(chunks, batch_first=True), torch.tensor(list(map(len, chunks))), labels, vocab
    )
    return 0.55 * whole + 0.45 * local


def adapt(root, source, dest):
    torch.set_num_threads(6)
    torch.manual_seed(SEED)
    rng = Random(SEED)
    meta = json.loads((source / "config.json").read_text())
    vocab = meta["vocab"]
    history = json.loads((source / "history.json").read_text())
    if fingerprint(source / "best.pt") != min(history, key=lambda h: h["dev"])["model"] or meta[
        "data"
    ] != fingerprint(root / "features-v1/hashes.json"):
        raise ValueError("Base model mismatch")
    rows = load_features(root, [r for r in corpus(root) if r["split"] in ("train", "dev")])
    train = [r for r in rows if r["split"] == "train"]
    dev = [r for r in rows if r["split"] == "dev"]
    print("Preparing", len(train), flush=True)
    if not (root / "adapt-wave").exists():
        generate(root, train)
    extra = prepared(root, train)
    print("Generated", len(extra), flush=True)
    dest.mkdir(exist_ok=False)
    meta.update(
        base=fingerprint(source / "best.pt"),
        epochs=6,
        seed=SEED,
        extraPerEpoch=len(extra),
        extra=fingerprint(root / "adapt-wave/manifest.json"),
    )
    (dest / "config.json").write_text(json.dumps(meta, sort_keys=True))
    model = Acoustic(len(vocab) + 1)
    model.load_state_dict(torch.load(source / "best.pt", map_location="cpu", weights_only=True))
    model.to("mps")
    opt = torch.optim.AdamW(model.parameters(), lr=0.00018, betas=(0.9, 0.98))
    start = time.monotonic()
    best = float("inf")
    reports = []
    for epoch in range(meta["epochs"]):
        model.train()
        total = 0
        opt.param_groups[0]["lr"] = 0.00018 * (1 - 0.8 * epoch / 5)
        for batch, edge in batches(train + extra, rng):
            x, steps = inputs(batch, edge, rng)
            opt.zero_grad(set_to_none=True)
            logits = model(x.to("mps"), steps.to("mps")).cpu()
            loss = segmented_loss(logits, steps, batch, vocab)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 5.0, error_if_nonfinite=True)
            opt.step()
            total += loss.item() * len(batch)
        model.eval()
        validation = 0
        with torch.no_grad():
            for batch, edge in batches(dev):
                x, steps = inputs(batch, edge)
                logits = model(x.to("mps"), steps.to("mps")).cpu()
                validation += alignment_loss(logits, steps, batch, vocab).item() * len(batch)
        report = dict(
            epoch=epoch + 1,
            training=total / (len(train) + len(extra)),
            dev=validation / len(dev),
            seconds=time.monotonic() - start,
        )
        if report["dev"] < best:
            best = report["dev"]
            torch.save(model.state_dict(), dest / "best.pt")
            report["model"] = fingerprint(dest / "best.pt")
        reports.append(report)
        (dest / "history.json").write_text(json.dumps(reports, indent=2))
        print(report, flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("source", type=Path)
    p.add_argument("dest", type=Path)
    args = p.parse_args()
    adapt(args.root, args.source, args.dest)
