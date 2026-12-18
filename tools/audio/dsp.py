"""Shared synthesis, EQ, room reverb, and loop-mastering DSP primitives."""

from __future__ import annotations

import math
from typing import Sequence

import numpy as np
from scipy import signal

SR = 44100


def midi_to_hz(midi: float) -> float:
    """Convert MIDI note number to frequency in Hz."""
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def pan_stereo(mono: np.ndarray, pan: float) -> np.ndarray:
    """Equal-power pan a mono buffer across stereo channels (-1 left .. +1 right)."""
    angle = (pan + 1.0) * 0.25 * math.pi
    return np.column_stack((mono * math.cos(angle), mono * math.sin(angle)))


def add_wrapped(buf: np.ndarray, start_idx: int, chunk: np.ndarray) -> None:
    """Add mono or stereo chunk into buf with wraparound so tails bridge the loop seam."""
    n = len(buf)
    m = len(chunk)
    if m == 0:
        return
    chunk_st = np.column_stack((chunk, chunk)) if chunk.ndim == 1 else chunk
    start = start_idx % n
    if start + m <= n:
        buf[start : start + m] += chunk_st
        return
    first = n - start
    buf[start:] += chunk_st[:first]
    pos = first
    while pos < m:
        take = min(n, m - pos)
        buf[:take] += chunk_st[pos : pos + take]
        pos += take


def add_linear(buf: np.ndarray, start_idx: int, chunk: np.ndarray) -> None:
    """Add mono or stereo chunk into non-wrapping buf, clipping safely at bounds."""
    n = len(buf)
    m = len(chunk)
    if m == 0 or start_idx >= n or start_idx + m <= 0:
        return
    chunk_st = np.column_stack((chunk, chunk)) if chunk.ndim == 1 else chunk
    src_start = max(0, -start_idx)
    dst_start = max(0, start_idx)
    count = min(n - dst_start, m - src_start)
    if count > 0:
        buf[dst_start : dst_start + count] += chunk_st[src_start : src_start + count]


def butter_lowpass(x: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    """Apply a causal Butterworth low-pass filter along the time axis (lfilter, so it adds phase lag)."""
    wn = max(min(cutoff_hz / (SR * 0.5), 0.95), 0.001)
    b, a = signal.butter(order, wn, btype="low")
    return signal.lfilter(b, a, x, axis=0)


def butter_highpass(x: np.ndarray, cutoff_hz: float, order: int = 2) -> np.ndarray:
    """Apply causal Butterworth high-pass filter along time axis."""
    wn = max(min(cutoff_hz / (SR * 0.5), 0.95), 0.0005)
    b, a = signal.butter(order, wn, btype="high")
    return signal.lfilter(b, a, x, axis=0)


def butter_bandpass(x: np.ndarray, lo_hz: float, hi_hz: float, order: int = 2) -> np.ndarray:
    """Apply causal Butterworth band-pass filter along time axis."""
    lo = max(lo_hz / (SR * 0.5), 0.001)
    hi = min(hi_hz / (SR * 0.5), 0.95)
    if hi <= lo:
        hi = min(lo + 0.01, 0.96)
    b, a = signal.butter(order, [lo, hi], btype="band")
    return signal.lfilter(b, a, x, axis=0)


def peaking_eq(x: np.ndarray, freq_hz: float, q: float, gain_db: float) -> np.ndarray:
    """RBJ biquad peaking filter."""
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


def high_shelf(x: np.ndarray, freq_hz: float, slope: float, gain_db: float) -> np.ndarray:
    """RBJ high-shelf filter for smooth spectral tilting."""
    a_lin = 10.0 ** (gain_db / 40.0)
    w0 = 2.0 * math.pi * freq_hz / SR
    cos_w0 = math.cos(w0)
    sin_w0 = math.sin(w0)
    alpha = sin_w0 * 0.5 * math.sqrt((a_lin + 1.0 / a_lin) * (1.0 / slope - 1.0) + 2.0)
    two_sqrt_a_alpha = 2.0 * math.sqrt(a_lin) * alpha
    b0 = a_lin * ((a_lin + 1.0) + (a_lin - 1.0) * cos_w0 + two_sqrt_a_alpha)
    b1 = -2.0 * a_lin * ((a_lin - 1.0) + (a_lin + 1.0) * cos_w0)
    b2 = a_lin * ((a_lin + 1.0) + (a_lin - 1.0) * cos_w0 - two_sqrt_a_alpha)
    a0 = (a_lin + 1.0) - (a_lin - 1.0) * cos_w0 + two_sqrt_a_alpha
    a1 = 2.0 * ((a_lin - 1.0) - (a_lin + 1.0) * cos_w0)
    a2 = (a_lin + 1.0) - (a_lin - 1.0) * cos_w0 - two_sqrt_a_alpha
    return signal.lfilter([b0 / a0, b1 / a0, b2 / a0], [1.0, a1 / a0, a2 / a0], x, axis=0)


def make_room_ir(
    duration_s: float = 1.15,
    seed: int = 777,
    low_decay_s: float = 0.28,
    mid_decay_s: float = 0.18,
    air_decay_s: float = 0.08,
    air_weight: float = 0.05,
    early_scale: float = 1.0,
) -> np.ndarray:
    """Synthesize a stereo room impulse response with band-dependent decay."""
    rng = np.random.default_rng(seed)
    n = int(duration_s * SR)
    t = np.arange(n, dtype=np.float64) / SR
    ir = np.zeros((n, 2), dtype=np.float64)

    early_l = [(0.008, 0.58), (0.015, -0.42), (0.023, 0.30), (0.033, -0.22)]
    early_r = [(0.010, 0.55), (0.018, -0.40), (0.027, 0.28), (0.037, -0.20)]
    for ms_s, amp in early_l:
        if int(ms_s * SR) < n:
            ir[int(ms_s * SR), 0] += amp * early_scale
    for ms_s, amp in early_r:
        if int(ms_s * SR) < n:
            ir[int(ms_s * SR), 1] += amp * early_scale

    tail_start = int(0.020 * SR)
    fade_in = np.clip((t - 0.020) / 0.028, 0.0, 1.0)
    nl = rng.standard_normal(n)
    nr = rng.standard_normal(n)

    low_l = butter_bandpass(nl, 160.0, 950.0) * np.exp(-t / low_decay_s) * 0.24
    low_r = butter_bandpass(nr, 160.0, 950.0) * np.exp(-t / low_decay_s) * 0.24
    mid_l = butter_bandpass(nl, 900.0, 2700.0) * np.exp(-t / mid_decay_s) * 0.12
    mid_r = butter_bandpass(nr, 900.0, 2700.0) * np.exp(-t / mid_decay_s) * 0.12
    air_l = butter_bandpass(nl, 2500.0, 5200.0) * np.exp(-t / air_decay_s) * air_weight
    air_r = butter_bandpass(nr, 2500.0, 5200.0) * np.exp(-t / air_decay_s) * air_weight

    ir[tail_start:, 0] += (low_l[tail_start:] + mid_l[tail_start:] + air_l[tail_start:]) * fade_in[tail_start:]
    ir[tail_start:, 1] += (low_r[tail_start:] + mid_r[tail_start:] + air_r[tail_start:]) * fade_in[tail_start:]

    energy = np.sqrt(np.sum(ir**2) * 0.5)
    if energy > 0:
        ir *= 0.80 / energy
    return ir


def circular_reverb(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    """Convolve x with ir circularly so loop tails continue cleanly from end to start."""
    n = len(x)
    out = np.zeros_like(x)
    for ch in range(2):
        out[:, ch] = np.fft.irfft(np.fft.rfft(x[:, ch], n=n) * np.fft.rfft(ir[:, ch], n=n), n=n)
    return out


def linear_reverb(x: np.ndarray, ir: np.ndarray) -> np.ndarray:
    """Convolve x with ir linearly and slice back to x's length without wraparound."""
    n = len(x)
    n_fft = 1 << (n + len(ir) - 2).bit_length()
    out = np.zeros_like(x)
    for ch in range(2):
        conv = np.fft.irfft(np.fft.rfft(x[:, ch], n=n_fft) * np.fft.rfft(ir[:, ch], n=n_fft), n=n_fft)
        out[:, ch] = conv[:n]
    return out


def master_chain(
    stereo: np.ndarray,
    *,
    is_loop: bool,
    hp_hz: float = 32.0,
    peaking_bands: Sequence[tuple[float, float, float]] = (),
    high_shelf_spec: tuple[float, float, float] | None = None,
    drive: float = 1.12,
    peak_db: float = -1.2,
    pre_clip_ceiling: float = 0.88,
) -> np.ndarray:
    """Apply EQ, tape saturation, and normalization cleanly across loop or linear edges."""
    n = len(stereo)
    # Run causal filters over 2x tiled audio when looping so filter memory matches at wrap.
    work = np.vstack((stereo, stereo)) if is_loop else stereo.copy()
    work = butter_highpass(work, hp_hz, order=2)
    for freq_hz, q, gain_db in peaking_bands:
        work = peaking_eq(work, freq_hz, q=q, gain_db=gain_db)
    if high_shelf_spec is not None:
        freq_hz, slope, gain_db = high_shelf_spec
        work = high_shelf(work, freq_hz, slope=slope, gain_db=gain_db)

    pre_peak = float(np.max(np.abs(work)))
    if pre_peak > pre_clip_ceiling:
        work *= pre_clip_ceiling / pre_peak
    if drive > 1.0:
        work = np.tanh(work * drive) / math.tanh(drive)

    if is_loop:
        work = work[n:]

    peak = float(np.max(np.abs(work)))
    if peak > 1e-8:
        target = 10.0 ** (peak_db / 20.0)
        work = work * (target / peak)
    return work.astype(np.float32)
