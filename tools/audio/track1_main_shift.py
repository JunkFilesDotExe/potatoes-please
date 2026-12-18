"""Synthesize Track #1: Warm Babushka Kitchen Opening Theme for Potatoes, Please."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dsp import (
    SR,
    add_wrapped,
    butter_bandpass,
    butter_lowpass,
    circular_reverb,
    make_room_ir,
    master_chain,
    midi_to_hz,
    pan_stereo,
    peaking_eq,
)

BPM = 114.0
BEATS_PER_BAR = 4
NUM_BARS = 24
TOTAL_BEATS = NUM_BARS * BEATS_PER_BAR
LOOP_SECONDS = TOTAL_BEATS * 60.0 / BPM
N_LOOP = round(LOOP_SECONDS * SR)
SEC_PER_BEAT = LOOP_SECONDS / TOTAL_BEATS

LOOP_START_SAMPLE = 0
LOOP_END_SAMPLE = N_LOOP


def beat_to_sample(beat: float) -> int:
    """Convert beat offset to exact sample index in the loop buffer."""
    return round(beat * SEC_PER_BEAT * SR)


def synth_bass(midi: float, dur_beats: float, vel: float = 0.85, rng: np.random.Generator | None = None) -> np.ndarray:
    """Warm upright acoustic bass with woody body definition."""
    if rng is None:
        rng = np.random.default_rng(0)
    dur_s = dur_beats * SEC_PER_BEAT
    release_s = 0.11
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    freq = f0 * (1.0 + 0.012 * np.exp(-t / 0.022))
    phase = 2.0 * math.pi * np.cumsum(freq) / SR

    wave = (
        0.82 * np.sin(phase) * np.exp(-t / max(0.55, dur_s * 1.40))
        + 0.42 * np.sin(2.0 * phase) * np.exp(-t / 0.34)
        + 0.19 * np.sin(3.0 * phase) * np.exp(-t / 0.17)
        + 0.08 * np.sin(4.0 * phase) * np.exp(-t / 0.08)
    )

    pluck_noise = butter_bandpass(rng.standard_normal(n) * np.exp(-t / 0.014), 130.0, 560.0)
    wave = wave + pluck_noise * 0.22
    wave = peaking_eq(wave, 165.0, q=1.1, gain_db=2.6)
    wave = butter_lowpass(wave, 1600.0, order=2)

    att = np.minimum(t / 0.006, 1.0)
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.6

    return np.tanh(wave * att * rel * (0.85 + 0.40 * vel)) * (0.42 * vel)


def _karplus_string(f0: float, n: int, damp: float, rng: np.random.Generator) -> np.ndarray:
    period = max(4, int(round(SR / f0)))
    exc = rng.uniform(-1.0, 1.0, period)
    exc -= np.mean(exc)
    pick_delay = max(1, period // 4)
    exc = exc - 0.50 * np.roll(exc, pick_delay)
    exc = butter_lowpass(exc, 4600.0, order=1)

    out = np.zeros(n, dtype=np.float64)
    out[:period] = exc
    for i in range(period, n):
        out[i] = damp * (0.53 * out[i - period] + 0.47 * out[i - period - 1])
    return out


def synth_balalaika(
    midi: float,
    dur_beats: float,
    vel: float = 0.80,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Intimate warm wooden double-course balalaika pluck without harsh steel sheen."""
    if rng is None:
        rng = np.random.default_rng(1)
    dur_s = min(0.75, dur_beats * SEC_PER_BEAT + 0.16)
    n = int(dur_s * SR)
    f0 = midi_to_hz(midi)
    damp = 0.991 if midi < 66 else 0.988

    s1 = _karplus_string(f0 * 0.9991, n, damp, rng)
    s2 = _karplus_string(f0 * 1.0009, n, damp, rng)
    sig = 0.5 * (s1 + s2)

    peak = np.max(np.abs(sig[: int(0.05 * SR)]))
    if peak > 1e-6:
        sig *= 0.65 / peak

    # Warm spruce soundboard resonance + gentle string articulation around 1.25 kHz
    sig = peaking_eq(sig, 310.0, q=1.4, gain_db=2.8)
    sig = peaking_eq(sig, 1280.0, q=1.3, gain_db=1.8)
    sig = peaking_eq(sig, 2600.0, q=1.1, gain_db=-1.6)
    sig = butter_lowpass(sig, 4600.0, order=2)

    t = np.arange(n, dtype=np.float64) / SR
    pick_click = butter_bandpass(rng.standard_normal(n), 1050.0, 2900.0) * np.exp(-t / 0.0028) * 0.11
    sig = sig + pick_click

    fade = min(int(0.032 * SR), n // 3)
    if fade > 0:
        sig[-fade:] *= np.linspace(1.0, 0.0, fade)
    return sig * (0.42 * vel)


def synth_bayan(
    midi: float,
    dur_beats: float,
    vel: float = 0.85,
    rng: np.random.Generator | None = None,
    legato: bool = False,
    grace_semi: int = 0,
) -> np.ndarray:
    """Warm organic acoustic accordion/bayan with subtle bellows movement and soft wood formants."""
    if rng is None:
        rng = np.random.default_rng(10)
    dur_s = dur_beats * SEC_PER_BEAT
    staccato = dur_beats <= 0.40
    attack_s = 0.016 if (legato or staccato) else 0.028
    release_s = 0.070 if staccato else 0.105
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    if grace_semi != 0 and n > int(0.075 * SR):
        grace_hz = midi_to_hz(midi + grace_semi)
        glide_len = int(0.036 * SR)
        slide = int(0.020 * SR)
        pitch_hz = np.full(n, f0, dtype=np.float64)
        pitch_hz[:glide_len] = grace_hz
        pitch_hz[glide_len : glide_len + slide] = np.linspace(grace_hz, f0, slide)
    else:
        pitch_hz = f0 * (1.0 - 0.003 * np.exp(-t / 0.020))

    # Gentle organic bellows flutter (warm acoustic micro-vibrato rather than stiff LFO)
    vib_ramp = np.clip((t - 0.14) / 0.18, 0.0, 1.0)
    vib_rate = 4.6 + 0.35 * np.sin(2.0 * math.pi * 0.7 * t)
    vib = 1.0 + (0.0032 if not staccato else 0.0) * vib_ramp * np.sin(2.0 * math.pi * vib_rate * t)

    att = np.minimum(t / attack_s, 1.0) ** 0.88
    if staccato:
        swell = np.exp(-t / max(0.14, dur_s * 0.88))
    else:
        # Expressive bellows breath taper rather than flat electric organ hold
        swell = 0.78 + 0.22 * np.sin(math.pi * np.minimum(t / max(dur_s, 0.05), 1.0)) ** 0.8
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.5
    bellows = att * swell * rel

    high_tame = np.clip((midi - 63.0) / 15.0, 0.0, 1.0)
    reed_mix = np.zeros(n, dtype=np.float64)
    # Warm 2-reed musette spacing (-1.8 / +2.1 cents) sounds wooden instead of static oscillator
    for det in (0.9989, 1.0012):
        ph = 2.0 * math.pi * np.cumsum(pitch_hz * det * vib) / SR
        base = (
            1.00 * np.sin(ph)
            + (0.34 - 0.12 * high_tame) * np.sin(2.0 * ph)
            + (0.16 - 0.08 * high_tame) * np.cos(3.0 * ph)
            + (0.05 - 0.03 * high_tame) * np.sin(4.0 * ph)
        )
        drive = (0.68 - 0.14 * high_tame) + (0.62 - 0.20 * high_tame) * vel * bellows
        reed_mix += np.tanh(base * drive) * 0.5

    # Wooden reed body (340 Hz, 680 Hz) and attenuated nasal 1.7-2.6 kHz zone
    reed_mix = peaking_eq(reed_mix, 330.0, q=1.0, gain_db=2.8)
    reed_mix = peaking_eq(reed_mix, 680.0, q=1.1, gain_db=1.6)
    reed_mix = peaking_eq(reed_mix, 1850.0, q=1.1, gain_db=-2.8)
    reed_mix = butter_lowpass(reed_mix, 3350.0 - 950.0 * high_tame, order=2)

    air_leak = butter_bandpass(rng.standard_normal(n), 320.0, 1200.0) * 0.015 * bellows
    key_thump = 0.0 if legato else butter_bandpass(rng.standard_normal(n), 180.0, 760.0) * np.exp(-t / 0.012) * 0.028
    return (reed_mix * bellows + air_leak + key_thump) * (0.215 * vel)


def synth_clarinet(
    midi: float,
    dur_beats: float,
    vel: float = 0.78,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Warm wooden chalumeau clarinet blending naturally beside warm strings."""
    if rng is None:
        rng = np.random.default_rng(2)
    dur_s = dur_beats * SEC_PER_BEAT
    attack_s = 0.034
    release_s = 0.085
    n = int((dur_s + release_s) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    f0 = midi_to_hz(midi)

    pitch_scoop = 1.0 - 0.004 * np.exp(-t / 0.024)
    vib_ramp = np.clip((t - 0.16) / 0.18, 0.0, 1.0)
    vib = 1.0 + 0.0028 * vib_ramp * np.sin(2.0 * math.pi * 4.7 * t)
    ph = 2.0 * math.pi * np.cumsum(f0 * pitch_scoop * vib) / SR

    att = np.minimum(t / attack_s, 1.0) ** 0.90
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.5
    env = att * rel

    drive = 1.12 + 0.80 * vel * env
    wave = np.tanh(drive * np.sin(ph)) + 0.12 * np.sin(2.0 * ph) * env
    wave = peaking_eq(wave, 480.0, q=1.1, gain_db=2.5)
    wave = peaking_eq(wave, 1650.0, q=1.2, gain_db=-0.8)
    wave = butter_lowpass(wave, 2550.0, order=2)

    breath = butter_bandpass(rng.standard_normal(n), 600.0, 1850.0) * np.exp(-t / 0.028) * 0.048
    return (wave * env + breath) * (0.21 * vel)


def synth_cello_pad(
    midis: list[float],
    dur_beats: float,
    vel: float = 0.42,
    rng: np.random.Generator | None = None,
) -> np.ndarray:
    """Warm low-mid cello/viola backing cushion."""
    if rng is None:
        rng = np.random.default_rng(12)
    dur_s = dur_beats * SEC_PER_BEAT
    n = int((dur_s + 0.22) * SR)
    t = np.arange(n, dtype=np.float64) / SR
    mix = np.zeros(n, dtype=np.float64)
    for m in midis:
        f = midi_to_hz(m - 12 if m >= 65 else m)
        for det in (-0.0030, 0.0030):
            ph0 = rng.uniform(0.0, 2.0 * math.pi)
            ph = ph0 + 2.0 * math.pi * f * (1.0 + det) * t
            mix += (0.74 * np.sin(ph) + 0.22 * np.sin(2.0 * ph) + 0.07 * np.sin(3.0 * ph)) * 0.5
    mix /= max(1, len(midis))
    mix = butter_lowpass(mix, 820.0, order=2)
    att = np.minimum(t / 0.16, 1.0) ** 1.2
    rel_idx = int(dur_s * SR)
    rel = np.ones(n, dtype=np.float64)
    if rel_idx < n:
        rel[rel_idx:] = np.linspace(1.0, 0.0, n - rel_idx) ** 1.3
    return mix * att * rel * (0.21 * vel)


def synth_kick(vel: float = 0.9) -> np.ndarray:
    """Warm round wooden kitchen frame-drum thump."""
    n = int(0.19 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    freq = 48.0 + 78.0 * np.exp(-t / 0.022)
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t / 0.088)
    beater = np.sin(2.0 * math.pi * 160.0 * t) * np.exp(-t / 0.010) * 0.16
    sig = np.tanh((body + beater) * 1.12) * (0.47 * vel)
    sig[-100:] *= np.linspace(1.0, 0.0, 100)
    return sig


def synth_snare_rim(vel: float = 0.72, ghost: bool = False, rng: np.random.Generator | None = None) -> np.ndarray:
    """Warm brushed butcher-block palm tap without bright snare snap."""
    if rng is None:
        rng = np.random.default_rng(3)
    n = int(0.105 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    brush = butter_bandpass(noise, 1000.0, 3200.0) * np.exp(-t / (0.018 if ghost else 0.030))
    body = butter_bandpass(noise, 210.0, 560.0) * np.exp(-t / 0.024)
    tone = np.sin(2.0 * math.pi * 155.0 * t) * np.exp(-t / 0.018) * 0.25
    att = np.minimum(t / 0.004, 1.0)
    return (brush * 0.34 + body * 0.58 + tone) * att * (0.28 * vel)


def synth_hat_tick(vel: float = 0.45, rng: np.random.Generator | None = None) -> np.ndarray:
    """Soft wooden shaker pulse."""
    if rng is None:
        rng = np.random.default_rng(4)
    n = int(0.040 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)
    sig = butter_bandpass(noise, 1400.0, 3900.0) * np.exp(-t / 0.010) * np.minimum(t / 0.0035, 1.0)
    return sig * (0.125 * vel)


def synth_board_knock(vel: float = 0.55, pitch_scale: float = 1.0, rng: np.random.Generator | None = None) -> np.ndarray:
    """Warm damped wooden cutting-board tap."""
    if rng is None:
        rng = np.random.default_rng(5)
    n = int(0.052 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    imp = rng.standard_normal(n) * np.exp(-t / 0.0045)
    m1 = butter_bandpass(imp, 460.0 * pitch_scale, 680.0 * pitch_scale, order=2)
    m2 = butter_bandpass(imp, 920.0 * pitch_scale, 1300.0 * pitch_scale, order=2) * 0.48
    sig = (m1 + m2) * np.exp(-t / 0.016) * np.minimum(t / 0.0015, 1.0)
    return sig * (0.60 * vel)


def synth_stamp_thud(rng: np.random.Generator | None = None) -> np.ndarray:
    """Warm wooden ladle tap + gentle kettle lid warmth on section transitions."""
    if rng is None:
        rng = np.random.default_rng(7)
    n = int(0.24 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    thud = np.sin(2.0 * math.pi * 95.0 * t) * np.exp(-t / 0.025) * 0.36
    wood = butter_bandpass(rng.standard_normal(n), 380.0, 1250.0) * np.exp(-t / 0.018) * 0.16
    bell = np.sin(2.0 * math.pi * midi_to_hz(74.0) * t) * np.exp(-t / 0.13) * 0.06
    return (thud + wood + bell) * np.minimum(t / 0.004, 1.0)


def build_score() -> np.ndarray:
    """Synthesize the warmed 24-bar Track #1 loop in stereo float32."""
    rng = np.random.default_rng(42)

    bus_dry = np.zeros((N_LOOP, 2), dtype=np.float64)
    bus_mid = np.zeros((N_LOOP, 2), dtype=np.float64)
    bus_lead = np.zeros((N_LOOP, 2), dtype=np.float64)

    bars = [
        (50, [62, 65, 69], 45, [62, 65, 69]),
        (50, [62, 65, 69], 45, [62, 65, 69]),
        (43, [55, 58, 62], 50, [58, 62, 67]),
        (45, [57, 61, 64, 67], 40, [61, 64, 67]),
        (50, [62, 65, 69], 45, [62, 65, 69]),
        (46, [58, 62, 65], 41, [58, 62, 65]),
        (43, [58, 62, 64], 45, [57, 61, 64, 67]),
        (50, [62, 65, 69], 45, [61, 64, 67]),

        (46, [58, 62, 65], 41, [58, 62, 65]),
        (48, [60, 64, 67, 70], 43, [60, 64, 67, 70]),
        (41, [57, 60, 65], 48, [57, 60, 65]),
        (45, [57, 61, 64, 67], 40, [57, 61, 64, 67]),
        (50, [62, 65, 69], 45, [62, 65, 69]),
        (43, [58, 62, 65], 48, [60, 64, 67]),
        (40, [56, 59, 62, 64], 40, [56, 59, 62, 64]),
        (45, [57, 61, 64, 67], 45, [57, 61, 64, 67]),

        (50, [62, 65, 69], 50, [62, 65, 69]),
        (48, [62, 65, 69], 48, [62, 65, 69]),
        (46, [58, 62, 65], 46, [58, 62, 65]),
        (45, [57, 61, 64, 67], 40, [61, 64, 67]),
        (43, [58, 62, 67], 50, [58, 62, 67]),
        (41, [62, 65, 69], 50, [62, 65, 69]),
        (40, [58, 62, 67], 45, [57, 61, 64, 67]),
        (50, [62, 65, 69], 45, [61, 64, 67]),
    ]

    for bar_idx, (b1, ch1, b3, ch3) in enumerate(bars):
        b0 = bar_idx * 4.0
        section_scale = 0.88 if bar_idx < 4 else (0.95 if bar_idx < 8 else (0.98 if bar_idx < 16 else 1.04))
        is_stop_bar8 = bar_idx == 7
        is_stop_bar16 = bar_idx == 15

        bass_hits = [(b0 + 0.0, b1, 1.35, 0.94 * section_scale)]
        if is_stop_bar8:
            bass_hits.append((b0 + 2.0, 45, 0.45, 0.92))
        else:
            bass_hits.append((b0 + 2.0, b3, 1.35, 0.86 * section_scale))
            if bar_idx >= 4 and not is_stop_bar16:
                bass_hits.append((b0 + 1.5, b1 + 12 if bar_idx % 2 == 1 else b1, 0.40, 0.58 * section_scale))
                if bar_idx == 23:
                    bass_hits.append((b0 + 3.5, 49, 0.45, 0.78))
                else:
                    bass_hits.append((b0 + 3.5, b3 + 7 if bar_idx in (3, 11, 19) else b3, 0.40, 0.64 * section_scale))
            if is_stop_bar16:
                bass_hits.append((b0 + 3.0, 45, 0.40, 0.78))
                bass_hits.append((b0 + 3.5, 45, 0.40, 0.85))
        for beat, midi, dur, vel in bass_hits:
            jitter = int(rng.uniform(-0.002, 0.002) * SR)
            add_wrapped(bus_dry, beat_to_sample(beat) + jitter, pan_stereo(synth_bass(midi, dur, vel, rng), 0.0))

        if is_stop_bar8:
            pluck_events = [
                (0.5, ch1[0], 0.45, 0.65),
                (1.0, ch1[1], 0.45, 0.82),
                (1.0, ch1[2], 0.45, 0.78),
                (2.0, ch3[0], 0.35, 0.90),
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

        if 8 <= bar_idx < 16 or bar_idx >= 16:
            pad_vel = 0.34 if bar_idx < 12 else (0.44 if bar_idx < 16 else 0.54)
            add_wrapped(bus_mid, beat_to_sample(b0), pan_stereo(synth_cello_pad(ch1, 1.9, pad_vel, rng), -0.22))
            if not is_stop_bar16:
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.0), pan_stereo(synth_cello_pad(ch3, 1.9, pad_vel, rng), 0.22))

        if is_stop_bar8:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.74, rng=rng), -0.08))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.88), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 2.0), pan_stereo(synth_snare_rim(0.86, rng=rng), -0.08))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.50), pan_stereo(synth_board_knock(0.72, 0.95, rng), 0.24))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_board_knock(0.78, 1.15, rng), 0.26))
        elif is_stop_bar16:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.70, rng=rng), -0.08))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.84), 0.0))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_snare_rim(0.70, rng=rng), -0.08))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.5), pan_stereo(synth_snare_rim(0.64, ghost=True, rng=rng), 0.08))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.75), pan_stereo(synth_snare_rim(0.80, rng=rng), -0.05))
        else:
            add_wrapped(bus_dry, beat_to_sample(b0 + 0.0), pan_stereo(synth_kick(0.92 * section_scale), 0.0))
            add_wrapped(bus_dry, beat_to_sample(b0 + 2.0), pan_stereo(synth_kick(0.78 * section_scale), 0.0))
            if bar_idx in (3, 11, 19, 23):
                add_wrapped(bus_dry, beat_to_sample(b0 + 3.5), pan_stereo(synth_kick(0.64 * section_scale), 0.0))

            add_wrapped(bus_mid, beat_to_sample(b0 + 1.0), pan_stereo(synth_snare_rim(0.70 * section_scale, rng=rng), -0.09))
            add_wrapped(bus_mid, beat_to_sample(b0 + 3.0), pan_stereo(synth_snare_rim(0.78 * section_scale, rng=rng), -0.09))
            if bar_idx % 2 == 1:
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.75), pan_stereo(synth_snare_rim(0.35 * section_scale, ghost=True, rng=rng), 0.06))

            if bar_idx >= 2:
                for h_off in (0.5, 1.5, 2.5, 3.5):
                    add_wrapped(bus_mid, beat_to_sample(b0 + h_off), pan_stereo(synth_hat_tick(0.50 * section_scale, rng), -0.22))
            if bar_idx >= 8:
                for h_off in (0.0, 1.0, 2.0, 3.0):
                    add_wrapped(bus_mid, beat_to_sample(b0 + h_off), pan_stereo(synth_hat_tick(0.30 * section_scale, rng), 0.22))

            if bar_idx >= 4 and bar_idx % 2 == 0:
                add_wrapped(bus_mid, beat_to_sample(b0 + 1.75), pan_stereo(synth_board_knock(0.52, 0.96, rng), 0.28))
                add_wrapped(bus_mid, beat_to_sample(b0 + 2.50), pan_stereo(synth_board_knock(0.44, 1.12, rng), 0.26))

        if bar_idx in (8, 16):
            add_wrapped(bus_lead, beat_to_sample(b0), pan_stereo(synth_stamp_thud(rng), 0.30))

    bayan_melody = [
        (0.00, 69, 0.46, 0.88, False, 1),
        (0.50, 74, 0.72, 0.90, True, 0),
        (1.25, 72, 0.24, 0.80, True, 0),
        (1.50, 70, 0.95, 0.86, True, 0),
        (2.50, 69, 0.45, 0.80, True, 0),
        (3.00, 65, 0.42, 0.78, True, 0),
        (3.50, 62, 0.45, 0.76, False, 0),

        (4.50, 65, 0.35, 0.82, False, 0),
        (5.00, 69, 0.35, 0.86, False, 0),
        (5.50, 72, 0.70, 0.88, True, 0),
        (6.25, 70, 0.24, 0.82, True, 0),
        (6.50, 69, 0.95, 0.84, True, 0),

        (8.00, 67, 0.36, 0.84, False, 0),
        (8.50, 70, 0.36, 0.86, False, 0),
        (9.00, 74, 0.72, 0.92, True, -1),
        (9.75, 72, 0.24, 0.82, True, 0),
        (10.00, 70, 0.46, 0.86, True, 0),
        (10.50, 67, 0.95, 0.82, True, 0),

        (12.00, 73, 0.72, 0.90, False, -1),
        (12.75, 74, 0.24, 0.82, True, 0),
        (13.00, 76, 0.46, 0.88, True, 0),
        (13.50, 73, 0.46, 0.84, True, 0),
        (14.00, 69, 0.95, 0.86, False, 0),

        (16.00, 69, 0.46, 0.88, False, 1),
        (16.50, 74, 0.72, 0.92, True, 0),
        (17.25, 76, 0.24, 0.84, True, 0),
        (17.50, 77, 1.00, 0.94, True, 0),
        (18.50, 76, 0.46, 0.84, True, 0),
        (19.00, 74, 0.72, 0.86, True, 0),

        (20.00, 70, 0.46, 0.86, False, 0),
        (20.50, 74, 0.46, 0.88, True, 0),
        (21.00, 72, 0.72, 0.86, True, 0),
        (21.75, 70, 0.24, 0.82, True, 0),
        (22.00, 69, 0.95, 0.84, True, 0),
        (23.50, 65, 0.45, 0.78, False, 0),

        (24.00, 67, 0.46, 0.86, False, 0),
        (24.50, 69, 0.46, 0.86, True, 0),
        (25.00, 70, 0.46, 0.88, True, 0),
        (25.50, 69, 0.46, 0.84, True, 0),
        (26.00, 67, 0.72, 0.88, False, 0),
        (26.75, 65, 0.24, 0.80, True, 0),
        (27.00, 64, 0.46, 0.84, True, 0),
        (27.50, 61, 0.46, 0.82, True, 0),

        (28.00, 62, 1.35, 0.92, False, 0),
        (30.00, 69, 0.35, 0.88, False, 0),

        (32.00, 74, 0.46, 0.88, False, -2),
        (32.50, 77, 1.00, 0.92, True, 0),
        (33.50, 74, 0.46, 0.84, True, 0),
        (34.00, 72, 0.72, 0.86, True, 0),
        (34.75, 70, 0.24, 0.82, True, 0),
        (35.00, 72, 0.85, 0.86, False, 0),

        (36.00, 76, 0.46, 0.88, False, -1),
        (36.50, 77, 0.95, 0.90, True, 0),
        (37.50, 76, 0.46, 0.84, True, 0),
        (38.00, 72, 1.15, 0.86, False, 0),

        (40.00, 77, 0.72, 0.92, False, 0),
        (40.75, 76, 0.24, 0.84, True, 0),
        (41.00, 74, 0.46, 0.86, True, 0),
        (41.50, 72, 0.46, 0.84, True, 0),
        (42.00, 69, 1.25, 0.88, False, 0),
        (44.00, 73, 0.72, 0.88, False, -1),
        (44.75, 74, 0.24, 0.82, True, 0),
        (45.00, 76, 0.75, 0.88, False, 0),

        (48.00, 74, 0.36, 0.88, False, 0),
        (48.50, 69, 0.36, 0.82, False, 0),
        (49.00, 74, 0.72, 0.90, True, 0),
        (49.75, 72, 0.24, 0.82, True, 0),
        (50.00, 70, 0.72, 0.86, True, 0),
        (50.75, 69, 0.24, 0.80, True, 0),
        (51.00, 65, 0.75, 0.82, False, 0),

        (52.00, 67, 0.46, 0.86, False, 0),
        (52.50, 70, 0.46, 0.86, True, 0),
        (53.00, 74, 0.72, 0.90, True, 0),
        (54.00, 72, 1.25, 0.88, False, 0),

        (56.00, 71, 0.46, 0.86, False, 0),
        (56.50, 74, 0.46, 0.88, True, 0),
        (57.00, 76, 0.72, 0.90, True, 0),
        (57.75, 74, 0.24, 0.84, True, 0),
        (58.00, 71, 0.95, 0.86, True, 0),
        (59.00, 68, 0.75, 0.84, False, 0),

        (60.00, 69, 0.46, 0.88, False, 0),
        (60.50, 73, 0.46, 0.88, True, 0),
        (61.00, 76, 0.72, 0.92, True, 0),
        (62.00, 73, 0.95, 0.90, False, 0),
        (63.50, 69, 0.45, 0.82, False, 0),

        (64.00, 69, 0.46, 0.90, False, 1),
        (64.50, 74, 0.72, 0.94, True, 0),
        (65.25, 72, 0.24, 0.84, True, 0),
        (65.50, 70, 0.95, 0.90, True, 0),
        (66.50, 69, 0.45, 0.84, True, 0),
        (67.00, 65, 0.42, 0.82, True, 0),
        (67.50, 62, 0.45, 0.80, False, 0),

        (68.50, 65, 0.36, 0.84, False, 0),
        (69.00, 69, 0.36, 0.88, False, 0),
        (69.50, 72, 0.70, 0.90, True, 0),
        (70.25, 70, 0.24, 0.84, True, 0),
        (70.50, 69, 1.00, 0.86, True, 0),

        (72.00, 70, 0.36, 0.88, False, 0),
        (72.50, 74, 0.36, 0.88, False, 0),
        (73.00, 77, 0.72, 0.94, True, -1),
        (73.75, 76, 0.24, 0.84, True, 0),
        (74.00, 74, 0.46, 0.88, True, 0),
        (74.50, 70, 0.95, 0.84, True, 0),

        (76.00, 73, 0.72, 0.90, False, -1),
        (76.75, 74, 0.24, 0.84, True, 0),
        (77.00, 76, 0.46, 0.90, True, 0),
        (77.50, 73, 0.46, 0.86, True, 0),
        (78.00, 69, 0.95, 0.88, False, 0),

        (80.00, 67, 0.46, 0.86, False, 0),
        (80.50, 70, 0.46, 0.88, True, 0),
        (81.00, 74, 0.72, 0.92, True, 0),
        (81.75, 72, 0.24, 0.84, True, 0),
        (82.00, 70, 1.15, 0.88, False, 0),
        (83.50, 69, 0.45, 0.82, False, 0),

        (84.00, 69, 0.72, 0.88, False, 0),
        (84.75, 65, 0.24, 0.82, True, 0),
        (85.00, 62, 0.46, 0.84, True, 0),
        (85.50, 65, 0.46, 0.84, True, 0),
        (86.00, 69, 1.15, 0.88, False, 0),

        (88.00, 70, 0.46, 0.88, False, 0),
        (88.50, 69, 0.46, 0.84, True, 0),
        (89.00, 67, 0.46, 0.86, True, 0),
        (89.50, 65, 0.46, 0.84, True, 0),
        (90.00, 64, 0.72, 0.88, False, 0),
        (90.75, 65, 0.24, 0.82, True, 0),
        (91.00, 67, 0.46, 0.86, True, 0),
        (91.50, 61, 0.46, 0.84, True, 0),

        (92.00, 62, 1.60, 0.92, False, 0),
        (94.50, 64, 0.42, 0.78, False, 0),
        (95.00, 65, 0.42, 0.82, True, 0),
        (95.50, 67, 0.46, 0.86, True, 0),
    ]

    for st, midi, dur, vel, leg, grace in bayan_melody:
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_bayan(midi, dur, vel, rng, legato=leg, grace_semi=grace), -0.14))
        if st >= 64.0 and dur >= 0.95:
            harm = midi - 4 if midi in (69, 70, 74, 77) else midi - 3
            add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_bayan(harm, dur, vel * 0.28, rng, legato=True), 0.16))

    clarinet_notes = [
        (15.00, 69, 0.35, 0.56),
        (15.50, 67, 0.42, 0.54),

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

        (79.00, 69, 0.42, 0.64),
        (79.50, 67, 0.45, 0.62),
        (87.00, 65, 0.42, 0.64),
        (87.50, 69, 0.45, 0.68),
    ]
    for st, midi, dur, vel in clarinet_notes:
        add_wrapped(bus_lead, beat_to_sample(st), pan_stereo(synth_clarinet(midi, dur, vel, rng), 0.22))

    room_ir = make_room_ir(1.15, seed=777, low_decay_s=0.30, mid_decay_s=0.16, air_decay_s=0.06, air_weight=0.030)
    rev_send = bus_mid * 0.36 + bus_lead * 0.70
    wet_room = circular_reverb(rev_send, room_ir)

    master = bus_dry + bus_mid * 0.90 + bus_lead * 0.84 + wet_room * 0.32
    return master_chain(
        master,
        is_loop=True,
        hp_hz=32.0,
        peaking_bands=((155.0, 0.9, 1.0), (540.0, 0.9, 0.8), (1950.0, 0.9, -1.0)),
        high_shelf_spec=(3400.0, 0.7, -1.5),
        drive=1.08,
        peak_db=-1.2,
    )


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
        f"Wrote {out_wav} | samples={len(audio)} | duration={len(audio)/SR:.6f}s | "
        f"rms={20*math.log10(rms+1e-9):.2f} dBFS | seam_jump={seam_jump:.5f} (p99_step={typical_step:.5f})"
    )


if __name__ == "__main__":
    main()
