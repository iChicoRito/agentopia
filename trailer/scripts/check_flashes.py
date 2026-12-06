"""Approximate WCAG 2.3.1 general-flash check for trailer previews.

This is NOT a certified Harding test. It decodes a preview at 192x108, computes
the mean linear-sRGB relative luminance of the full frame and of each quarter,
and counts pairs of opposing luminance changes of at least 0.10 where the darker
frame is below 0.80. A 30-frame (one second at 30 fps) window with more than
three such flashes is flagged, matching the general flash threshold in WCAG
2.3.1 as commonly stated. The quarter test is a coarse stand-in for the 25%
flashing-area condition; it does not measure the flashing area directly.
"""

import argparse
import json
from pathlib import Path
import subprocess

import numpy as np

FPS = 30
WIDTH, HEIGHT = 192, 108
WINDOW = FPS
STEP = 0.10
DARK = 0.80
CHUNK = 120
MAIN_FRAMES = json.loads((Path(__file__).resolve().parents[1] / "data" / "composition.json").read_text(encoding="utf-8"))["main"]

# Scene ranges mirror master-plan section 1 and the cut maps. The label is what
# the report shows; the owner is who fixes a flagged flash.
SCENES = {
    "main": [
        ("01", 0, 280, "W5"), ("02", 280, 612, "W1"), ("03a", 612, 889, "W2"),
        ("03b", 889, 1110, "W1"), ("04", 1110, 1498, "W1"), ("04b", 1498, 1705, "W1"),
        ("06", 1705, 2149, "W2"), ("06 grid", 2149, 2273, "W2"),
        ("07b", 2273, 2440, "W5"), ("recap", 2440, 2523, "W5"), ("08", 2523, MAIN_FRAMES, "W2"),
    ],
    "60": [
        ("01", 0, 111, "W5"), ("02", 111, 332, "W1"), ("03b", 332, 443, "W1"),
        ("04", 443, 665, "W1"), ("03a", 665, 886, "W2"), ("02", 886, 997, "W1"),
        ("05", 997, 1218, "W2"), ("05", 1218, 1274, "W2"), ("06", 1274, 1495, "W2"),
        ("07b", 1495, 1717, "W5"), ("08", 1717, 1800, "W2"),
    ],
    "15": [
        ("01", 0, 55, "W5"), ("03a", 55, 166, "W2"), ("02", 166, 222, "W1"),
        ("04", 222, 277, "W1"), ("06", 277, 388, "W2"), ("08", 388, 450, "W2"),
    ],
}

# Main-timeline scene stingers placed by Trailer.tsx. W5 owns the stingers.
MAIN_STINGERS = [
    (5, 4, 6, 2), (11, 4, 12, 2), (16, 4, 17, 2), (27, 4, 28, 2), (41, 5, 42, 2),
]


def trailer_root():
    return Path(__file__).resolve().parents[1]


def read_map(cut):
    return json.loads((trailer_root() / "data" / f"beatmap.{cut}.json").read_text(encoding="utf-8"))


def beat_frame(beat_map, bar, beat_in_bar=1):
    beats = beat_map["beats"]
    return next(beat["frame"] for beat in beats
                if beat["bar"] == bar and beat["beatInBar"] == beat_in_bar)


def section_frame(beat_map, section_id):
    return next(section["start"]["frame"] for section in beat_map["sections"]
                if section["id"] == section_id)


def scene_table(cut):
    """Ordered (start, end, label, owner); stingers come first, then scenes."""
    beat_map = read_map(cut)
    rows = []
    if cut == "main":
        for bar, beat, end_bar, end_beat in MAIN_STINGERS:
            rows.append((beat_frame(beat_map, bar, beat), beat_frame(beat_map, end_bar, end_beat),
                         "scene stinger", "W5"))
        rows.append((beat_frame(beat_map, 20), beat_frame(beat_map, 21), "builder stinger", "W5"))
        rows.append((beat_frame(beat_map, 32), beat_frame(beat_map, 33), "themes card", "W5"))
    else:
        # Cut stingers run from the beat before a segment start to the beat after.
        starts = [row[1] for row in SCENES[cut]]
        beats = [beat["frame"] for beat in beat_map["beats"]]
        for point in starts[1:]:
            before = max((frame for frame in beats if frame < point), default=0)
            after = min((frame for frame in beats if frame > point), default=point + 1)
            if point not in (SCENES[cut][-1][1],):
                rows.append((before, after, "scene stinger", "W5"))
        if cut == "60":
            break_frame = next(hit["frame"] for hit in beat_map["hits"] if hit["id"] == "first-stop")
            before = max((frame for frame in beats if frame < break_frame), default=0)
            after = min((frame for frame in beats if frame > break_frame), default=break_frame + 1)
            rows.append((before, after, "break stinger", "W5"))
    rows += [(start, end, label, owner) for label, start, end, owner in SCENES[cut]]
    return rows


def scene_at(rows, frame):
    # Rows are ordered stingers first, then scenes, so the first match is the
    # most specific range containing this frame.
    for start, end, label, owner in rows:
        if start <= frame < end:
            return (label, owner)
    return ("outside scene map", "?")


def decode(path):
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-map", "0:v:0",
         "-vf", f"scale={WIDTH}:{HEIGHT},format=rgb24", "-fps_mode", "passthrough",
         "-f", "rawvideo", "-"],
    )
    frame_bytes = WIDTH * HEIGHT * 3
    if len(raw) % frame_bytes:
        raise ValueError(f"{path}: raw size {len(raw)} is not a whole number of frames")
    return np.frombuffer(raw, dtype=np.uint8).reshape(-1, HEIGHT, WIDTH, 3)


def luminance(frames):
    out = np.empty(frames.shape[:3], dtype=np.float32)
    for start in range(0, len(frames), CHUNK):
        chunk = frames[start:start + CHUNK].astype(np.float32) / 255.0
        linear = np.where(chunk <= 0.04045, chunk / 12.92, ((chunk + 0.055) / 1.055) ** 2.4)
        out[start:start + len(chunk)] = linear @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    return out


def flashes(values):
    """Return (frame, darker, rise, fall) for each opposing change pair.

    A change is a frame-to-frame move of at least STEP. Two such moves in
    opposite directions form one flash at the extremum between them. Slow fades
    whose per-frame moves stay below STEP are not flashes.
    """
    delta = np.diff(values)
    moves = np.flatnonzero(np.abs(delta) >= STEP)
    found = []
    index = 0
    while index + 1 < len(moves):
        first, last = moves[index], moves[index + 1]
        if delta[first] * delta[last] >= 0 or last - first > WINDOW:
            index += 1
            continue
        # Consume both changes: one flash is a pair, so a down-up-down run is
        # one flash, not two overlapping pairs.
        segment = values[first:last + 2]
        if delta[first] > 0:
            turn = first + int(np.argmax(segment))
            darker = min(float(values[first]), float(values[last + 1]))
        else:
            turn = first + int(np.argmin(segment))
            darker = float(values[turn])
        if darker < DARK:
            found.append((int(turn), darker, abs(float(delta[first])), abs(float(delta[last]))))
        index += 2
    return found


def flagged_windows(count, flash_frames):
    frames = np.array(sorted({frame for frame, *_ in flash_frames}), dtype=int)
    windows = []
    for start in range(0, max(0, count - WINDOW + 1)):
        inside = frames[(frames >= start) & (frames < start + WINDOW)]
        if len(inside) > 3:
            windows.append((start, start + WINDOW - 1, len(inside), inside.tolist()))
    return windows


def check(path, cut):
    frames = decode(path)
    lum = luminance(frames)
    regions = [("full", lum.mean(axis=(1, 2)))]
    top, bottom = slice(0, HEIGHT // 2), slice(HEIGHT // 2, HEIGHT)
    left, right = slice(0, WIDTH // 2), slice(WIDTH // 2, WIDTH)
    regions += [
        ("top-left", lum[:, top, left].mean(axis=(1, 2))),
        ("top-right", lum[:, top, right].mean(axis=(1, 2))),
        ("bottom-left", lum[:, bottom, left].mean(axis=(1, 2))),
        ("bottom-right", lum[:, bottom, right].mean(axis=(1, 2))),
    ]
    rows = scene_table(cut)
    result = {"cut": cut, "path": str(path), "frames": len(frames), "regions": {}}
    for name, values in regions:
        found = flashes(values)
        windows = flagged_windows(len(values), found)
        result["regions"][name] = {
            "flashes": [{"frame": frame, "darker": round(darker, 3),
                         "rise": round(rise, 3), "fall": round(fall, 3)}
                        for frame, darker, rise, fall in found],
            "windows": windows,
        }
    return result


def describe(result, verbose=False):
    print("Approximate WCAG 2.3.1 general-flash check. NOT a certified Harding test.")
    print(f"{result['path']}  cut={result['cut']}  frames={result['frames']}  "
          f"sampled={WIDTH}x{HEIGHT}  window={WINDOW} frames")
    rows = scene_table_for(result["cut"])
    total = 0
    for name, data in result["regions"].items():
        windows = data["windows"]
        total += len(windows)
        print(f"  {name:>13}: {len(data['flashes'])} flashes, "
              f"{len(windows)} window(s) over 3")
        groups = []
        for window in windows:
            if groups and window[0] == groups[-1][-1][0] + 1:
                groups[-1].append(window)
            else:
                groups.append([window])
        for group in groups:
            frames = sorted({frame for window in group for frame in window[3]})
            owners = sorted({scene_at(rows, frame)[1] for frame in frames})
            print(f"    windows {group[0][0]}-{group[-1][0]} ({len(group)} windows, "
                  f"up to {max(window[2] for window in group)} flashes/s): "
                  f"frames {frames}; owners {owners}")
            if verbose:
                for start, end, count, inside in group:
                    scenes = [f"{frame}:{scene_at(rows, frame)[0]}" for frame in inside]
                    print(f"      window {start}-{end} ({count}): {', '.join(scenes)}")
    if total == 0:
        print("  no window exceeds 3 flashes in any region")
    return total


_SCENE_TABLES = {}


def scene_table_for(cut):
    if cut not in _SCENE_TABLES:
        _SCENE_TABLES[cut] = scene_table(cut)
    return _SCENE_TABLES[cut]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("preview", type=Path)
    parser.add_argument("--cut", choices=["main", "60", "15"], required=True)
    parser.add_argument("--json", type=Path)
    parser.add_argument("--verbose", action="store_true", help="print every flagged window")
    args = parser.parse_args()
    result = check(args.preview, args.cut)
    flagged = describe(result, args.verbose)
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"RESULT cut={args.cut} flagged_windows={flagged}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
