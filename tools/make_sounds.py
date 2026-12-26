"""Cuts the game's effects out of ESC-50 recordings (see src/sounds/README.md for who made them).

Usage: python make_sounds.py <folder with the ESC-50 wavs>
"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np

src, out = Path(sys.argv[1]), Path(__file__).resolve().parent.parent / "src" / "sounds"
out.mkdir(exist_ok=True)
RATE = 44100

def cut(clip, start, length, fx="anull"):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(length), "-i", str(src / f"{clip}.wav"), "-af", fx, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()

def onset(a, level=0.12):
    """Drops the silence before the sound starts, so it answers the player at once."""
    first = int(np.argmax(np.abs(a) > level * np.abs(a).max()))
    return a[max(0, first - RATE // 400):]

def save(name, a, peak=0.85, tail=0.06):
    if tail: a[-int(tail * RATE):] *= np.linspace(1, 0, int(tail * RATE))
    a = a / np.abs(a).max() * peak
    tmp = out / f"{name}.wav"
    with wave.open(str(tmp), "wb") as w:
        w.setparams((1, 2, RATE, 0, "NONE", ""))
        w.writeframes((a * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-b:a", "96k", str(out / f"{name}.mp3")], check=True)
    tmp.unlink()

# Engine: 3 s of a diesel idling, blended into itself so it repeats without a seam. The file runs past
# the repeat because mp3 adds a little silence at both ends; the game loops the part in the middle.
a, loop, blend = cut("3-128160-A-44", 0.5, 4, "highpass=f=35"), 3 * RATE, RATE // 2
k = np.linspace(0, np.pi / 2, blend)
one = a[:loop].copy()
one[:blend] = a[:blend] * np.sin(k) + a[loop:loop + blend] * np.cos(k)
save("engine", np.concatenate([one, one[: RATE // 2]]), 0.8, 0)

save("horn", onset(cut("4-178402-A-43", 0.9, 1.0))[: int(0.6 * RATE)])
save("beep", onset(cut("2-54086-A-43", 0, 0.5))[: int(0.35 * RATE)])
save("cow", onset(cut("3-163727-A-3", 0.3, 2.2)), 0.8, 0.3)
save("laugh", onset(cut("5-263775-A-26", 0, 0.9)), 0.8, 0.15)
save("clap", onset(cut("5-221567-A-22", 0, 3.4)), 0.8, 1.2)
save("glass", onset(cut("3-203371-A-39", 0, 1.2)), 0.85, 0.4)
save("coin", onset(cut("3-203371-A-39", 0.22, 0.4, "highpass=f=3500"), 0.3)[: int(0.3 * RATE)], 0.6, 0.2)
knock = onset(cut("4-261068-A-30", 0.8, 0.6), 0.3)
save("slap", knock[: int(0.22 * RATE)], 0.9)
save("thud", onset(cut("4-261068-A-30", 0.8, 0.6, "lowpass=f=420,asetrate=30000,aresample=44100"), 0.3)[: int(0.4 * RATE)], 0.95, 0.15)
save("step", onset(cut("2-133889-A-30", 0.1, 0.5, "lowpass=f=1500"), 0.3)[: int(0.13 * RATE)], 0.7)
