"""Synthesize Track #1: Main Shift Theme for Potatoes, Please."""

from __future__ import annotations

import math
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf

SR = 44100
BPM = 114.0
BEATS_PER_BAR = 4
NUM_BARS = 24
TOTAL_BEATS = NUM_BARS * BEATS_PER_BAR
LOOP_SECONDS = TOTAL_BEATS * 60.0 / BPM
N_LOOP = round(LOOP_SECONDS * SR)
SEC_PER_BEAT = LOOP_SECONDS / TOTAL_BEATS


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def beat_to_sample(beat: float) -> int:
    return round(beat * SEC_PER_BEAT * SR)


def add_wrapped(buf: np.ndarray, start_idx: int, chunk: np.ndarray) -> None:
    """Add mono or stereo chunk into stereo buffer buf with seamless loop wraparound."""
    n = len(buf)
    m = len(chunk)
    if m == 0:
        return
    chunk_st = np.column_stack((chunk, chunk)) if chunk.ndim == 1 else chunk
    start = start_idx % n
    if start + m <= n:
        buf[start : start + m] += chunk_st
    else:
        first = n - start
        buf[start:] += chunk_st[:first]
        pos = first
        while pos < m:
            take = min(n, m - pos)
            buf[:take] += chunk_st[pos : pos + take]
            pos += take


def pan_stereo(mono: np.ndarray, pan: float) -> np.ndarray:
    angle = (pan + 1.0) * 0.25 * math.pi
    return np.column_stack((mono * math.cos(angle), mono * math.sin(angle)))


def butter_lowpass(x: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    b, a = signal.butter(order, min(cutoff_hz / (SR * 0.5), 0.95), btype="low")
    return signal.lfilter(b, a, x, axis=0)


def butter_bandpass(x: np.ndarray, lo_hz: float, hi_hz: float, order: int = 2) -> np.ndarray:
    b, a = signal.butter(order, [max(lo_hz / (SR * 0.5), 0.001), min(hi_hz / (SR * 0.5), 0.95)], btype="band")
    return signal.lfilter(b, a, x, axis=0)


def peaking_eq(x: np.ndarray, freq_hz: float, q: float, gain_db: float) -> np.ndarray:
    a_lin = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / SR
    alpha = math.sin(w0) / (2.0 * q)
    cos_w0 = math.cos(w0)
    b0 = 1.0 + alpha * a_lin
    b1 = -2.0 * cos_w0
    b2 = 1.0 - alpha * a_lin
    a0 = 1.0 + alpha / a_lin
    a1 = -2.0 * cos_w0
    a2 = 1.0 - alpha / a_lin
    return signal.lfilter([b0 / a0, b1 / a0, b2 / a0], [1.0, a1 / a0, a2 / a0], x, axis=0)


def synth_bass(midi: float, dur_beats: float, vel: float = 0.85, rng: np.random.Generator | None = None) -> np.ndarray:
    """Punchy upright acoustic bass with crisp fingerboard definition."""
    if rng is None:
        rng = np.random.default_rng(0)
    dur_s = dur_beats * SEC_PER_BEAT
    release_s = 0.10
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    freq = f0 * (1.0 + 0.014 * np.exp(-t / 0.020))
    phase = 2.0 * math.pi * np.cumsum(freq) / SR

    wave = (
        0.78 * np.sin(phase) * np.exp(-t / max(0.50, dur_s * 1.35))
        + 0.44 * np.sin(2.0 * phase) * np.exp(-t / 0.34)
        + 0.24 * np.sin(3.0 * phase) * np.exp(-t / 0.19)
        + 0.12 * np.sin(4.0 * phase) * np.exp(-t / 0.10)
        + 0.06 * np.sin(5.0 * phase) * np.exp(-t / 0.05)
    )

    pluck_noise = butter_bandpass(rng.standard_normal(n) * np.exp(-t / 0.012), 160.0, 720.0)
    wave = wave + pluck_noise * 0.26
    wave = peaking_eq(wave, 180.0, q=1.2, gain_db=2.8)

    att = np.minimum(t / 0.004, 1.0)
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.6

    return np.tanh(wave * att * rel * (0.9 + 0.5 * vel)) * (0.42 * vel)


def _karplus_string(f0: float, n: int, damp: float, rng: np.random.Generator) -> np.ndarray:
    period = max(4, int(round(SR / f0)))
    exc = rng.uniform(-1.0, 1.0, period)
    exc -= np.mean(exc)
    pick_delay = max(1, period // 5)
    exc = exc - 0.60 * np.roll(exc, pick_delay)
    exc = butter_lowpass(exc, 6200.0, order=1)

    out = np.zeros(n, dtype=np.float64)
    out[:period] = exc
    for i in range(period, n):
        out[i] = damp * (0.52 * out[i - period] + 0.48 * out[i - period - 1])
    return out


def synth_balalaika(
    midi: float,
    dur_beats: float,
    vel: float = 0.80,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Double-course balalaika / mandolin pluck with real transient snap and RMS normalization."""
    if rng is None:
        rng = np.random.default_rng(1)
    dur_s = min(0.75, dur_beats * SEC_PER_BEAT + 0.16)
    n = int(dur_s * SR)
    f0 = midi_to_hz(midi)
    damp = 0.992 if midi < 66 else 0.989

    # Two unison strings slightly detuned (+-1.5 cents) for authentic acoustic shimmer
    s1 = _karplus_string(f0 * 0.9991, n, damp, rng)
    s2 = _karplus_string(f0 * 1.0009, n, damp, rng)
    sig = 0.5 * (s1 + s2)

    # Normalize early pluck peak consistently across registers
    peak = np.max(np.abs(sig[: int(0.05 * SR)]))
    if peak > 1e-6:
        sig *= 0.65 / peak

    # Acoustic wooden body + crisp string presence
    sig = peaking_eq(sig, 340.0, q=1.6, gain_db=2.5)
    sig = peaking_eq(sig, 1850.0, q=1.3, gain_db=3.0)
    sig = butter_lowpass(sig, 6800.0, order=1)

    t = np.arange(n, dtype=np.float64) / SR
    pick_click = butter_bandpass(rng.standard_normal(n), 2100.0, 5600.0) * np.exp(-t / 0.0022) * 0.16
    sig = sig + pick_click

    fade = min(int(0.030 * SR), n // 3)
    if fade > 0:
        sig[-fade:] *= np.linspace(1.0, 0.0, fade)
    return sig * (0.34 * vel)


def synth_bayan(
    midi: float,
    dur_beats: float,
    vel: float = 0.85,
    rng: np.random.Generator | None = None,
    legato: bool = False,
    grace_semi: int = 0,
) -> np.ndarray:
    """Expressive Russian bayan / accordion with crisp reed bite, optional grace-note mordent, and bellows swell."""
    if rng is None:
        rng = np.random.default_rng(10)
    dur_s = dur_beats * SEC_PER_BEAT
    staccato = dur_beats <= 0.40
    attack_s = 0.010 if (legato or staccato) else 0.022
    release_s = 0.050 if staccato else 0.080
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    # Pitch curve: optional nimble grace-note ornament with smooth 14ms finger slide
    if grace_semi != 0 and n > int(0.065 * SR):
        grace_hz = midi_to_hz(midi + grace_semi)
        glide_len = int(0.036 * SR)
        slide = int(0.015 * SR)
        pitch_hz = np.full(n, f0, dtype=np.float64)
        pitch_hz[:glide_len] = grace_hz
        pitch_hz[glide_len : glide_len + slide] = np.linspace(grace_hz, f0, slide)
    else:
        pitch_hz = f0 * (1.0 - 0.004 * np.exp(-t / 0.018))

    vib_ramp = np.clip((t - 0.13) / 0.16, 0.0, 1.0)
    vib = 1.0 + (0.0036 if not staccato else 0.0) * vib_ramp * np.sin(2.0 * math.pi * 5.1 * t)

    # Bellows envelope
    att = np.minimum(t / attack_s, 1.0) ** 0.78
    if staccato:
        swell = np.exp(-t / max(0.12, dur_s * 0.85))
    else:
        swell = 0.85 + 0.15 * np.sin(math.pi * np.minimum(t / max(dur_s, 0.05), 1.0))
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.4
    bellows = att * swell * rel

    # Scale reed harmonic bite inversely with pitch so high notes stay sweet & acoustic
    high_tame = np.clip((midi - 67.0) / 12.0, 0.0, 1.0)
    reed_mix = np.zeros(n, dtype=np.float64)
    for det in (0.9985, 1.0015):
        ph = 2.0 * math.pi * np.cumsum(pitch_hz * det * vib) / SR
        base = (
            1.00 * np.sin(ph)
            + (0.46 - 0.14 * high_tame) * np.sin(2.0 * ph)
            + (0.28 - 0.12 * high_tame) * np.cos(3.0 * ph)
            + (0.12 - 0.06 * high_tame) * np.sin(4.0 * ph)
            + (0.07 - 0.04 * high_tame) * np.cos(5.0 * ph)
        )
        drive = (0.90 - 0.22 * high_tame) + (1.15 - 0.35 * high_tame) * vel * bellows
        shaped = np.tanh(base * drive)
        reed_mix += shaped * 0.5

    # Formant: warm wood chest (410 Hz) + natural reed presence (1.35 kHz), tame nasal 2.3 kHz, smooth pitch-tracked LPF
    reed_mix = peaking_eq(reed_mix, 410.0, q=1.1, gain_db=3.0)
    reed_mix = peaking_eq(reed_mix, 1380.0, q=1.2, gain_db=1.5 - 1.0 * high_tame)
    reed_mix = peaking_eq(reed_mix, 2350.0, q=1.2, gain_db=-3.2)
    reed_mix = butter_lowpass(reed_mix, 4400.0 - 1100.0 * high_tame, order=2)

    if not legato:
        puff = butter_bandpass(rng.standard_normal(n), 420.0, 1700.0) * np.exp(-t / 0.011) * 0.045
    else:
        puff = 0.0

    return (reed_mix * bellows + puff) * (0.205 * vel)


def synth_clarinet(
    midi: float,
    dur_beats: float,
    vel: float = 0.78,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Crisp, woody cylindrical-bore clarinet with dynamic odd-harmonic bloom."""
    if rng is None:
        rng = np.random.default_rng(2)
    dur_s = dur_beats * SEC_PER_BEAT
    attack_s = 0.028
    release_s = 0.075
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    pitch_scoop = 1.0 - 0.005 * np.exp(-t / 0.022)
    vib_ramp = np.clip((t - 0.14) / 0.18, 0.0, 1.0)
    vib = 1.0 + 0.0034 * vib_ramp * np.sin(2.0 * math.pi * 4.9 * t)
    ph = 2.0 * math.pi * np.cumsum(f0 * pitch_scoop * vib) / SR

    att = np.minimum(t / attack_s, 1.0) ** 0.85
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.4
    env = att * rel

    drive = 1.30 + 1.15 * vel * env
    wave = np.tanh(drive * np.sin(ph)) + 0.14 * np.sin(2.0 * ph) * env
    wave = peaking_eq(wave, 550.0, q=1.2, gain_db=2.2)
    wave = peaking_eq(wave, 1500.0, q=1.3, gain_db=1.8)
    wave = butter_lowpass(wave, 3400.0, order=2)

    breath = butter_bandpass(rng.standard_normal(n), 900.0, 2800.0) * np.exp(-t / 0.025) * 0.075
    return (wave * env + breath) * (0.19 * vel)


def synth_cello_pad(midis: list[float], dur_beats: float, vel: float = 0.42, rng: np.random.Generator | None = None) -> np.ndarray:
    """Warm low-mid cello/viola backing pad (carved out above 1.1 kHz so lead & balalaika shine cleanly)."""
    if rng is None:
        rng = np.random.default_rng(12)
    dur_s = dur_beats * SEC_PER_BEAT
    n = int((dur_s + 0.20) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    mix = np.zeros(n, dtype=np.float64)
    for m in midis:
        # Keep strings an octave lower (warm body, out of lead's way!)
        f = midi_to_hz(m - 12 if m >= 65 else m)
        for det in (-0.0032, 0.0032):
            ph0 = rng.uniform(0.0, 2.0 * math.pi)
            ph = ph0 + 2.0 * math.pi * f * (1.0 + det) * t
            mix += (0.70 * np.sin(ph) + 0.25 * np.sin(2.0 * ph) + 0.10 * np.sin(3.0 * ph)) * 0.5
    mix /= max(1, len(midis))
    mix = butter_lowpass(mix, 980.0, order=2)
    att = np.minimum(t / 0.14, 1.0) ** 1.2
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.3
    return mix * att * rel * (0.20 * vel)


def synth_kick(vel: float = 0.9) -> np.ndarray:
    n = int(0.18 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    freq = 50.0 + 92.0 * np.exp(-t / 0.020)
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t / 0.082)
    beater = np.sin(2.0 * math.pi * 210.0 * t) * np.exp(-t / 0.008) * 0.24
    sig = np.tanh((body + beater) * 1.15) * (0.46 * vel)
    sig[-100:] *= np.linspace(1.0, 0.0, 100)
    return sig


def synth_snare_rim(vel: float = 0.72, ghost: bool = False, rng: np.random.Generator | None = None) -> np.ndarray:
    """Tight dry snare brush/rim crack — crisp & punchy, zero hiss wash."""
    if rng is None:
        rng = np.random.default_rng(3)
    n = int(0.095 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    snap = butter_bandpass(noise, 1800.0, 6800.0) * np.exp(-t / (0.014 if ghost else 0.026))
    body = butter_bandpass(noise, 260.0, 620.0) * np.exp(-t / 0.022)
    tone = np.sin(2.0 * math.pi * 185.0 * t) * np.exp(-t / 0.015) * 0.28
    att = np.minimum(t / 0.002, 1.0)
    return (snap * 0.55 + body * 0.45 + tone) * att * (0.28 * vel)


def synth_hat_tick(vel: float = 0.45, rng: np.random.Generator | None = None) -> np.ndarray:
    """Soft, dry brushed hi-hat / shaker chik (short filtered transient, zero ringing sines)."""
    if rng is None:
        rng = np.random.default_rng(4)
    n = int(0.036 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    # Warm dry air/brush band (2.8 - 7.5 kHz) with tight 9ms envelope -> natural soft 'chik'
    sig = butter_bandpass(noise, 2800.0, 7500.0) * np.exp(-t / 0.0085) * np.minimum(t / 0.0025, 1.0)
    return sig * (0.14 * vel)


def synth_board_knock(vel: float = 0.55, pitch_scale: float = 1.0, rng: np.random.Generator | None = None) -> np.ndarray:
    """Short damped wooden cutting-board tap."""
    if rng is None:
        rng = np.random.default_rng(5)
    n = int(0.048 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    imp = rng.standard_normal(n) * np.exp(-t / 0.004)
    m1 = butter_bandpass(imp, 560.0 * pitch_scale, 780.0 * pitch_scale, order=2)
    m2 = butter_bandpass(imp, 1150.0 * pitch_scale, 1520.0 * pitch_scale, order=2) * 0.6
    sig = (m1 + m2) * np.exp(-t / 0.015) * np.minimum(t / 0.001, 1.0)
    return sig * (0.58 * vel)


def synth_stamp_thud(rng: np.random.Generator | None = None) -> np.ndarray:
    """Subtle Ministry rubber-stamp thud + desk chime for *Papers, Please* wink on Section B entry."""
    if rng is None:
        rng = np.random.default_rng(7)
    n = int(0.24 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    thud = np.sin(2.0 * math.pi * 105.0 * t) * np.exp(-t / 0.025) * 0.45
    paper = butter_bandpass(rng.standard_normal(n), 600.0, 2600.0) * np.exp(-t / 0.018) * 0.22
    bell = np.sin(2.0 * math.pi * midi_to_hz(89.0) * t) * np.exp(-t / 0.14) * 0.09
    return (thud + paper + bell) * np.minimum(t / 0.002, 1.0)


def make_room_ir(duration_s: float = 1.15) -> np.ndarray:
    """Warm, crisp small-kitchen/hall stereo IR (less wash than v2 so leads stay intimate)."""
    rng = np.random.default_rng(777)
    n = int(duration_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ir = np.zeros((n, 2), dtype=np.float64)

    early_l = [(0.008, 0.58), (0.015, -0.42), (0.023, 0.30), (0.033, -0.22)]
    early_r = [(0.010, 0.55), (0.018, -0.40), (0.027, 0.28), (0.037, -0.20)]
    for ms_s, amp in early_l:
        ir[int(ms_s * SR), 0] += amp
    for ms_s, amp in early_r:
        ir[int(ms_s * SR), 1] += amp

    tail_start = int(0.020 * SR)
    fade_in = np.clip((t - 0.020) / 0.028, 0.0, 1.0)
    nl = rng.standard_normal(n)
    nr = rng.standard_normal(n)

    low_l = butter_bandpass(nl, 200.0, 1100.0) * np.exp(-t / 0.28) * 0.22
    low_r = butter_bandpass(nr, 200.0, 1100.0) * np.exp(-t / 0.28) * 0.22
    mid_l = butter_bandpass(nl, 1000.0, 3200.0) * np.exp(-t / 0.18) * 0.14
    mid_r = butter_bandpass(nr, 1000.0, 3200.0) * np.exp(-t / 0.18) * 0.14
    air_l = butter_bandpass(nl, 3000.0, 6400.0) * np.exp(-t / 0.09) * 0.05
    air_r = butter_bandpass(nr, 3000.0, 6400.0) * np.exp(-t / 0.09) * 0.05

    ir[tail_start:, 0] += (low_l[tail_start:] + mid_l[tail_start:] + air_l[tail_start:]) * fade_in[tail_start:]
    ir[tail_start:, 1] += (low_r[tail_start:] + mid_r[tail_start:] + air_r[tail_start:]) * fade_in[tail_start:]

    energy = np.sqrt(np.sum(ir**2) * 0.5)
    if energy > 0:
        ir *= 0.80 / energy
    return ir


def circular_reverb(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    n = len(x)
    out = np.zeros_like(x)
    for ch in range(2):
        out[:, ch] = np.fft.irfft(np.fft.rfft(x[:, ch], n=n) * np.fft.rfft(ir[:, ch], n=n), n=n)
    return out


def build_score() -> np.ndarray:
    rng = np.random.default_rng(42)

    bus_dry = np.zeros((N_LOOP, 2), dtype=np.float64)    # bass, kick
    bus_mid = np.zeros((N_LOOP, 2), dtype=np.float64)    # balalaika, perc, low strings
    bus_lead = np.zeros((N_LOOP, 2), dtype=np.float64)   # bayan, clarinet, stamp

    bars = [
        # Section A (Bars 0..7): Daily Quota in D minor
        (50, [62, 65, 69], 45, [62, 65, 69]),           # 1: Dm (D3 / A2)
        (50, [62, 65, 69], 45, [62, 65, 69]),           # 2: Dm
        (43, [55, 58, 62], 50, [58, 62, 67]),           # 3: Gm (G2 / D3)
        (45, [57, 61, 64, 67], 40, [61, 64, 67]),       # 4: A7 (A2 / E2)
        (50, [62, 65, 69], 45, [62, 65, 69]),           # 5: Dm
        (46, [58, 62, 65], 41, [58, 62, 65]),           # 6: Bb
        (43, [58, 62, 64], 45, [57, 61, 64, 67]),       # 7: Gm6 -> A7
        (50, [62, 65, 69], 45, [61, 64, 67]),           # 8: Dm -> A7 (stop-time break!)

        # Section B (Bars 8..15): Ministry Directive Shift
        (46, [58, 62, 65], 41, [58, 62, 65]),           # 9: Bb
        (48, [60, 64, 67, 70], 43, [60, 64, 67, 70]),   # 10: C7
        (41, [57, 60, 65], 48, [57, 60, 65]),           # 11: F
        (45, [57, 61, 64, 67], 40, [57, 61, 64, 67]),   # 12: A7/E
        (50, [62, 65, 69], 45, [62, 65, 69]),           # 13: Dm
        (43, [58, 62, 65], 48, [60, 64, 67]),           # 14: Gm7 -> C7
        (40, [56, 59, 62, 64], 40, [56, 59, 62, 64]),   # 15: E7
        (45, [57, 61, 64, 67], 45, [57, 61, 64, 67]),   # 16: A7 (build & breath)

        # Section A' (Bars 16..23): Full Kitchen Flow (Andalusian D-C-Bb-A bass)
        (50, [62, 65, 69], 50, [62, 65, 69]),           # 17: Dm
        (48, [62, 65, 69], 48, [62, 65, 69]),           # 18: Dm/C
        (46, [58, 62, 65], 46, [58, 62, 65]),           # 19: Bb
        (45, [57, 61, 64, 67], 40, [61, 64, 67]),       # 20: A7
        (43, [58, 62, 67], 50, [58, 62, 67]),           # 21: Gm
        (41, [62, 65, 69], 50, [62, 65, 69]),           # 22: Dm/F
        (40, [58, 62, 67], 45, [57, 61, 64, 67]),       # 23: Em7b5 -> A7
        (50, [62, 65, 69], 45, [61, 64, 67]),           # 24: Dm -> A7 turnaround
    ]

    for bar_idx, (b1, ch1, b3, ch3) in enumerate(bars):
        b0 = bar_idx * 4.0
        section_scale = 0.88 if bar_idx < 4 else (0.95 if bar_idx < 8 else (0.98 if bar_idx < 16 else 1.06))
        is_stop_bar8 = bar_idx == 7
        is_stop_bar16 = bar_idx == 15

        # 1. Upright Acoustic Bass
        bass_hits = [(b0 + 0.0, b1, 1.35, 0.94 * section_scale)]
        if is_stop_bar8:
            # Sharp bureaucratic stop on beat 2.0 (A7 chord stab), silence on 3-4!
            bass_hits.append((b0 + 2.0, 45, 0.45, 0.92))
        else:
            bass_hits.append((b0 + 2.0, b3, 1.35, 0.86 * section_scale))
            if bar_idx >= 4 and not is_stop_bar16:
                bass_hits.append((b0 + 1.5, b1 + 12 if bar_idx % 2 == 1 else b1, 0.40, 0.58 * section_scale))
                if bar_idx == 23:
                    # Crisp A2 -> C#3 leading turnaround step into D3 on Beat 1
                    bass_hits.append((b0 + 3.5, 49, 0.45, 0.78))
                else:
                    bass_hits.append((b0 + 3.5, b3 + 7 if bar_idx in (3, 11, 19) else b3, 0.40, 0.64 * section_scale))
            if is_stop_bar16:
                bass_hits.append((b0 + 3.0, 45, 0.40, 0.78))
                bass_hits.append((b0 + 3.5, 45, 0.40, 0.85))
        for beat, midi, dur, vel in bass_hits:
            jitter = int(rng.uniform(-0.002, 0.002) * SR)
            add_wrapped(bus_dry, beat_to_sample(beat) + jitter, pan_stereo(synth_bass(midi, dur, vel, rng), 0.0))

        # 2. Balalaika Acoustic Plucks (prominent, crisp, panned L/R!)
        if is_stop_bar8:
            pluck_events = [
                (0.5, ch1[0], 0.45, 0.65),
                (1.0, ch1[1], 0.45, 0.82),
                (1.0, ch1[2], 0.45, 0.78),
                (2.0, ch3[0], 0.35, 0.90),  # sharp chord stab on beat 3!
                (2.0, ch3[1], 0.35, 0.90),
                (2.0, ch3[2], 0.35, 0.90),
            ]
        elif bar_idx < 4:
            pluck_events = [
                (0.5, ch1[0], 0.45, 0.56),
                (1.0, ch1[1], 0.52, 0.82),
                (1.0, ch1[2], 0.52, 0.76),
                (2.5, ch3[0], 0.45, 0.56),
                (3.0, ch3[1], 0.52, 0.82),
                (3.0, ch3[2], 0.52, 0.76),
            ]
        else:
            c1 = ch1 + [ch1[0] + 12]
            c3 = ch3 + [ch3[0] + 12]
            pluck_events = [
                (0.5, c1[0], 0.42, 0.62),
                (1.0, c1[1], 0.48, 0.84),
                (1.0, c1[2], 0.48, 0.78),
                (1.5, c1[3], 0.42, 0.60),
                (2.5, c3[0], 0.42, 0.62),
                (3.0, c3[1], 0.48, 0.84),
                (3.0, c3[2], 0.48, 0.78),
                (3.5, c3[3], 0.42, 0.64),
            ]
            if bar_idx in (19, 23):
                pluck_events.append((3.75, c3[2] + 12, 0.32, 0.72))

        for off, midi, dur, vel in pluck_events:
            pan = -0.44 if int(off * 2) % 2 == 0 else 0.40
            jitter = int(rng.uniform(-0.003, 0.003) * SR)
            add_wrapped(
                bus_mid,
                beat_to_sample(b0 + off) + jitter,
                pan_stereo(synth_balalaika(midi, dur, vel * section_scale, rng), pan),
            )

        # 3. Low Cello Pad (subtle warm harmonic glue starting softly in B, anchored in A')
        if 8 <= bar_idx < 16 or bar_idx >= 16:
            pad_vel = 0.34 if bar_idx < 12 else (0.44 if bar_idx < 16 else 0.56)
            add_wrapped(bus_mid, beat_to_sample(b0), pan_stereo(synth_cello_pad(ch1, 1.9, pad_vel, rng), -0.22))
            if not is_stop_bar16:
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.0), pan_stereo(synth_cello_pad(ch3, 1.9, pad_vel, rng), 0.22))

        # 4. Crisp Kitchen Percussion (Zero noise hiss!)
        if is_stop_bar8:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.75, rng=rng), -0.08))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.88), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 2.0), pan_stereo(synth_snare_rim(0.88, rng=rng), -0.08))
            # Crisp double cutting-board knock pickup on beat 3.5 & 3.75 into Section B!
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.50), pan_stereo(synth_board_knock(0.68, 0.95, rng), 0.25))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_board_knock(0.75, 1.15, rng), 0.28))
        elif is_stop_bar16:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.72, rng=rng), -0.08))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.84), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_snare_rim(0.72, rng=rng), -0.08))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.5), pan_stereo(synth_snare_rim(0.68, ghost=True, rng=rng), 0.08))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_snare_rim(0.85, rng=rng), -0.05))
        else:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92 * section_scale), 0.0))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.78 * section_scale), 0.0))
            if bar_idx in (3, 11, 19, 23):
                add_wrapped(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_kick(0.64 * section_scale), 0.0))

            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.72 * section_scale, rng=rng), -0.09))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_snare_rim(0.80 * section_scale, rng=rng), -0.09))
            if bar_idx % 2 == 1:
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.75), pan_stereo(synth_snare_rim(0.36 * section_scale, ghost=True, rng=rng), 0.06))

            # Clean tight offbeat knife/hat ticks
            if bar_idx >= 2:
                for h_off in (0.5, 1.5, 2.5, 3.5):
                    add_wrapped(bus_mid, beat_to_sample(b0 + h_off), pan_stereo(synth_hat_tick(0.54 * section_scale, rng), -0.25))
            if bar_idx >= 8:
                for h_off in (0.0, 1.0, 2.0, 3.0):
                    add_wrapped(bus_mid, beat_to_sample(b0 + h_off), pan_stereo(synth_hat_tick(0.32 * section_scale, rng), 0.25))

            # Playful sparse cutting-board accents (every 2 bars, never constant!)
            if bar_idx >= 4 and bar_idx % 2 == 0:
                add_wrapped(bus_mid, beat_to_sample(b0 + 1.75), pan_stereo(synth_board_knock(0.50, 0.96, rng), 0.30))
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.50), pan_stereo(synth_board_knock(0.42, 1.12, rng), 0.28))

        # Ministry stamp + desk bell on Section B & A' arrival
        if bar_idx in (8, 16):
            add_wrapped(bus_lead, beat_to_sample(b0), pan_stereo(synth_stamp_thud(rng), 0.34))

    # 5. Signature Hook & Expressive Bayan Melody
    # Format: (start_beat, midi, dur_beats, vel, legato, grace_semi)
    bayan_melody = [
        # --- Section A (Bars 0..7): Catchy asymmetric D-minor hook with grace-note mordents ---
        # Bar 1-2: Signature hook (starts on beat 1 with crisp mordent, syncopated push into bar 2!)
        (0.00, 69, 0.46, 0.88, False, 1),    # A4 (grace Bb4->A4!)
        (0.50, 74, 0.72, 0.90, True, 0),     # D5 (octave-5th leap!)
        (1.25, 72, 0.24, 0.80, True, 0),     # C5
        (1.50, 70, 0.95, 0.86, True, 0),     # Bb4 (held across beat 3!)
        (2.50, 69, 0.45, 0.80, True, 0),     # A4
        (3.00, 65, 0.42, 0.78, True, 0),     # F4
        (3.50, 62, 0.45, 0.76, False, 0),    # D4

        # Bar 2: Playful rhythmic answer
        (4.50, 65, 0.35, 0.82, False, 0),    # F4 (offbeat start!)
        (5.00, 69, 0.35, 0.86, False, 0),    # A4 staccato
        (5.50, 72, 0.70, 0.88, True, 0),     # C5
        (6.25, 70, 0.24, 0.82, True, 0),     # Bb4
        (6.50, 69, 0.95, 0.84, True, 0),     # A4

        # Bar 3-4 (Gm -> A7): Rising climb + cheeky C#5->A4 snap
        (8.00, 67, 0.36, 0.84, False, 0),    # G4 staccato
        (8.50, 70, 0.36, 0.86, False, 0),    # Bb4
        (9.00, 74, 0.72, 0.92, True, -1),    # D5 (grace C#5->D5!)
        (9.75, 72, 0.24, 0.82, True, 0),     # C5
        (10.00, 70, 0.46, 0.86, True, 0),    # Bb4
        (10.50, 67, 0.95, 0.82, True, 0),    # G4

        (12.00, 73, 0.72, 0.90, False, -1),  # C#5 (A7 bite!)
        (12.75, 74, 0.24, 0.82, True, 0),    # D5
        (13.00, 76, 0.46, 0.88, True, 0),    # E5
        (13.50, 73, 0.46, 0.84, True, 0),    # C#5
        (14.00, 69, 0.95, 0.86, False, 0),   # A4

        # Bar 5-6 (Dm -> Bb): Higher variation climbing to F5!
        (16.00, 69, 0.46, 0.88, False, 1),   # A4 (mordent)
        (16.50, 74, 0.72, 0.92, True, 0),    # D5
        (17.25, 76, 0.24, 0.84, True, 0),    # E5
        (17.50, 77, 1.00, 0.94, True, 0),    # F5 (bright peak!)
        (18.50, 76, 0.46, 0.84, True, 0),    # E5
        (19.00, 74, 0.72, 0.86, True, 0),    # D5

        (20.00, 70, 0.46, 0.86, False, 0),   # Bb4
        (20.50, 74, 0.46, 0.88, True, 0),    # D5
        (21.00, 72, 0.72, 0.86, True, 0),    # C5
        (21.75, 70, 0.24, 0.82, True, 0),    # Bb4
        (22.00, 69, 0.95, 0.84, True, 0),    # A4
        (23.50, 65, 0.45, 0.78, False, 0),   # F4 pickup

        # Bar 7-8 (Gm6 -> A7 -> Dm stop-time break):
        (24.00, 67, 0.46, 0.86, False, 0),   # G4
        (24.50, 69, 0.46, 0.86, True, 0),    # A4
        (25.00, 70, 0.46, 0.88, True, 0),    # Bb4
        (25.50, 69, 0.46, 0.84, True, 0),    # A4
        (26.00, 67, 0.72, 0.88, False, 0),   # G4
        (26.75, 65, 0.24, 0.80, True, 0),    # F4
        (27.00, 64, 0.46, 0.84, True, 0),    # E4
        (27.50, 61, 0.46, 0.82, True, 0),    # C#4

        (28.00, 62, 1.35, 0.92, False, 0),   # D4 resolve
        (30.00, 69, 0.35, 0.88, False, 0),   # A4 sharp chord-stab accent on beat 3!

        # --- Section B (Bars 8..15): Varied 2-bar & 4-bar phrasing (Ministry Directive!) ---
        # Bars 9-10: Soaring 2-bar phrase over Bb -> C7
        (32.00, 74, 0.46, 0.88, False, -2),  # D5
        (32.50, 77, 1.00, 0.92, True, 0),    # F5
        (33.50, 74, 0.46, 0.84, True, 0),    # D5
        (34.00, 72, 0.72, 0.86, True, 0),    # C5
        (34.75, 70, 0.24, 0.82, True, 0),    # Bb4
        (35.00, 72, 0.85, 0.86, False, 0),   # C5

        (36.00, 76, 0.46, 0.88, False, -1),  # E5 (over C7)
        (36.50, 77, 0.95, 0.90, True, 0),    # F5 (sweeter warm peak than G5!)
        (37.50, 76, 0.46, 0.84, True, 0),    # E5
        (38.00, 72, 1.15, 0.86, False, 0),   # C5

        # Bars 11-12 (F -> A7/E): Lyrical lift then playful turnaround
        (40.00, 77, 0.72, 0.92, False, 0),   # F5
        (40.75, 76, 0.24, 0.84, True, 0),    # E5
        (41.00, 74, 0.46, 0.86, True, 0),    # D5
        (41.50, 72, 0.46, 0.84, True, 0),    # C5
        (42.00, 69, 1.25, 0.88, False, 0),   # A4
        # Clarinet answers in bar 12 beats 45..48!
        (44.00, 73, 0.72, 0.88, False, -1),  # C#5
        (44.75, 74, 0.24, 0.82, True, 0),    # D5
        (45.00, 76, 0.75, 0.88, False, 0),   # E5

        # Bars 13-14 (Dm -> Gm7 -> C7): Tight syncopated groove
        (48.00, 74, 0.36, 0.88, False, 0),   # D5
        (48.50, 69, 0.36, 0.82, False, 0),   # A4
        (49.00, 74, 0.72, 0.90, True, 0),    # D5
        (49.75, 72, 0.24, 0.82, True, 0),    # C5
        (50.00, 70, 0.72, 0.86, True, 0),    # Bb4
        (50.75, 69, 0.24, 0.80, True, 0),    # A4
        (51.00, 65, 0.75, 0.82, False, 0),   # F4

        (52.00, 67, 0.46, 0.86, False, 0),   # G4
        (52.50, 70, 0.46, 0.86, True, 0),    # Bb4
        (53.00, 74, 0.72, 0.90, True, 0),    # D5
        (54.00, 72, 1.25, 0.88, False, 0),   # C5 (over C7)

        # Bars 15-16 (E7 -> A7 tension climb into A')
        (56.00, 71, 0.46, 0.86, False, 0),   # B4
        (56.50, 74, 0.46, 0.88, True, 0),    # D5
        (57.00, 76, 0.72, 0.90, True, 0),    # E5
        (57.75, 74, 0.24, 0.84, True, 0),    # D5
        (58.00, 71, 0.95, 0.86, True, 0),    # B4
        (59.00, 68, 0.75, 0.84, False, 0),   # G#4

        (60.00, 69, 0.46, 0.88, False, 0),   # A4
        (60.50, 73, 0.46, 0.88, True, 0),    # C#5
        (61.00, 76, 0.72, 0.92, True, 0),    # E5
        (62.00, 73, 0.95, 0.90, False, 0),   # C#5
        (63.50, 69, 0.45, 0.82, False, 0),   # A4 pickup

        # --- Section A' (Bars 16..23): Full Kitchen Flow (reprises hook + higher energy!) ---
        (64.00, 69, 0.46, 0.90, False, 1),   # A4 (mordent!)
        (64.50, 74, 0.72, 0.94, True, 0),    # D5
        (65.25, 72, 0.24, 0.84, True, 0),    # C5
        (65.50, 70, 0.95, 0.90, True, 0),    # Bb4
        (66.50, 69, 0.45, 0.84, True, 0),    # A4
        (67.00, 65, 0.42, 0.82, True, 0),    # F4
        (67.50, 62, 0.45, 0.80, False, 0),   # D4

        (68.50, 65, 0.36, 0.84, False, 0),   # F4
        (69.00, 69, 0.36, 0.88, False, 0),   # A4
        (69.50, 72, 0.70, 0.90, True, 0),    # C5
        (70.25, 70, 0.24, 0.84, True, 0),    # Bb4
        (70.50, 69, 1.00, 0.86, True, 0),    # A4

        (72.00, 70, 0.36, 0.88, False, 0),   # Bb4
        (72.50, 74, 0.36, 0.88, False, 0),   # D5
        (73.00, 77, 0.72, 0.94, True, -1),   # F5! (climactic lift in A'!)
        (73.75, 76, 0.24, 0.84, True, 0),    # E5
        (74.00, 74, 0.46, 0.88, True, 0),    # D5
        (74.50, 70, 0.95, 0.84, True, 0),    # Bb4

        (76.00, 73, 0.72, 0.90, False, -1),  # C#5
        (76.75, 74, 0.24, 0.84, True, 0),    # D5
        (77.00, 76, 0.46, 0.90, True, 0),    # E5
        (77.50, 73, 0.46, 0.86, True, 0),    # C#5
        (78.00, 69, 0.95, 0.88, False, 0),   # A4

        (80.00, 67, 0.46, 0.86, False, 0),   # G4 (over Gm)
        (80.50, 70, 0.46, 0.88, True, 0),    # Bb4
        (81.00, 74, 0.72, 0.92, True, 0),    # D5
        (81.75, 72, 0.24, 0.84, True, 0),    # C5
        (82.00, 70, 1.15, 0.88, False, 0),   # Bb4
        (83.50, 69, 0.45, 0.82, False, 0),   # A4

        (84.00, 69, 0.72, 0.88, False, 0),   # A4 (over Dm/F)
        (84.75, 65, 0.24, 0.82, True, 0),    # F4
        (85.00, 62, 0.46, 0.84, True, 0),    # D4
        (85.50, 65, 0.46, 0.84, True, 0),    # F4
        (86.00, 69, 1.15, 0.88, False, 0),   # A4

        (88.00, 70, 0.46, 0.88, False, 0),   # Bb4 (over Em7b5 -> A7)
        (88.50, 69, 0.46, 0.84, True, 0),    # A4
        (89.00, 67, 0.46, 0.86, True, 0),    # G4
        (89.50, 65, 0.46, 0.84, True, 0),    # F4
        (90.00, 64, 0.72, 0.88, False, 0),   # E4
        (90.75, 65, 0.24, 0.82, True, 0),    # F4
        (91.00, 67, 0.46, 0.86, True, 0),    # G4
        (91.50, 61, 0.46, 0.84, True, 0),    # C#4

        (92.00, 62, 1.60, 0.92, False, 0),   # D4 resolve
        (94.50, 64, 0.42, 0.78, False, 0),   # E4 crisp turnaround pickup into Bar 1!
        (95.00, 65, 0.42, 0.82, True, 0),    # F4
        (95.50, 67, 0.46, 0.86, True, 0),    # G4 -> A4 at beat 0!
    ]

    for st, midi, dur, vel, leg, grace in bayan_melody:
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_bayan(midi, dur, vel, rng, legato=leg, grace_semi=grace), -0.14))
        # Subtle harmonic 3rd/6th duet on Section A' long focal notes
        if st >= 64.0 and dur >= 0.95:
            harm = midi - 4 if midi in (69, 70, 74, 77) else midi - 3
            add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_bayan(harm, dur, vel * 0.42, rng, legato=True), 0.16))

    # 6. Clarinet Interweaving Counter-Lines (varied rhythm & duet fills)
    clarinet_notes = [
        # Bar 4 & Bar 8 fills
        (15.00, 69, 0.35, 0.56),
        (15.50, 67, 0.42, 0.54),

        # Section B interwoven countermelodies
        (39.00, 67, 0.42, 0.68),
        (39.50, 69, 0.46, 0.72),
        (45.75, 73, 0.24, 0.68),
        (46.00, 74, 0.46, 0.72),
        (46.50, 72, 0.46, 0.70),
        (47.00, 69, 0.80, 0.74),

        (54.50, 70, 0.46, 0.70),
        (55.00, 69, 0.46, 0.70),
        (55.50, 67, 0.46, 0.68),

        (62.50, 69, 0.46, 0.68),
        (63.00, 67, 0.46, 0.66),

        # Section A' warm duet answers
        (79.00, 69, 0.42, 0.64),
        (79.50, 67, 0.45, 0.62),
        (87.00, 65, 0.42, 0.64),
        (87.50, 69, 0.45, 0.68),
    ]
    for st, midi, dur, vel in clarinet_notes:
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_clarinet(midi, dur, vel, rng), 0.24))

    # Room IR reverb (cleaner, drier presence so leads & balalaika stay tactile)
    room_ir = make_room_ir(1.15)
    rev_send = bus_mid * 0.38 + bus_lead * 0.72
    wet_room = circular_reverb(rev_send, room_ir)

    master = bus_dry + bus_mid * 0.90 + bus_lead * 0.86 + wet_room * 0.34

    # Wrap-continuous master EQ & gentle bus saturation
    master_2x = np.vstack((master, master))
    b_hp, a_hp = signal.butter(2, 34.0 / (SR * 0.5), btype="high")
    master_2x = signal.lfilter(b_hp, a_hp, master_2x, axis=0)
    master_2x = peaking_eq(master_2x, 160.0, q=0.9, gain_db=1.2)
    master_2x = peaking_eq(master_2x, 3200.0, q=1.0, gain_db=0.8)

    pre_peak = float(np.max(np.abs(master_2x)))
    if pre_peak > 0.85:
        master_2x *= 0.85 / pre_peak
    drive = 1.12
    master_2x = np.tanh(master_2x * drive) / math.tanh(drive)
    master = master_2x[N_LOOP:]

    peak = np.max(np.abs(master))
    if peak > 0:
        target = 10.0 ** (-1.2 / 20.0)
        master = master * (target / peak)

    return master.astype(np.float32)


def main() -> None:
    out_dir = Path(__file__).resolve().parent
    out_wav = out_dir / "track1_main_shift.wav"
    seam_wav = out_dir / "track1_main_shift_seam.wav"
    audio = build_score()
    sf.write(out_wav, audio, SR, subtype="PCM_16")

    n_3s = 3 * SR
    seam_audio = np.vstack((audio[-n_3s:], audio[:n_3s]))
    sf.write(seam_wav, seam_audio, SR, subtype="PCM_16")

    seam_jump = float(np.max(np.abs(audio[0] - audio[-1])))
    typical_step = float(np.percentile(np.abs(np.diff(audio, axis=0)), 99))
    rms = float(np.sqrt(np.mean(audio**2)))
    print(
        f"Wrote {out_wav} | duration={len(audio)/SR:.3f}s | rms={20*math.log10(rms+1e-9):.1f} dBFS | "
        f"seam_jump={seam_jump:.5f} (p99_step={typical_step:.5f})"
    )


if __name__ == "__main__":
    main()
