"""Share-safe audio asset generator & OGG/M4A encoder for Potatoes, Please.

Generates Track #1 and all tactile SFX WAVs, then encodes web (.ogg Vorbis) and
iOS Safari (.m4a AAC) assets and verifies encoded peak headroom and loop lengths.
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
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sfx import build_all_sfx
from track1_main_shift import N_LOOP, SR, build_score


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


def inspect_encoded(ffmpeg_bin: str, ffprobe_bin: str | None, encoded_path: Path) -> dict[str, float | int]:
    """Decode encoded audio back to float WAV in memory/temp to check peak & exact sample count."""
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
        peak_db = 20.0 * math.log10(peak + 1e-9)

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


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize and encode audio assets for Potatoes, Please.")
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent / "export")
    parser.add_argument("--ffmpeg", type=str, default=None, help="Path to ffmpeg executable")
    args = parser.parse_args()

    ffmpeg_bin = resolve_ffmpeg(args.ffmpeg)
    ffprobe_bin = resolve_ffprobe(ffmpeg_bin)

    out_dir: Path = args.out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)

        # 1. Track #1 Main Shift Theme
        track1_wav = tmp_dir / "track1_main_shift.wav"
        sf.write(track1_wav, build_score(), SR, subtype="PCM_16")
        t1_ogg, t1_m4a = encode_pair(ffmpeg_bin, track1_wav, out_dir, "track1_main_shift", ogg_quality="5", aac_bitrate="128k")

        t1_ogg_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, t1_ogg)
        t1_m4a_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, t1_m4a)
        print(f"track1_main_shift.ogg -> {t1_ogg_info} (source_samples={N_LOOP})")
        print(f"track1_main_shift.m4a -> {t1_m4a_info} (source_samples={N_LOOP})")

        # 2. Tactile Kitchen & Ministry SFX
        sfx_wav_dir = tmp_dir / "sfx"
        sfx_wavs = build_all_sfx(sfx_wav_dir)
        for name, wav_path in sfx_wavs.items():
            s_ogg, s_m4a = encode_pair(ffmpeg_bin, wav_path, out_dir, name, ogg_quality="4", aac_bitrate="96k")
            s_ogg_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, s_ogg)
            s_m4a_info = inspect_encoded(ffmpeg_bin, ffprobe_bin, s_m4a)
            print(
                f"{name:16s} | ogg={s_ogg_info['bytes']:6d}B peak={s_ogg_info['peak_db']:6.2f}dB "
                f"| m4a={s_m4a_info['bytes']:6d}B peak={s_m4a_info['peak_db']:6.2f}dB"
            )


if __name__ == "__main__":
    main()
