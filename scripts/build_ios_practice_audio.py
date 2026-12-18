"""Generate audio for original iOS practice, reusing only exact approved TTS inputs."""

import hashlib
import json
import wave

import numpy as np

from scripts.build_ios_lesson_audio import load_locked_voice
from server import learning_audio, source_audio
from server.materials import GENERATED, original_packs, reusable_voice


def main() -> None:
    _, _, scripts = original_packs({row["id"] for row in source_audio.catalog()["assets"]})
    reuse = reusable_voice()
    GENERATED.mkdir(parents=True, exist_ok=True)
    config, synthesize = load_locked_voice()
    profile_sha = learning_audio.text_digest(json.dumps(config, sort_keys=True, ensure_ascii=False))
    manifest_path = GENERATED / "manifest.json"
    previous = json.loads(manifest_path.read_text()) if manifest_path.is_file() else {}
    manifest = {}
    for asset_id, text in scripts.items():
        text_sha = learning_audio.text_digest(text)
        if text_sha in reuse:
            continue
        path = GENERATED / f"{asset_id}.wav"
        cached = previous.get(asset_id, {})
        if cached.get("master") == "WORD-23" and cached.get("textSha256") == text_sha:
            if (
                not path.is_file()
                or hashlib.sha256(path.read_bytes()).hexdigest() != cached["sha256"]
            ):
                raise ValueError(f"Damaged reading master: {asset_id}")
            manifest[asset_id] = cached
            continue
        if not (
            path.is_file()
            and cached.get("textSha256") == text_sha
            and cached.get("profileSha256") == profile_sha
            and cached.get("sha256") == hashlib.sha256(path.read_bytes()).hexdigest()
        ):
            samples, rate = synthesize(text)
            if rate != 24000 or len(samples) < rate // 6 or not np.isfinite(samples).all():
                raise ValueError(f"Invalid speech for {asset_id}")
            temporary = path.with_suffix(".tmp")
            with wave.open(str(temporary), "wb") as handle:
                handle.setparams((1, 2, rate, 0, "NONE", "not compressed"))
                handle.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
            temporary.replace(path)
        manifest[asset_id] = {
            "profileSha256": profile_sha,
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "textSha256": text_sha,
        }
        print(f"{len(manifest)}: {asset_id}", flush=True)
    temporary = manifest_path.with_suffix(".tmp")
    temporary.write_text(json.dumps(manifest, indent=2) + "\n")
    temporary.replace(manifest_path)


if __name__ == "__main__":
    main()
