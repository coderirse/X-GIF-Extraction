# X GIF Extractor

A privacy-friendly Chromium browser extension (Manifest V3) that saves the **original file** behind a GIF on X (Twitter) and, when you want it, converts that file to a real animated **GIF** locally inside the browser. Companion scripts are included for more advanced GIF conversion and for fetching without a browser.

> X does not store GIFs as `.gif` files. A GIF in a post is delivered as a silent H.264 MP4 from `https://video.twimg.com/tweet_video/<mediaId>.mp4`. The extension can download exactly those bytes, or decode them locally and re-encode a real GIF. No screen recording, no upload.

[中文说明](README.zh-CN.md) · [How it works](docs/HOW_IT_WORKS.md) · [Privacy policy](docs/PRIVACY.md) · [Changelog](CHANGELOG.md)

![Extension popup](docs/screenshot-popup.png)

## Features

- **Scan the current X page** for GIFs that X has already loaded.
- **Choose what to save**: tick **MP4 original**, **GIF (converted locally)**, or both. Single-format saves open the browser's Save As dialog; when both formats are selected for one item, both files are written to the browser's Downloads folder so you do not get a chain of dialogs. Your selection is remembered locally.
- **Save one or save all**: per-item buttons save the selected format(s) for that GIF; **Save all** saves every selected format for every item.
- **In-extension GIF conversion**: Chrome decodes the original MP4 and the bundled, MIT-licensed [modern-gif](https://github.com/qq15725/modern-gif) encoder writes a real animated GIF at 15 fps, up to 255 colours, infinite loop. It runs in an offscreen document on your computer; no GPL ffmpeg binary, no WebAssembly download, and no remote code.
- **Strict allow-list**: only `https://video.twimg.com/tweet_video/<id>.mp4` URLs are accepted, and every download request is validated again in the service worker. The locally produced GIF must be a blob URL created by the extension's own offscreen document.
- **Safe filenames**: generated as `X-GIF_<author>_<tweetId>_<mediaId>.(mp4|gif)` and stripped to a safe ASCII basename.
- **Local and private**: no analytics, no remote code, no page content leaves the browser. GIF conversion is local too.
- **Bilingual UI**: English and Simplified Chinese.
- **No build step for the extension**: plain JavaScript plus a ~32 KB bundled encoder; load the repository folder directly as an unpacked extension.
- **Companion CLI tools**: fetch by post URL, convert with ffmpeg's `quality` / `wechat` profiles, and verify the result.

## Install (unpacked)

Requirements: **Chrome or Edge 116+** (or another Chromium browser with Manifest V3 and the offscreen API).

Clone the repository first:

```bash
git clone https://github.com/coderirse/X-GIF-Extraction.git
cd X-GIF-Extraction
```

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Choose **Load unpacked** and select this repository folder (the one containing `manifest.json`).
4. Optional: pin **X GIF Extractor** from the extensions menu.

If an `x.com` tab was already open before installing or updating, either refresh it or just open the popup — it will try to inject the scanner automatically. After updating the extension's files, click the reload button on its card in `chrome://extensions` and refresh the X tab.

## Usage

1. Open `https://x.com` and go to a timeline or a single post containing a GIF.
2. Scroll until the GIF is visible/loaded (X lazy-loads media).
3. Click the **X GIF Extractor** toolbar icon.
4. In **Save as**, tick **MP4 original**, **GIF (converted locally)**, or both.
5. Click the item's button (it shows **Save original**, **Save GIF**, or **Save MP4 + GIF**), or **Save all**.

While a GIF is being converted the button shows progress. Keep the popup open until the current save finishes (important for **Save all**, which processes items one after another).

- **One format selected**: a single-item save opens Save As for that file; **Save all** starts one download per item.
- **Both formats selected for one item**: both files go to the browser's Downloads folder, so there is no Save As dialog chain.
- If Chrome is set to **Ask where to save each file before downloading**, Chrome prompts for each download even when the extension requests the Downloads folder. That is a browser setting, not an extension setting.
- The Formats you tick are stored in the extension's local storage (`localStorage`) for the next time the popup opens.

If no GIF is found:

- Scroll the GIF into view, reopen the popup, and click **Rescan**.
- Make sure the tab is on `x.com` (or `twitter.com` / `www.twitter.com`).
- Refresh the X tab once after installing or updating the extension.

## How the built-in GIF conversion works

When **GIF** is selected, the extension:

1. validates the original X CDN URL again in the service worker;
2. asks the extension's offscreen document to fetch the original MP4 directly from `video.twimg.com`;
3. seeks a `<video>` element through the clip at 15 fps, draws each frame to a canvas, and feeds it to the bundled `modern-gif` encoder (255 colours, no dithering, infinite loop);
4. validates the GIF89a/GIF87a signature and hands a locally created blob URL to the service worker, which downloads it with a safe `.gif` filename.

The reference 480×640, 8 s sample (`Hap14KKbwAAqwo_`) produces a valid GIF89a with 120 frames, an 8.0 s duration and infinite loop. With Chrome 159 it measured **4,767,873 bytes** (MP4 original: 271,439 bytes). The ffmpeg CLI `quality` profile on the same sample produces a different **8,040,759-byte** GIF with sierra dithering; the outputs are not byte-identical. Use the CLI when you want source-fps output, more encoder control, or the `wechat` profile.

Limits of the built-in converter: fixed 15 fps, at most 255 colours / 256 palette entries, no dithering, at most 1,800 frames (120 s at 15 fps), and input clips up to 200 MiB. It relies on the browser's built-in H.264 decoder (regular Chrome/Edge builds include it). Very large GIFs take longer and use more memory. The converter runs only locally; see [How it works](docs/HOW_IT_WORKS.md) for the full flow.

## Privacy and permissions

The extension runs entirely on your computer. It does not contact the developer or any analytics service, and it does not upload page content, cookies, or download history. When you ask for a GIF, the original MP4 is fetched directly from X's CDN and converted locally; neither the MP4 nor the GIF is sent anywhere else.

| Permission | Why it is needed |
| --- | --- |
| `activeTab` | Read the active tab's URL to check that it is an X page. |
| `scripting` | Re-inject the scanner into an X tab that was opened before the extension was installed or updated. |
| `downloads` | Download the selected MP4 or the locally generated GIF via the browser. |
| `offscreen` | Run the bundled GIF encoder outside the popup and hold the generated blob URL until the download starts. |
| Host access to `x.com`, `twitter.com`, `www.twitter.com` | Detect GIF `<video>` elements on X pages. No other sites are accessed. |

The popup loads poster thumbnails (`pbs.twimg.com`) and the download goes directly from `video.twimg.com`; no proxy server is involved. GIF conversion fetches the selected MP4 directly from `video.twimg.com` (its CDN allows cross-origin requests); no extra host permission is required for that fetch. See [docs/PRIVACY.md](docs/PRIVACY.md) for the full policy.

## Companion command-line tools (optional)

These scripts are not part of the browser extension and are not required for building or using it. They are handy for automation, ffmpeg-based GIF conversion with more profiles, and reproducing the research behind the project.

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

### 2. Convert the original MP4 to a real GIF with ffmpeg

```bash
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o output.gif
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o wechat.gif --profile wechat
```

| Profile | Palette | Dithering | FPS | Intended use |
| --- | --- | --- | --- | --- |
| `quality` (default) | 256 colours | `sierra2_4a` | source fps | Best-looking general-purpose GIF. |
| `wechat` | 96 colours | `none` | 15 | Image-message friendly. For the 480×640, 8 s sample it produces **4,788,741 bytes (4.57 MiB)**, below the commonly reported 5 MiB WeChat image-GIF limit. |

The `wechat` profile is a content/bitrate profile, not an official WeChat specification. See [How it works](docs/HOW_IT_WORKS.md#wechat-display-size-and-file-size-notes-2026-12-31) for the findings and caveats. The extension's built-in converter is separate from these ffmpeg profiles.

You can override `--max-colors`, `--stats-mode`, `--dither`, `--diff-mode`, `--fps`, or pass `--ffmpeg <path>`. The script auto-detects `ffmpeg` from `FFMPEG`, `PATH`, or `imageio-ffmpeg`.

### 3. Verify a GIF

```bash
python scripts/verify_gif.py output.gif
python scripts/verify_gif.py wechat.gif --preview preview.png --frame 60
```

It checks the GIF container, decodes every frame, reports frame count, loop flag, durations, sampled frame hashes, file size and optionally exports one frame as a PNG preview.

## Development

Requirements: **Node.js 20+** (tests use the built-in `node:test` runner; Node 24 was used locally) and Python 3.10+ for the optional scripts/tools. The extension itself needs no `npm install` step.

```bash
npm test                 # 22 Node unit tests (shared logic, manifest, locales, offscreen assets)
npm run check            # node --check on every extension script and the bundled encoder
python -m py_compile scripts/*.py tools/*.py
python tools/generate_icons.py        # regenerate icons/ (needs Pillow)
npm run package          # build dist/x-gif-extractor-v0.2.0.zip for store upload (includes vendor/)
```

To try the extension locally:

1. Open `chrome://extensions` and enable Developer mode.
2. Load the repository root with **Load unpacked**.
3. Refresh an x.com tab after changing content scripts, popup files, or the service worker.
4. For GIF conversion changes, test on a real GIF post (or the reference post above), select **GIF (converted locally)** in the popup and confirm the downloaded `.gif` opens with `scripts/verify_gif.py`.

### Project layout

```text
manifest.json              # MV3 manifest (repository root loads directly as unpacked extension)
src/
  shared.js                # pure helpers: URL allow-list, metadata extraction, filenames, download validation, format helpers
  content.js               # content-script message listener (SCAN_GIFS)
  background.js            # service worker: validate -> download, offscreen GIF jobs, local blob validation
  popup.html/popup.css/popup.js  # popup UI, format checkboxes, save/save-all orchestration
  gif-converter.js         # local <video> + canvas + modern-gif MP4 -> GIF conversion
  offscreen.html/offscreen.js    # MV3 offscreen document: fetch original, convert, hold GIF blob URL
_locales/en, _locales/zh_CN
icons/                     # generated 16/32/48/128 px PNG icons
vendor/modern-gif/         # bundled modern-gif 2.1.0 + modern-palette (MIT), license texts and NOTICE
scripts/                   # optional CLI: fetch_x_gif.py, convert_to_gif.py, verify_gif.py
tools/                     # generate_icons.py, package_extension.py
tests/extension.test.mjs   # node:test suite (22 tests)
docs/HOW_IT_WORKS.md       # technical notes and research
docs/PRIVACY.md            # privacy policy
.github/workflows/ci.yml   # CI: syntax checks + unit tests
```

## Limitations and notes

- X lazy-loads media. Only GIFs that the current page has already rendered are listed; scroll to load more, then click **Rescan**.
- X's DOM can change. If X redesigns its tweet markup, the scanner in `src/shared.js` (`extractItemFromVideo`) may need updating.
- Only X's animated-GIF media under `/tweet_video/` is listed. Regular videos under `/amplify_video/` or `/ext_tw_video/` are deliberately not included.
- X's "GIF" original is an MP4, not a `.gif`. Tick **GIF (converted locally)** in the popup or use `scripts/convert_to_gif.py` when a real GIF file is required.
- The built-in GIF converter is fixed at 15 fps, up to 255 colours, no dithering, max 1,800 frames and 200 MiB input. Its output differs from the ffmpeg CLI profiles. For source fps, dithering controls, or the `wechat` preset, use the CLI.
- Chromium MV3 only (Chrome/Edge 116+ for the offscreen API). Firefox/Safari are not tested or packaged yet.
- WeChat's display size and limits can change between versions; the `wechat` profile is a best-effort optimization, not an official compatibility guarantee.
- Downloading media may be subject to copyright and X's terms. Only save content you have the right to use.

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first and run `npm test` / `npm run check` before opening a PR.

## License

[MIT](LICENSE) © 2026 X GIF Extractor contributors.

Bundled GIF encoder: [modern-gif](https://github.com/qq15725/modern-gif) 2.1.0 with modern-palette 2.0.0, both MIT licensed; see [vendor/modern-gif/NOTICE.md](vendor/modern-gif/NOTICE.md). The optional CLI's ffmpeg is not bundled by this project.

This project is not affiliated with X Corp., Twitter, or WeChat/Tencent.
