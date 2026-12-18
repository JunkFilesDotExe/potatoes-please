"""Audio asset generator, WAV master writer, and OGG/M4A encoder for Potatoes, Please.

Synthesizes all music tracks and tactile SFX, writes optional 16-bit WAV masters,
encodes web (.ogg Vorbis) and Safari (.m4a AAC) assets, checks peak
headroom and rendered lengths, and reports encoded durations.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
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

MAX_SAFE_ENCODED_PEAK_DB = -0.10


@dataclass(frozen=True)
class TrackSpec:
    stem: str
    builder: Callable[[], np.ndarray]
    is_loop: bool
    start_sample: int
    end_sample: int
    ogg_quality: str = "5"
    aac_bitrate: str = "128k"


TRACK_SPECS: tuple[TrackSpec, ...] = (
    TrackSpec(
        stem="track1_main_shift",
        builder=build_track1,
        is_loop=True,
        start_sample=T1_LOOP_START,
        end_sample=T1_LOOP_END,
    ),
    TrackSpec(
        stem="track2_ministry",
        builder=build_track2_loop,
        is_loop=True,
        start_sample=T2_LOOP_START,
        end_sample=T2_LOOP_END,
    ),
    TrackSpec(
        stem="track2_draft_drop",
        builder=build_track2_drop,
        is_loop=False,
        start_sample=0,
        end_sample=T2_DROP_END,
    ),
)


def resolve_ffmpeg(explicit: str | None) -> str:
    candidate = explicit or os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg")
    if not candidate:
        raise FileNotFoundError(
            "ffmpeg executable not found; pass --ffmpeg, set FFMPEG_BIN, or add ffmpeg to PATH"
        )
    return candidate


def resolve_ffprobe(ffmpeg_bin: str) -> str | None:
    sibling = Path(ffmpeg_bin).with_name("ffprobe" + Path(ffmpeg_bin).suffix)
    if sibling.exists():
        return str(sibling)
    return shutil.which("ffprobe")


def run_ffmpeg(cmd: list[str]) -> None:
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({proc.returncode}): {' '.join(cmd)}\n{proc.stderr}")


def measure_ebur128(ffmpeg_bin: str, wav_path: Path, *, pad_tail: bool = False) -> dict[str, float | None]:
    """Measure integrated LUFS, LRA, True Peak, and max momentary LUFS with ffmpeg ebur128."""
    target = wav_path
    with tempfile.TemporaryDirectory() as tmp:
        if pad_tail:
            x, sr = sf.read(wav_path, dtype="float32")
            pad = np.vstack([x, np.zeros((int(0.5 * sr), 2), dtype="float32")])
            target = Path(tmp) / f"{wav_path.stem}_pad.wav"
            sf.write(target, pad, sr, subtype="PCM_16")

        proc = subprocess.run(
            [ffmpeg_bin, "-nostats", "-i", str(target), "-af", "ebur128=peak=true", "-f", "null", "-"],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            raise RuntimeError(f"ebur128 failed on {wav_path}:\n{proc.stderr}")

    i_lufs: float | None = None
    lra: float | None = None
    tpk: float | None = None
    max_m = float("-inf")
    in_summary = False
    for raw in proc.stderr.splitlines():
        line = raw.strip()
        if "Summary:" in line:
            in_summary = True
        if " M:" in raw:
            try:
                val = float(raw.split(" M:")[1].strip().split()[0])
                max_m = max(max_m, val)
            except (IndexError, ValueError):
                pass
        if in_summary:
            if line.startswith("I:"):
                i_lufs = float(line.split()[1])
            elif line.startswith("LRA:"):
                lra = float(line.split()[1])
            elif line.startswith("Peak:"):
                tpk = float(line.split()[1])

    return {
        "integrated_lufs": round(i_lufs, 2) if i_lufs is not None else None,
        "lra_lu": round(lra, 2) if lra is not None else None,
        "true_peak_dbtp": round(tpk, 2) if tpk is not None else None,
        "max_momentary_lufs": round(max_m, 2) if max_m > float("-inf") else None,
    }


def inspect_encoded(ffmpeg_bin: str, ffprobe_bin: str | None, encoded_path: Path) -> dict[str, float | int]:
    """Decode encoded audio back to float32 WAV to check peak headroom and report its length."""
    with tempfile.TemporaryDirectory() as tmp:
        decoded_wav = Path(tmp) / "decoded.wav"
        run_ffmpeg(
            [
                ffmpeg_bin,
                "-y",
                "-loglevel",
                "error",
                "-i",
                str(encoded_path),
                "-c:a",
                "pcm_f32le",
                str(decoded_wav),
            ]
        )
        data, sr = sf.read(decoded_wav, dtype="float32")
        peak = float(np.max(np.abs(data)))
        rms = float(np.sqrt(np.mean(data.astype(np.float64) ** 2)))
        peak_db = 20.0 * math.log10(peak + 1e-12)
        rms_db = 20.0 * math.log10(rms + 1e-12)

        probe_samples = len(data)
        start_time = 0.0
        if ffprobe_bin:
            out = subprocess.check_output(
                [
                    ffprobe_bin,
                    "-v",
                    "error",
                    "-select_streams",
                    "a:0",
                    "-show_entries",
                    "stream=start_time,duration,sample_rate",
                    "-of",
                    "json",
                    str(encoded_path),
                ],
                text=True,
            )
            info = json.loads(out)
            streams = info.get("streams", [])
            if streams:
                start_time = float(streams[0].get("start_time") or 0.0)

        return {
            "bytes": encoded_path.stat().st_size,
            "samples": probe_samples,
            "sr": sr,
            "duration_s": round(probe_samples / sr, 6),
            "peak_db": round(peak_db, 2),
            "rms_db": round(rms_db, 2),
            "start_time_s": round(start_time, 6),
        }


def encode_pair(
    ffmpeg_bin: str,
    wav_path: Path,
    out_dir: Path,
    stem: str,
    ogg_quality: str,
    aac_bitrate: str,
) -> tuple[Path, Path]:
    ogg_path = out_dir / f"{stem}.ogg"
    m4a_path = out_dir / f"{stem}.m4a"

    run_ffmpeg(
        [
            ffmpeg_bin,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-vn",
            "-ar",
            str(SR),
            "-c:a",
            "libvorbis",
            "-q:a",
            ogg_quality,
            str(ogg_path),
        ]
    )
    run_ffmpeg(
        [
            ffmpeg_bin,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-vn",
            "-ar",
            str(SR),
            "-c:a",
            "aac",
            "-b:a",
            aac_bitrate,
            "-movflags",
            "+faststart",
            str(m4a_path),
        ]
    )
    return ogg_path, m4a_path


def measure_wav_stats(wav_path: Path) -> dict[str, float | int]:
    data, sr = sf.read(wav_path, dtype="float64")
    peak = float(np.max(np.abs(data)))
    rms = float(np.sqrt(np.mean(data ** 2)))
    return {
        "samples": len(data),
        "sr": sr,
        "duration_s": round(len(data) / sr, 6),
        "peak_db": round(20.0 * math.log10(peak + 1e-12), 2),
        "rms_db": round(20.0 * math.log10(rms + 1e-12), 2),
    }


def export_and_verify_item(
    ffmpeg_bin: str,
    ffprobe_bin: str | None,
    wav_path: Path,
    out_dir: Path,
    stem: str,
    ogg_quality: str,
    aac_bitrate: str,
    *,
    pad_ebur_tail: bool,
) -> dict[str, object]:
    ogg_path, m4a_path = encode_pair(ffmpeg_bin, wav_path, out_dir, stem, ogg_quality, aac_bitrate)
    wav_stats = measure_wav_stats(wav_path)
    ebur = measure_ebur128(ffmpeg_bin, wav_path, pad_tail=pad_ebur_tail)
    ogg_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, ogg_path)
    m4a_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, m4a_path)

    for label, info in (("wav", wav_stats), ("ogg", ogg_info), ("m4a", m4a_info)):
        pk = float(info["peak_db"])
        if pk > MAX_SAFE_ENCODED_PEAK_DB:
            raise RuntimeError(f"{stem} ({label}) exceeds headroom ceiling: peak_db={pk:+.2f}")

    return {
        "stem": stem,
        "wav": {**wav_stats, **ebur},
        "ogg": ogg_info,
        "m4a": m4a_info,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize, master, and encode audio assets for Potatoes, Please.")
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent / "export")
    parser.add_argument("--wav-dir", type=Path, default=None, help="Optional directory for 16-bit WAV masters")
    parser.add_argument("--report-json", type=Path, default=None, help="Optional path to write asset metrics JSON")
    parser.add_argument("--ffmpeg", type=str, default=None, help="Path to ffmpeg executable")
    args = parser.parse_args()

    ffmpeg_bin = resolve_ffmpeg(args.ffmpeg)
    ffprobe_bin = resolve_ffprobe(ffmpeg_bin)

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    if args.wav_dir is not None:
        args.wav_dir.mkdir(parents=True, exist_ok=True)

    report: dict[str, object] = {"sample_rate": SR, "music": {}, "sfx": {}}

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        wav_root = args.wav_dir if args.wav_dir is not None else tmp_dir

        for spec in TRACK_SPECS:
            audio = spec.builder()
            expected_len = spec.end_sample - spec.start_sample
            if len(audio) != expected_len:
                raise RuntimeError(f"{spec.stem} length {len(audio)} != expected {expected_len}")

            track_wav = wav_root / f"{spec.stem}.wav"
            sf.write(track_wav, audio, SR, subtype="PCM_16")
            entry = export_and_verify_item(
                ffmpeg_bin,
                ffprobe_bin,
                track_wav,
                out_dir,
                spec.stem,
                spec.ogg_quality,
                spec.aac_bitrate,
                pad_ebur_tail=False,
            )
            entry["is_loop"] = spec.is_loop
            entry["loop_start_sample"] = spec.start_sample
            entry["loop_end_sample"] = spec.end_sample
            report["music"][spec.stem] = entry  # type: ignore[index]

            wav_s = entry["wav"]
            ogg_s = entry["ogg"]
            m4a_s = entry["m4a"]
            print(
                f"{spec.stem:18s} | {wav_s['samples']:7d} smp ({wav_s['duration_s']:.6f}s) "  # type: ignore[index]
                f"| wav_pk={wav_s['peak_db']:+.2f} rms={wav_s['rms_db']:+.2f} I={wav_s['integrated_lufs']} "  # type: ignore[index]
                f"| ogg={ogg_s['bytes']:7d}B pk={ogg_s['peak_db']:+.2f} "  # type: ignore[index]
                f"| m4a={m4a_s['bytes']:7d}B pk={m4a_s['peak_db']:+.2f}"  # type: ignore[index]
            )

        sfx_wav_dir = args.wav_dir if args.wav_dir is not None else (tmp_dir / "sfx")
        sfx_wavs = build_all_sfx(sfx_wav_dir)
        for name, wav_path in sorted(sfx_wavs.items()):
            entry = export_and_verify_item(
                ffmpeg_bin,
                ffprobe_bin,
                wav_path,
                out_dir,
                name,
                ogg_quality="4",
                aac_bitrate="96k",
                pad_ebur_tail=True,
            )
            report["sfx"][name] = entry  # type: ignore[index]
            wav_s = entry["wav"]
            ogg_s = entry["ogg"]
            m4a_s = entry["m4a"]
            print(
                f"{name:18s} | {wav_s['samples']:7d} smp ({wav_s['duration_s']:.3f}s) "  # type: ignore[index]
                f"| wav_pk={wav_s['peak_db']:+.2f} rms={wav_s['rms_db']:+.2f} M={wav_s['max_momentary_lufs']} "  # type: ignore[index]
                f"| ogg={ogg_s['bytes']:6d}B pk={ogg_s['peak_db']:+.2f} "  # type: ignore[index]
                f"| m4a={m4a_s['bytes']:6d}B pk={m4a_s['peak_db']:+.2f}"  # type: ignore[index]
            )

    if args.report_json is not None:
        args.report_json.parent.mkdir(parents=True, exist_ok=True)
        args.report_json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
