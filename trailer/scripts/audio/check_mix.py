"""Measure the scheduled SFX against music windows and verify mix headroom."""

import json
import subprocess
from fractions import Fraction

import numpy as np
from scipy import signal
import soundfile as sf

from decode import AUDIO, FPS, RATE, TRAILER


def rms(wave):
    return np.sqrt(np.mean(wave ** 2))


def check_mix():
    schedules = subprocess.check_output(
        ["node", "--input-type=module", "-e",
         """import {MUSIC_GAIN, getSfxSchedule} from './src/timing/sfx.ts';
         console.log(JSON.stringify({gain: MUSIC_GAIN, cuts: Object.fromEntries(
           ['main', '60', '15'].map(cut => [cut, getSfxSchedule(cut)]))}));
         """],
        cwd=TRAILER, text=True,
    )
    mix = json.loads(schedules)
    for cut, schedule in mix["cuts"].items():
        name = "main.wav" if cut == "main" else f"cut-{cut}.wav"
        music, rate = sf.read(AUDIO / name, dtype="float32", always_2d=True)
        assert rate == RATE
        music *= mix["gain"]
        bus = np.zeros_like(music)
        for cue in schedule:
            file = cue["file"]
            path = TRAILER / "public" / file
            if not path.exists() and file.startswith("app/"):
                path = TRAILER.parent / "src/assets" / file.removeprefix("app/")
            sound, source_rate = sf.read(path, dtype="float32", always_2d=True)
            if source_rate != RATE:
                ratio = Fraction(RATE, source_rate)
                sound = signal.resample_poly(sound, ratio.numerator, ratio.denominator, axis=0)
            start = cue["frame"] * (RATE // FPS)
            sound = sound[:len(music)-start] * cue["volume"]
            bus[start:start+len(sound)] += sound
            if cue["id"] != "coin":
                delta = 20 * np.log10(rms(sound) / rms(music[start:start+len(sound)]))
                print(f"{cut:>4} {cue['id']:<20} {cue['frame']:>4}  {delta:5.1f} dB vs music")
                assert delta <= -8, f"{cut} {cue['id']} covers the backing track ({delta:.1f} dB)"
        sfx_peak, mix_peak = np.max(np.abs(bus)), np.max(np.abs(music + bus))
        assert sfx_peak <= 0.15 and mix_peak <= 10 ** (-1 / 20)
        print(f"{cut:>4} mix peak {20 * np.log10(mix_peak):.2f} dBFS; SFX bus peak {sfx_peak:.4f}")


if __name__ == "__main__":
    check_mix()
