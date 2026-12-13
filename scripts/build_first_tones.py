"""Explicit local first-tone derivation; recordings remain private with their original licence.

Use pitch-synchronous overlap-add on the pinned source clips.
No model, TTS, network, or runtime audio processing is involved.
"""

import bisect
import hashlib
import math
import struct
import wave
from pathlib import Path

from scripts.prepare_pinyin_source import atomic_json, check_recording
from server import daily_pronunciation, source_audio


def pitch_period(frame: list[float], rate: int) -> float | None:
    """YIN difference / cumulative mean; refuse aperiodic and silent frames."""
    if sum(v * v for v in frame) / len(frame) < 0.000001:
        return None
    width = len(frame) // 2
    total = 0.0
    scores = [1.0]
    for lag in range(1, rate // 80):
        difference = sum((frame[n] - frame[n + lag]) ** 2 for n in range(width))
        total += difference
        scores.append(difference * lag / total if total else 1.0)
    low, high = rate // 500, len(scores) - 2
    for lag in range(low, high):
        if scores[lag] < 0.3:
            while lag < high and scores[lag + 1] < scores[lag]:
                lag += 1
            a, b, c = scores[lag - 1 : lag + 2]
            offset = (a - c) / (2 * (a - 2 * b + c)) if a - 2 * b + c else 0
            return lag + offset
    return None


def vowel_anchor(samples: list[float], rate: int) -> int:
    """Find the first strong 4 ms window independently of MP3 decoder padding."""
    step = rate // 1000
    width = 4 * step
    for i in range(0, len(samples) - width + 1, step):
        if sum(x * x for x in samples[i : i + width]) >= width * 0.05**2:
            return i
    raise ValueError("Missing vowel onset")


def fractional_sample(samples: list[float], position: float, base: int = 0) -> float:
    """Cubic interpolation avoids snapping each pitch pulse to an integer sample."""
    i = math.floor(position)
    t = position - i
    i += base
    a, b, c, d = samples[i - 1 : i + 3]
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))


def clean_vowel(samples: list[float], period: float) -> list[float]:
    """Suppress inter-harmonic noise without averaging the unvoiced consonant."""
    # A symmetric sliding mean over one period isolates local DC.
    radius = round(period / 2)
    centered = samples.copy()
    for n in range(radius, len(samples) - radius):
        centered[n] -= sum(samples[n - radius : n + radius + 1]) / (2 * radius + 1)
    # Keep the attack and taper into a triangular pitch-synchronous average.
    # Each output period still follows the changing waveform of this vowel.
    result = samples.copy()
    width = 6
    edge = math.ceil(width * period)
    centered.extend([0.0] * edge)
    for n in range(edge, len(samples)):
        value = (
            sum(
                (width - abs(k)) * fractional_sample(centered, n + k * period)
                for k in range(1 - width, width)
            )
            / width**2
        )
        mix = min(1, (n - edge) / edge)
        result[n] += mix * (value - result[n])
    return result


def tracked_tone(samples: list[float], recipe: dict) -> list[float]:
    """Use the pinned syllable's own glottal pulses, including the voiced transition."""
    rate = recipe["sampleRate"]
    start = vowel_anchor(samples, rate)
    track = recipe["sourceHzEvery20Ms"]
    step = rate // 50
    span = step * (len(track) - 1)
    length = recipe["vowelMs"] * rate // 1000
    period = rate / recipe["targetHz"]
    # Track each pulse within a narrow window around the expected period. The
    # second harmonic can be stronger than the fundamental in these vowels.
    marks = []
    pos = 0.0
    while pos < span:
        index, frac = divmod(pos / step, 1)
        i = int(index)
        hz = track[i] * (1 - frac) + track[i + 1] * frac
        # Match adjacent periods by their full waveform so a stronger
        # second harmonic cannot cause a half-period jump.
        center = round(pos)
        if marks:
            last = marks[-1]
            radius = round(rate / hz / 2)

            def distance(delta: int, last=last, center=center, radius=radius) -> float:
                return sum(
                    (samples[start + last + k] - samples[start + center + delta + k]) ** 2
                    for k in range(-radius, radius)
                )

            search = round(rate / hz * 0.13)
            center += min(range(-search, search + 1), key=distance)
        marks.append(center)
        pos = center + rate / hz

    # Crossfade successive pitch-synchronous frames. Keep the original
    # frication and first voiced milliseconds and taper before the falling tail.
    output = samples[:start] + [0.0] * length
    cursor = float(marks[0])
    while cursor < length + period:
        source = cursor * span / length
        at = bisect.bisect_left(marks, source)
        left = marks[max(0, at - 1)]
        right = marks[min(at, len(marks) - 1)]
        mix = (source - left) / (right - left) if right != left else 0
        for n in range(max(0, math.ceil(cursor - period)), min(length, math.ceil(cursor + period))):
            weight = 0.5 + 0.5 * math.cos(math.pi * (n - cursor) / period)
            offset = n - cursor
            output[start + n] += weight * (
                (1 - mix) * fractional_sample(samples, offset, start + left)
                + mix * fractional_sample(samples, offset, start + right)
            )
        cursor += period
    output[start:] = clean_vowel(output[start:], period)
    for n in range(length):
        blend = min(1, n / (rate * 0.012))
        fade = min(1, (length - n - 1) / (rate * 0.08))
        if blend < 1:
            output[start + n] = (1 - blend) * samples[start + n] + blend * output[start + n]
        output[start + n] *= fade
    return [v * recipe["gain"] for v in output] + [0.0] * (rate // 10)


def level_tone(samples: list[float], rate: int, target: float) -> tuple[list[float], dict]:
    """Pitch-synchronous overlap-add with a constant synthesis period."""
    hop, half = rate // 200, rate // 50
    frames = []
    for center in range(half, len(samples) - half, hop):
        period = pitch_period(samples[center - half : center + half], rate)
        frames.append((center, period))
    # A brief unreliable frame inside a vowel must not split one voiced segment.
    # Bridge at most 15 ms between measured periods; never bridge into consonants.
    measured = frames.copy()
    for n, (center, period) in enumerate(measured):
        if period is not None:
            continue
        before = next(
            (j for j in range(n - 1, max(-1, n - 4), -1) if measured[j][1] is not None), None
        )
        after = next(
            (j for j in range(n + 1, min(len(frames), n + 4)) if measured[j][1] is not None), None
        )
        if before is not None and after is not None and after - before <= 4:
            left, right = measured[before][1], measured[after][1]
            frames[n] = (center, left + (right - left) * (n - before) / (after - before))
    runs: list[list[tuple[int, float]]] = []
    current: list[tuple[int, float]] = []
    for center, period in frames:
        if period is None:
            if current:
                runs.append(current)
                current = []
        else:
            current.append((center, period))
    if current:
        runs.append(current)
    output = samples.copy()
    processed = 0
    for run in runs:
        if len(run) * hop < rate * 0.06:
            continue
        start, end = run[0][0], run[-1][0]
        # Follow positive waveform peaks using the measured local fundamental.
        marks = [max(range(start, start + round(run[0][1])), key=samples.__getitem__)]
        while marks[-1] < end:
            frame_index = min(len(run) - 1, max(0, round((marks[-1] - start) / hop)))
            period = run[frame_index][1]
            predicted = marks[-1] + period
            radius = period * 0.22
            left = max(marks[-1] + 1, round(predicted - radius))
            right = min(len(samples), round(predicted + radius) + 1)
            marks.append(max(range(left, right), key=samples.__getitem__))
        mixed = [0.0] * len(samples)
        weights = [0.0] * len(samples)
        cursor = float(marks[0])
        while cursor <= marks[-1]:
            at = bisect.bisect_left(marks, cursor)
            nearest = min(
                range(max(0, at - 1), min(len(marks), at + 1)), key=lambda n: abs(marks[n] - cursor)
            )
            origin = marks[nearest]
            neighbors = [
                marks[n + 1] - marks[n]
                for n in range(max(0, nearest - 1), min(len(marks) - 1, nearest + 1))
            ]
            radius = round(sum(neighbors) / len(neighbors))
            destination = round(cursor)
            for offset in range(-radius, radius + 1):
                src, dst = origin + offset, destination + offset
                if 0 <= src < len(samples) and 0 <= dst < len(samples):
                    weight = 0.5 + 0.5 * math.cos(math.pi * offset / radius)
                    mixed[dst] += samples[src] * weight
                    weights[dst] += weight
            cursor += rate / target
        fade = rate // 100
        for n in range(start, end):
            if weights[n] > 0.01:
                blend = min(1.0, (n - start) / fade, (end - n) / fade)
                output[n] = blend * mixed[n] / weights[n] + (1 - blend) * samples[n]
        processed += end - start
    if processed < rate * 0.08:
        raise ValueError("Not enough periodic speech to derive a first tone")
    return output, {"voicedSeconds": round(processed / rate, 4), "targetHz": target}


def decode_source(source: dict, digest: str, rate: int, workspace: Path) -> list[float]:
    path = source_audio.SOURCE_DIR / "clips" / f"{source['sha256']}.mp3"
    if source["sha256"] != digest or hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("First-tone source corrupt")
    decoded = workspace / "first-tone-source.wav"
    check_recording(path, decoded)
    with wave.open(str(decoded)) as audio:
        if audio.getframerate() != rate:
            raise ValueError("First-tone sample rate mismatch")
        return [
            v[0] / 32768 for v in struct.iter_unpack("<h", audio.readframes(audio.getnframes()))
        ]


def prepare(assets: list[dict], workspace: Path) -> dict:
    sources = {a["id"]: a for a in assets}
    result = {}
    for asset_id, recipe in daily_pronunciation.policy()["derivedFirstTones"].items():
        source = sources[recipe["sourceId"]]
        rate = recipe["sampleRate"]
        samples = decode_source(source, recipe["sourceSha256"], rate, workspace)
        if recipe["method"] == "tracked-psola-v2":
            leveled = tracked_tone(samples, recipe)
            metrics = {"targetHz": recipe["targetHz"], "voicedSeconds": recipe["vowelMs"] / 1000}
        elif recipe["method"] == "td-psola-v1":
            leveled, metrics = level_tone(samples, rate, recipe["targetHz"])
        else:
            raise ValueError("Unknown first-tone method")
        candidate = workspace / "first-tone.wav"
        with wave.open(str(candidate), "wb") as audio:
            audio.setparams((1, 2, rate, 0, "NONE", "not compressed"))
            audio.writeframes(
                b"".join(struct.pack("<h", round(max(-1, min(0.9999, v)) * 32768)) for v in leveled)
            )
        raw = candidate.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        destination = source_audio.SOURCE_DIR / "clips" / f"{digest}.wav"
        temporary = destination.with_suffix(".tmp")
        temporary.write_bytes(raw)
        temporary.replace(destination)
        result[asset_id] = {
            "sha256": digest,
            "bytes": len(raw),
            "sourceId": source["id"],
            "sourceSha256": source["sha256"],
            "recipeSha256": daily_pronunciation.signature(recipe),
            "method": recipe["method"],
            "seconds": len(leveled) / rate,
            **metrics,
        }
    atomic_json(source_audio.SOURCE_DIR / "daily-first-tones.json", result)
    return result
