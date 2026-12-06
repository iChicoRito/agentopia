"""Verify a beat-marker MP4 against its source PCM and canonical beat map."""

import argparse
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy import signal
import soundfile as sf

from decode import AUDIO, DATA, FPS, RATE

FRAME_SAMPLES = RATE // FPS
COMPOSITION_FRAMES = json.loads((DATA / "composition.json").read_text(encoding="utf-8"))

# BeatMarker is a 24x24 div at right:20/bottom:20 with a 2px dark border.
# Sample the whole box, not only its fill: scene art can share the beat colours.
# Marker box in the 1920x1080 preview: x 1876..1899, y 1036..1059.
MARKER_X, MARKER_Y, MARKER_SIZE = 1876, 1036, 24
FILL = slice(8, 16)
RING = np.ones((MARKER_SIZE, MARKER_SIZE), dtype=bool)
RING[2:-2, 2:-2] = False


def ffmpeg(path, *options):
    return subprocess.check_output(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), *options, "-"],
    )


def check_marker(path, beat_map):
    raw = ffmpeg(path, "-map", "0:v:0",
                 "-vf", f"crop={MARKER_SIZE}:{MARKER_SIZE}:{MARKER_X}:{MARKER_Y},format=rgb24",
                 "-fps_mode", "passthrough", "-f", "rawvideo")
    boxes = np.frombuffer(raw, dtype=np.uint8).reshape(-1, MARKER_SIZE, MARKER_SIZE, 3).astype(np.int16)
    expected_frames = COMPOSITION_FRAMES.get(beat_map["cut"], beat_map["durationFrames"])
    assert len(boxes) == expected_frames, f"Decoded {len(boxes)} video frames, expected {expected_frames}"
    fill = boxes[:, FILL, FILL, :]
    dark = boxes.max(axis=-1) <= 70
    ringed = np.mean(dark[:, RING], axis=1) > 0.75
    expected = {"beat": set(), "downbeat": set()}
    for beat in beat_map["beats"]:
        expected["downbeat" if beat["beatInBar"] == 1 else "beat"].add(beat["frame"])
    colors = {"beat": (0x52, 0xF5, 0xFF), "downbeat": (0xFF, 0xDC, 0x40)}
    for marker, color in colors.items():
        similar = np.max(np.abs(fill - color), axis=-1) <= 35
        fill_share = np.mean(similar, axis=(1, 2))
        detected = set(np.flatnonzero((fill_share > 0.8) & ringed))
        missing = sorted(expected[marker] - detected)
        extra = sorted(detected - expected[marker])
        assert not missing, f"Missing {marker} frames: {missing[:15]}"
        assert not extra, f"Unexpected {marker} frames: {extra[:15]}"
    print(f"Marker verified on all {len(beat_map['beats'])} beat frames")


def check_audio(path, beat_map):
    name = "main.wav" if beat_map["cut"] == "main" else f"cut-{beat_map['cut']}.wav"
    music, rate = sf.read(AUDIO / name, dtype="float32", always_2d=True)
    assert rate == RATE
    raw = ffmpeg(path, "-map", "0:a:0", "-ar", str(RATE), "-ac", "2", "-f", "f32le")
    rendered = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)
    assert len(rendered) >= len(music) - FRAME_SAMPLES, "Muxed audio cuts off early"
    hits = beat_map["hits"]
    anchors = [hit["sample"] for hit in hits if hit["seconds"] > 0.7]
    anchors += [beat["sample"] for beat in beat_map["beats"][::32] if beat["seconds"] > 0.7]
    width = round(0.075 * RATE)
    search = 3 * FRAME_SAMPLES
    checked = 0
    for anchor in sorted(set(anchors)):
        left, right = anchor - width, anchor + width
        if left < search or right + search > min(len(music), len(rendered)):
            continue
        source = music[left:right, 0]
        target = rendered[left-search:right+search, 0]
        correlation = signal.correlate(target, source, mode="valid", method="fft")
        source_energy = np.sum(source ** 2)
        target_energy = np.convolve(target ** 2, np.ones(len(source)), mode="valid")
        normalized = correlation / np.sqrt(np.maximum(source_energy * target_energy, 1e-12))
        peak = int(np.argmax(normalized))
        offset = peak - search
        assert normalized[peak] >= 0.65, f"No reliable audio match at {anchor / RATE:.3f}s"
        assert abs(offset) <= FRAME_SAMPLES, f"Audio at {anchor / RATE:.3f}s is {offset} samples off"
        checked += 1
        print(f"{anchor / RATE:7.3f}s  {offset:+5d} samples  correlation {normalized[peak]:.3f}")
    assert checked >= 3, "Insufficient audio anchors"
    result = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostdin", "-i", str(path),
         "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
        text=True, capture_output=True, check=True,
    )
    peaks = re.findall(r"Peak:\s+(-?\d+(?:\.\d+)?) dBFS", result.stderr)
    assert peaks and float(peaks[-1]) <= -1, f"Muxed true peak {peaks[-1:]}"
    print(f"Verified one-frame audio tolerance at {checked} anchors; true peak {peaks[-1]} dBTP")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cut", choices=["main", "60", "15"])
    parser.add_argument("preview", type=Path)
    args = parser.parse_args()
    beat_map = json.loads((DATA / f"beatmap.{args.cut}.json").read_text(encoding="utf-8"))
    check_marker(args.preview, beat_map)
    check_audio(args.preview, beat_map)
