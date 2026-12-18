"""Offline mastering of selected 24 kHz mono Qwen takes, never microphone input."""

import numpy as np

RATE = 24000


def register(samples):
    """Median fundamental over periodic frames, excluding breaths and weak tails."""
    frames = np.lib.stride_tricks.sliding_window_view(samples, 960)[::240]
    rms = np.sqrt(np.mean(frames**2, axis=1))
    windowed = (frames - frames.mean(axis=1, keepdims=True)) * np.hanning(960)
    power = abs(np.fft.rfft(windowed, 1920)) ** 2
    corr = np.fft.irfft(power)[:, :246]
    corr /= np.maximum(corr[:, :1], 1e-10)
    peaks = corr[:, 48:-1]
    peaks = np.where((peaks > corr[:, 47:-2]) & (peaks >= corr[:, 49:]), peaks, 0)
    strength = peaks.max(axis=1)
    voiced = (strength > 0.58) & (rms > max(0.006, 0.08 * rms.max()))
    if voiced.sum() < 10:
        return None
    lag = 48 + np.argmax(peaks >= strength[:, None] * 0.96, axis=1)
    return float(np.median(RATE / lag[voiced]))


def stretch(samples, ratio):
    """Waveform-similarity overlap-add. Anchor both ends to retain onset and release."""
    hop = 480
    search = 300
    size = round(len(samples) * ratio)
    if abs(ratio - 1) < 0.035 or min(size, len(samples)) < hop * 5:
        return samples
    out = np.zeros(size)
    out[: 2 * hop] = samples[: 2 * hop]
    ramp = np.sin(np.linspace(0, np.pi / 2, hop)) ** 2
    for dest in range(hop, size - 2 * hop + 1, hop):
        center = round(dest * (len(samples) - 2 * hop) / (size - 2 * hop))
        left = max(0, center - search)
        right = min(len(samples) - 2 * hop, center + search)
        reference = out[dest : dest + hop]
        region = samples[left : right + hop]
        energy = np.cumsum(np.r_[0.0, region**2])
        similarity = (
            np.correlate(region, reference, "valid")
            * 2
            / (energy[hop:] - energy[:-hop] + reference @ reference + 1e-9)
        )
        # Prefer the expected beat if several adjacent periods match.
        pos = left + np.argmax(
            similarity - 0.1 * ((np.arange(left, right + 1) - center) / search) ** 2
        )
        out[dest : dest + hop] = reference * (1 - ramp) + samples[pos : pos + hop] * ramp
        out[dest + hop : dest + 2 * hop] = samples[pos + hop : pos + 2 * hop]
    # End inside the protected trailing silence.
    out[-hop:] = samples[-hop:]
    return out


def levels(samples):
    windows = samples[: len(samples) // 240 * 240].reshape(-1, 240)
    rms = np.sqrt((windows**2).mean(1))
    active = np.flatnonzero(rms > max(0.005, rms.max() * 0.045))
    if not len(active):
        raise ValueError("Silent take")
    return (
        int(active[0] * 240),
        int((active[-1] + 1) * 240),
        float(np.sqrt((rms[active] ** 2).mean())),
    )


def master(samples, syllables, seconds_per_syllable, *, lead=0.09, tail=0.18):
    """Adjust a complete take, keeping Mandarin tones relative to one another."""
    first, last, _ = levels(samples)
    voice = register(samples)
    # Only shift outliers; cap the correction at two semitones.
    factor = 1 if not voice else np.clip(np.clip(voice, 216, 270) / voice, 0.891, 1.09)
    if factor != 1:
        from scipy.signal import resample_poly

        samples = resample_poly(samples, 100, round(100 * factor))
        first, last, _ = levels(samples)
    # Do not crop weak consonants or the decay of final vowels.
    samples = np.pad(
        samples,
        (max(0, round(lead * RATE) - first), max(0, round(tail * RATE) - (len(samples) - last))),
    )
    duration = (last - first) / RATE
    wanted = syllables * seconds_per_syllable
    ratio = np.clip(wanted / duration, 0.86, 1.57)
    samples = stretch(samples, ratio)
    first, last, rms = levels(samples)
    gain = min(0.068 / rms, 0.91 / np.max(abs(samples)), 3.0)
    return samples * gain
