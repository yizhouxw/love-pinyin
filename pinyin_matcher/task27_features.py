"""Offline feature preparation for the first SPEC-027 experiment."""

import argparse
import json
import wave
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from pathlib import Path

import numpy as np
from pypinyin.style._utils import get_finals, get_initials
from scipy.signal import resample_poly
from torchaudio.functional import melscale_fbanks

from pinyin_matcher.catalog import ROOT, fingerprint
from pinyin_matcher.pitch_swift import HOP_LENGTH, SwiftPitch
from pinyin_matcher.task27_source import plan

OMPAL_V2 = "2e1259602b83a2d1445f8a58dfba28c21d2e83213993fc6cdb3b4fbc38ceff01"
APICAL = json.loads((ROOT / "content/pronunciation-rules.json").read_text())["apicalRimes"]


@lru_cache
def parts(phone):
    base = phone[:-1].replace("v", "ü")
    suffix = base.endswith("r") and base != "er"
    if suffix:
        base = base[:-1]
    onset = get_initials(base, True)
    rime = get_finals(base, True)
    if not rime or phone[-1] not in "12345":
        raise ValueError("Unsupported pinyin: " + phone)
    rime = APICAL.get(f"{onset}:{rime}", rime)
    return ("I:" + onset, "F:" + rime + ("+r" if suffix else ""), "T:" + phone[-1])


def tokens(row):
    return tuple(t for p in row["pinyin"] for t in parts(p))


def corpus(root):
    rows = plan(root / "aishell3")
    if (root / "aishell3/selection.json").read_text() != json.dumps(rows, sort_keys=True):
        raise ValueError("Unfrozen AISHELL selection")
    for row in rows:
        row["file"] = root / "aishell3/raw" / row["path"]
        row["origin"] = "aishell3"
    manifest = root / "ompal/manifest.json"
    if fingerprint(manifest) != OMPAL_V2:
        raise ValueError("Expected pinned non-test OMPAL v2 clips")
    for i in json.loads(manifest.read_text())["items"]:
        if i["split"] == "diagnostic":
            continue
        if i["split"] not in {"train", "calibration"}:
            raise ValueError("Unexpected split")
        weak = i["labelPolicyFlags"] or i["expertLabel"] == "ambiguous"
        label = "unknown" if weak else i["expertLabel"]
        bad = i["placeholder"] or bool(i["numericalQualityFlags"])
        if i["split"] == "train" and (label != "unanimous-correct" or bad or i["alignmentFlags"]):
            continue
        rows.append(
            dict(
                file=root / "ompal" / i["file"],
                sha256=i["sha256"],
                parent=i["parentSha256"],
                speaker=i["speakerId"],
                pinyin=[i["syllable"]],
                split=i["split"],
                label=label,
                invalid=bad,
                alignmentWarning=bool(i["alignmentFlags"]),
                origin="ompal",
                components=i["componentExpertLabels"],
            )
        )
    seen = {}
    for row in rows:
        for key in (row["speaker"], row["sha256"], row.get("parent", row["sha256"])):
            if seen.setdefault(key, row["split"]) != row["split"]:
                raise ValueError("Speaker or recording leakage")
    return rows


@lru_cache
def pitch_model():
    return SwiftPitch(ROOT / "models/matcher-pitch-swift/model.onnx")


@lru_cache
def filters():
    return melscale_fbanks(257, 40, 7800, 64, 16000).numpy()


def features(path):
    with wave.open(str(path)) as f:
        rate = f.getframerate()
        if f.getsampwidth() != 2 or f.getnchannels() != 1 or rate not in (44100, 16000):
            raise ValueError("Expected mono PCM16")
        wav = np.frombuffer(f.readframes(f.getnframes()), dtype="<i2")
        if len(wav) != f.getnframes() or len(wav) < rate // 10:
            raise ValueError("Incomplete recording")
    audio = wav.astype("f") / 32768
    if rate == 44100:
        audio = resample_poly(audio, 160, 441)
    audio *= 0.1 / max(float(np.sqrt(np.mean(audio**2))), 0.001)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(audio, (200, 200)), 400)[::160]
    spec = np.abs(np.fft.rfft(frames * np.hanning(400).astype("f"), 512)) ** 2
    logmel = np.log(spec @ filters() + 1e-5)
    energy = np.log(np.mean(frames**2, axis=1) + 1e-7)
    f0, conf = pitch_model().session.run(
        ["pitch", "confidence"],
        dict(audio=audio[None], fmin=np.array(46.875, dtype="f"), fmax=np.array(1000, dtype="f")),
    )
    times = np.arange(len(frames)) * 160 / HOP_LENGTH
    freq, score = (np.interp(times, np.arange(t.shape[1]), t[0]) for t in (f0, conf))
    voiced = (score > 0.75) & (energy > -11)
    hz = np.log2(freq.clip(55, 650))
    relative = (hz - np.median(hz[voiced])) if voiced.any() else np.zeros_like(hz)
    out = np.column_stack(
        [logmel / 4, (energy + 6) / 4, score, (hz - 7.4) * voiced, relative * voiced * 4]
    ).astype("f")
    if not np.isfinite(out).all():
        raise ValueError("Invalid features")
    return out, len(audio)


def select_rows(rows, baseline):
    if not baseline:
        return rows
    # Preserve the old 20 speakers, use the same new dev set in both experiments.
    from pinyin_matcher.pretrained_aishell3 import CONFIG

    originals = {f["sha256"] for f in json.loads(CONFIG.read_text())["files"]}
    return [
        r
        for r in rows
        if (
            r["split"] == "dev"
            or (r["split"] == "train" and (r["origin"] == "ompal" or r["sha256"] in originals))
        )
    ]


def prepare(root, baseline=False):
    output = root / "features-v1"
    output.mkdir(exist_ok=True)
    rows = select_rows(corpus(root), baseline)

    def get(i):
        if i.get("invalid"):
            return None
        if fingerprint(i["file"]) != i["sha256"]:
            raise ValueError("Recording digest mismatch")
        dest = output / (i["sha256"] + ".npy")
        vector, _ = features(i["file"])
        with dest.with_suffix(".tmp").open("wb") as f:
            np.save(f, vector)
        dest.with_suffix(".tmp").replace(dest)
        return dest.name, fingerprint(dest)

    cache = {}
    with ThreadPoolExecutor(6) as pool:
        for n, result in enumerate(pool.map(get, rows), 1):
            if result:
                cache[result[0]] = result[1]
            if n % 500 == 0:
                print(n, len(cache), flush=True)
    (output / manifest_name(baseline)).write_text(json.dumps(cache, sort_keys=True))


def manifest_name(baseline):
    return "baseline.json" if baseline else "hashes.json"


def load_features(root, rows, baseline=False):
    folder = root / "features-v1"
    hashes = json.loads((folder / manifest_name(baseline)).read_text())
    for row in rows:
        if row.get("invalid"):
            continue
        name = row["sha256"] + ".npy"
        path = folder / name
        if fingerprint(path) != hashes[name]:
            raise ValueError("Feature digest mismatch")
        row["x"] = np.load(path, allow_pickle=False)
    return rows


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--baseline", action="store_true")
    args = p.parse_args()
    prepare(args.root, args.baseline)
