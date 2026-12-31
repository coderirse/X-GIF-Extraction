#!/usr/bin/env python3
"""Convert an MP4 (for example the original behind an X GIF) to a real GIF.

Profiles:
  quality  256-colour palette with sierra2_4a dithering, keeps source fps.
  wechat   96-colour palette, no dithering, 15 fps, tuned to stay below the
           commonly reported 5 MiB WeChat image-GIF limit for the source clip
           this project was built for (480x640, 8 s -> ~4.57 MiB).

Examples:
    python scripts/convert_to_gif.py input.mp4 -o output.gif
    python scripts/convert_to_gif.py input.mp4 -o wechat.gif --profile wechat
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path


PROFILES: dict[str, dict] = {
    "quality": {
        "max_colors": 256,
        "stats_mode": "full",
        "dither": "sierra2_4a",
        "diff_mode": "rectangle",
        "fps": None,
    },
    "wechat": {
        "max_colors": 96,
        "stats_mode": "full",
        "dither": "none",
        "diff_mode": "rectangle",
        "fps": 15,
    },
}


def find_ffmpeg(explicit: str | None = None) -> str:
    """Locate ffmpeg from --ffmpeg, FFMPEG, PATH or imageio-ffmpeg."""
    if explicit:
        if Path(explicit).exists():
            return str(Path(explicit))
        found = shutil.which(explicit)
        if found:
            return found
        raise FileNotFoundError(f"ffmpeg executable not found: {explicit}")

    env_path = os.environ.get("FFMPEG")
    if env_path:
        if Path(env_path).exists():
            return env_path
        found = shutil.which(env_path)
        if found:
            return found

    found = shutil.which("ffmpeg")
    if found:
        return found

    try:
        import imageio_ffmpeg  # type: ignore

        bundled = imageio_ffmpeg.get_ffmpeg_exe()
        if bundled and Path(bundled).exists():
            return bundled
    except Exception:
        pass

    raise FileNotFoundError(
        "ffmpeg not found. Install ffmpeg or run: pip install imageio-ffmpeg"
    )


def build_filter(
    max_colors: int,
    stats_mode: str,
    dither: str,
    diff_mode: str,
    fps: int | None,
) -> str:
    prefix = f"fps={fps}," if fps else ""
    return (
        f"[0:v]{prefix}split[s0][s1];"
        f"[s0]palettegen=max_colors={max_colors}:stats_mode={stats_mode}[p];"
        f"[s1][p]paletteuse=dither={dither}:diff_mode={diff_mode}[v]"
    )


def convert(input_path: Path, output_path: Path, options: dict, ffmpeg: str) -> Path:
    if not input_path.is_file():
        raise FileNotFoundError(f"input file not found: {input_path}")
    if output_path.suffix.lower() != ".gif":
        raise ValueError("output path must end with .gif")
    output_path.parent.mkdir(parents=True, exist_ok=True)

    filter_complex = build_filter(
        options["max_colors"],
        options["stats_mode"],
        options["dither"],
        options["diff_mode"],
        options["fps"],
    )
    cmd = [
        ffmpeg,
        "-hide_banner",
        "-nostdin",
        "-loglevel",
        "error",
        "-y",
        "-i",
        str(input_path),
        "-filter_complex",
        filter_complex,
        "-map",
        "[v]",
        "-loop",
        "0",
        "-an",
        str(output_path),
    ]
    print("filter:", filter_complex)
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg exited with status {result.returncode}")
    return output_path


def print_output_summary(output_path: Path) -> None:
    size = output_path.stat().st_size
    print(f"output: {output_path}  ({size:,} bytes / {size / (1024 * 1024):.2f} MiB)")
    try:
        from PIL import Image

        with Image.open(output_path) as im:
            frames = getattr(im, "n_frames", 1)
            print(
                f"gif: {im.size[0]}x{im.size[1]}, frames={frames}, "
                f"loop={im.info.get('loop')}, version={im.info.get('version')}"
            )
    except Exception:
        pass


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Convert an MP4 to an animated GIF. The 'wechat' profile mirrors the "
            "image-friendly settings used by this project (not an official WeChat spec)."
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python scripts/convert_to_gif.py input.mp4 -o output.gif\n"
            "  python scripts/convert_to_gif.py input.mp4 -o wechat.gif --profile wechat\n"
        ),
    )
    parser.add_argument("input", help="Input video file (MP4 recommended)")
    parser.add_argument("-o", "--output", help="Output .gif path (default: input name with .gif)")
    parser.add_argument("--profile", choices=sorted(PROFILES), default="quality", help="Encoding profile")
    parser.add_argument("--max-colors", type=int, default=None, help="Palette size 2-256 (overrides profile)")
    parser.add_argument("--stats-mode", choices=["full", "diff"], default=None, help="palettegen stats mode")
    parser.add_argument("--dither", default=None, help="paletteuse dither, e.g. sierra2_4a, bayer:bayer_scale=5, none")
    parser.add_argument("--diff-mode", choices=["rectangle", "none"], default=None, help="paletteuse diff mode")
    parser.add_argument("--fps", type=int, default=None, help="Output fps (0 = keep source fps)")
    parser.add_argument("--ffmpeg", default=None, help="Path to ffmpeg executable (default: auto-detect)")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    options = dict(PROFILES[args.profile])
    if args.max_colors is not None:
        if not 2 <= args.max_colors <= 256:
            print("error: --max-colors must be between 2 and 256", file=sys.stderr)
            return 2
        options["max_colors"] = args.max_colors
    if args.stats_mode is not None:
        options["stats_mode"] = args.stats_mode
    if args.dither is not None:
        options["dither"] = args.dither
    if args.diff_mode is not None:
        options["diff_mode"] = args.diff_mode
    if args.fps is not None:
        options["fps"] = args.fps if args.fps > 0 else None

    input_path = Path(args.input).expanduser().resolve()
    output_path = Path(args.output).expanduser().resolve() if args.output else input_path.with_suffix(".gif")

    try:
        ffmpeg = find_ffmpeg(args.ffmpeg)
        print("ffmpeg:", ffmpeg)
        convert(input_path, output_path, options, ffmpeg)
    except (FileNotFoundError, ValueError, RuntimeError, OSError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    print_output_summary(output_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
