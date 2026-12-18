"""Synthesize tactile kitchen & Ministry SFX for Potatoes, Please."""

from __future__ import annotations

import math
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from dsp import (
    SR,
    butter_bandpass,
    butter_highpass,
    butter_lowpass,
    linear_reverb,
    make_room_ir,
    midi_to_hz,
    pan_stereo,
    peaking_eq,
)


def finish_sfx(mono_or_stereo: np.ndarray, target_peak_db: float = -3.0, fade_in_s: float = 0.002) -> np.ndarray:
    """Normalize cleanly, apply tiny edge fades to guarantee zero click, and return stereo float32."""
    sig = np.asarray(mono_or_stereo, dtype=np.float64)
    if sig.ndim == 1:
        sig = np.column_stack((sig, sig))
    n = len(sig)
    fade_in = min(int(fade_in_s * SR), n // 8)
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

    env = np.minimum(t / 0.022, 1.0) * np.exp(-t / 0.060)
    skin = butter_bandpass(noise, 750.0, 2100.0, order=2)
    blade = butter_bandpass(noise, 2600.0, 4600.0, order=2) * 0.34
    ripple = 0.80 + 0.20 * np.sin(2.0 * math.pi * 38.0 * t)

    sig = (skin + blade) * env * ripple
    return finish_sfx(sig, target_peak_db=-8.5)


def synth_knife_gouge() -> np.ndarray:
    """Wet starchy slice + dull flesh thud when paring knife cuts deep into potato."""
    rng = np.random.default_rng(102)
    n = int(0.185 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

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

    whoosh_env = np.sin(math.pi * np.clip(t / 0.095, 0.0, 1.0)) ** 1.4
    whoosh = butter_bandpass(noise, 380.0, 1450.0) * whoosh_env * 0.32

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

    drop_f = 230.0 + 460.0 * (1.0 - np.exp(-t / 0.038))
    drop_ph = 2.0 * math.pi * np.cumsum(drop_f) / SR
    plop = np.sin(drop_ph) * np.exp(-t / 0.044) * np.minimum(t / 0.005, 1.0) * 0.85

    t_b2 = np.maximum(t - 0.068, 0.0)
    g_b2 = (t >= 0.068).astype(np.float64)
    b2_f = 380.0 + 440.0 * (1.0 - np.exp(-t_b2 / 0.025))
    b2_ph = 2.0 * math.pi * np.cumsum(b2_f) / SR
    bubble2 = np.sin(b2_ph) * np.exp(-t_b2 / 0.030) * g_b2 * 0.34

    pot_ring = 0.14 * np.sin(2.0 * math.pi * 296.0 * t) * np.exp(-t / 0.085)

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
    """Heavy rubber-stamp THUNK + crisp mechanical citation printer ticks."""
    rng = np.random.default_rng(107)
    n = int(0.38 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise = rng.standard_normal(n)

    f = 50.0 + 78.0 * np.exp(-t / 0.020)
    ph = 2.0 * math.pi * np.cumsum(f) / SR
    thunk = np.sin(ph) * np.exp(-t / 0.058) * 0.80
    clack = butter_bandpass(noise, 600.0, 2800.0) * np.exp(-t / 0.016) * 0.55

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

    n1 = warm_chime(t, 74.0)
    t2 = np.maximum(t - 0.085, 0.0)
    n2 = warm_chime(t2, 81.0) * (t >= 0.085)

    left = n1 * 0.85 + n2 * 0.72
    right = n1 * 0.72 + n2 * 0.88
    return finish_sfx(np.column_stack((left, right)), target_peak_db=-4.5)


def synth_day_complete() -> np.ndarray:
    """Warm bayan/bell ledger cadence (D4 -> F4 -> A4 -> D5 + warm Dm chord bloom) for shift end."""
    n = int(1.30 * SR)
    t = np.arange(n, dtype=np.float64) / SR

    notes = [
        (0.00, 62.0, 0.16, 0.72),
        (0.13, 65.0, 0.16, 0.78),
        (0.26, 69.0, 0.16, 0.84),
        (0.40, 74.0, 0.72, 1.00),
    ]
    left = np.zeros(n, dtype=np.float64)
    right = np.zeros(n, dtype=np.float64)

    for idx, (start_s, midi, dur_s, vel) in enumerate(notes):
        t_rel = np.maximum(t - start_s, 0.0)
        gate = (t >= start_s).astype(np.float64)
        f = midi_to_hz(midi)
        att = np.minimum(t_rel / 0.018, 1.0)
        env = att * np.exp(-t_rel / (dur_s * 0.85 + 0.12)) * gate

        tone = (
            0.70 * np.sin(2.0 * math.pi * f * t_rel)
            + 0.25 * np.sin(4.0 * math.pi * f * t_rel) * np.exp(-t_rel / 0.28)
            + 0.10 * np.sin(6.0 * math.pi * f * t_rel) * np.exp(-t_rel / 0.14)
        )
        tone = butter_lowpass(tone, 2800.0)
        pan = -0.24 + 0.16 * idx
        left += tone * env * vel * math.cos((pan + 1.0) * 0.25 * math.pi)
        right += tone * env * vel * math.sin((pan + 1.0) * 0.25 * math.pi)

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


def synth_door_knock() -> np.ndarray:
    """Three rigid knuckle knocks on a solid wooden kitchen door, set in a small room."""
    rng = np.random.default_rng(108)
    n = int(1.15 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    mono = np.zeros(n, dtype=np.float64)

    hits = [
        (0.018, 1.000, 0.84),
        (0.295, 0.992, 0.94),
        (0.588, 1.012, 1.00),
    ]
    for idx, (start_s, p_scale, vel) in enumerate(hits):
        tr = np.maximum(t - start_s, 0.0)
        gate = (t >= start_s).astype(np.float64)
        noise = rng.standard_normal(n)

        # Hardwood knuckle-tap click + sharp mid wood grain tick
        att_click = np.minimum(tr / 0.0006, 1.0)
        knuckle_click = butter_bandpass(noise, 950.0, 2900.0, order=2) * np.exp(-tr / 0.0032) * 0.72
        hardwood_tick = (
            0.34 * np.sin(2.0 * math.pi * (860.0 * p_scale) * tr) * np.exp(-tr / 0.0045)
            + 0.22 * np.sin(2.0 * math.pi * (1420.0 * p_scale) * tr) * np.exp(-tr / 0.0028)
        ) * att_click

        # Rigid oak door panel resonances (fixed modes avoid drum-head pitch sweep)
        att_body = np.minimum(tr / 0.0014, 1.0)
        cavity_modes = (
            0.70 * np.sin(2.0 * math.pi * (114.0 * p_scale) * tr) * np.exp(-tr / 0.040)
            + 0.62 * np.sin(2.0 * math.pi * (174.0 * p_scale) * tr) * np.exp(-tr / 0.030)
            + 0.48 * np.sin(2.0 * math.pi * (272.0 * p_scale) * tr) * np.exp(-tr / 0.020)
            + 0.28 * np.sin(2.0 * math.pi * (432.0 * p_scale) * tr) * np.exp(-tr / 0.012)
            + 0.14 * np.sin(2.0 * math.pi * (645.0 * p_scale) * tr) * np.exp(-tr / 0.008)
        ) * att_body
        wood_thud = butter_bandpass(noise, 180.0, 760.0, order=2) * np.exp(-tr / 0.011) * 0.56

        mono += (knuckle_click + hardwood_tick + cavity_modes + wood_thud) * gate * vel * (1.0 + 0.02 * idx)

    dry = pan_stereo(mono, -0.16)
    ir = make_room_ir(
        duration_s=0.45,
        seed=1080,
        low_decay_s=0.14,
        mid_decay_s=0.09,
        air_decay_s=0.04,
        air_weight=0.02,
        early_scale=0.65,
    )
    wet = linear_reverb(dry, ir)
    sig = dry * 0.88 + wet * 0.22
    sig = butter_highpass(sig, 58.0, order=2)
    sig = peaking_eq(sig, 180.0, q=1.25, gain_db=2.5)
    sig = peaking_eq(sig, 1250.0, q=1.1, gain_db=1.8)
    sig = np.tanh(sig * 1.15)
    return finish_sfx(sig, target_peak_db=-2.4, fade_in_s=0.0015)


def synth_draft_slam() -> np.ndarray:
    """Earthquake-weight Draft Notice slap on wooden desk: loudest non-clipping SFX in the game."""
    rng = np.random.default_rng(109)
    n = int(1.05 * SR)
    t = np.arange(n, dtype=np.float64) / SR
    noise_l = rng.standard_normal(n)
    noise_r = rng.standard_normal(n)
    noise_mid = 0.5 * (noise_l + noise_r)

    # 1. Explosive stiff-cardstock paper slap + leather-palm impact on oak plank desk
    att = np.minimum(t / 0.0007, 1.0)
    paper_snap_l = butter_bandpass(noise_l, 1250.0, 4600.0, order=2) * np.exp(-t / 0.010) * 0.96
    paper_snap_r = butter_bandpass(noise_r, 1250.0, 4600.0, order=2) * np.exp(-t / 0.010) * 0.96
    palm_crack = butter_bandpass(noise_mid, 280.0, 1080.0, order=2) * np.exp(-t / 0.016) * 0.88

    # 2. Solid oak plank tabletop resonances (strong 114-284 Hz punch so phone speakers feel the slam)
    plank_modes = (
        0.64 * np.sin(2.0 * math.pi * 114.0 * t) * np.exp(-t / 0.052)
        + 0.46 * np.sin(2.0 * math.pi * 172.0 * t) * np.exp(-t / 0.036)
        + 0.26 * np.sin(2.0 * math.pi * 284.0 * t) * np.exp(-t / 0.022)
    ) * att

    # 3. Structural desk/floor seismic shockwave (weighty sustain without buzzy overdrive)
    sub_f = 42.0 + 68.0 * np.exp(-t / 0.018)
    sub_ph = 2.0 * math.pi * np.cumsum(sub_f) / SR
    sub_boom = np.sin(sub_ph) * np.exp(-t / 0.26) * 1.15
    bench_weight = (
        0.66 * np.sin(2.0 * math.pi * 58.0 * t) * np.exp(-t / 0.19)
        + 0.40 * np.sin(2.0 * math.pi * 88.0 * t) * np.exp(-t / 0.13)
    ) * att

    # 4. Realistic physical desk settle & enamel pot/tray shudder (filtered noise, no synth pings)
    settle_t = np.maximum(t - 0.046, 0.0)
    settle_g = (t >= 0.046).astype(np.float64)
    desk_settle = (
        0.30 * np.sin(2.0 * math.pi * 58.0 * settle_t) * np.exp(-settle_t / 0.065)
        + 0.26 * butter_bandpass(noise_mid, 140.0, 520.0, order=2) * np.exp(-settle_t / 0.020)
    ) * settle_g

    rattle_l = np.zeros(n, dtype=np.float64)
    rattle_r = np.zeros(n, dtype=np.float64)
    for idx, (st, lo_hz, hi_hz, dec, amp) in enumerate((
        (0.034, 480.0, 1250.0, 0.018, 0.24),
        (0.088, 620.0, 1650.0, 0.014, 0.15),
        (0.154, 420.0, 980.0, 0.016, 0.08),
    )):
        tr_l = np.maximum(t - st, 0.0)
        tr_r = np.maximum(t - (st + 0.0025), 0.0)
        rattle_l += butter_bandpass(noise_l, lo_hz, hi_hz, order=2) * np.exp(-tr_l / dec) * (t >= st) * amp
        rattle_r += butter_bandpass(noise_r, lo_hz, hi_hz, order=2) * np.exp(-tr_r / dec) * (t >= (st + 0.0025)) * amp

    mono_core = sub_boom + bench_weight + plank_modes + palm_crack + desk_settle
    dry = np.column_stack(
        (
            mono_core + paper_snap_l * att + rattle_l,
            mono_core + paper_snap_r * att + rattle_r,
        )
    )
    ir = make_room_ir(
        duration_s=0.60,
        seed=1090,
        low_decay_s=0.22,
        mid_decay_s=0.14,
        air_decay_s=0.05,
        air_weight=0.02,
        early_scale=0.55,
    )
    wet = linear_reverb(dry, ir)
    stereo = dry * 0.90 + wet * 0.22
    stereo = butter_highpass(stereo, 28.0, order=2)
    stereo = peaking_eq(stereo, 58.0, q=1.0, gain_db=2.6)
    stereo = peaking_eq(stereo, 170.0, q=1.1, gain_db=1.8)
    # Controlled soft saturation keeps high momentary loudness while -1.15 dBFS WAV leaves headroom for AAC/Vorbis
    stereo = np.tanh(stereo * 1.32)
    stereo = np.tanh(stereo * 1.08)
    return finish_sfx(stereo, target_peak_db=-1.15, fade_in_s=0.001)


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
    "door_knock": synth_door_knock,
    "draft_slam": synth_draft_slam,
}


def build_all_sfx(out_dir: Path, *, write_audition: bool = False) -> dict[str, Path]:
    """Render all SFX WAV files and optionally a combined audition reel."""
    out_dir.mkdir(parents=True, exist_ok=True)
    rendered: dict[str, Path] = {}
    audition_parts: list[np.ndarray] = []
    gap = np.zeros((int(0.45 * SR), 2), dtype=np.float32)

    for name, fn in SFX_GENERATORS.items():
        audio = fn()
        wav_path = out_dir / f"{name}.wav"
        sf.write(wav_path, audio, SR, subtype="PCM_16")
        rendered[name] = wav_path
        if write_audition:
            audition_parts.append(audio)
            audition_parts.append(gap)

    if write_audition:
        audition = np.vstack(audition_parts)
        audition_path = out_dir / "sfx_audition.wav"
        sf.write(audition_path, audition, SR, subtype="PCM_16")
    return rendered


def main() -> None:
    out_dir = Path(__file__).resolve().parent / "sfx_wav"
    rendered = build_all_sfx(out_dir, write_audition=True)
    for name, path in rendered.items():
        data, _ = sf.read(path)
        print(f"{name:16s} -> {len(data)/SR:.3f}s | {path.name}")
    print(f"Audition WAV: {out_dir / 'sfx_audition.wav'}")


if __name__ == "__main__":
    main()
