# X GIF Extractor

A privacy-friendly Chromium browser extension (Manifest V3) that saves the **original file** behind a GIF on X (Twitter), plus small companion scripts for turning that original into a real `.gif`.

> X does not store GIFs as `.gif` files. A GIF in a post is delivered as a silent H.264 MP4 from `https://video.twimg.com/tweet_video/<mediaId>.mp4`. The extension downloads exactly those bytes — no screen recording, no re-encoding.

[中文说明](README.zh-CN.md) · [How it works](docs/HOW_IT_WORKS.md) · [Privacy policy](docs/PRIVACY.md) · [Changelog](CHANGELOG.md)

![Extension popup](docs/screenshot-popup.png)

## Features

- **Scan the current X page** for GIFs that X has already loaded.
- **Save original** for one GIF (opens the browser's Save As dialog) or **Save all** (saves to the browser's Downloads folder).
- **Strict allow-list**: only `https://video.twimg.com/tweet_video/<id>.mp4` URLs are accepted, and the download request is validated again in the service worker.
- **Safe filenames**: generated as `X-GIF_<author>_<tweetId>_<mediaId>.mp4` and stripped to a safe ASCII basename.
- **Local and private**: no analytics, no remote code, no page content leaves the browser.
- **Bilingual UI**: English and Simplified Chinese.
- **No build step or runtime dependencies**: plain JavaScript, load the repository folder directly as an unpacked extension.
- **Companion CLI tools**: fetch by post URL, convert to a real GIF, optimize for WeChat's common image-GIF limits, and verify the result.

## Install (unpacked)

Clone the repository first:

```bash
git clone https://github.com/coderirse/X-GIF-Extraction.git
cd X-GIF-Extraction
```

Chrome, Edge, Brave, or another Chromium browser with Manifest V3 support:

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this repository folder (the one containing `manifest.json`).
4. Optional: pin **X GIF Extractor** from the extensions menu.

If an `x.com` tab was already open before installing or updating, either refresh it or just open the popup — it will try to inject the scanner automatically.

## Usage

1. Open `https://x.com` and go to a timeline or a single post containing a GIF.
2. Scroll until the GIF is visible/loaded (X lazy-loads media).
3. Click the **X GIF Extractor** toolbar icon.
4. Click **Save original** on an item. The browser asks where to save. **Save all** downloads every item to the browser's Downloads folder.

If no GIF is found:

- Scroll the GIF into view, reopen the popup, and click **Rescan**.
- Make sure the tab is on `x.com` (or `twitter.com` / `www.twitter.com`).
- Refresh the X tab once after installing or updating the extension.

The saved file is the original MP4 from X's CDN. To get a real animated `.gif`, use the converter below.

## Privacy and permissions

The extension runs entirely on your computer. It does not contact the developer or any analytics service, and it does not upload page content, cookies, or download history.

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Read the active tab's URL to check that it is an X page. |
| `scripting` | Re-inject the scanner into an X tab that was opened before the extension was installed or updated. |
| `downloads` | Download the selected GIF original via the browser. |
| Host access to `x.com`, `twitter.com`, `www.twitter.com` | Detect GIF `<video>` elements on X pages. No other sites are accessed. |

The popup loads poster thumbnails (`pbs.twimg.com`) and the download goes directly from `video.twimg.com`; no proxy server is involved. See [docs/PRIVACY.md](docs/PRIVACY.md) for the full policy.

## Companion command-line tools (optional)

These scripts are not part of the browser extension. They are handy for automation, converting to a real GIF, and reproducing the research behind the project.

Requirements: **Python 3.10+**. Install optional dependencies:

```bash
python -m pip install -r requirements.txt
```

`requirements.txt` contains `Pillow` (verification and preview frames) and `imageio-ffmpeg` (a bundled ffmpeg used by the converter when no system ffmpeg is found).

### 1. Fetch the original without a browser

`fetch_x_gif.py` resolves the post through the third-party public [fxtwitter](https://github.com/FxEmbed/FxEmbed) API and downloads the untouched `video.twimg.com/tweet_video/...` bytes. It uses only the Python standard library.

```bash
python scripts/fetch_x_gif.py https://x.com/SteveForgeLab/status/2138099067272167632 -o downloads
python scripts/fetch_x_gif.py 2138099067272167632 -o downloads --thumbnail
```

Options: `--api-base` (or `FX_API_BASE`), `--thumbnail`, `--force`, `--timeout`. If your network uses a proxy, set `HTTPS_PROXY`, for example `http://127.0.0.1:8080`.

> The fxtwitter API is an independent third-party service. Its availability and terms are outside this project's control. The browser extension does **not** use it.

### 2. Convert the original MP4 to a real GIF

```bash
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o output.gif
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o wechat.gif --profile wechat
```

| Profile | Palette | Dithering | FPS | Intended use |
| --- | --- | --- | --- | --- |
| `quality` (default) | 256 colours | `sierra2_4a` | source fps | Best-looking general-purpose GIF. |
| `wechat` | 96 colours | `none` | 15 | Image-message friendly. For the 480×640, 8 s sample it produces **4,788,741 bytes (4.57 MiB)**, below the commonly reported 5 MiB WeChat image-GIF limit. |

The `wechat` profile is a content/bitrate profile, not an official WeChat specification. See [How it works](docs/HOW_IT_WORKS.md#wechat-display-size-and-file-size-notes-2026-12-31) for the findings and caveats.

You can override `--max-colors`, `--stats-mode`, `--dither`, `--diff-mode`, `--fps`, or pass `--ffmpeg <path>`. The script auto-detects `ffmpeg` from `FFMPEG`, `PATH`, or `imageio-ffmpeg`.

### 3. Verify a GIF

```bash
python scripts/verify_gif.py output.gif
python scripts/verify_gif.py wechat.gif --preview preview.png --frame 60
```

It checks the GIF container, decodes every frame, reports frame count, loop flag, durations, sampled frame hashes, file size and optionally exports one frame as a PNG preview.

## Development

Requirements: **Node.js 20+** (tests use the built-in `node:test` runner; Node 24 was used locally) and Python 3.10+ for the optional scripts/tools.

```bash
npm test                 # Node unit tests for shared logic, manifest and locales
npm run check            # node --check on every extension script
python -m py_compile scripts/*.py tools/*.py
python tools/generate_icons.py        # regenerate icons/ (needs Pillow)
npm run package          # build dist/x-gif-extractor-v0.1.0.zip for store upload
```

### Project layout

```text
manifest.json              # MV3 manifest (repository root loads directly as unpacked extension)
src/
  shared.js                # pure helpers: URL allow-list, metadata extraction, filename, download validation
  content.js               # content-script message listener (SCAN_GIFS)
  background.js            # service worker: validate request -> chrome.downloads.download
  popup.html/popup.css/popup.js
_locales/en, _locales/zh_CN
icons/                     # generated 16/32/48/128 px PNG icons
scripts/                   # optional CLI: fetch_x_gif.py, convert_to_gif.py, verify_gif.py
tools/                     # generate_icons.py, package_extension.py
tests/extension.test.mjs   # node:test suite
docs/HOW_IT_WORKS.md       # technical notes and research
docs/PRIVACY.md            # privacy policy
.github/workflows/ci.yml   # CI: syntax checks + unit tests
```

## Limitations and notes

- X lazy-loads media. Only GIFs that the current page has already rendered are listed; scroll to load more, then click **Rescan**.
- X's DOM can change. If X redesigns its tweet markup, the scanner in `src/shared.js` (`extractItemFromVideo`) may need updating.
- Only X's animated-GIF media under `/tweet_video/` is listed. Regular videos under `/amplify_video/` or `/ext_tw_video/` are deliberately not included in this MVP.
- X's "GIF" original is an MP4, not a `.gif`. Use `scripts/convert_to_gif.py` when a real GIF file is required.
- Chromium MV3 only. Firefox/Safari are not tested or packaged yet.
- WeChat's display size and limits can change between versions; the `wechat` profile is a best-effort optimization, not an official compatibility guarantee.
- Downloading media may be subject to copyright and X's terms. Only save content you have the right to use.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and run `npm test` / `npm run check` before opening a PR.

## License

[MIT](LICENSE) © 2026 X GIF Extractor contributors.

This project is not affiliated with X Corp., Twitter, or WeChat/Tencent.
