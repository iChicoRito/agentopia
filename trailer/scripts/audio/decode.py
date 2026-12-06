"""Decode the pinned soundtracks to their gapless, sample-zero timelines.

v1 (the 2:27 track) is the source of the 60 s and 15 s edits; v2 (the 1:28 track, prompt-23) is the main trailer.
The full decodes stay out of public/ because no composition plays them.
"""

from contextlib import contextmanager
from hashlib import file_digest
from pathlib import Path
import subprocess
from tempfile import NamedTemporaryFile

import numpy as np
import soundfile as sf

TRAILER = Path(__file__).resolve().parents[2]
SOURCE = TRAILER.parent / "src/assets/bgm/agentopia-trialer-bgm.mp3"
AUDIO = TRAILER / "public/audio"
DATA = TRAILER / "data"
SOURCE_WAV = TRAILER / "renders/audio/source.wav"
SOURCE_SHA256 = "d390004a3f4fec0e1c72c6cada8706bf5f72ba5f10250ae48ed96d9c5ff729a9"
RATE = 48_000
SAMPLES = 7_234_560
FPS = 30
# (path, sha256, samples, first sample above 0.001, decode)
TRACKS = {
    "v1": (SOURCE, SOURCE_SHA256, SAMPLES, 23_053, SOURCE_WAV),
    "v2": (TRAILER.parent / "src/assets/bgm/agentopia-trialer-bgm-v2.mp3",
           "39920be286eb25876c8122d8f51e6ec2008c1c4cba2e01696a22e102ce6e5965", 4_238_336, 1_519,
           TRAILER / "renders/audio/source-v2.wav"),
}
SOURCE_V2_WAV = TRACKS["v2"][4]


def check_source(track="v1"):
    path, sha256, *_ = TRACKS[track]
    with path.open("rb") as source:
        digest = file_digest(source, "sha256").hexdigest()
    if digest != sha256:
        raise ValueError(f"Soundtrack {track} hash changed ({digest}). Measure and review a new map.")


def read_source(wav, track="v1"):
    _, _, samples, first, _ = TRACKS[track]
    audio, rate = sf.read(wav, dtype="float32", always_2d=True)
    if rate != RATE or audio.shape != (samples, 2):
        raise ValueError(f"Expected gapless {samples} x 2 at {RATE}, got {audio.shape} at {rate}")
    active = np.flatnonzero(np.max(np.abs(audio), axis=1) > 0.001)
    if not len(active) or active[0] != first:
        raise ValueError(f"Decoded PCM start differs from the measured soundtrack {track}")
    return audio


@contextmanager
def staged_wav(wav):
    wav.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=wav.parent, suffix=".wav", delete=False) as target:
        partial = Path(target.name)
    try:
        yield partial
        partial.replace(wav)
    finally:
        partial.unlink(missing_ok=True)


def decode(wav, track="v1"):
    check_source(track)
    with staged_wav(wav) as partial:
        subprocess.run(
            ["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(TRACKS[track][0]),
             "-map", "0:a:0", "-ar", str(RATE), "-c:a", "pcm_f32le", str(partial)],
            check=True,
        )
        audio = read_source(partial, track)
    print(f"{wav.name}: {len(audio):,} stereo samples at {RATE} Hz")
    return audio


if __name__ == "__main__":
    decode(SOURCE_WAV)
    decode(SOURCE_V2_WAV, "v2")
