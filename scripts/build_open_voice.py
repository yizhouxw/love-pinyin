"""Offline, reproducible generation of redistributable Chinese narration (not pinyin)."""

import argparse
import hashlib
import json
import os
import shutil
import wave
from pathlib import Path

import numpy as np

from server import learning_audio

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "content" / "voice-build.json"


def high_register(samples: np.ndarray, rate: int) -> bool:
    """Screen sustained register outliers in this fixed adult voice, allowing Mandarin tones."""
    width = rate * 40 // 1000
    hop = rate // 100
    if len(samples) < width:
        return False
    frames = np.lib.stride_tricks.sliding_window_view(samples, width)[::hop]
    centered = frames - frames.mean(axis=1, keepdims=True)
    rms = np.sqrt((centered**2).mean(axis=1))
    windowed = centered * np.hanning(width)
    spectrum = np.fft.rfft(windowed, n=2 * width)
    ac = np.fft.irfft(abs(spectrum) ** 2, n=2 * width)
    ac /= np.maximum(ac[:, :1], 1e-12)
    low, high = rate // 530, rate // 95
    peaks = ac[:, low : high + 1]
    peaks = np.where(
        (peaks > ac[:, low - 1 : high]) & (peaks >= ac[:, low + 1 : high + 2]), peaks, 0
    )
    strength = peaks.max(axis=1)
    voiced = (strength > 0.60) & (rms > max(0.004, 0.06 * rms.max()))
    if voiced.sum() < 20:
        return False
    hz = rate / (low + np.argmax(peaks >= strength[:, None] * 0.95, axis=1))
    median = np.median(hz[voiced])
    if median > 380 or (len(samples) >= 1.8 * rate and median > 330):
        return True
    # Compare voiced portions of 1.2-second windows across the same utterance.
    registers = [
        np.median(hz[i : i + 120][voiced[i : i + 120]])
        for i in range(0, len(hz) - 119, 30)
        if voiced[i : i + 120].sum() >= 60
    ]
    return bool(registers and min(registers) < 255 and max(registers) > 365)


def create_engine(model: Path, config: dict):
    # Local paths plus offline flags prevent implicit tokenizer/model downloads.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    import mlx.core as mx
    from mlx_audio.tts.utils import load_model

    tts = load_model(model)

    def synthesize(text: str):
        seed = (config["seed"] + int(learning_audio.text_digest(text)[:8], 16)) % (2**32)
        # A short prompt can occasionally produce many seconds of unrelated speech.
        # Retry with deterministic seeds before any sample reaches the asset cache.
        max_seconds = max(2.4, len(text.strip()) * 0.78 + 1.65)
        token_limit = min(config["generation"]["max_tokens"], int(max_seconds * 12.5) + 2)
        for attempt in range(5):
            generation = {**config["generation"], "max_tokens": token_limit}
            if attempt:
                # A nearly greedy decode can loop on short Chinese prompts.
                generation["temperature"] = max(generation["temperature"], 0.7)
                generation["top_k"] = 50
                generation["top_p"] = 1.0
            mx.random.seed((seed + attempt) % (2**32))
            chunks = list(
                tts.generate_custom_voice(
                    text=text,
                    speaker=config["speaker"],
                    language=config["language"],
                    instruct=config["instruct"],
                    **generation,
                )
            )
            mx.clear_cache()
            if not chunks or sum(c.token_count for c in chunks) >= token_limit:
                continue
            rates = {chunk.sample_rate for chunk in chunks}
            if len(rates) != 1:
                raise ValueError("Inconsistent synthesized sample rates")
            rate = rates.pop()
            samples = np.concatenate([np.asarray(chunk.audio) for chunk in chunks])
            if len(samples) <= rate * max_seconds and not high_register(samples, rate):
                return samples, rate
        raise ValueError("Empty/truncated, overlong or out-of-register synthesized speech")

    return synthesize


def generate(
    output: Path, model_dir: Path, limit: int | None = None, shard: int = 0, shards: int = 1
) -> dict:
    if shards < 1 or not 0 <= shard < shards:
        raise ValueError("Invalid generation shard")

    config = json.loads(CONFIG.read_text())
    model = model_dir / config["directory"]
    for name, digest in config["files"].items():
        path = (model / name).resolve(strict=True)
        if (
            model.resolve() not in path.parents
            or hashlib.file_digest(path.open("rb"), "sha256").hexdigest() != digest
        ):
            raise ValueError(f"TTS model digest mismatch: {name}")
    synthesize = {}
    sentence_config = {
        **config,
        "instruct": json.loads((ROOT / "content/sentence-voice-build.json").read_text())[
            "instruct"
        ],
    }
    scripts = learning_audio.narration_scripts()
    expected = learning_audio.expected_assets()
    output.mkdir(parents=True, exist_ok=True)
    (output / "narration").mkdir(exist_ok=True)
    assets = []
    seen = {}
    generated = 0
    bundled = learning_audio.read_manifest()
    for asset_id, text in scripts.items():
        selected_config = sentence_config if asset_id.startswith("daily-sentence-") else config
        key = learning_audio.text_digest(
            json.dumps(
                {"config": selected_config, "text": text}, sort_keys=True, ensure_ascii=False
            )
        )
        # Selected masters retain contextual readings, complete takes and paced game cues.
        # Their filenames are the SHA256 of the finished audio.
        take = bundled.get(asset_id, {})
        selected = (
            asset_id.startswith(
                (
                    "word-say-",
                    "word-text-",
                    "word-title-",
                    "daily-example-",
                    "daily-word-",
                    "daily-sentence-",
                    "ui-shop-sentence-",
                    "ui-sky-word-",
                    "ui-sky_",
                )
            )
            and take.get("textSha256") == learning_audio.text_digest(text)
            and take.get("file") == f"narration/{take.get('sha256')}.wav"
        )
        if selected:
            key = take["sha256"]
        if int(key, 16) % shards != shard:
            continue
        relative = f"narration/{key}.wav"
        path = output / relative
        if key not in seen:
            if selected:
                source, _, digest = learning_audio.registered_file(take, expected[asset_id])
                if hashlib.sha256(source.read_bytes()).hexdigest() != digest:
                    raise ValueError(f"Damaged teaching recording: {asset_id}")
                if source != path.resolve():
                    shutil.copyfile(source, path)
            elif not path.exists():
                profile = selected_config["instruct"]
                if profile not in synthesize:
                    synthesize[profile] = create_engine(model, selected_config)
                samples, rate = synthesize[profile](text)
                samples = np.asarray(samples)
                if (
                    samples.ndim != 1
                    or len(samples) < 100
                    or not np.isfinite(samples).all()
                    or np.max(np.abs(samples)) < 0.01
                ):
                    raise ValueError(f"Empty/invalid synthesized speech: {asset_id}")
                temporary = path.with_suffix(".tmp")
                with wave.open(str(temporary), "wb") as handle:
                    handle.setnchannels(1)
                    handle.setsampwidth(2)
                    handle.setframerate(rate)
                    handle.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
                os.replace(temporary, path)
                generated += 1
                print(f"Generated {generated}: {asset_id}", flush=True)
            with wave.open(str(path)) as handle:
                seconds = handle.getnframes() / handle.getframerate()
                sample_rate = handle.getframerate()
            seen[key] = {
                **expected[asset_id],
                "sourceType": "local-open-tts",
                "file": relative,
                "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                "durationSeconds": round(seconds, 3),
                "voice": config["model"],
                "sampleRate": sample_rate,
                "speaker": config["speaker"],
                "engineVersion": config["engineVersion"],
                "modelSha256": config["files"]["model.safetensors"],
                "modelRevision": config["revision"],
                "distribution": "redistributable-model-generated",
                "license": config["license"],
            }
        assets.append({**seen[key], "id": asset_id})
        if limit is not None and len(seen) >= limit:
            return {"generated": generated, "sample": str(path)}
    if shards > 1:
        return {"generated": generated, "shard": shard, "shards": shards}
    # Copy only the requested, non-child course recordings; never copy private trees.
    (output / "lessons").mkdir(exist_ok=True)
    for lesson_id, item in learning_audio.lesson_recordings().items():
        source = ROOT / "resources" / "audio" / "lessons" / item["file"]
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        relative = f"lessons/{item['file']}"
        if source.resolve() != (output / relative).resolve():
            shutil.copyfile(source, output / relative)
        assets.append(
            {
                "id": f"lesson-{lesson_id}",
                **expected[f"lesson-{lesson_id}"],
                "file": relative,
                "sha256": digest,
                "distribution": "user-provided-non-mit",
            }
        )
    temporary = output / "manifest.tmp"
    temporary.write_text(
        json.dumps({"version": 1, "assets": assets}, ensure_ascii=False, indent=2) + "\n"
    )
    os.replace(temporary, output / "manifest.json")
    return {
        "generated": generated,
        "narrationIds": len(scripts),
        "uniqueNarration": len(seen),
        "assets": len(assets),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", type=Path, default=ROOT / "models" / "qwen3-tts")
    parser.add_argument("--output", type=Path, default=ROOT / "resources" / "audio")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--shard", type=int, default=0)
    parser.add_argument("--shards", type=int, default=1)
    args = parser.parse_args()
    print(
        json.dumps(
            generate(args.output, args.model_dir, args.limit, args.shard, args.shards),
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
