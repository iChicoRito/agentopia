"""Stage the main edit (the v2 track) and both social edits (v1 spans), and derive their maps."""

import argparse
import json

import numpy as np
import soundfile as sf

from analyze import span, stamp, write_json
from decode import AUDIO, DATA, FPS, RATE, SOURCE_V2_WAV, SOURCE_WAV, read_source, staged_wav

CUTS = {
    "60": [span(380_382, 3_216_074, fade_in=48, fade_out=384),
           span(7_048_896, 7_093_588, 2_835_308, fade_in=384, fade_out=3840)],
    "15": [span(5_342_843, 6_062_843, fade_in=48, fade_out=14400)],
}

# The main trailer (prompt-23): the whole v2 track (88.299 s) padded to whole frames, music from frame 0 with no
# offset. Its last hit is bar 48 beat 1 (86.859 s, beat 188); the track rings out to silence on its own by 87.70 s.
MAIN_FRAMES = 2649
MAIN_END = MAIN_FRAMES * RATE // FPS
END_ACCENT = 188
RING_END = 87.70


def output_end(part):
    return part["editStartSample"] + part["sourceEndSample"] - part["sourceStartSample"]


def map_cut(source, cut):
    spans = CUTS[cut]
    frames = int(cut) * FPS
    count = int(cut) * RATE
    assert output_end(spans[-1]) == count
    beats, hits, sections, pauses = [], [], [], []
    for i, part in enumerate(spans):
        start, end = part["sourceStartSample"], part["sourceEndSample"]
        offset = part["editStartSample"] - start
        if i:
            # The overlap brings in the upcoming accent's pre-roll without duplicating cues.
            start += output_end(spans[i-1]) - part["editStartSample"]
        for beat in source["beats"]:
            if start <= beat["sample"] < end:
                moved = dict(beat, **stamp(beat["sample"] + offset))
                if moved["frame"] >= frames:
                    continue
                half = moved.pop("halfBeat", None)
                if half is not None and half["sample"] < end:
                    translated_half = stamp(half["sample"] + offset)
                    if translated_half["frame"] < frames:
                        moved["halfBeat"] = translated_half
                beats.append(moved)
        hits += [dict(hit, **stamp(hit["sample"] + offset))
                 for hit in source["hits"] if start <= hit["sample"] < end]
        for key, destination in (("sections", sections), ("pauses", pauses)):
            for entry in source[key]:
                a = max(start, entry["start"]["sample"])
                b = min(end, entry["end"]["sample"])
                if a < b:
                    destination.append(dict(entry, start=stamp(a + offset), end=stamp(b + offset)))
    return dict(source, cut=cut, durationSamples=count, durationFrames=frames,
                beats=beats, hits=hits, sections=sections, pauses=pauses, audioSpans=spans)


def map_main(v2):
    """The v2 map up to the end accent, then one `ending` section: the track's own ring-out and the silence."""
    accent = v2["beats"][END_ACCENT]["sample"]
    beats = []
    for beat in v2["beats"]:
        if beat["sample"] > accent:
            break
        beat = dict(beat)
        if beat["sample"] == accent:
            beat.pop("halfBeat", None)  # the hit is ringing out by then
        beats.append(beat)
    hits = [hit for hit in v2["hits"] if hit["sample"] < accent]
    hits.append(dict(stamp(accent), id="end-accent", kind="accent", confidence="high", beatIndex=END_ACCENT))
    sections = []
    for entry in v2["sections"]:
        if entry["start"]["sample"] >= accent:
            continue
        sections.append(dict(entry, end=stamp(min(entry["end"]["sample"], accent))))
    sections.append(dict(id="ending", start=stamp(accent), end=stamp(MAIN_END), confidence="high"))
    return dict(v2, cut="main", durationSamples=MAIN_END, durationFrames=MAIN_FRAMES,
                beats=beats, hits=sorted(hits, key=lambda hit: hit["sample"]), sections=sections, pauses=[],
                audioSpans=[span(0, v2["durationSamples"])],
                ending=dict(accent=stamp(accent), fadeStart=stamp(round(RING_END * RATE)), end=stamp(MAIN_END)))


def render_main(v2_audio):
    """The v2 track as it is, padded with silence to the last whole frame."""
    result = np.zeros((MAIN_END, 2), dtype=np.float32)
    result[:len(v2_audio)] = v2_audio
    # Below -40 dB half a second after the ring-out; a 20 ms fade then closes on a silent last sample.
    assert np.max(np.abs(result[0])) < 1e-3 and np.max(np.abs(result[round(RING_END * RATE) + RATE // 2:])) < 0.01
    fade = RATE // 50
    result[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)[:, None]
    return result


def render_edit(source_audio, cut):
    spans = CUTS[cut]
    result = np.zeros((int(cut) * RATE, 2), dtype=np.float32)
    for i, span_data in enumerate(spans):
        start, end = span_data["sourceStartSample"], span_data["sourceEndSample"]
        offset = span_data["editStartSample"]
        clip = source_audio[start:end].copy()
        fade_in, fade_out = span_data["fadeInSamples"], span_data["fadeOutSamples"]
        overlap_in = output_end(spans[i-1]) - offset if i else 0
        overlap_out = (output_end(span_data) - spans[i+1]["editStartSample"]
                       if i + 1 < len(spans) else 0)
        for length, overlap, edge in ((fade_in, overlap_in, slice(0, fade_in)),
                                       (fade_out, overlap_out, slice(-fade_out, None))):
            if not length:
                continue
            phase = np.linspace(0, 1, length)
            weight = 0.5 - 0.5 * np.cos(np.pi * phase) if overlap else phase
            if edge.start < 0:
                weight = weight[::-1]
            clip[edge] *= weight[:, None]
        result[offset:output_end(span_data)] += clip
    assert np.all(result[[0, -1]] == 0)
    return result


def beat_strength(beats, audio):
    """How hard each beat hits: its 30-150 Hz energy just after the beat, as 0..1 of the loud beats (90th percentile)."""
    mono = audio.mean(axis=1)
    size = 2048
    window = np.hanning(size)
    freqs = np.fft.rfftfreq(size, 1 / RATE)
    low = (freqs >= 30) & (freqs <= 150)

    def energy(start):
        clip = mono[start:start + size]
        clip = np.pad(clip, (0, size - len(clip)))
        return float(np.abs(np.fft.rfft(clip * window))[low].sum())

    values = np.array([energy(beat["sample"]) for beat in beats])
    return [round(float(value), 2) for value in np.clip(values / np.percentile(values, 90), 0, 1)]


def source_map(name="source"):
    return json.loads((DATA / f"beatmap.{name}.json").read_text(encoding="utf-8"))


def write_maps(source, v2):
    write_json(DATA / "beatmap.main.json", map_main(v2))
    for cut in CUTS:
        write_json(DATA / f"beatmap.{cut}.json", map_cut(source, cut))


def stage_edits(source_audio, v2_audio):
    write_maps(source_map(), source_map("v2"))
    edits = {"main": render_main(v2_audio), **{cut: render_edit(source_audio, cut) for cut in CUTS}}
    # The main trailer's heartbeat pulse (src/effects/heartbeat.ts) follows these, one value per main-map beat.
    write_json(DATA / "beat-strength.main.json", beat_strength(map_main(source_map("v2"))["beats"], edits["main"]))
    for cut, audio in edits.items():
        with staged_wav(AUDIO / ("main.wav" if cut == "main" else f"cut-{cut}.wav")) as partial:
            sf.write(partial, audio, RATE, subtype="FLOAT")
        print(f"{cut}: {len(audio):,} samples, {len(audio) // (RATE // FPS)} frames")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--maps-only", action="store_true")
    args = parser.parse_args()
    if args.maps_only:
        write_maps(source_map(), source_map("v2"))
    else:
        stage_edits(read_source(SOURCE_WAV), read_source(SOURCE_V2_WAV, "v2"))
