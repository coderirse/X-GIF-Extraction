#!/usr/bin/env python3
"""Build a Chrome Web Store / Edge Add-ons upload zip of the runtime files.

Usage:
    python tools/package_extension.py
    python tools/package_extension.py --out dist/custom.zip
"""

from __future__ import annotations

import argparse
import json
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
RUNTIME_ENTRIES = [
    "manifest.json",
    "src",
    "vendor",
    "_locales",
    "icons",
    "LICENSE",
    "README.md",
    "README.zh-CN.md",
    "docs/PRIVACY.md",
]


def iter_runtime_files():
    for entry in RUNTIME_ENTRIES:
        path = ROOT / entry
        if not path.exists():
            print(f"warning: runtime entry missing, skipped: {entry}")
            continue
        if path.is_dir():
            for child in sorted(path.rglob("*")):
                if not child.is_file():
                    continue
                if "__pycache__" in child.parts or child.name.startswith("."):
                    continue
                yield child
        elif path.is_file():
            yield path


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Zip the extension runtime files for store upload.")
    parser.add_argument("--out", default=None, help="Output zip path (default: dist/x-gif-extractor-v<version>.zip)")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    out = Path(args.out).expanduser().resolve() if args.out else ROOT / "dist" / f"x-gif-extractor-v{version}.zip"
    out.parent.mkdir(parents=True, exist_ok=True)

    files = list(iter_runtime_files())
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file in files:
            arcname = file.relative_to(ROOT).as_posix()
            zf.write(file, arcname)
            print(f"  + {arcname} ({file.stat().st_size:,} bytes)")
    print(f"built: {out} ({out.stat().st_size:,} bytes, {len(files)} files)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
