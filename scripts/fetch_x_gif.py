#!/usr/bin/env python3
"""Download the original MP4 behind a GIF from an X / Twitter post.

The script resolves the post through the public fxtwitter API, keeps only
X's animated-GIF CDN URLs (video.twimg.com/tweet_video/...), and downloads
the untouched media bytes.  It uses only the Python standard library.

Examples:
    python scripts/fetch_x_gif.py https://x.com/user/status/123 -o downloads
    python scripts/fetch_x_gif.py 123 -o downloads --thumbnail
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from urllib import error, request
from urllib.parse import urlsplit


VERSION = "0.1.0"
USER_AGENT = f"X-GIF-Extraction/{VERSION}"
DEFAULT_API_BASE = os.environ.get("FX_API_BASE", "https://api.fxtwitter.com")

TWEET_RE = re.compile(
    r"https?://(?:www\.|mobile\.)?(?:x|twitter)\.com/"
    r"(?:([A-Za-z0-9_]{1,15})|i)/status/(\d+)",
    re.IGNORECASE,
)
STATUS_ID_RE = re.compile(r"^\d{1,25}$")
GIF_PATH_RE = re.compile(r"^/tweet_video/([A-Za-z0-9_-]{1,80})\.mp4$")
POSTER_PATH_RE = re.compile(
    r"^/tweet_video_thumb/([A-Za-z0-9_-]{1,80})\.(?:jpg|jpeg|png|webp)$",
    re.IGNORECASE,
)
HANDLE_RE = re.compile(r"^[A-Za-z0-9_]{1,15}$")


class FetchError(RuntimeError):
    """A user-facing fetch error."""


def eprint(*args, **kwargs) -> None:
    print(*args, file=sys.stderr, **kwargs)


def parse_tweet_ref(value: str) -> tuple[str | None, str]:
    """Return (author handle or None, status id) from a URL or numeric id."""
    text = (value or "").strip()
    match = TWEET_RE.search(text)
    if match:
        handle = match.group(1)
        if handle and handle.lower() == "i":
            handle = None
        return handle, match.group(2)
    if STATUS_ID_RE.match(text):
        return None, text
    raise ValueError(
        "Expected an X/Twitter status URL (https://x.com/<user>/status/<id>) "
        "or a numeric status id."
    )


def canonical_gif_url(raw: object) -> tuple[str, str] | None:
    """Return (canonical url, media id) for an allowed X GIF URL."""
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        parts = urlsplit(raw.strip())
        port = parts.port
    except ValueError:
        return None
    if parts.scheme != "https":
        return None
    if parts.hostname != "video.twimg.com":
        return None
    if port not in (None, 443):
        return None
    if parts.username or parts.password:
        return None
    match = GIF_PATH_RE.match(parts.path)
    if not match:
        return None
    return f"https://video.twimg.com/tweet_video/{match.group(1)}.mp4", match.group(1)


def canonical_poster_url(raw: object, media_id: str) -> str | None:
    if isinstance(raw, str):
        try:
            parts = urlsplit(raw.strip())
            port = parts.port
        except ValueError:
            parts = None
            port = None
        if (
            parts is not None
            and parts.scheme == "https"
            and parts.hostname == "pbs.twimg.com"
            and port in (None, 443)
            and not parts.username
            and not parts.password
            and POSTER_PATH_RE.match(parts.path)
        ):
            return f"https://pbs.twimg.com{parts.path}"
    if re.fullmatch(r"[A-Za-z0-9_-]{1,80}", media_id):
        return f"https://pbs.twimg.com/tweet_video_thumb/{media_id}.jpg"
    return None


def extract_gifs(payload: dict) -> tuple[list[dict], dict]:
    """Extract GIF media entries from an fxtwitter response."""
    tweet = payload.get("tweet") if isinstance(payload, dict) else None
    if not isinstance(tweet, dict):
        return [], {}
    media = tweet.get("media") if isinstance(tweet.get("media"), dict) else {}
    candidates: list = []
    for key in ("all", "videos"):
        value = media.get(key)
        if isinstance(value, list):
            candidates.extend(value)

    results: list[dict] = []
    seen: set[str] = set()
    for item in candidates:
        if not isinstance(item, dict):
            continue
        urls: list[str] = []
        if isinstance(item.get("url"), str):
            urls.append(item["url"])
        for key in ("variants", "formats"):
            for variant in item.get(key) or []:
                if isinstance(variant, dict) and isinstance(variant.get("url"), str):
                    urls.append(variant["url"])
        for raw_url in urls:
            canonical = canonical_gif_url(raw_url)
            if not canonical:
                continue
            url, media_id = canonical
            if url in seen:
                break
            seen.add(url)
            width = item.get("width")
            height = item.get("height")
            results.append(
                {
                    "url": url,
                    "mediaId": media_id,
                    "posterUrl": canonical_poster_url(item.get("thumbnail_url"), media_id),
                    "width": width if isinstance(width, int) else None,
                    "height": height if isinstance(height, int) else None,
                }
            )
            break
    return results, tweet


def build_filename(author: str | None, tweet_id: str, media_id: str) -> str:
    safe_author = author if isinstance(author, str) and HANDLE_RE.match(author) else "unknown"
    return f"X-GIF_{safe_author}_{tweet_id}_{media_id}.mp4"


def http_get_json(url: str, timeout: float) -> dict:
    req = request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
    )
    try:
        with request.urlopen(req, timeout=timeout) as response:
            raw = response.read()
    except error.HTTPError as exc:
        raise FetchError(f"HTTP {exc.code} from {url}") from exc
    except error.URLError as exc:
        raise FetchError(f"Network error for {url}: {exc.reason}") from exc
    try:
        payload = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise FetchError(f"Invalid JSON from {url}: {exc}") from exc
    if not isinstance(payload, dict):
        raise FetchError(f"Unexpected JSON shape from {url}")
    return payload


def resolve_tweet(
    handle: str | None, tweet_id: str, api_base: str, timeout: float
) -> tuple[dict, str]:
    base = api_base.rstrip("/")
    paths = []
    if handle:
        paths.append(f"/{handle}/status/{tweet_id}")
    paths.append(f"/status/{tweet_id}")

    last_error: Exception | None = None
    for path in paths:
        url = f"{base}{path}"
        try:
            payload = http_get_json(url, timeout)
        except FetchError as exc:
            last_error = exc
            continue
        if payload.get("code") == 200 and isinstance(payload.get("tweet"), dict):
            return payload, url
        last_error = FetchError(f"API returned code {payload.get('code')!r}: {payload.get('message')!r}")
    raise FetchError(str(last_error) if last_error else "Failed to resolve tweet")


def download_file(url: str, destination: Path, timeout: float, force: bool) -> bool:
    """Download url to destination. Return True if a new file was written."""
    if destination.exists() and not force:
        print(f"exists, skipping: {destination} (use --force to overwrite)")
        return False
    destination.parent.mkdir(parents=True, exist_ok=True)
    part = destination.with_name(destination.name + ".part")
    req = request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Referer": "https://x.com/",
            "Accept": "*/*",
        },
    )
    digest = hashlib.sha256()
    total = 0
    try:
        with request.urlopen(req, timeout=timeout) as response, part.open("wb") as handle:
            while True:
                chunk = response.read(1024 * 128)
                if not chunk:
                    break
                handle.write(chunk)
                digest.update(chunk)
                total += len(chunk)
        os.replace(part, destination)
    except Exception:
        try:
            part.unlink(missing_ok=True)
        except OSError:
            pass
        raise
    print(f"  saved: {destination.name} ({total:,} bytes)")
    print(f"  sha256: {digest.hexdigest()}")
    return True


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=(
            "Download the original MP4 behind a GIF from an X/Twitter post. "
            "Resolution uses the third-party fxtwitter API."
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=(
            "Examples:\n"
            "  python scripts/fetch_x_gif.py https://x.com/user/status/123 -o downloads\n"
            "  python scripts/fetch_x_gif.py 123 -o downloads --thumbnail\n"
            "\nIf your network needs a proxy, set HTTPS_PROXY (e.g. http://127.0.0.1:8080)."
        ),
    )
    parser.add_argument("target", help="X/Twitter status URL or numeric status id")
    parser.add_argument("-o", "--out", default=".", help="Output directory (default: current directory)")
    parser.add_argument(
        "--api-base",
        default=DEFAULT_API_BASE,
        help=f"fxtwitter-compatible API base (default: {DEFAULT_API_BASE}, env FX_API_BASE)",
    )
    parser.add_argument("--thumbnail", action="store_true", help="Also download the official poster image")
    parser.add_argument("--force", action="store_true", help="Overwrite existing files")
    parser.add_argument("--timeout", type=float, default=45.0, help="Network timeout in seconds (default: 45)")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        handle, tweet_id = parse_tweet_ref(args.target)
    except ValueError as exc:
        eprint(f"error: {exc}")
        return 2

    try:
        payload, api_url = resolve_tweet(handle, tweet_id, args.api_base, args.timeout)
        print(f"resolved via: {api_url}")
        gifs, tweet = extract_gifs(payload)
    except FetchError as exc:
        eprint(f"error: {exc}")
        return 1

    author = handle
    author_info = tweet.get("author") if isinstance(tweet, dict) else None
    if isinstance(author_info, dict) and isinstance(author_info.get("screen_name"), str):
        author = author_info["screen_name"]

    if not gifs:
        eprint("error: no GIF media (video.twimg.com/tweet_video/...) found in this post.")
        return 1

    out_dir = Path(args.out).expanduser().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    written = 0
    for gif in gifs:
        width = gif.get("width") or "?"
        height = gif.get("height") or "?"
        print(f"GIF {gif['mediaId']}  {width}x{height}")
        filename = build_filename(author, tweet_id, gif["mediaId"])
        try:
            if download_file(gif["url"], out_dir / filename, args.timeout, args.force):
                written += 1
            if args.thumbnail and gif.get("posterUrl"):
                poster_dest = out_dir / filename.replace(".mp4", "_thumb.jpg")
                try:
                    download_file(gif["posterUrl"], poster_dest, args.timeout, args.force)
                except Exception as exc:  # poster is optional
                    eprint(f"warning: could not download thumbnail: {exc}")
        except Exception as exc:
            eprint(f"error: download failed for {gif['url']}: {exc}")
            return 1

    print(f"done: {written} new GIF file(s) in {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
