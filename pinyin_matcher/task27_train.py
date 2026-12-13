"""Research-only target-independent acoustic training, using unlocked training rows only."""

import argparse
import json
import math
import time
from collections import defaultdict
from pathlib import Path
from random import Random

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

from pinyin_matcher.catalog import fingerprint
from pinyin_matcher.task27_features import corpus, load_features, manifest_name, select_rows, tokens

SEED = 270013
WIDTH = 192


class Block(nn.Module):
    """Macaron FFNs, self-attention and local depthwise convolution. No time-wise batch stats."""

    def __init__(self, d):
        super().__init__()

        def feedforward():
            return nn.Sequential(
                nn.LayerNorm(d),
                nn.Linear(d, 2 * d),
                nn.SiLU(),
                nn.Dropout(0.1),
                nn.Linear(2 * d, d),
                nn.Dropout(0.1),
            )

        self.start = feedforward()
        self.query = nn.Sequential(nn.LayerNorm(d), nn.Linear(d, 3 * d))
        self.project = nn.Sequential(nn.Linear(d, d), nn.Dropout(0.1))
        self.gate = nn.Sequential(nn.LayerNorm(d), nn.Linear(d, 2 * d), nn.GLU())
        self.conv = nn.Conv1d(d, d, 9, padding=4, groups=d)
        self.mix = nn.Sequential(nn.LayerNorm(d), nn.SiLU(), nn.Linear(d, d), nn.Dropout(0.1))
        self.end = feedforward()
        self.norm = nn.LayerNorm(d)

    def forward(self, x, valid):
        batch, time_steps, width = x.shape
        x = x + 0.5 * self.start(x)
        q, k, v = (
            self.query(x)
            .reshape(batch, time_steps, 3, 4, width // 4)
            .permute(2, 0, 3, 1, 4)
            .unbind(0)
        )
        att = F.scaled_dot_product_attention(q, k, v, attn_mask=valid[:, None, None, :])
        x = x + self.project(att.transpose(1, 2).reshape_as(x))
        local = self.gate(x) * valid.unsqueeze(-1)
        x = x + self.mix(self.conv(local.transpose(1, 2)).transpose(1, 2))
        return self.norm(x + 0.5 * self.end(x))


class Acoustic(nn.Module):
    def __init__(self, n, width=WIDTH, layers=8):
        super().__init__()
        self.front = nn.Conv1d(68, width, 7, stride=3, padding=3)
        self.encoder = nn.ModuleList(Block(width) for _ in range(layers))
        self.head = nn.Linear(width, n)

    def forward(self, x, lengths):
        h = self.front(x.transpose(1, 2)).transpose(1, 2)
        valid = torch.arange(h.size(1), device=h.device)[None, :] < lengths[:, None]
        for layer in self.encoder:
            h = layer(h, valid)
        return self.head(h)


def make_sequences(train, rng, count):
    groups = defaultdict(list)
    for r in train:
        if r["split"] != "train":
            raise ValueError("Augmentation only permitted for training")
        if r["origin"] == "ompal":
            groups[r["speaker"]].append(r)
    rows = []
    for _ in range(count):
        speaker = rng.choice(sorted(groups))
        clips = rng.choices(groups[speaker], k=rng.randint(2, 4))
        arrays = []
        for c in clips:
            if arrays:
                gap = np.zeros((rng.randint(4, 22), 68), dtype=np.float32)
                gap[:, :65] = -2.5
                arrays.append(gap)
            arrays.append(c["x"])
        rows.append(
            dict(
                x=np.concatenate(arrays),
                speaker=speaker,
                pinyin=[p for c in clips for p in c["pinyin"]],
                parents=[c["sha256"] for c in clips],
            )
        )
    return rows


def batches(rows, rng=None):
    bins = defaultdict(list)
    for row in rows:
        n = len(row["x"])
        edge = next(k for k in (60, 120, 210, 300, 420, 540, 720, 900, 1200, 1800) if k >= n)
        bins[edge].append(row)
    result = []
    for edge, group in bins.items():
        if rng:
            rng.shuffle(group)
        size = min(128, 18000 // edge)
        result.extend((group[i : i + size], edge) for i in range(0, len(group), size))
    if rng:
        rng.shuffle(result)
    return result


def inputs(rows, edge, rng=None):
    x = np.zeros((len(rows), edge, 68), dtype=np.float32)
    for i, row in enumerate(rows):
        data = row["x"]
        x[i, : len(data)] = data
        if rng:
            start = rng.randrange(59)
            x[i, : len(data), start : start + rng.randrange(7)] = 0
            start = rng.randrange(len(data))
            x[i, start : start + rng.randrange(min(10, len(data) // 8) + 1)] = 0
    return torch.from_numpy(x), torch.tensor([(len(r["x"]) + 2) // 3 for r in rows])


def alignment_loss(logits, steps, rows, vocab):
    labels = [[vocab[t] for t in tokens(r)] for r in rows]
    lengths = torch.tensor([len(v) for v in labels])
    if torch.any(lengths > steps):
        raise ValueError("CTC target longer than input")
    target = torch.tensor([i for sample in labels for i in sample])
    return F.ctc_loss(logits.log_softmax(2).transpose(0, 1), target, steps, lengths)


def train(root, dest, epochs, device, baseline=False):
    start = time.monotonic()
    dest.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(6)
    torch.manual_seed(SEED)
    rng = Random(SEED)
    rows = select_rows(corpus(root), baseline)
    rows = load_features(root, [r for r in rows if r["split"] in ("train", "dev")], baseline)
    training = [r for r in rows if r["split"] == "train"]
    dev = [r for r in rows if r["split"] == "dev"]
    vocab = {t: i + 1 for i, t in enumerate(sorted({t for r in training for t in tokens(r)}))}
    model = Acoustic(len(vocab) + 1).to(device)
    opt = torch.optim.AdamW(model.parameters(), betas=(0.9, 0.98), weight_decay=0.01)
    metadata = dict(
        vocab=vocab,
        seed=SEED,
        train=len(training),
        dev=len(dev),
        device=device,
        torch=str(torch.__version__),
        epochs=epochs,
        parameters=sum(p.numel() for p in model.parameters()),
        data=fingerprint(root / "features-v1" / manifest_name(baseline)),
        selection=fingerprint(root / "aishell3/selection.json"),
        extraPerEpoch=1500,
    )
    print(metadata, flush=True)
    (dest / "config.json").write_text(json.dumps(metadata, sort_keys=True))
    best = math.inf
    history = []
    generated = set()
    for epoch in range(epochs):
        model.train()
        extra = make_sequences(training, rng, 1500)
        generated.update(tuple(r["parents"]) for r in extra)
        schedule = batches(training + extra, rng)
        total = 0
        for step, (batch, edge) in enumerate(schedule):
            t = (epoch + step / len(schedule)) / epochs
            lr = 0.0012 * min(1, (0.002 + t) * 10) * (0.15 + 0.85 * (1 + math.cos(math.pi * t)) / 2)
            opt.param_groups[0]["lr"] = lr
            x, steps = inputs(batch, edge, rng)
            opt.zero_grad(set_to_none=True)
            logits = model(x.to(device), steps.to(device)).cpu()
            loss = alignment_loss(logits, steps, batch, vocab)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5.0, error_if_nonfinite=True)
            opt.step()
            total += loss.item() * len(batch)
            if step % 50 == 0:
                print(
                    epoch + 1,
                    step,
                    len(schedule),
                    round(loss.item(), 4),
                    round(time.monotonic() - start, 1),
                    flush=True,
                )
        model.eval()
        validation = 0
        with torch.no_grad():
            for batch, edge in batches(dev):
                x, steps = inputs(batch, edge)
                logits = model(x.to(device), steps.to(device)).cpu()
                validation += alignment_loss(logits, steps, batch, vocab).item() * len(batch)
        record = dict(
            epoch=epoch + 1,
            training=total / (len(training) + len(extra)),
            dev=validation / len(dev),
            seconds=time.monotonic() - start,
            uniqueCompositions=len(generated),
        )
        if record["dev"] < best:
            best = record["dev"]
            torch.save(model.state_dict(), dest / "best.pt")
            record["model"] = fingerprint(dest / "best.pt")
        print(record, flush=True)
        history.append(record)
        (dest / "history.json").write_text(json.dumps(history, indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("dest", type=Path)
    p.add_argument("--epochs", type=int, default=14)
    p.add_argument("--device", choices=["mps", "cpu"], default="mps")
    p.add_argument("--baseline", action="store_true")
    args = p.parse_args()
    train(args.root, args.dest, args.epochs, args.device, args.baseline)
