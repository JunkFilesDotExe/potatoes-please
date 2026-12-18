"""Seam, continuity, loudness, and headroom verification suite for Potatoes, Please audio."""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from export_assets import MAX_SAFE_ENCODED_PEAK_DB
from sfx import build_all_sfx
from track1_main_shift import (
    LOOP_END_SAMPLE as T1_LOOP_END,
    LOOP_START_SAMPLE as T1_LOOP_START,
    SR,
    build_score as build_track1,
)
from track2_ministry import (
    DROP_END_SAMPLE as T2_DROP_END,
    LOOP_END_SAMPLE as T2_LOOP_END,
    LOOP_START_SAMPLE as T2_LOOP_START,
    build_drop_score as build_track2_drop,
    build_score as build_track2_loop,
)

SEAM_CONTEXT_SECONDS = 3
AUDIO_ENGINE_PATH = Path(__file__).resolve().parents[2] / "src" / "presentation" / "audio" / "audioEngine.ts"
ALIGNMENT_SEARCH_SAMPLES = 4096


def _engine_number(source: str, pattern: str) -> float:
    match = re.search(pattern, source)
    if match is None:
        raise AssertionError(f"{AUDIO_ENGINE_PATH.name}: no match for {pattern!r}")
    return float(match.group(1))


def read_engine_constants() -> dict[str, float]:
    """Read the playback constants the engine hard-codes, so the scripts and the engine can't drift."""
    source = AUDIO_ENGINE_PATH.read_text(encoding="utf-8")
    return {
        "music_gain": _engine_number(source, r"const MUSIC_GAIN = ([0-9.]+);"),
        "sfx_gain": _engine_number(source, r"const SFX_GAIN = ([0-9.]+);"),
        "slam_gain": _engine_number(source, r"const DRAFT_SLAM_GAIN = ([0-9.]+);"),
        "sample_rate": _engine_number(source, r"const MUSIC_SAMPLE_RATE = ([0-9]+);"),
        "track1_loop_end": _engine_number(source, r"track1_main_shift: ([0-9]+),"),
        "track2_loop_end": _engine_number(source, r"track2_ministry: ([0-9]+),"),
        "drop_end": _engine_number(source, r"const DRAFT_DROP_END_SAMPLE = ([0-9]+);"),
    }


def check_engine_constants(engine: dict[str, float]) -> None:
    expected = {
        "sample_rate": SR,
        "track1_loop_end": T1_LOOP_END,
        "track2_loop_end": T2_LOOP_END,
        "drop_end": T2_DROP_END,
    }
    for key, value in expected.items():
        if engine[key] != value:
            raise AssertionError(f"{AUDIO_ENGINE_PATH.name} {key} = {engine[key]:g}, scripts render {value}")


def check_encoded_music(name: str, decoded: np.ndarray, rendered: np.ndarray, *, loops: bool) -> dict[str, object]:
    """Check that a decoded music asset starts on rendered sample 0 and, for loops, still joins cleanly.

    The engine loops from decoded sample 0 to the rendered loop end, so encoder priming that shifts the
    audio, or a decoded file shorter than the render, would put a click or a gap in every loop.
    """
    if len(decoded) < len(rendered):
        raise AssertionError(f"Encoded {name} is {len(decoded)} samples, shorter than the {len(rendered)} rendered")
    probe = min(len(rendered), 2 * SR)
    ref = rendered[:probe].mean(axis=1)
    dec = decoded[: probe + ALIGNMENT_SEARCH_SAMPLES].mean(axis=1)
    lags = range(-ALIGNMENT_SEARCH_SAMPLES, ALIGNMENT_SEARCH_SAMPLES + 1, 1)
    best_lag = max(
        lags,
        key=lambda lag: float(np.dot(ref[max(0, -lag) : probe - max(0, lag)], dec[max(0, lag) : probe + min(0, lag)])),
    )
    if best_lag != 0:
        raise AssertionError(f"Encoded {name} is offset by {best_lag} samples from the render")

    entry: dict[str, object] = {"alignment_lag": best_lag}
    if loops:
        n = len(rendered)
        jump = float(np.max(np.abs(decoded[0] - decoded[n - 1])))
        typical_step = float(np.percentile(np.abs(np.diff(decoded[:n], axis=0)), 99))
        if jump > typical_step:
            raise AssertionError(f"Encoded {name} seam jump {jump:.6f} > p99_step {typical_step:.6f}")
        entry["seam_jump"] = round(jump, 6)
        entry["p99_sample_step"] = round(typical_step, 6)
    return entry


def _db(linear: float) -> float:
    return round(20.0 * math.log10(max(linear, 1e-12)), 2)


def _rms_db(x: np.ndarray) -> float:
    return _db(float(np.sqrt(np.mean(x.astype(np.float64) ** 2))))


def _resolve_ffmpeg(explicit: str | None) -> str | None:
    return explicit or os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")


def _decode_to_float(ffmpeg_bin: str, encoded_path: Path) -> np.ndarray:
    with tempfile.TemporaryDirectory() as tmp:
        wav_path = Path(tmp) / "decoded.wav"
        proc = subprocess.run(
            [ffmpeg_bin, "-y", "-loglevel", "error", "-i", str(encoded_path), "-c:a", "pcm_f32le", str(wav_path)],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"ffmpeg decode failed for {encoded_path}: {proc.stderr}")
        data, _ = sf.read(wav_path, dtype="float64")
        return data


def _measure_max_momentary_lufs(ffmpeg_bin: str, wav_path: Path) -> float | None:
    with tempfile.TemporaryDirectory() as tmp:
        x, sr = sf.read(wav_path, dtype="float32")
        pad = np.vstack([x, np.zeros((int(0.5 * sr), 2), dtype="float32")])
        pad_wav = Path(tmp) / f"{wav_path.stem}_pad.wav"
        sf.write(pad_wav, pad, sr, subtype="PCM_16")
        proc = subprocess.run(
            [ffmpeg_bin, "-nostats", "-i", str(pad_wav), "-af", "ebur128=peak=true", "-f", "null", "-"],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            return None
    max_m = float("-inf")
    for line in proc.stderr.splitlines():
        if " M:" in line:
            try:
                max_m = max(max_m, float(line.split(" M:")[1].strip().split()[0]))
            except (IndexError, ValueError):
                pass
    return round(max_m, 2) if max_m > float("-inf") else None


def check_seam(
    name: str,
    prev_audio: np.ndarray,
    next_audio: np.ndarray,
    *,
    loop_start_sample: int,
    loop_end_sample: int,
    out_seam_wav: Path,
) -> dict[str, object]:
    """Measure boundary step discontinuity, pre/post RMS, and render +/-3s seam WAV."""
    n_ctx = SEAM_CONTEXT_SECONDS * SR
    seam_audio = np.vstack((prev_audio[-n_ctx:], next_audio[:n_ctx]))
    sf.write(out_seam_wav, seam_audio, SR, subtype="PCM_16")

    boundary_jump = float(np.max(np.abs(next_audio[0] - prev_audio[-1])))
    end_slope = prev_audio[-1] - prev_audio[-2]
    bridge_slope = next_audio[0] - prev_audio[-1]
    slope_kink = float(np.max(np.abs(bridge_slope - end_slope)))
    typical_step = float(np.percentile(np.abs(np.diff(next_audio, axis=0)), 99))
    if boundary_jump > typical_step * 0.85:
        raise AssertionError(
            f"{name} seam jump too high: {boundary_jump:.6f} > 0.85 * p99_step ({typical_step * 0.85:.6f})"
        )
    if slope_kink > typical_step * 0.50:
        raise AssertionError(
            f"{name} seam slope kink too high: {slope_kink:.6f} > 0.50 * p99_step ({typical_step * 0.50:.6f})"
        )

    n_200ms = int(0.20 * SR)
    pre_200ms_db = _rms_db(prev_audio[-n_200ms:])
    post_200ms_db = _rms_db(next_audio[:n_200ms])

    return {
        "seam_wav": out_seam_wav.name,
        "loop_start_sample": loop_start_sample,
        "loop_end_sample": loop_end_sample,
        "duration_s": round((loop_end_sample - loop_start_sample) / SR, 6),
        "boundary_jump": round(boundary_jump, 6),
        "slope_kink": round(slope_kink, 6),
        "p99_sample_step": round(typical_step, 6),
        "pre_200ms_rms_db": pre_200ms_db,
        "post_200ms_rms_db": post_200ms_db,
    }


def _load_or_build_music(wav_dir: Path | None) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    if wav_dir is not None and (wav_dir / "track1_main_shift.wav").exists():
        t1, _ = sf.read(wav_dir / "track1_main_shift.wav", dtype="float64")
        t2, _ = sf.read(wav_dir / "track2_ministry.wav", dtype="float64")
        t2_drop, _ = sf.read(wav_dir / "track2_draft_drop.wav", dtype="float64")
    else:
        t1 = build_track1().astype(np.float64)
        t2 = build_track2_loop().astype(np.float64)
        t2_drop = build_track2_drop().astype(np.float64)
    return t1, t2, t2_drop


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify loop seams, drop transitions, headroom, and SFX loudness.")
    parser.add_argument("--wav-dir", type=Path, default=None, help="Directory holding WAV masters (synthesizes if omitted)")
    parser.add_argument("--asset-dir", type=Path, default=None, help="Directory holding encoded .ogg/.m4a assets")
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent / "seam_tests")
    parser.add_argument("--ffmpeg", type=str, default=None, help="Path to ffmpeg executable")
    args = parser.parse_args()

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = _resolve_ffmpeg(args.ffmpeg)
    if args.asset_dir is not None and ffmpeg_bin is None:
        raise SystemExit("--asset-dir needs ffmpeg to decode the assets; pass --ffmpeg or set FFMPEG_BIN")
    if ffmpeg_bin is None:
        print("[WARN] ffmpeg not found: SFX momentary loudness is not measured")

    engine = read_engine_constants()
    check_engine_constants(engine)
    music_gain = engine["music_gain"]
    sfx_gain = engine["sfx_gain"]
    slam_gain = engine["slam_gain"]

    t1, t2, t2_drop = _load_or_build_music(args.wav_dir)
    if len(t1) != (T1_LOOP_END - T1_LOOP_START):
        raise AssertionError(f"Track 1 length {len(t1)} != {T1_LOOP_END - T1_LOOP_START}")
    if len(t2) != (T2_LOOP_END - T2_LOOP_START):
        raise AssertionError(f"Track 2 length {len(t2)} != {T2_LOOP_END - T2_LOOP_START}")
    if len(t2_drop) != T2_DROP_END:
        raise AssertionError(f"Track 2 Drop length {len(t2_drop)} != {T2_DROP_END}")

    for label, arr in (("track1_main_shift", t1), ("track2_ministry", t2), ("track2_draft_drop", t2_drop)):
        pk_db = _db(float(np.max(np.abs(arr))))
        if pk_db > -0.50:
            raise AssertionError(f"{label} WAV peak too hot: {pk_db:+.2f} dBFS")

    t1_seam = check_seam(
        "track1_main_shift",
        t1,
        t1,
        loop_start_sample=T1_LOOP_START,
        loop_end_sample=T1_LOOP_END,
        out_seam_wav=out_dir / "track1_main_shift_seam.wav",
    )
    t2_seam = check_seam(
        "track2_ministry",
        t2,
        t2,
        loop_start_sample=T2_LOOP_START,
        loop_end_sample=T2_LOOP_END,
        out_seam_wav=out_dir / "track2_ministry_seam.wav",
    )
    drop_seam = check_seam(
        "track2_drop_to_loop",
        t2_drop,
        t2,
        loop_start_sample=0,
        loop_end_sample=T2_DROP_END,
        out_seam_wav=out_dir / "track2_drop_to_loop_seam.wav",
    )

    with tempfile.TemporaryDirectory() as tmp:
        sfx_root = Path(tmp)
        if args.wav_dir is not None and (args.wav_dir / "draft_slam.wav").exists():
            sfx_wavs = {p.stem: p for p in sorted(args.wav_dir.glob("*.wav")) if not p.stem.startswith("track")}
        else:
            sfx_wavs = build_all_sfx(sfx_root)

        sfx_stats: dict[str, dict[str, float | int | None]] = {}
        for name, wpath in sorted(sfx_wavs.items()):
            arr, sr = sf.read(wpath, dtype="float64")
            pk_db = _db(float(np.max(np.abs(arr))))
            rms_db = _rms_db(arr)
            if pk_db > -0.50:
                raise AssertionError(f"SFX {name} WAV peak too hot: {pk_db:+.2f} dBFS")
            max_m = _measure_max_momentary_lufs(ffmpeg_bin, wpath) if ffmpeg_bin else None
            sfx_stats[name] = {
                "samples": len(arr),
                "duration_s": round(len(arr) / sr, 3),
                "peak_db": pk_db,
                "rms_db": rms_db,
                "max_momentary_lufs": max_m,
            }

        slam_audio, _ = sf.read(sfx_wavs["draft_slam"], dtype="float64")

    slam_peak = float(sfx_stats["draft_slam"]["peak_db"])  # type: ignore[arg-type]
    slam_rms = float(sfx_stats["draft_slam"]["rms_db"])  # type: ignore[arg-type]
    for name, st in sfx_stats.items():
        if name == "draft_slam":
            continue
        if float(st["peak_db"]) >= slam_peak:  # type: ignore[arg-type]
            raise AssertionError(f"{name} peak ({st['peak_db']}) >= draft_slam ({slam_peak})")
        if float(st["rms_db"]) >= slam_rms:  # type: ignore[arg-type]
            raise AssertionError(f"{name} RMS ({st['rms_db']}) >= draft_slam ({slam_rms})")

    n_mix = min(len(slam_audio), len(t2_drop))
    combined = slam_audio[:n_mix] * sfx_gain * slam_gain + t2_drop[:n_mix] * music_gain
    mix_peak_lin = float(np.max(np.abs(combined)))
    mix_peak_db = _db(mix_peak_lin)
    if mix_peak_lin >= 0.98:
        raise AssertionError(
            f"Simultaneous draft_slam + track2_draft_drop clips/approaches 0 dBFS at 100% mix: {mix_peak_lin:.4f}"
        )

    rendered_music = {
        "track1_main_shift": (t1, True),
        "track2_ministry": (t2, True),
        "track2_draft_drop": (t2_drop, False),
    }
    encoded_checks: dict[str, dict[str, object]] = {}
    if args.asset_dir is not None and ffmpeg_bin is not None:
        for ext in ("ogg", "m4a"):
            for asset in sorted(args.asset_dir.glob(f"*.{ext}")):
                dec = _decode_to_float(ffmpeg_bin, asset)
                pk_db = _db(float(np.max(np.abs(dec))))
                if pk_db > MAX_SAFE_ENCODED_PEAK_DB:
                    raise AssertionError(f"Encoded {asset.name} clips/exceeds headroom: {pk_db:+.2f} dBFS")
                entry: dict[str, object] = {
                    "samples": len(dec),
                    "peak_db": pk_db,
                    "rms_db": _rms_db(dec),
                }
                if asset.stem in rendered_music:
                    rendered, loops = rendered_music[asset.stem]
                    entry.update(check_encoded_music(asset.name, dec, rendered, loops=loops))
                encoded_checks[asset.name] = entry

    report = {
        "sample_rate": SR,
        "seams": {
            "track1_main_shift": t1_seam,
            "track2_ministry": t2_seam,
            "track2_drop_to_loop": drop_seam,
        },
        "intro_simultaneous_mix_check": {
            "sfx_gain": sfx_gain,
            "music_gain": music_gain,
            "peak_linear": round(mix_peak_lin, 4),
            "peak_db": mix_peak_db,
        },
        "sfx": sfx_stats,
        "encoded_checks": encoded_checks,
    }
    report_path = out_dir / "seam_report.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    for label, s in report["seams"].items():  # type: ignore[union-attr]
        print(
            f"[SEAM] {label:20s} | start={s['loop_start_sample']} end={s['loop_end_sample']} "
            f"({s['duration_s']:.6f}s) | jump={s['boundary_jump']:.6f} (p99={s['p99_sample_step']:.6f}) "
            f"| rms {s['pre_200ms_rms_db']:+.2f}->{s['post_200ms_rms_db']:+.2f} dB"
        )
    print(
        f"[MIX]  slam*{sfx_gain * slam_gain:g} + drop*{music_gain:g} peak={mix_peak_lin:.4f} ({mix_peak_db:+.2f} dBFS) | "
        f"draft_slam loudest SFX ({slam_peak:+.2f} pk / {slam_rms:+.2f} rms)"
    )
    for asset_name, entry in encoded_checks.items():
        if "alignment_lag" in entry:
            seam = f" seam={entry['seam_jump']:.6f} (p99={entry['p99_sample_step']:.6f})" if "seam_jump" in entry else ""
            print(f"[ENC]  {asset_name:24s} | lag={entry['alignment_lag']}{seam}")
    print(f"Wrote {report_path}")


if __name__ == "__main__":
    main()
