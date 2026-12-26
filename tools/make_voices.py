"""Performs every line in src/voices/lines.json: open Nepali Piper voices, then acting on top.

A plain computer voice reads. To make it act, each phrase is spoken on its own and reshaped in Praat:
higher and wider pitch, a push from one phrase to the next, a drawn-out last vowel, a shake for fear.

pip install piper-tts praat-parselmouth, put ne_NP-google-medium and ne_NP-chitwan-medium in one folder
as google.onnx and chitwan.onnx (with their .json files), then: python make_voices.py <folder> [moment ...]
"""
import json, re, subprocess, sys, wave
from pathlib import Path
import numpy as np
import parselmouth
from parselmouth.praat import call
from piper_tts import PiperVoice, SynthesisConfig

models = Path(sys.argv[1])
only = sys.argv[2:]
out = Path(__file__).resolve().parent.parent / "src" / "voices"
RATE = 22050
# who: model, speaker, size of the voice (above 1 = smaller person). chitwan is a man, every google speaker a woman.
CAST = {"khalasi": ("chitwan", None, 1.07), "uncle": ("chitwan", None, 0.86), "man": ("chitwan", None, 0.96), "boy": ("google", 9, 1.16), "auntie": ("google", 0, 1.05)}
# mood: pitch, how wide the tune swings, speed, pitch step per phrase, stretch of the last vowel, shake, gap between phrases
MOOD = {
    "call":    (1.22, 1.7, 1.10, 1.07, 2.0, 0.00, 0.05),
    "rush":    (1.18, 1.6, 1.28, 1.08, 1.2, 0.00, 0.03),
    "panic":   (1.38, 1.8, 1.25, 1.09, 1.7, 0.05, 0.03),
    "angry":   (1.14, 2.0, 1.12, 1.08, 1.4, 0.00, 0.07),
    "grumble": (0.94, 1.7, 0.98, 0.96, 1.7, 0.00, 0.12),
    "cry":     (1.22, 1.9, 0.95, 0.95, 2.2, 0.06, 0.12),
    "wow":     (1.28, 2.2, 1.00, 1.06, 1.9, 0.00, 0.08),
    "joke":    (1.08, 2.0, 1.05, 1.03, 1.7, 0.00, 0.12),
    "doubt":   (1.10, 1.9, 1.02, 1.12, 1.6, 0.00, 0.10),
}
voices = {m: PiperVoice.load(str(models / f"{m}.onnx")) for m in ("google", "chitwan")}

def speak(text, model, speaker, speed):
    raw = models / "raw.wav"
    with wave.open(str(raw), "wb") as f:
        voices[model].synthesize_wav(text, f, syn_config=SynthesisConfig(speaker_id=speaker, length_scale=1 / speed, noise_scale=0.8, noise_w_scale=0.7))
    with wave.open(str(raw)) as f: a = np.frombuffer(f.readframes(f.getnframes()), "<i2") / 32768
    loud = np.where(np.abs(a) > 0.02 * np.abs(a).max())[0]
    return a[max(0, loud[0] - 200): loud[-1] + 400]

def act(a, pitch, swing, drawl, shake, asks, low):
    snd = parselmouth.Sound(a, RATE)
    m = call(snd, "To Manipulation", 0.01, low, low * 4.2)
    old = call(m, "Extract pitch tier")
    n = call(old, "Get number of points")
    if n < 4: return a
    t = np.array([call(old, "Get time from index", i + 1) for i in range(n)])
    f = np.array([call(old, "Get value at index", i + 1) for i in range(n)])
    mid = np.median(f)
    st = np.clip(12 * np.log2(f / mid), -8, 8)
    st = np.convolve(np.pad(st, 2, "edge"), np.ones(5) / 5, "valid") * swing
    where = (t - t[0]) / max(0.01, t[-1] - t[0])
    st += 2.5 * np.sin(np.pi * np.clip(where * 1.1, 0, 1))          # lean into the middle of the phrase
    if asks: st += 7 * np.clip((where - 0.7) / 0.3, 0, 1)            # a question climbs at the end
    st = np.clip(st, -9, 11) + shake * 12 * np.sin(2 * np.pi * 6.5 * t)
    new = call("Create PitchTier", "p", 0, snd.duration)
    for ti, s in zip(t, st): call(new, "Add point", ti, float(np.clip(mid * pitch * 2 ** (s / 12), 75, 620)))
    call([new, m], "Replace pitch tier")
    # Hold the last vowel: stretch only the end of the voiced part.
    end = t[-1]; start = max(0.02, end - 0.16)
    d = call("Create DurationTier", "d", 0, snd.duration)
    for ti, v in ((0, 1), (start - 0.01, 1), (start, drawl), (end, drawl), (end + 0.005, 1)): call(d, "Add point", ti, v)
    call([d, m], "Replace duration tier")
    return call(m, "Get resynthesis (overlap-add)").values[0]

lines, report = {}, []
for key, group in json.loads((out / "lines.json").read_text("utf8")).items():
    lines[key] = []
    for i, line in enumerate(group, 1):
        who, mood, text = line if isinstance(line, list) else (line["who"], line["mood"], line["text"])
        name = f"{key}-{i}"
        lines[key].append(dict(file=name, who=who, mood=mood, text=text))
        if only and key not in only: continue
        model, speaker, size = CAST[who]
        pitch, swing, speed, step, drawl, shake, gap = MOOD[mood]
        parts = []
        phrases = [p.strip() for p in re.findall(r"[^!?,]+[!?,]?", text) if p.strip()]
        for k, p in enumerate(phrases):
            last = k == len(phrases) - 1
            held = drawl if last or p.endswith("!") else 1 + (drawl - 1) * 0.3
            a = act(speak(p, model, speaker, speed / size), pitch / size * step ** k, swing, held, shake, p.endswith("?"), 75 if model == "chitwan" else 130)
            parts += [a / np.abs(a).max() * (0.75 + 0.25 * (k + 1) / len(phrases)), np.zeros(int(gap * RATE))]
        a = np.concatenate(parts[:-1])
        a = np.tanh(a * 1.8) / np.tanh(1.8)  # a raised voice is a rough one
        raw = models / "act.wav"
        with wave.open(str(raw), "wb") as w:
            w.setparams((1, 2, RATE, 0, "NONE", "")); w.writeframes((a * 30000).astype("<i2").tobytes())
        fx = (f"asetrate={int(RATE * size)},aresample=32000,highpass=f=140,equalizer=f=2800:t=q:w=1:g=5,"
              "acompressor=threshold=-20dB:ratio=4:attack=4:release=80:makeup=3,aecho=0.9:0.25:38:0.18,loudnorm=I=-14:TP=-1.5,aresample=32000")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", fx, "-ac", "1", "-b:a", "56k", str(out / f"{name}.mp3")], check=True)
        f0 = parselmouth.Sound(a, RATE).to_pitch(0.01, 70, 600).selected_array["frequency"]; f0 = f0[f0 > 0]
        report.append((name, who, mood, round(len(a) / RATE / size, 1), "s", round(float(np.median(f0)) * size), "Hz, swing", round(float(12 * np.log2(np.percentile(f0, 95) / np.percentile(f0, 5))), 1), "semitones"))
(out / "lines.json").write_text(json.dumps(lines, ensure_ascii=False, indent=1) + "\n", "utf8")
for r in report: print(*r)
