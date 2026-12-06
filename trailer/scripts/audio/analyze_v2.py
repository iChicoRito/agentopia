"""Measure the pinned v2 track (prompt-23, 1:28) and publish its reviewed beat grid: `data/beatmap.v2.json`.

v2 is the v1 track's first 30.25 s (0.448 s earlier), new music to the change at 55.95 s, a quiet transition, the v1
theme-blitz music (exactly 82 beats earlier) from 59 s to 74.8 s, and a new ending phrase. The pulse stays 130 BPM,
but two bars are irregular: bar 31 has three beats (the blitz music's downbeat comes one beat early) and bar 41 has
five (the ending phrase's downbeat comes one beat late). edit.py derives the main map from this one.
"""

import argparse
import sys

sys.dont_write_bytecode = True

from pathlib import Path

from analyze import at, measure, span, stamp, write_json
from decode import DATA, FPS, RATE, SOURCE_V2_WAV, TRACKS, check_source, read_source

TEMPO = 130
PERIOD = 60 / TEMPO
SAMPLES = TRACKS["v2"][2]
BAR_BEATS = {31: 3, 41: 5}
SECTION_BARS = [
    ("intro", 1, "medium"), ("full-groove", 5, "high"), ("build", 17, "medium"), ("drive", 25, "medium"),
    ("change", 31, "high"), ("drop-lead-in", 32, "high"), ("theme-blitz", 34, "high"),
    ("final-hit", 41, "high"), ("outro", 42, "high"),
]
# Named accents, by beat index (the first sound is a sample).
HITS = [
    ("logo-slam", 16, "accent"), ("change-stop", 121, "stop"), ("drop-pickup", 127, "accent"),
    ("final-hit", 159, "accent"),
]
# Curated drum hits from the onset candidates, the clearest few only: (id, kind, beat index, half, confidence).
PERCUSSION = [
    ("kick-01", "kick", 62, True, "high"), ("kick-02", "kick", 86, False, "medium"),
    ("kick-03", "kick", 96, False, "high"), ("kick-04", "kick", 104, False, "high"),
    ("kick-05", "kick", 117, False, "medium"), ("kick-06", "kick", 159, False, "high"),
    ("snare-01", "snare", 27, False, "high"), ("snare-02", "snare", 45, False, "high"),
    ("snare-03", "snare", 61, False, "high"), ("snare-04", "snare", 121, False, "high"),
    ("snare-05", "snare", 154, False, "medium"),
    ("crash-01", "crash", 62, False, "high"), ("crash-02", "crash", 96, False, "medium"),
    ("crash-03", "crash", 136, False, "medium"), ("crash-04", "crash", 159, False, "high"),
]


def grid(index):
    # 0-30 s is v1 0.448 s earlier; the blitz music is v1 82 beats earlier; the ending phrase measures 12 ms later.
    return index * PERIOD + (0.092 if index < 123 else 0.0785 if index < 159 else 0.090)


def bar_beats(count):
    """(bar, beatInBar) for the first `count` beats, with the irregular bars."""
    result, bar = [], 1
    while len(result) < count:
        result += [(bar, beat) for beat in range(1, BAR_BEATS.get(bar, 4) + 1)]
        bar += 1
    return result[:count]


def beat_index(bar, beat=1):
    return bar_beats(400).index((bar, beat))


def build_v2():
    count = next(i for i in range(400) if grid(i) * RATE >= SAMPLES)
    beats = []
    for index, (bar, beat_in_bar) in enumerate(bar_beats(count)):
        beat = dict(at(grid(index)), index=index, bar=bar, beatInBar=beat_in_bar,
                    confidence="medium" if index < 16 or 65 <= index < 127 else "high")
        half = at(grid(index) + PERIOD / 2)
        if half["sample"] < SAMPLES:
            beat["halfBeat"] = half
        beats.append(beat)
    boundaries = [("pre-roll", stamp(0), "high")]
    boundaries += [(name, at(grid(beat_index(bar))), confidence) for name, bar, confidence in SECTION_BARS]
    ends = [start for _, start, _ in boundaries[1:]] + [stamp(SAMPLES)]
    sections = [dict(id=name, start=start, end=end, confidence=confidence)
                for (name, start, confidence), end in zip(boundaries, ends)]
    hits = [dict(stamp(TRACKS["v2"][3]), id="first-sound", kind="accent", confidence="high")]
    hits += [dict(at(grid(index)), id=name, kind=kind, confidence="high", beatIndex=index)
             for name, index, kind in HITS]
    hits += [dict(at(grid(index) + (PERIOD / 2 if half else 0)), id=name, kind=kind, confidence=confidence,
                  beatIndex=index) for name, kind, index, half, confidence in PERCUSSION]
    return dict(cut="v2", fps=FPS, sampleRate=RATE, durationSamples=SAMPLES,
                durationFrames=(SAMPLES * FPS + RATE - 1) // RATE, tempoBpm=TEMPO, meter=[4, 4],
                beats=beats, sections=sections, hits=sorted(hits, key=lambda hit: hit["sample"]),
                pauses=[], audioSpans=[span(0, SAMPLES)])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wav", type=Path, default=SOURCE_V2_WAV)
    parser.add_argument("--diagnostics", type=Path)
    args = parser.parse_args()
    check_source("v2")
    measure(read_source(args.wav, "v2"), args.diagnostics, windows=((3, 29), (31, 55), (59, 74), (76, 86)))
    result = build_v2()
    beats = result["beats"]
    assert len(beats) == 192 and beats[0]["frame"] == 3
    assert [beats[beat_index(bar)]["frame"] for bar in (5, 6, 12, 17, 32, 34, 41, 42, 48)] == [
        224, 280, 612, 889, 1705, 1816, 2204, 2273, 2606]
    assert all(a["sample"] < b["sample"] < SAMPLES for a, b in zip(beats, beats[1:]))
    assert {hit["id"]: hit["frame"] for hit in result["hits"] if "-0" not in hit["id"]} == {
        "first-sound": 1, "logo-slam": 224, "change-stop": 1678, "drop-pickup": 1761, "final-hit": 2204,
    }
    write_json(DATA / "beatmap.v2.json", result)
    print(f"v2 map: {len(beats)} beats, {beats[-1]['bar']} bars, {result['durationFrames']} frames")


if __name__ == "__main__":
    main()
