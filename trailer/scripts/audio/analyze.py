"""Measure the pinned PCM and publish its reviewed beat grid and named accents.

This is the whole track's map (`data/beatmap.source.json`). edit.py derives the main, 60 s and 15 s maps from it.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from scipy import ndimage, optimize, signal

from decode import DATA, FPS, RATE, SAMPLES, SOURCE_WAV, check_source, read_source

TEMPO = 130
PERIOD = 60 / TEMPO
FIRST_BEAT = 0.540
SECTION_BARS = [
    ("intro", 1, "medium"), ("full-groove", 5, "high"), ("build", 17, "medium"),
    ("first-peak", 21, "medium"), ("break", 27, "high"), ("second-drive", 28, "high"),
    ("breakdown", 37, "high"), ("rebuild", 45, "high"), ("drop-lead-in", 52, "high"),
    ("theme-blitz", 54, "medium"), ("tagline-setup", 66, "high"), ("final-rush", 70, "high"),
    # The last phrase starts at the restart after the late break (measured onset at 140.848 s, prompt-22).
    ("outro", 77, "high"),
]
HITS = [
    ("first-sound", 0.480270833, "accent"), ("logo-slam", 7.925, "accent"),
    ("first-stop", 48.550, "stop"), ("first-restart", 50.400, "accent"),
    ("second-stop", 93.780, "stop"), ("drop-pickup", 95.625, "accent"),
    ("theme-grid", 120.550, "accent"), ("tagline-1", 124.230, "stop"),
    ("tagline-2", 124.690, "stop"), ("tagline-3", 125.615, "stop"),
    ("late-break", 139.010, "stop"), ("late-restart", 140.860, "accent"),
    ("cadence", 146.860, "accent"), ("final-reentry", 147.865, "accent"),
]
# Curated drum hits for the user-approved drum effects. Each is a measured
# on-grid onset snapped to its beat or half-beat; the hit sheet marks them
# "confirm by ear". Keep this list short: a few clear hits beat many doubtful
# ones. (id, kind, bar, beatInBar, half, confidence)
PERCUSSION = [
    ("kick-01", "kick", 16, 3, True, "high"),
    ("kick-02", "kick", 18, 1, True, "high"),
    ("kick-03", "kick", 19, 4, True, "medium"),
    ("kick-04", "kick", 62, 3, False, "medium"),
    ("kick-05", "kick", 65, 2, True, "medium"),
    ("snare-01", "snare", 7, 4, False, "high"),
    ("snare-02", "snare", 12, 2, False, "high"),
    ("snare-03", "snare", 16, 2, False, "high"),
    ("snare-04", "snare", 35, 2, False, "high"),
    ("snare-05", "snare", 61, 4, False, "medium"),
    ("snare-06", "snare", 64, 2, False, "medium"),
    ("snare-07", "snare", 65, 2, False, "medium"),
    ("crash-01", "crash", 16, 3, False, "high"),
    ("crash-02", "crash", 27, 3, False, "medium"),
    ("crash-03", "crash", 62, 4, False, "medium"),
    ("crash-04", "crash", 66, 3, False, "medium"),
]
PAUSES = [
    (48.730, 48.865), (93.965, 94.095), (124.035, 124.230), (124.420, 124.690),
    (125.340, 125.615), (139.195, 139.325), (147.535, 147.865),
]


def stamp(sample):
    sample = int(sample)
    return {"sample": sample, "seconds": sample / RATE,
            "frame": (sample * FPS + RATE // 2) // RATE}


def at(seconds):
    return stamp(round(seconds * RATE))


def span(start, end, offset=0, fade_in=0, fade_out=0):
    return {"sourceStartSample": start, "sourceEndSample": end, "editStartSample": offset,
            "fadeInSamples": fade_in, "fadeOutSamples": fade_out}


def grid(index):
    # At the post-cadence restart the measured pulse returns 57 ms earlier.
    return FIRST_BEAT + index * PERIOD - (0.057 if index >= 320 else 0)


def build_source():
    beats = []
    for index in range(326):
        time = grid(index)
        beat = dict(at(time), index=index, bar=index // 4 + 1, beatInBar=index % 4 + 1,
                    confidence="medium" if index < 16 or index >= 320 else "high")
        half = at(time + PERIOD / 2)
        if half["sample"] < SAMPLES:
            beat["halfBeat"] = half
        beats.append(beat)
    boundaries = [("pre-roll", stamp(0), "high")]
    boundaries += [(name, at(grid((bar - 1) * 4)), confidence)
                   for name, bar, confidence in SECTION_BARS]
    boundaries += [("end-card", at(146.860), "high")]
    ends = [start for _, start, _ in boundaries[1:]] + [stamp(SAMPLES)]
    sections = [dict(id=name, start=start, end=end, confidence=confidence)
                for (name, start, confidence), end in zip(boundaries, ends)]
    hits = [dict(at(time), id=name, kind=kind, confidence="high") for name, time, kind in HITS]
    for name, kind, bar, beat_in_bar, half, confidence in PERCUSSION:
        index = (bar - 1) * 4 + beat_in_bar - 1
        time = grid(index) + (PERIOD / 2 if half else 0)
        hits.append(dict(at(time), id=name, kind=kind, confidence=confidence, beatIndex=index))
    return dict(cut="source", fps=FPS, sampleRate=RATE, durationSamples=SAMPLES,
                durationFrames=(SAMPLES * FPS + RATE - 1) // RATE, tempoBpm=TEMPO, meter=[4, 4],
                beats=beats, sections=sections, hits=hits,
                pauses=[dict(start=at(a), end=at(b)) for a, b in PAUSES],
                audioSpans=[span(0, SAMPLES)])


def measure(audio, diagnostics, windows=((4, 38), (49, 78), (96, 119))):
    # Keep the two stereo channel spectra independent so transients cannot cancel.
    downsampled = signal.resample_poly(audio, 1, 4, axis=0)
    freq, time, spectrum = signal.stft(downsampled, RATE // 4, nperseg=512,
                                      noverlap=452, axis=0)
    power = np.sum(np.abs(spectrum) ** 2, axis=1)
    bands = [(23, 105), (105, 250), (250, 650), (650, 1500), (1500, 3200), (3200, 5900)]
    energy = np.array([np.sqrt(np.sum(power[(freq >= low) & (freq < high)], axis=0))
                       for low, high in bands])
    db = 20 * np.log10(energy + 1e-5)
    flux = ndimage.gaussian_filter1d(np.maximum(0, np.diff(db, prepend=db[:, :1], axis=1)),
                                    1.1, axis=1)
    onset = np.minimum(flux, 5).sum(axis=0)
    centered = onset - onset.mean()
    acf = signal.fftconvolve(centered, centered[::-1], mode="full")[len(onset)-1:]
    peak = int(np.argmax(acf[86:100])) + 86
    print(f"Dominant beat lag {time[peak]:.3f}s")
    for start, end in windows:
        mask = (time >= start) & (time < end)
        weights = np.minimum(flux[2:, mask].sum(axis=0), 10)
        def coherence(bpm):
            phase = np.exp(2j * np.pi * time[mask] * bpm / 30)
            return abs(np.sum(weights * phase)) / sum(weights)
        fit = optimize.minimize_scalar(lambda bpm: -coherence(bpm), bounds=(127, 132),
                                       method="bounded")
        if not fit.success or abs(fit.x - TEMPO) > 0.1:
            raise ValueError(f"Measured tempo differs at {start}–{end}s: {fit.x:.3f}")
        print(f"{start}–{end}s: {fit.x:.3f} BPM, coherence {coherence(fit.x):.2f}")
    if diagnostics:
        diagnostics.mkdir(parents=True, exist_ok=True)
        np.savez_compressed(diagnostics / "curves.npz", time=time, bands=bands,
                            energy=energy, flux=flux, autocorrelation=acf)
        candidates = []
        for kind, values in (("kick", flux[0] + 0.5 * flux[1]),
                             ("snare", flux[2:5].sum(axis=0)), ("crash", flux[5])):
            peaks, info = signal.find_peaks(values, prominence=2, distance=14)
            candidates += [dict(at(time[i]), kind=kind, confidence="low",
                                prominence=float(prominence))
                           for i, prominence in zip(peaks, info["prominences"]) if time[i] > 4.2]
        write_json(diagnostics / "percussion-candidates.json",
                   sorted(candidates, key=lambda candidate: candidate["sample"]))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wav", type=Path, default=SOURCE_WAV)
    parser.add_argument("--diagnostics", type=Path)
    args = parser.parse_args()
    check_source()
    measure(read_source(args.wav), args.diagnostics)
    result = build_source()
    beats = result["beats"]
    assert len(beats) == 326 and beats[0]["frame"] == 16
    assert sum(beat["beatInBar"] == 1 for beat in beats) == 82
    assert all(a["sample"] < b["sample"] < SAMPLES for a, b in zip(beats, beats[1:]))
    assert all("halfBeat" in beat for beat in beats if 54 <= beat["bar"] <= 65)
    assert {hit["id"]: hit["frame"] for hit in result["hits"]
            if not hit["id"].startswith(("kick-", "snare-", "crash-"))} == {
        "first-sound": 14, "logo-slam": 238, "first-stop": 1457, "first-restart": 1512,
        "second-stop": 2813, "drop-pickup": 2869, "theme-grid": 3617,
        "tagline-1": 3727, "tagline-2": 3741, "tagline-3": 3768,
        "late-break": 4170, "late-restart": 4226, "cadence": 4406, "final-reentry": 4436,
    }
    write_json(DATA / "beatmap.source.json", result)
    print(f"Source map: {len(beats)} beats, 82 bars, {result['durationFrames']} frames")


if __name__ == "__main__":
    main()
