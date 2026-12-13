"""Explicit offline-research data preparation. Never imported by the app."""

import argparse
import hashlib
import json
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pinyin_matcher.catalog import fingerprint
from pinyin_matcher.pretrained_aishell3 import CONFIG, audio_header, fetch_verified, parse_content

INDEX_SHA = "12c3234216d446048890bd8e77af3307bf559f6b1d3445a0a320be0f99480757"


def plan(folder: Path):
    cfg = json.loads(CONFIG.read_text())
    index = folder / "revision-api.json"
    info = json.loads(index.read_text())
    # Only immutable file identities are pinned. Download counters can change.
    files = sorted(
        (i["rfilename"], i["size"], i["lfs"]["sha256"])
        for i in info["siblings"]
        if i["rfilename"].startswith("train/wav/") and i["rfilename"].endswith(".wav")
    )
    if hashlib.sha256(json.dumps(files, separators=(",", ":")).encode()).hexdigest() != INDEX_SHA:
        raise ValueError("Unexpected AISHELL index")
    if info["sha"] != cfg["revision"]:
        raise ValueError("Unexpected revision")
    for record in cfg["metadataFiles"]:
        if fingerprint(folder / "metadata" / record["localName"]) != record["sha256"]:
            raise ValueError("Invalid AISHELL metadata")
    lines = (folder / "metadata/train-content.txt").read_text()
    labels = parse_content(lines)
    ages = {
        s.split()[0]: s.split()[1]
        for s in (folder / "metadata/spk-info.txt").read_text().splitlines()
        if s and not s.startswith("#")
    }
    groups = defaultdict(list)
    for row in info["siblings"]:
        path = row["rfilename"]
        if path.startswith("train/wav/") and path.endswith(".wav"):
            speaker = path.split("/")[2]
            if ages[speaker] in {"B", "C", "D"}:
                groups[speaker].append(row)
    old = {f["path"].split("/")[2] for f in cfg["files"]}

    def order(x):
        return hashlib.sha256(f"spec027-1:{x}".encode()).hexdigest()

    fresh = sorted([s for s in groups if s not in old and len(groups[s]) == 100], key=order)
    if len(fresh) < 60 or len(old) != 20:
        raise ValueError("Inventory incomplete")
    roles = [
        ("train", sorted(old), 100),
        ("dev", fresh[:10], 25),
        ("holdout", fresh[10:20], 25),
        ("train", fresh[20:60], 30),
    ]
    records = []
    for role, speakers, n in roles:
        for i in range(n):
            for speaker in speakers:
                entry = sorted(groups[speaker], key=lambda v: order(v["rfilename"]))[i]
                path = entry["rfilename"]
                records.append(
                    dict(
                        path=path,
                        speaker=speaker,
                        split=role,
                        sha256=entry["lfs"]["sha256"],
                        bytes=entry["size"],
                        pinyin=labels[Path(path).name]["pinyin"],
                    )
                )
    if len({r["sha256"] for r in records}) != len(records):
        raise ValueError("Duplicate recording")
    return records


def prepare(root: Path, download: bool):
    records = plan(root)
    cfg = json.loads(CONFIG.read_text())
    base = cfg["downloadBase"] + cfg["revision"] + "/"
    manifest = root / "selection.json"
    rendered = json.dumps(records, sort_keys=True)
    if manifest.exists() and manifest.read_text() != rendered:
        raise ValueError("Selection changed")
    manifest.write_text(rendered)

    def get(r):
        dest = root / "raw" / r["path"]
        for attempt in range(3):
            try:
                if not download and not dest.is_file():
                    return False
                fetch_verified(base + r["path"], r, dest)
                header = audio_header(dest)
                return (header["sampleRate"], header["channels"], header["sampleWidthBytes"]) == (
                    44100,
                    1,
                    2,
                )
            except OSError:
                time.sleep(1 + attempt)
        return False

    failed = []
    start = time.monotonic()
    with ThreadPoolExecutor(8) as pool:
        for n, (r, ok) in enumerate(zip(records, pool.map(get, records), strict=True), 1):
            if not ok:
                failed.append(r["path"])
            if n % 50 == 0:
                print(n, len(failed), round(time.monotonic() - start, 1), flush=True)
    (root / "missing.json").write_text(json.dumps(failed))
    if failed:
        raise ValueError(f"{len(failed)} missing or invalid recordings")
    print(fingerprint(manifest))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--download", action="store_true")
    args = p.parse_args()
    prepare(args.root, args.download)
