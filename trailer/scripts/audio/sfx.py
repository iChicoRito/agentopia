"""Synthesize the trailer's original coin and whoosh cues, reproducibly."""

import numpy as np
from scipy import signal
import soundfile as sf

from decode import AUDIO, RATE, staged_wav


def coin():
    time = np.arange(round(0.16 * RATE)) / RATE
    click = 0.35 * np.sin(2 * np.pi * 3100 * time) * np.exp(-520 * time)
    notes = np.zeros_like(time)
    for start, frequency in ((0, 980), (0.042, 1480)):
        t = np.maximum(0, time - start)
        attack = np.minimum(1, t / 0.002)
        phase = 2 * np.pi * frequency * t
        tone = np.sin(phase) + 0.2 * np.sin(3 * phase) + 0.11 * np.sin(5 * phase)
        notes += tone * attack * np.exp(-32 * t)
    return (click + notes) * np.clip((time[-1] - time) / 0.015, 0, 1)


def whoosh():
    size = round(0.14 * RATE)
    noise = np.random.default_rng(2103).standard_normal(size)
    time = np.linspace(0, 1, size)
    low = signal.sosfilt(signal.butter(2, [250, 2400], "bandpass", fs=RATE, output="sos"), noise)
    high = signal.sosfilt(signal.butter(2, [1700, 8000], "bandpass", fs=RATE, output="sos"), noise)
    envelope = np.sin(np.pi * time) ** 1.4
    envelope[[0, -1]] = 0
    return (low * (1 - time) + high * time) * envelope


def stage_sfx():
    target = AUDIO / "sfx"
    for name, wave in (("coin", coin()), ("whoosh", whoosh())):
        normalized = wave / np.max(np.abs(wave))
        assert np.isfinite(normalized).all() and normalized[0] == normalized[-1] == 0
        with staged_wav(target / f"{name}.wav") as partial:
            sf.write(partial, normalized, RATE, subtype="FLOAT")


if __name__ == "__main__":
    stage_sfx()
