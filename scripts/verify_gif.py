#!/usr/bin/env python3
"""Validate a GIF with Pillow and optionally export one preview frame.

Checks:
  * real GIF container (GIF87a / GIF89a)
  * every frame decodes without error
  * frame count, loop flag, per-frame durations, total duration
  * sampled frames actually differ (when animated)

Examples:
    python scripts/verify_gif.py output.gif
    python scripts/verify_gif.py output.gif --preview preview.png --frame 60
"""

from __future__ import annotations

import argparse
import hashlib
import sys
from pathlib import Path


def verify_gif(path: Path, preview: Path | None = None, preview_frame: int = 60) -> int:
    try:
        from PIL import Image
    except ImportError:
        print("error: Pillow is required. Run: pip install Pillow", file=sys.stderr)
        return 2

    if not path.is_file():
        print(f"error: file not found: {path}", file=sys.stderr)
        return 1
    try:
        with Image.open(path) as im:
            if im.format != "GIF":
                print(f"error: not a GIF (format={im.format})", file=sys.stderr)
                return 1
            width, height = im.size
            version = im.info.get("version")
            loop = im.info.get("loop")
            is_animated = bool(getattr(im, "is_animated", False))
            n_frames = getattr(im, "n_frames", 1)

            durations: list[int] = []
            for index in range(n_frames):
                im.seek(index)
                im.load()
                durations.append(int(im.info.get("duration", 0) or 0))

            sample_indices = sorted({0, n_frames // 4, n_frames // 2, (3 * n_frames) // 4, n_frames - 1})
            sample_hashes: list[tuple[int, str]] = []
            for index in sample_indices:
                im.seek(index)
                rgb = im.convert("RGB")
                sample_hashes.append((index, hashlib.sha256(rgb.tobytes()).hexdigest()[:12]))

            if preview is not None:
                frame = max(0, min(preview_frame, n_frames - 1))
                im.seek(frame)
                preview.parent.mkdir(parents=True, exist_ok=True)
                im.convert("RGB").save(preview)
                print(f"preview: frame {frame} saved to {preview}")
    except Exception as exc:
        print(f"error: failed to read GIF: {exc}", file=sys.stderr)
        return 1

    size = path.stat().st_size
    print(f"file: {path}")
    print(f"format: {im.format} (version={version!r})")
    print(f"size: {width}x{height}")
    print(f"bytes: {size:,} ({size / (1024 * 1024):.2f} MiB)")
    print(f"animated: {is_animated}")
    print(f"frames: {n_frames}")
    print(f"loop: {loop} ({'infinite' if loop == 0 else loop})")
    print(
        f"durations_ms: total={sum(durations)} min={min(durations)} "
        f"max={max(durations)} unique={sorted(set(durations))}"
    )
    print("frame_samples:", ", ".join(f"{idx}:{digest}" for idx, digest in sample_hashes))
    if is_animated and len({digest for _, digest in sample_hashes}) < 2:
        print("warning: sampled frames are identical", file=sys.stderr)
    print("OK")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Validate a GIF with Pillow and optionally export a preview frame.")
    parser.add_argument("gif", help="GIF file to validate")
    parser.add_argument("--preview", default=None, help="Optional PNG path for a preview frame")
    parser.add_argument("--frame", type=int, default=60, help="Frame index for --preview (default: 60)")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    path = Path(args.gif).expanduser().resolve()
    preview = Path(args.preview).expanduser().resolve() if args.preview else None
    return verify_gif(path, preview, args.frame)


if __name__ == "__main__":
    raise SystemExit(main())
