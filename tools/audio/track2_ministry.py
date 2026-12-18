"""Synthesize Track #2: Cold Ministry Canteen Loop and Draft-Slam Drop for Potatoes, Please."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dsp import (
    SR,
    add_linear,
    add_wrapped,
    butter_bandpass,
    butter_highpass,
    butter_lowpass,
    circular_reverb,
    linear_reverb,
    make_room_ir,
    master_chain,
    midi_to_hz,
    pan_stereo,
    peaking_eq,
)

BPM = 80.0
BEATS_PER_BAR = 4
NUM_BARS = 16
DROP_BARS = 4
TOTAL_BEATS = NUM_BARS * BEATS_PER_BAR
DROP_BEATS = DROP_BARS * BEATS_PER_BAR
SEC_PER_BEAT = 60.0 / BPM
LOOP_SECONDS = TOTAL_BEATS * SEC_PER_BEAT
DROP_SECONDS = DROP_BEATS * SEC_PER_BEAT
N_LOOP = round(LOOP_SECONDS * SR)
N_DROP = round(DROP_SECONDS * SR)

LOOP_START_SAMPLE = 0
LOOP_END_SAMPLE = N_LOOP
DROP_END_SAMPLE = N_DROP


def beat_to_sample(beat: float) -> int:
    """Convert beat offset to exact sample index."""
    return round(beat * SEC_PER_BEAT * SR)


def waveguide_string(
    freq_hz: float,
    excite: np.ndarray,
    n_samples: int,
    rt60_s: float,
    brightness: float = 0.28,
) -> np.ndarray:
    """Karplus-Strong physical waveguide resonator with fractional delay and frequency-dependent damping."""
    s = min(max(brightness, 0.04), 0.48)
    period_target = max(4.0, (SR / freq_hz) - s)
    d_int = int(math.floor(period_target))
    frac = period_target - d_int

    out = np.zeros(n_samples, dtype=np.float64)
    init_len = min(len(excite), d_int + 2, n_samples)
    out[:init_len] = excite[:init_len]

    # Target -60 dB decay per period: g_period = 10^(-3 * period / (SR * rt60_s))
    g_period = 10.0 ** (-3.0 * (SR / freq_hz) / (SR * max(rt60_s, 0.08)))
    b_lp = np.array([1.0 - s, s], dtype=np.float64)
    zi = np.zeros(1, dtype=np.float64)

    pos = d_int + 2
    while pos < n_samples:
        step = min(d_int, n_samples - pos)
        seg_a = out[pos - d_int : pos - d_int + step]
        seg_b = out[pos - d_int - 1 : pos - d_int - 1 + step]
        u = (1.0 - frac) * seg_a + frac * seg_b
        v, zi = signal.lfilter(b_lp, [1.0], u, zi=zi)
        out[pos : pos + step] = v * g_period
        if pos < len(excite):
            add_n = min(step, len(excite) - pos)
            out[pos : pos + add_n] += excite[pos : pos + add_n] * 0.25
        pos += step

    return out


def synth_iron_pot_thud(vel: float = 0.85, damp: float = 1.0, rng: np.random.Generator | None = None) -> np.ndarray:
    """Heavy cast-iron boiler/kettle thud with tight chest weight and dark metallic punch."""
    if rng is None:
        rng = np.random.default_rng(201)
    n = int((0.30 / max(0.6, damp)) * SR)
    t = np.arange(n, dtype=np.float64) / SR

    sub_f = 50.0 + 88.0 * np.exp(-t / 0.016)
    sub_ph = 2.0 * math.pi * np.cumsum(sub_f) / SR
    sub = np.sin(sub_ph) * np.exp(-t / (0.145 / damp))

    modes = (
        0.38 * np.sin(2.0 * math.pi * 124.0 * t) * np.exp(-t / (0.095 / damp))
        + 0.24 * np.sin(2.0 * math.pi * 194.0 * t) * np.exp(-t / (0.060 / damp))
        + 0.14 * np.sin(2.0 * math.pi * 310.0 * t) * np.exp(-t / (0.032 / damp))
    )
    mallet = butter_bandpass(rng.standard_normal(n), 190.0, 980.0) * np.exp(-t / 0.009) * 0.48
    sig = np.tanh((sub + modes + mallet) * 1.42) * (0.58 * vel)
    sig *= np.minimum(t / 0.0018, 1.0)
    fade = min(int(0.025 * SR), n // 4)
    if fade > 0:
        sig[-fade:] *= np.linspace(1.0, 0.0, fade)
    return sig


def synth_metal_rim(vel: float = 0.65, pitch: float = 1.0, rng: np.random.Generator | None = None) -> np.ndarray:
    """Dry steel tray / iron pipe rim tap for stark mechanical backbeats."""
    if rng is None:
        rng = np.random.default_rng(202)
    n = int(0.11 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    clack = butter_bandpass(noise, 740.0, 2600.0) * np.exp(-t / 0.011) * 0.56
    ring = (
        0.38 * np.sin(2.0 * math.pi * (404.0 * pitch) * t) * np.exp(-t / 0.024)
        + 0.20 * np.sin(2.0 * math.pi * (672.0 * pitch) * t) * np.exp(-t / 0.015)
    )
    sig = (clack + ring) * np.minimum(t / 0.0015, 1.0) * (0.40 * vel)
    sig[-80:] *= np.linspace(1.0, 0.0, 80)
    return sig


def synth_scale_latch(vel: float = 0.55, rng: np.random.Generator | None = None) -> np.ndarray:
    """Distant damped cast-iron soup-ladle / scale spring chime once per phrase."""
    if rng is None:
        rng = np.random.default_rng(210)
    n = int(0.62 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    strike = butter_bandpass(rng.standard_normal(n), 460.0, 1950.0) * np.exp(-t / 0.0055) * 0.36
    modes = (
        0.52 * np.sin(2.0 * math.pi * 261.6 * t) * np.exp(-t / 0.21)
        + 0.28 * np.sin(2.0 * math.pi * 415.3 * t) * np.exp(-t / 0.13)
        + 0.14 * np.sin(2.0 * math.pi * 698.5 * t) * np.exp(-t / 0.075)
    )
    sig = (strike + modes) * np.minimum(t / 0.002, 1.0) * (0.28 * vel)
    sig[-int(0.05 * SR) :] *= np.linspace(1.0, 0.0, int(0.05 * SR))
    return sig


def synth_ratchet_tick(
    vel: float = 0.50,
    accent: bool = False,
    secondary: bool = False,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Dry mechanical conveyor/scale ratchet notch (zero continuous hiss)."""
    if rng is None:
        rng = np.random.default_rng(203)
    n = int(0.045 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    lo_band, hi_band = (980.0, 2900.0) if secondary else (1350.0, 3900.0)
    pin_f = 760.0 if secondary else (1120.0 if accent else 940.0)
    tooth1 = butter_bandpass(noise, lo_band, hi_band) * np.exp(-t / 0.0045) * 0.68
    pin = np.sin(2.0 * math.pi * pin_f * t) * np.exp(-t / 0.0055) * 0.28

    t2 = np.maximum(t - 0.013, 0.0)
    g2 = (t >= 0.013).astype(np.float64)
    tooth2 = butter_bandpass(rng.standard_normal(n), lo_band + 350.0, hi_band + 300.0) * np.exp(-t2 / 0.0032) * g2 * 0.28

    sig = (tooth1 + pin + tooth2) * np.minimum(t / 0.001, 1.0)
    return sig * (0.34 * vel * (1.25 if accent else 1.0))


def synth_conveyor_latch(vel: float = 0.45, rng: np.random.Generator | None = None) -> np.ndarray:
    """Short metallic conveyor pawl / tray slide accent for Section B escalation."""
    if rng is None:
        rng = np.random.default_rng(209)
    n = int(0.085 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    scrape = butter_bandpass(noise, 520.0, 1950.0) * np.exp(-t / 0.020) * 0.52
    clunk = (
        0.44 * np.sin(2.0 * math.pi * 242.0 * t) * np.exp(-t / 0.018)
        + 0.28 * np.sin(2.0 * math.pi * 518.0 * t) * np.exp(-t / 0.011)
    )
    sig = (scrape + clunk) * np.minimum(t / 0.002, 1.0) * (0.28 * vel)
    sig[-80:] *= np.linspace(1.0, 0.0, 80)
    return sig


def synth_steam_chuff(vel: float = 0.40, dur_scale: float = 1.0, rng: np.random.Generator | None = None) -> np.ndarray:
    """Cold pneumatic valve chuff foreshadowing kitchen conveyor machinery."""
    if rng is None:
        rng = np.random.default_rng(204)
    n = int(0.13 * dur_scale * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    env = np.minimum(t / 0.012, 1.0) * np.exp(-t / (0.030 * dur_scale))
    puff = butter_bandpass(noise, 640.0, 2150.0, order=2) * env
    fade = min(120, n // 4)
    puff[-fade:] *= np.linspace(1.0, 0.0, fade)
    return puff * (0.23 * vel)


def synth_industrial_bass(
    midi: float,
    dur_beats: float,
    vel: float = 0.85,
    muted: bool = False,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Deep, tight Ministry sub-bass pulse with solid woody pluck definition (audible on phone speakers)."""
    if rng is None:
        rng = np.random.default_rng(205)
    dur_s = dur_beats * SEC_PER_BEAT
    release_s = 0.08 if muted else 0.16
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    freq = f0 * (1.0 + 0.011 * np.exp(-t / 0.016))
    ph = 2.0 * math.pi * np.cumsum(freq) / SR
    damp = 0.28 if muted else max(0.62, dur_s * 1.25)
    wave = (
        0.86 * np.sin(ph) * np.exp(-t / damp)
        + 0.44 * np.sin(2.0 * ph) * np.exp(-t / (0.20 if muted else 0.38))
        + 0.16 * np.sin(3.0 * ph) * np.exp(-t / 0.12)
        + 0.07 * np.sin(4.0 * ph) * np.exp(-t / 0.065)
    )
    attack_click = butter_bandpass(rng.standard_normal(n), 150.0, 560.0) * np.exp(-t / 0.010) * 0.24
    wave = peaking_eq(wave + attack_click, 132.0, q=1.1, gain_db=3.2)
    wave = butter_lowpass(wave, 660.0 if muted else 800.0, order=2)

    att = np.minimum(t / 0.0045, 1.0)
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.5
    return np.tanh(wave * att * rel * (1.05 + 0.38 * vel)) * (0.54 * vel)


def synth_contrabass_pizz(
    midi: float,
    dur_beats: float,
    vel: float = 0.78,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Woody plucked acoustic contrabass via physical Karplus-Strong waveguide and body cavity EQ."""
    if rng is None:
        rng = np.random.default_rng(206)
    dur_s = dur_beats * SEC_PER_BEAT
    n = int((dur_s + 0.28) * SR)
    f0 = midi_to_hz(midi)

    # Finger-pad lowpass impulse (minimal metallic click, rich woody gut tension)
    p_len = max(16, int(SR / f0) + 2)
    raw_exc = butter_lowpass(rng.standard_normal(p_len), 780.0 + 380.0 * vel, order=2)
    t_ex = np.arange(p_len, dtype=np.float64) / SR
    excite = raw_exc * np.sin(math.pi * np.minimum(t_ex / (p_len / SR), 1.0))

    string = waveguide_string(f0, excite, n, rt60_s=max(0.75, dur_s * 1.45), brightness=0.38)
    # Double-bass f-hole chest cavity formants
    body = peaking_eq(string, 98.0, q=1.3, gain_db=4.2)
    body = peaking_eq(body, 215.0, q=1.4, gain_db=2.8)
    body = peaking_eq(body, 480.0, q=1.2, gain_db=-2.8)
    body = butter_lowpass(body, 960.0, order=2)

    t = np.arange(n, dtype=np.float64) / SR
    att = np.minimum(t / 0.008, 1.0)
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.exp(-np.arange(n - rel_idx) / (0.11 * SR))
        rel[-int(0.03 * SR) :] *= np.linspace(1.0, 0.0, int(0.03 * SR))
    sig = np.tanh(body * att * rel * 1.35) * (0.42 * vel)
    return sig


def synth_cold_piano(
    midi: float,
    dur_beats: float,
    vel: float = 0.72,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Dusty upright felt-piano built from twin physical waveguide strings + felt mallet impulse."""
    if rng is None:
        rng = np.random.default_rng(207)
    dur_s = dur_beats * SEC_PER_BEAT
    release_s = 0.34
    n = int((dur_s + release_s) * SR)
    f0 = midi_to_hz(midi)

    # Felt hammer strike noise shaped to roll off brittle brightness
    p_len = max(16, int(SR / f0) + 4)
    felt_cut = 1350.0 + 1300.0 * vel
    exc1 = butter_lowpass(rng.standard_normal(p_len), felt_cut, order=2)
    exc2 = butter_lowpass(rng.standard_normal(p_len), felt_cut * 0.92, order=2)

    # Twin unison piano strings slightly detuned (~0.45 Hz) for authentic cold acoustic beating
    rt60 = max(1.4, dur_s * 2.1 + 0.6)
    s1 = waveguide_string(f0, exc1, n, rt60_s=rt60, brightness=0.34)
    s2 = waveguide_string(f0 * 1.0012 + 0.22, exc2, n, rt60_s=rt60 * 0.96, brightness=0.36)
    strings = 0.52 * s1 + 0.48 * s2

    # Upright wooden soundboard resonance + felt hammer thump
    t = np.arange(n, dtype=np.float64) / SR
    hammer_thump = butter_bandpass(rng.standard_normal(n), 140.0, 680.0) * np.exp(-t / 0.011) * (0.18 + 0.08 * vel)
    board = peaking_eq(strings + hammer_thump, 235.0, q=1.1, gain_db=2.8)
    board = peaking_eq(board, 620.0, q=1.3, gain_db=-2.2)
    board = peaking_eq(board, 1480.0, q=1.1, gain_db=1.6)
    board = butter_lowpass(board, 2500.0 + 700.0 * vel, order=2)

    att = np.minimum(t / 0.005, 1.0)
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.exp(-np.arange(n - rel_idx) / (0.14 * SR))
        rel[-int(0.03 * SR) :] *= np.linspace(1.0, 0.0, int(0.03 * SR))

    peak = float(np.max(np.abs(board)))
    if peak > 1e-6:
        board = board / max(peak, 0.55)
    return np.tanh(board * att * rel * 1.15) * (0.34 * vel)


def synth_bayan_breath(
    midi: float,
    dur_beats: float,
    vel: float = 0.68,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Stark low Russian bayan bassoon-register chord breath with hollow reed chamber EQ."""
    if rng is None:
        rng = np.random.default_rng(208)
    dur_s = dur_beats * SEC_PER_BEAT
    attack_s = min(0.095, dur_s * 0.25)
    release_s = 0.20
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    pitch = f0 * (1.0 - 0.003 * np.exp(-t / 0.045))
    bellows_sway = 1.0 + 0.0009 * np.sin(2.0 * math.pi * 2.4 * t)
    mix = np.zeros(n, dtype=np.float64)
    # Wet/dry pair with hollow reed spectral dip on 2nd partial and woody chamber emphasis on 3rd/5th
    weights = {1: 1.00, 2: 0.24, 3: 0.42, 4: 0.14, 5: 0.19, 6: 0.08, 7: 0.07}
    for det in (0.9988, 1.0012):
        ph = 2.0 * math.pi * np.cumsum(pitch * bellows_sway * det) / SR
        reed = np.zeros(n, dtype=np.float64)
        for k, w in weights.items():
            if f0 * k >= 0.42 * SR:
                continue
            reed += w * np.sin(k * ph + 0.4 * k)
        mix += np.tanh(reed * 0.72) * 0.5

    # Subtle valve air hiss + button onset click
    air = butter_bandpass(rng.standard_normal(n), 320.0, 1450.0) * 0.06
    btn_click = butter_bandpass(rng.standard_normal(n), 550.0, 1950.0) * np.exp(-t / 0.006) * 0.14
    body = peaking_eq(mix + air + btn_click, 275.0, q=1.4, gain_db=3.2)
    body = peaking_eq(body, 660.0, q=1.4, gain_db=2.2)
    body = peaking_eq(body, 1300.0, q=1.1, gain_db=-4.2)
    body = butter_lowpass(body, 1350.0, order=2)

    att = np.minimum(t / max(attack_s, 0.02), 1.0) ** 1.3
    swell = np.sin(math.pi * np.clip(t / max(dur_s * 1.1, 0.15), 0.0, 0.96)) ** 0.65
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.5
    return body * att * swell * rel * (0.28 * vel)


def synth_boiler_gong(vel: float = 0.92, rng: np.random.Generator | None = None) -> np.ndarray:
    """Deep dark cast-iron cauldron impact for beat 0 of the draft slam drop."""
    if rng is None:
        rng = np.random.default_rng(211)
    n = int(1.90 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f_root = midi_to_hz(36.0)  # C2 = 65.41 Hz

    bloom = np.minimum(t / 0.006, 1.0)
    wobble = 1.0 + 0.009 * np.exp(-t / 0.10)
    # Inharmonic cauldron plate modes (1 : 1.78 : 2.83 : 4.24)
    ring = (
        0.56 * np.sin(2.0 * math.pi * (f_root * wobble) * t) * np.exp(-t / 0.66)
        + 0.32 * np.sin(2.0 * math.pi * 116.5 * t) * np.exp(-t / 0.42)
        + 0.22 * np.sin(2.0 * math.pi * 185.0 * t) * np.exp(-t / 0.26)
        + 0.12 * np.sin(2.0 * math.pi * 278.0 * t) * np.exp(-t / 0.15)
    )
    clank = butter_bandpass(rng.standard_normal(n), 280.0, 1450.0) * np.exp(-t / 0.016) * 0.50
    sig = np.tanh((ring + clank) * 1.24) * bloom * (0.50 * vel)
    sig = butter_lowpass(sig, 1300.0, order=2)
    sig[-int(0.15 * SR) :] *= np.linspace(1.0, 0.0, int(0.15 * SR))
    return sig


def _schedule_loop_elements(
    bus_dry: np.ndarray,
    bus_mid: np.ndarray,
    bus_lead: np.ndarray,
    rng: np.random.Generator,
) -> None:
    """Populate the 16-bar C-minor kitchen-industrial Ministry loop buses."""
    bar_specs = [
        # Section A1 (Bars 0..3): Brutal dry machinery & bass establishing hook
        (36, 36, 0.88),  # Cm pedal
        (36, 39, 0.90),  # Cm -> Eb/C
        (36, 34, 0.90),  # Cm -> Bb/C
        (38, 31, 0.92),  # Dm7b5 -> G

        # Section A2 (Bars 4..7): Contrabass pizzicato & cold upright piano phrase enter
        (36, 36, 0.94),  # Cm
        (36, 41, 0.96),  # Cm -> Fm
        (32, 34, 0.96),  # Ab -> Bb
        (31, 31, 0.98),  # G turnaround

        # Section B1 (Bars 8..11): Conveyor accelerates with dual gears & stark bayan breaths
        (32, 32, 1.00),  # Ab
        (29, 36, 1.02),  # Fm
        (38, 31, 1.02),  # Dm7b5 -> G
        (36, 35, 1.04),  # Cm -> G/B

        # Section B2 (Bars 12..15): Full shift pressure locking cleanly back into Bar 0
        (36, 34, 1.05),  # Cm -> Cm/Bb
        (32, 32, 1.05),  # Ab
        (29, 38, 1.04),  # Fm -> Dm7b5
        (31, 31, 1.02),  # G turnaround into Bar 0 C2
    ]

    for bar_idx, (r1, r3, intensity) in enumerate(bar_specs):
        b0 = bar_idx * 4.0

        # 1. Deep dry industrial bass ostinato
        bass_notes: list[tuple[float, float, float, float, bool]] = [
            (0.0, r1, 1.40, 0.96 * intensity, False),
            (1.5, r1, 0.36, 0.62 * intensity, True),
            (2.0, r3, 1.25, 0.90 * intensity, False),
        ]
        if bar_idx in (3, 7, 11, 15):
            bass_notes.append((3.0, 31, 0.42, 0.80 * intensity, True))
            bass_notes.append((3.5, 35 if bar_idx in (7, 15) else 34, 0.42, 0.86 * intensity, True))
        else:
            bass_notes.append((3.5, r1, 0.40, 0.66 * intensity, True))

        for off, midi, dur, vel, muted in bass_notes:
            add_wrapped(bus_dry, beat_to_sample(b0 + off), pan_stereo(synth_industrial_bass(midi, dur, vel, muted, rng), 0.0))

        # 2. Acoustic waveguide contrabass pizzicato reinforcing key syncopations (Bars 4..15)
        if bar_idx >= 4:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_contrabass_pizz(r1 + 12, 0.85, 0.78 * intensity, rng), -0.10))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_contrabass_pizz(r3 + 12, 0.75, 0.70 * intensity, rng), 0.08))
            if bar_idx % 2 == 1:
                add_wrapped(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_contrabass_pizz(r1 + 12, 0.45, 0.62 * intensity, rng), -0.06))

        # 3. Cast-iron cauldron thuds & dry steel tray rims
        add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_iron_pot_thud(0.96 * intensity, 1.0, rng), 0.0))
        if bar_idx >= 4 or bar_idx == 2:
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_iron_pot_thud(0.78 * intensity, 1.15, rng), -0.04))
        if bar_idx in (3, 7, 11, 15):
            add_wrapped(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_iron_pot_thud(0.84, 1.08, rng), 0.06))

        add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_metal_rim(0.64 * intensity, 1.0, rng), -0.14))
        add_wrapped(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_metal_rim(0.72 * intensity, 0.94, rng), 0.14))
        if bar_idx >= 8 and bar_idx % 2 == 0:
            add_wrapped(bus_mid, beat_to_sample(b0 + 1.75), pan_stereo(synth_metal_rim(0.42 * intensity, 1.16, rng), 0.24))
        if bar_idx in (0, 4, 8, 12):
            add_wrapped(bus_mid, beat_to_sample(b0 + 0.0), pan_stereo(synth_scale_latch(0.58, rng), 0.28))

        # 4. Dual-gear clockwork ratchets & pneumatic steam valve
        for step_idx in range(8):
            off = step_idx * 0.5
            acc = step_idx in (0, 4)
            vel_r = (0.62 if acc else 0.40) * intensity
            pan_r = -0.32 if step_idx % 2 == 0 else 0.32
            add_wrapped(bus_mid, beat_to_sample(b0 + off), pan_stereo(synth_ratchet_tick(vel_r, acc, False, rng), pan_r))

        if bar_idx >= 8:
            add_wrapped(bus_mid, beat_to_sample(b0 + 2.25), pan_stereo(synth_ratchet_tick(0.50, False, True, rng), -0.36))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_ratchet_tick(0.58, True, True, rng), 0.34))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.50), pan_stereo(synth_steam_chuff(0.50 * intensity, 1.0, rng), -0.26))
            if bar_idx % 2 == 1:
                add_wrapped(bus_mid, beat_to_sample(b0 + 1.50), pan_stereo(synth_conveyor_latch(0.56 * intensity, rng), 0.28))
        elif bar_idx % 2 == 1:
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.50), pan_stereo(synth_steam_chuff(0.40, 1.0, rng), -0.24))

    # 5. Stark dusty upright felt-piano motifs (minimalist spacing so every note rings cleanly)
    piano_events = [
        # Bars 0..3: sparse bare concrete-booth punctuation over machinery (leaves A1 open & cold)
        (0.0, [48, 60], 1.5, 0.80),      # C3+C4 cold low octave toll
        (6.0, [67], 1.2, 0.70),          # G4 isolated top wire
        (10.0, [68], 0.9, 0.74),         # Ab4 tense semitone
        (11.0, [67], 1.3, 0.72),         # G4 resolves downward
        (14.5, [59], 1.1, 0.70),         # B3 cold leading tone into A2

        # Bars 4..7 (A2): haunting signature Ministry 4-note figure with wide concrete rests
        (16.0, [48, 60], 1.6, 0.84),     # C3+C4
        (20.0, [63], 1.1, 0.78),         # Eb4
        (21.5, [62], 1.3, 0.76),         # D4
        (24.0, [68], 1.8, 0.84),         # Ab4
        (27.0, [67], 1.1, 0.76),         # G4
        (28.0, [62], 1.0, 0.76),         # D4
        (30.0, [59], 1.2, 0.74),         # B3

        # Bars 8..11 (B1): crisp upper-wire response to bayan breaths
        (32.0, [56, 68], 1.4, 0.82),     # Ab3+Ab4
        (36.0, [65], 1.3, 0.78),         # F4
        (38.5, [67], 1.0, 0.74),         # G4
        (40.0, [62], 1.2, 0.78),         # D4
        (44.0, [63], 1.1, 0.80),         # Eb4
        (46.0, [62], 1.0, 0.76),         # D4

        # Bars 12..15 (B2): insistent octave tolls tightening into loop return
        (48.0, [48, 60], 1.5, 0.86),     # C3+C4 weighty upright octave (kept dark, zero high bell ping)
        (49.5, [67], 0.9, 0.70),         # G4 quiet distant wire echo
        (52.0, [68], 1.4, 0.82),         # Ab4
        (54.0, [67], 1.1, 0.78),         # G4
        (56.0, [65], 1.2, 0.80),         # F4
        (60.0, [67], 1.2, 0.84),         # G4
        (62.0, [59], 1.1, 0.78),         # B3
    ]
    for st, midis, dur, vel in piano_events:
        chord = np.zeros(int((dur * SEC_PER_BEAT + 0.34) * SR), dtype=np.float64)
        for m in midis:
            note = synth_cold_piano(m, dur, vel * (0.90 if len(midis) > 1 else 1.0), rng)
            n_take = min(len(chord), len(note))
            chord[:n_take] += note[:n_take]
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(chord, 0.14))

    # 6. Stark cold Russian bayan counter-phrases in low-mid register (clearly out of sub-bass mud)
    bayan_lines = [
        (34.0, 48, 1.9, 0.80),   # C3 low mournful reed sigh
        (42.0, 50, 1.7, 0.78),   # D3 cold stepwise tension
        (50.0, 51, 1.8, 0.82),   # Eb3 minor core
        (58.0, 47, 1.7, 0.80),   # B2 stark leading-tone sigh
    ]
    for st, midi, dur, vel in bayan_lines:
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_bayan_breath(midi, dur, vel, rng), -0.24))


def build_score() -> np.ndarray:
    """Synthesize the 16-bar Track #2 Ministry loop in stereo float32."""
    rng = np.random.default_rng(808)
    bus_dry = np.zeros((N_LOOP, 2), dtype=np.float64)
    bus_mid = np.zeros((N_LOOP, 2), dtype=np.float64)
    bus_lead = np.zeros((N_LOOP, 2), dtype=np.float64)

    _schedule_loop_elements(bus_dry, bus_mid, bus_lead, rng)

    concrete_ir = make_room_ir(
        duration_s=0.72,
        seed=909,
        low_decay_s=0.22,
        mid_decay_s=0.14,
        air_decay_s=0.05,
        air_weight=0.02,
        early_scale=1.15,
    )
    rev_send = bus_mid * 0.36 + bus_lead * 0.62
    wet = circular_reverb(rev_send, concrete_ir)

    master = bus_dry * 0.98 + bus_mid * 1.02 + bus_lead * 1.04 + wet * 0.32
    return master_chain(
        master,
        is_loop=True,
        hp_hz=32.0,
        peaking_bands=((62.0, 0.9, -1.6), (125.0, 1.0, 2.0), (340.0, 1.1, -1.4), (1750.0, 1.0, 1.5)),
        high_shelf_spec=(3800.0, 0.7, -0.7),
        drive=1.46,
        peak_db=-1.2,
        pre_clip_ceiling=1.22,
    )


def build_drop_score() -> np.ndarray:
    """Synthesize the 4-bar Draft Slam Drop aligned sample-exact to transition into build_score()."""
    rng = np.random.default_rng(809)
    ext_bars = DROP_BARS + 2
    n_ext = round(ext_bars * 4 * SEC_PER_BEAT * SR)
    bus_dry = np.zeros((n_ext, 2), dtype=np.float64)
    bus_mid = np.zeros((n_ext, 2), dtype=np.float64)
    bus_lead = np.zeros((n_ext, 2), dtype=np.float64)

    # Bar 0 (0.0..3.0s): Immediate iron thud under the slam, blooming into boiler gong + cold octaves ~22ms in
    add_linear(bus_dry, 0, pan_stereo(synth_iron_pot_thud(0.62, 0.95, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(0.025), pan_stereo(synth_industrial_bass(36, 1.9, 0.72, muted=False, rng=rng), 0.0))
    add_linear(bus_dry, beat_to_sample(0.032), pan_stereo(synth_boiler_gong(0.76, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(1.5), pan_stereo(synth_contrabass_pizz(48, 0.65, 0.74, rng), -0.10))
    add_linear(bus_dry, beat_to_sample(2.0), pan_stereo(synth_iron_pot_thud(0.86, 1.05, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(2.0), pan_stereo(synth_industrial_bass(36, 1.4, 0.90, muted=False, rng=rng), 0.0))
    add_linear(bus_dry, beat_to_sample(3.5), pan_stereo(synth_industrial_bass(31, 0.42, 0.80, muted=True, rng=rng), 0.0))
    add_linear(bus_mid, beat_to_sample(0.06), pan_stereo(synth_steam_chuff(0.68, 2.2, rng), -0.25))
    add_linear(bus_mid, beat_to_sample(1.00), pan_stereo(synth_metal_rim(0.58, 1.0, rng), -0.14))

    for m in (36, 48, 60):
        add_linear(bus_lead, beat_to_sample(0.025), pan_stereo(synth_cold_piano(m, 2.8, 0.72, rng), 0.14))
    add_linear(bus_lead, beat_to_sample(2.0), pan_stereo(synth_cold_piano(67, 1.2, 0.76, rng), 0.14))  # G4 ringing high
    for sb in (1.0, 2.0, 2.5, 3.0, 3.5):
        acc = abs(sb - round(sb)) < 1e-6
        pan_r = -0.32 if int(round(sb * 2)) % 2 == 0 else 0.32
        add_linear(bus_mid, beat_to_sample(sb), pan_stereo(synth_ratchet_tick(0.56 if acc else 0.44, acc, False, rng), pan_r))
    add_linear(bus_mid, beat_to_sample(3.0), pan_stereo(synth_metal_rim(0.68, 0.94, rng), 0.14))

    # Bar 1 (3.0..6.0s): Machinery locks in on 8th ratchets + contrabass pizzicato enters
    add_linear(bus_dry, beat_to_sample(4.0), pan_stereo(synth_iron_pot_thud(0.90, 1.0, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(6.0), pan_stereo(synth_iron_pot_thud(0.78, 1.15, rng), -0.04))
    add_linear(bus_dry, beat_to_sample(4.0), pan_stereo(synth_industrial_bass(36, 1.40, 0.92, False, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(5.5), pan_stereo(synth_industrial_bass(36, 0.36, 0.60, True, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(6.0), pan_stereo(synth_industrial_bass(34, 1.25, 0.88, False, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(7.5), pan_stereo(synth_industrial_bass(31, 0.40, 0.76, True, rng), 0.0))
    add_linear(bus_dry, beat_to_sample(4.0), pan_stereo(synth_contrabass_pizz(48, 0.85, 0.78, rng), -0.10))
    add_linear(bus_dry, beat_to_sample(6.0), pan_stereo(synth_contrabass_pizz(46, 0.75, 0.72, rng), 0.08))

    add_linear(bus_mid, beat_to_sample(4.0), pan_stereo(synth_scale_latch(0.58, rng), 0.28))
    add_linear(bus_mid, beat_to_sample(5.0), pan_stereo(synth_metal_rim(0.64, 1.0, rng), -0.14))
    add_linear(bus_mid, beat_to_sample(7.0), pan_stereo(synth_metal_rim(0.72, 0.94, rng), 0.14))
    add_linear(bus_mid, beat_to_sample(7.5), pan_stereo(synth_steam_chuff(0.42, 1.0, rng), -0.24))
    for step_idx in range(8):
        off = step_idx * 0.5
        acc = step_idx in (0, 4)
        pan_r = -0.32 if step_idx % 2 == 0 else 0.32
        add_linear(bus_mid, beat_to_sample(4.0 + off), pan_stereo(synth_ratchet_tick(0.56 if acc else 0.38, acc, False, rng), pan_r))

    add_linear(bus_lead, beat_to_sample(4.0), pan_stereo(synth_cold_piano(68, 1.4, 0.80, rng), 0.14))  # Ab4
    add_linear(bus_lead, beat_to_sample(6.0), pan_stereo(synth_cold_piano(67, 1.4, 0.76, rng), 0.14))  # G4

    # Bars 2..3 (6.0..12.0s): Full assembly lock rising smoothly into Loop Beat 0
    drop_bar_specs = [
        (32, 29, 0.98),  # Bar 2: Ab -> Fm
        (31, 31, 1.02),  # Bar 3: G turnaround matching Bar 15 end state
    ]
    for idx, (r1, r3, inten) in enumerate(drop_bar_specs):
        b0 = (2 + idx) * 4.0
        add_linear(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_iron_pot_thud(0.95 * inten, 1.0, rng), 0.0))
        add_linear(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_iron_pot_thud(0.78 * inten, 1.15, rng), -0.04))
        add_linear(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_industrial_bass(r1, 1.40, 0.95 * inten, False, rng), 0.0))
        add_linear(bus_dry, beat_to_sample(b0 + 1.5), pan_stereo(synth_industrial_bass(r1, 0.36, 0.60 * inten, True, rng), 0.0))
        add_linear(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_industrial_bass(r3, 1.25, 0.88 * inten, False, rng), 0.0))
        add_linear(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_contrabass_pizz(r1 + 12, 0.85, 0.78 * inten, rng), -0.10))
        add_linear(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_contrabass_pizz(r3 + 12, 0.75, 0.72 * inten, rng), 0.08))
        if idx == 1:
            add_linear(bus_dry, beat_to_sample(b0 + 3.0), pan_stereo(synth_industrial_bass(31, 0.42, 0.80 * inten, True, rng), 0.0))
            add_linear(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_industrial_bass(35, 0.42, 0.86 * inten, True, rng), 0.0))
            add_linear(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_iron_pot_thud(0.84, 1.08, rng), 0.06))
        else:
            add_linear(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_industrial_bass(r1, 0.40, 0.64 * inten, True, rng), 0.0))

        add_linear(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_metal_rim(0.64 * inten, 1.0, rng), -0.14))
        add_linear(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_metal_rim(0.72 * inten, 0.94, rng), 0.14))
        for step_idx in range(8):
            off = step_idx * 0.5
            acc = step_idx in (0, 4)
            pan_r = -0.32 if step_idx % 2 == 0 else 0.32
            add_linear(bus_mid, beat_to_sample(b0 + off), pan_stereo(synth_ratchet_tick(0.58 * inten if acc else 0.40 * inten, acc, False, rng), pan_r))
        if idx == 1:
            add_linear(bus_mid, beat_to_sample(b0 + 1.50), pan_stereo(synth_conveyor_latch(0.56, rng), 0.28))
            add_linear(bus_mid, beat_to_sample(b0 + 2.25), pan_stereo(synth_ratchet_tick(0.50, False, True, rng), -0.36))
            add_linear(bus_mid, beat_to_sample(b0 + 3.50), pan_stereo(synth_steam_chuff(0.50, 1.0, rng), -0.26))
            add_linear(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_ratchet_tick(0.58, True, True, rng), 0.34))

    add_linear(bus_lead, beat_to_sample(8.0), pan_stereo(synth_cold_piano(65, 1.3, 0.78, rng), 0.14))   # F4
    add_linear(bus_lead, beat_to_sample(10.0), pan_stereo(synth_cold_piano(63, 1.2, 0.76, rng), 0.14))  # Eb4
    add_linear(bus_lead, beat_to_sample(10.0), pan_stereo(synth_bayan_breath(41, 1.7, 0.70, rng), -0.22)) # F2/F3
    add_linear(bus_lead, beat_to_sample(12.0), pan_stereo(synth_cold_piano(62, 1.3, 0.80, rng), 0.14))  # D4
    add_linear(bus_lead, beat_to_sample(14.0), pan_stereo(synth_cold_piano(59, 1.1, 0.76, rng), 0.14))  # B3

    # Seed Bar 0 of main loop in tail so master normalization matches loop[0] dynamically and seamlessly
    loop_head_start = N_DROP
    add_linear(bus_dry, loop_head_start, pan_stereo(synth_industrial_bass(36, 1.40, 0.96 * 0.88, False, rng), 0.0))
    add_linear(bus_dry, loop_head_start, pan_stereo(synth_iron_pot_thud(0.96 * 0.88, 1.0, rng), 0.0))
    for m in (48, 60):
        add_linear(bus_lead, loop_head_start, pan_stereo(synth_cold_piano(m, 1.5, 0.78 * 0.88, rng), 0.14))

    concrete_ir = make_room_ir(
        duration_s=0.72,
        seed=909,
        low_decay_s=0.22,
        mid_decay_s=0.14,
        air_decay_s=0.05,
        air_weight=0.02,
        early_scale=1.15,
    )
    rev_send = bus_mid * 0.36 + bus_lead * 0.62
    wet = linear_reverb(rev_send, concrete_ir)

    master_ext = bus_dry * 0.98 + bus_mid * 1.02 + bus_lead * 1.04 + wet * 0.32
    master_ext = master_chain(
        master_ext,
        is_loop=False,
        hp_hz=32.0,
        peaking_bands=((62.0, 0.9, -1.6), (125.0, 1.0, 2.0), (340.0, 1.1, -1.4), (1750.0, 1.0, 1.5)),
        high_shelf_spec=(3800.0, 0.7, -0.7),
        drive=1.46,
        peak_db=-1.2,
        pre_clip_ceiling=1.22,
    )
    return master_ext[:N_DROP]


def main() -> None:
    out_dir = Path(__file__).resolve().parent
    loop_audio = build_score()
    drop_audio = build_drop_score()

    loop_wav = out_dir / "track2_ministry.wav"
    drop_wav = out_dir / "track2_draft_drop.wav"
    seam_wav = out_dir / "track2_ministry_seam.wav"
    drop_seam_wav = out_dir / "track2_drop_to_loop_seam.wav"

    sf.write(loop_wav, loop_audio, SR, subtype="PCM_16")
    sf.write(drop_wav, drop_audio, SR, subtype="PCM_16")

    n_3s = 3 * SR
    sf.write(seam_wav, np.vstack((loop_audio[-n_3s:], loop_audio[:n_3s])), SR, subtype="PCM_16")
    sf.write(drop_seam_wav, np.vstack((drop_audio[-n_3s:], loop_audio[:n_3s])), SR, subtype="PCM_16")

    seam_jump = float(np.max(np.abs(loop_audio[0] - loop_audio[-1])))
    drop_jump = float(np.max(np.abs(loop_audio[0] - drop_audio[-1])))
    typical_step = float(np.percentile(np.abs(np.diff(loop_audio, axis=0)), 99))
    rms_loop = float(np.sqrt(np.mean(loop_audio**2)))
    rms_drop = float(np.sqrt(np.mean(drop_audio**2)))
    print(
        f"Wrote {loop_wav} | samples={len(loop_audio)} | dur={len(loop_audio)/SR:.6f}s | "
        f"rms={20*math.log10(rms_loop+1e-9):.2f} dBFS | loop_seam_jump={seam_jump:.5f} "
        f"| drop_to_loop_jump={drop_jump:.5f} (p99_step={typical_step:.5f})"
    )
    print(f"Wrote {drop_wav} | samples={len(drop_audio)} | dur={len(drop_audio)/SR:.6f}s | rms={20*math.log10(rms_drop+1e-9):.2f} dBFS")


if __name__ == "__main__":
    main()
