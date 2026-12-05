"""Synthesize tactile kitchen & Ministry SFX for Potatoes, Please."""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf

SR = 44100


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def butter_bandpass(x: np.ndarray, lo_hz: float, hi_hz: float, order: int = 2) -> np.ndarray:
    b, a = signal.butter(order, [max(lo_hz / (SR * 0.5), 0.001), min(hi_hz / (SR * 0.5), 0.95)], btype="band")
    return signal.lfilter(b, a, x, axis=0)


def butter_lowpass(x: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    b, a = signal.butter(order, min(cutoff_hz / (SR * 0.5), 0.95), btype="low")
    return signal.lfilter(b, a, x, axis=0)


def finish_sfx(mono_or_stereo: np.ndarray, target_peak_db: float = -3.0) -> np.ndarray:
    """Normalize cleanly, apply tiny edge fades to guarantee zero click, and return stereo float32."""
    sig = np.asarray(mono_or_stereo, dtype=np.float64)
    if sig.ndim == 1:
        sig = np.column_stack((sig, sig))
    n = len(sig)
    fade_in = min(int(0.002 * SR), n // 8)
    fade_out = min(int(0.012 * SR), n // 4)
    if fade_in > 0:
        sig[:fade_in] *= np.linspace(0.0, 1.0, fade_in)[:, None]
    if fade_out > 0:
        sig[-fade_out:] *= np.linspace(1.0, 0.0, fade_out)[:, None]
    peak = float(np.max(np.abs(sig)))
    if peak > 1e-8:
        target = 10.0 ** (target_peak_db / 20.0)
        sig *= target / peak
    return sig.astype(np.float32)


def synth_peel_scrape() -> np.ndarray:
    """Smooth, tactile paring-blade scrape across potato skin (non-fatiguing on rapid drags)."""
    rng = np.random.default_rng(101)
    n = int(0.165 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    # Gentle swelling glide envelope (22ms attack so repeated triggers never sound like machine-gun snares)
    env = np.minimum(t / 0.022, 1.0) * np.exp(-t / 0.060)
    # Soft starchy skin texture (800-2200 Hz) + subtle crisp blade hiss (2600-4600 Hz)
    skin = butter_bandpass(noise, 750.0, 2100.0, order=2)
    blade = butter_bandpass(noise, 2600.0, 4600.0, order=2) * 0.34
    # Subtle micro-ripple (38 Hz) simulates blade gliding over natural skin texture
    ripple = 0.80 + 0.20 * np.sin(2.0 * math.pi * 38.0 * t)

    sig = (skin + blade) * env * ripple
    return finish_sfx(sig, target_peak_db=-8.5)


def synth_knife_gouge() -> np.ndarray:
    """Wet starchy slice + dull flesh thud when paring knife cuts deep into potato."""
    rng = np.random.default_rng(102)
    n = int(0.185 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    # Wet starchy slice sweep + muted root-vegetable crunch
    thump = np.sin(2.0 * math.pi * (128.0 * np.exp(-t / 0.024) + 62.0) * t) * np.exp(-t / 0.032) * 0.45
    slice_env = np.minimum(t / 0.008, 1.0) * np.exp(-t / 0.048)
    wet_slice = butter_bandpass(noise, 1400.0, 4400.0, order=2) * slice_env * 0.62
    crunch = butter_bandpass(noise, 500.0, 1400.0, order=2) * np.exp(-t / 0.032) * 0.48

    sig = np.tanh((thump + wet_slice + crunch) * 1.35)
    return finish_sfx(sig, target_peak_db=-5.0)


def synth_eye_pop() -> np.ndarray:
    """Satisfying crisp flick-pop when scooping out a buried potato eye."""
    rng = np.random.default_rng(103)
    n = int(0.135 * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Upward pitch pop (260 Hz -> 590 Hz in 24ms) + soft wooden flick
    freq = 260.0 + 340.0 * (1.0 - np.exp(-t / 0.016))
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    pop = np.sin(phase) * np.exp(-t / 0.026) * np.minimum(t / 0.003, 1.0)
    flick = butter_bandpass(rng.standard_normal(n), 1100.0, 3400.0) * np.exp(-t / 0.011) * 0.32

    return finish_sfx(pop + flick, target_peak_db=-5.0)


def synth_tuber_flip() -> np.ndarray:
    """Soft airy turn + cushioned wooden cutting-board landing pat."""
    rng = np.random.default_rng(104)
    n = int(0.195 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    # Gentle air whoosh (0..80ms)
    whoosh_env = np.sin(math.pi * np.clip(t / 0.095, 0.0, 1.0)) ** 1.4
    whoosh = butter_bandpass(noise, 380.0, 1450.0) * whoosh_env * 0.32

    # Soft board landing thud at t=75ms
    t2 = np.maximum(t - 0.072, 0.0)
    gate = (t >= 0.072).astype(np.float64)
    thud_f = 95.0 + 65.0 * np.exp(-t2 / 0.018)
    thud_ph = 2.0 * math.pi * np.cumsum(thud_f) / SR
    thud = np.sin(thud_ph) * np.exp(-t2 / 0.032) * gate * 0.65
    pat = butter_bandpass(noise, 300.0, 1100.0) * np.exp(-t2 / 0.016) * gate * 0.42

    return finish_sfx(whoosh + thud + pat, target_peak_db=-4.5)


def synth_pot_plop() -> np.ndarray:
    """Juicy stockpot water plop + secondary bubble bloop + warm damped pot ring."""
    rng = np.random.default_rng(105)
    n = int(0.32 * SR)
    t = np.arange(n, dtype=np.float64) / SR

    # Pure resonant water bubble sweep (230 Hz -> 690 Hz)
    drop_f = 230.0 + 460.0 * (1.0 - np.exp(-t / 0.038))
    drop_ph = 2.0 * math.pi * np.cumsum(drop_f) / SR
    plop = np.sin(drop_ph) * np.exp(-t / 0.044) * np.minimum(t / 0.005, 1.0) * 0.85

    # Secondary tiny bubble echo at t=68ms
    t_b2 = np.maximum(t - 0.068, 0.0)
    g_b2 = (t >= 0.068).astype(np.float64)
    b2_f = 380.0 + 440.0 * (1.0 - np.exp(-t_b2 / 0.025))
    b2_ph = 2.0 * math.pi * np.cumsum(b2_f) / SR
    bubble2 = np.sin(b2_ph) * np.exp(-t_b2 / 0.030) * g_b2 * 0.34

    # Subtle damped pot rim warmth
    pot_ring = 0.14 * np.sin(2.0 * math.pi * 296.0 * t) * np.exp(-t / 0.085)

    # Soft liquid splash shimmer
    t_sp = np.maximum(t - 0.014, 0.0)
    sp_gate = (t >= 0.014).astype(np.float64)
    splash = butter_bandpass(rng.standard_normal(n), 1100.0, 4200.0) * np.exp(-t_sp / 0.036) * sp_gate * 0.24

    left = plop + bubble2 * 0.85 + pot_ring + splash * 0.9
    right = plop + bubble2 * 1.05 + pot_ring * 0.95 + np.roll(splash, 100) * 0.9
    return finish_sfx(np.column_stack((left, right)), target_peak_db=-3.5)


def synth_chute_clank() -> np.ndarray:
    """Hollow sheet-metal reject chute clank + dull tuber rattle."""
    rng = np.random.default_rng(106)
    n = int(0.30 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    # First metallic bin impact at t=0, secondary rattle bounce at t=78ms
    def metal_hit(t_rel: np.ndarray, scale: float) -> np.ndarray:
        modes = (
            0.50 * np.sin(2.0 * math.pi * 195.0 * t_rel) * np.exp(-t_rel / 0.085)
            + 0.35 * np.sin(2.0 * math.pi * 338.0 * t_rel) * np.exp(-t_rel / 0.060)
            + 0.24 * np.sin(2.0 * math.pi * 518.0 * t_rel) * np.exp(-t_rel / 0.042)
            + 0.14 * np.sin(2.0 * math.pi * 872.0 * t_rel) * np.exp(-t_rel / 0.024)
        )
        imp = butter_bandpass(noise, 400.0, 2600.0) * np.exp(-t_rel / 0.014) * 0.45
        return (modes + imp) * scale

    hit1 = metal_hit(t, 1.0)
    t2 = np.maximum(t - 0.078, 0.0)
    hit2 = metal_hit(t2, 0.48) * (t >= 0.078)

    left = hit1 + hit2 * 0.85
    right = hit1 * 0.92 + hit2 * 1.05
    return finish_sfx(np.column_stack((left, right)), target_peak_db=-3.5)


def synth_citation_stamp() -> np.ndarray:
    """Heavy *Papers, Please* rubber-stamp THUNK + crisp mechanical citation printer ticks."""
    rng = np.random.default_rng(107)
    n = int(0.38 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    # Heavy desk thump (122 Hz -> 50 Hz)
    f = 50.0 + 78.0 * np.exp(-t / 0.020)
    ph = 2.0 * math.pi * np.cumsum(f) / SR
    thunk = np.sin(ph) * np.exp(-t / 0.058) * 0.80
    clack = butter_bandpass(noise, 600.0, 2800.0) * np.exp(-t / 0.016) * 0.55

    # Crisp 4-tick mechanical dot-matrix slip printer feed starting at 115ms
    printer_l = np.zeros(n, dtype=np.float64)
    printer_r = np.zeros(n, dtype=np.float64)
    for idx, tick_s in enumerate((0.115, 0.160, 0.205, 0.250)):
        tr = np.maximum(t - tick_s, 0.0)
        g = (t >= tick_s).astype(np.float64)
        snap = butter_bandpass(rng.standard_normal(n), 1500.0, 4800.0) * np.exp(-tr / 0.008) * g
        mech = np.sin(2.0 * math.pi * (480.0 + idx * 35.0) * tr) * np.exp(-tr / 0.010) * g * 0.32
        tick_sig = (snap * 0.65 + mech) * 0.48
        printer_l += tick_sig * (0.95 if idx % 2 == 0 else 0.78)
        printer_r += tick_sig * (0.78 if idx % 2 == 0 else 0.95)

    left = np.tanh((thunk + clack + printer_l) * 1.25)
    right = np.tanh((thunk + clack * 0.95 + printer_r) * 1.25)
    return finish_sfx(np.column_stack((left, right)), target_peak_db=-3.0)


def synth_shift_pass() -> np.ndarray:
    """Warm, modest two-tone wooden/desk approval chime (D5 -> A5 soft bell-marimba)."""
    n = int(0.34 * SR)
    t = np.arange(n, dtype=np.float64) / SR

    def warm_chime(t_rel: np.ndarray, midi: float) -> np.ndarray:
        f = midi_to_hz(midi)
        return (
            0.78 * np.sin(2.0 * math.pi * f * t_rel) * np.exp(-t_rel / 0.095)
            + 0.20 * np.sin(2.0 * math.pi * (2.0 * f) * t_rel) * np.exp(-t_rel / 0.045)
            + 0.07 * np.sin(2.0 * math.pi * (3.0 * f) * t_rel) * np.exp(-t_rel / 0.022)
        ) * np.minimum(t_rel / 0.003, 1.0)

    n1 = warm_chime(t, 74.0)  # D5
    t2 = np.maximum(t - 0.085, 0.0)
    n2 = warm_chime(t2, 81.0) * (t >= 0.085)  # A5

    left = n1 * 0.85 + n2 * 0.72
    right = n1 * 0.72 + n2 * 0.88
    return finish_sfx(np.column_stack((left, right)), target_peak_db=-4.5)


def synth_day_complete() -> np.ndarray:
    """Warm bayan/bell ledger cadence (D4 -> F4 -> A4 -> D5 + warm Dm chord bloom) for shift end."""
    n = int(1.30 * SR)
    t = np.arange(n, dtype=np.float64) / SR

    notes = [
        (0.00, 62.0, 0.16, 0.72),   # D4
        (0.13, 65.0, 0.16, 0.78),   # F4
        (0.26, 69.0, 0.16, 0.84),   # A4
        (0.40, 74.0, 0.72, 1.00),   # D5 resolve
    ]
    left = np.zeros(n, dtype=np.float64)
    right = np.zeros(n, dtype=np.float64)

    for idx, (start_s, midi, dur_s, vel) in enumerate(notes):
        t_rel = np.maximum(t - start_s, 0.0)
        gate = (t >= start_s).astype(np.float64)
        f = midi_to_hz(midi)
        att = np.minimum(t_rel / 0.018, 1.0)
        env = att * np.exp(-t_rel / (dur_s * 0.85 + 0.12)) * gate

        # Warm soft accordion/marimba blend (no harsh waveshaping edge)
        tone = (
            0.70 * np.sin(2.0 * math.pi * f * t_rel)
            + 0.25 * np.sin(4.0 * math.pi * f * t_rel) * np.exp(-t_rel / 0.28)
            + 0.10 * np.sin(6.0 * math.pi * f * t_rel) * np.exp(-t_rel / 0.14)
        )
        tone = butter_lowpass(tone, 2800.0)
        pan = -0.24 + 0.16 * idx
        left += tone * env * vel * math.cos((pan + 1.0) * 0.25 * math.pi)
        right += tone * env * vel * math.sin((pan + 1.0) * 0.25 * math.pi)

    # Warm final Dm chord bloom underneath D5 (D4 + F4 + A4)
    t_harm = np.maximum(t - 0.40, 0.0)
    gate_h = (t >= 0.40).astype(np.float64)
    att_h = np.minimum(t_harm / 0.035, 1.0)
    env_h = att_h * np.exp(-t_harm / 0.48) * gate_h
    for m, pan_h in ((62.0, -0.25), (65.0, 0.0), (69.0, 0.25)):
        fh = midi_to_hz(m)
        v = (0.78 * np.sin(2.0 * math.pi * fh * t_harm) + 0.18 * np.sin(4.0 * math.pi * fh * t_harm)) * env_h * 0.22
        left += v * math.cos((pan_h + 1.0) * 0.25 * math.pi)
        right += v * math.sin((pan_h + 1.0) * 0.25 * math.pi)

    return finish_sfx(np.column_stack((left, right)), target_peak_db=-2.5)


SFX_GENERATORS = {
    "peel_scrape": synth_peel_scrape,
    "knife_gouge": synth_knife_gouge,
    "eye_pop": synth_eye_pop,
    "tuber_flip": synth_tuber_flip,
    "pot_plop": synth_pot_plop,
    "chute_clank": synth_chute_clank,
    "citation_stamp": synth_citation_stamp,
    "shift_pass": synth_shift_pass,
    "day_complete": synth_day_complete,
}


def build_all_sfx(out_dir: Path) -> dict[str, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    rendered: dict[str, Path] = {}
    audition_parts: list[np.ndarray] = []
    gap = np.zeros((int(0.45 * SR), 2), dtype=np.float32)

    for name, fn in SFX_GENERATORS.items():
        audio = fn()
        wav_path = out_dir / f"{name}.wav"
        sf.write(wav_path, audio, SR, subtype="PCM_16")
        rendered[name] = wav_path
        audition_parts.append(audio)
        audition_parts.append(gap)

    audition = np.vstack(audition_parts)
    audition_path = out_dir / "sfx_audition.wav"
    sf.write(audition_path, audition, SR, subtype="PCM_16")
    return rendered


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "sfx_wav"
    rendered = build_all_sfx(out_dir)
    for name, path in rendered.items():
        data, _ = sf.read(path)
        print(f"{name:16s} -> {len(data)/SR:.3f}s | {path.name}")
    print(f"Audition WAV: {out_dir / 'sfx_audition.wav'}")


if __name__ == "__main__":
    main()
