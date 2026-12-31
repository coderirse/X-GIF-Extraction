# How X GIF Extractor works

This document records the technical findings and design decisions behind the
extension and the companion scripts. It is intentionally more detailed than the
README so future maintainers can reproduce the work.

## 1. X's "GIF" is an H.264 MP4

X has delivered animated GIFs as silent MP4 files for years. On a post page the
player is a `<video>` element whose source is:

```text
https://video.twimg.com/tweet_video/<mediaId>.mp4
https://pbs.twimg.com/tweet_video_thumb/<mediaId>.jpg   (poster)
```

Regular videos use different paths such as `/amplify_video/` or
`/ext_tw_video/`; those are not GIFs and are ignored by this project.

Reference sample used while building the project (post by
[@SteveForgeLab](https://x.com/SteveForgeLab/status/2138099067272167632),
GIF credited to Kristina娜娜酱):

| Property | Value |
| --- | --- |
| Media URL | `https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4` |
| Size on disk | 271,439 bytes |
| Dimensions | 480 × 640 (3:4), SAR 1:1 |
| Duration / frames / fps | 7.99 s, 120 frames, 15.02 fps |
| Codec / pixel format | H.264 (Main), yuv420p, 268 kb/s |
| Audio | none |
| Muxer metadata | `handler_name: Twitter-vork muxer` |
| SHA-256 | `7D3E57EB0BD77DB044EAB6C441F718B77E8E100B150E8B29AEDA04B7AC98DA73` |

That MP4 is the original file X serves for the GIF. It is not a screen capture
or a re-encode made by this project.

## 2. Extension data flow

1. The `x.com` / `twitter.com` content script listens for `SCAN_GIFS`.
2. On request, `XGifShared.scanDocument(document)` walks every `<video>` in the
   current DOM and checks `currentSrc`, `src`, and any `<source>` children
   against the GIF URL allow-list.
3. For each match it looks up the closest
   `article[data-testid="tweet"]` and extracts:
   - the permalink (`a[...]/status/<id>`, preferring the link containing `<time>`)
   - the author handle from the permalink or the `User-Name` block
   - the tweet text (`[data-testid="tweetText"]`, truncated to 180 chars)
   - the poster URL (`video.poster` or X's standard thumb URL)
   - `videoWidth` / `videoHeight` when available
4. Results are de-duplicated by canonical media URL and returned to the popup.
5. The popup normalizes every item again before rendering. It builds the UI
   with DOM APIs (`textContent`), never by injecting page strings as HTML.
6. Clicking **Save original** or **Save all** sends a `DOWNLOAD_GIF` message to
   the service worker. The service worker validates the URL and filename again
   and calls `chrome.downloads.download`.

X lazy-loads media: only GIFs that are currently rendered in the page DOM are
found. Scroll to load more, then press **Rescan**.

## 3. Allow-list, filenames and download safety

All trust boundaries use the same rules (`src/shared.js`):

- URL must be `https`, host exactly `video.twimg.com`, no credentials and no
  non-default port.
- Path must match `/^\/tweet_video\/([A-Za-z0-9_-]+)\.mp4$/`. Query strings and
  fragments are discarded.
- Poster images must be `https://pbs.twimg.com/tweet_video_thumb/...`; otherwise
  the standard thumb URL is derived from the media id, or the thumbnail is
  omitted.
- Download filenames are reduced to ASCII `[A-Za-z0-9._-]`, path separators are
  removed and the extension is forced to `.mp4`.
- Generated filename: `X-GIF_<author|unknown>_<tweetId|no-tweet-id>_<mediaId>.mp4`.

Single downloads use `saveAs: true` (the browser opens Save As). **Save all**
uses `saveAs: false` so every file goes to the browser's Downloads folder
without a chain of dialogs.

## 4. Real GIF conversion

The companion script `scripts/convert_to_gif.py` invokes ffmpeg with a
two-pass-in-one-command palette pipeline:

```text
[0:v]split[s0][s1];
[s0]palettegen=max_colors=<N>:stats_mode=<full|diff>[p];
[s1][p]paletteuse=dither=<dither>:diff_mode=<rectangle|none>[v]
```

followed by `-map [v] -loop 0 -an`.

Profiles:

| Profile | Palette | Dither | FPS | Notes |
| --- | --- | --- | --- | --- |
| `quality` | 256 | `sierra2_4a` | source | Default. Best visual quality, largest files. |
| `wechat` | 96 | `none` | 15 | Content/bitrate profile for the sample clip; 4,788,741 bytes. |

For the reference 480×640 / 8 s / 15 fps clip, 19 encoding combinations were
measured while building the project (colors 256/128/112/96/64/32, dither
sierra2_4a/bayer/none, stats full/diff, 15 or 12 fps). The default 256-colour
sierra GIF was 8,040,759 bytes. The chosen `wechat` profile was the best
quality/size trade-off that stayed below both 5,000,000 bytes and 5 MiB while
keeping 480×640, 120 frames, 8 s, and infinite looping.

Quality check for the `wechat` output against the original MP4 (15 fps
aligned): SSIM All 0.9478 / Y 0.9350, PSNR average 28.53 dB. The source MP4 is
itself a low-bitrate 480×640 clip, so absolute numbers are modest; the
side-by-side visual difference was small.

### WeChat display size and file size notes (2026-12-31)

These are field observations from the original issue and third-party
documentation, **not an official WeChat/tencent specification** and not
verified against every WeChat version:

- A 480×640, 8.04 MB GIF first appeared on a phone chat at about 258×344 px
  (complete 3:4 frame, not cropped). That is consistent with custom stickers
  ("我的表情") being displayed at roughly 384 px on the long edge by the phone
  client, regardless of a larger source.
- [`thisnick/agent-wechat` sticker docs](https://github.com/thisnick/agent-wechat/blob/06ecc2f2def6cee634e3f5df248ac4eb4d7bfb31/docs/src/content/docs/zh-cn/use/stickers.mdx)
  state that phones show stickers up to about 384 px, that images/GIFs keep
  their size up to 1024 px during sticker preparation, and that each saved
  sticker must be within 1 MiB, 200 frames and 10 seconds.
- [`Arcadi4/wechat-gif`](https://github.com/Arcadi4/wechat-gif) (tested against
  WeChat 3.8.10 on macOS) reports that sending a GIF as an image needs both
  dimensions ≤ 1000 px and file ≤ 5 MiB; auto-play on other clients requires
  ≤ 1 MiB.
- Therefore the recommended way to get a larger in-chat view is to send the
  GIF as a **normal image message** (`+ → Album`, enable "Original" if
  available) instead of adding it to stickers. The `wechat` profile above
  reduces the sample from 8.04 MB to 4.57 MiB to fit the reported image limit.
- The extension itself only saves X's original MP4; these WeChat findings are
  purely about the optional GIF conversion script.

## 5. Companion CLI

- `scripts/fetch_x_gif.py`: accepts a post URL or numeric status id, resolves
  through `https://api.fxtwitter.com/<user>/status/<id>` (falling back to
  `/status/<id>`), extracts media whose canonical URL matches the GIF
  allow-list, downloads with SHA-256 reporting, optionally saves the thumb.
  Standard library only. The browser extension does not use fxtwitter.
- `scripts/convert_to_gif.py`: ffmpeg wrapper with `quality` and `wechat`
  profiles and CLI overrides.
- `scripts/verify_gif.py`: Pillow-based GIF validation. Decodes every frame,
  reports frames/durations/loop/size, samples frame hashes, optionally exports
  a preview PNG.

## 6. Tests and CI

`npm test` runs `tests/extension.test.mjs` with the built-in Node test runner.
Coverage includes URL allow-list rejections, permalink parsing, filename
hardening, download-request re-validation, DOM scanning with test doubles,
manifest/file references and locale key parity. `npm run check` runs
`node --check` on every extension script. The GitHub Actions workflow also
byte-compiles the Python files.

The sample tweet and media URL are used only as inert test fixtures; tests do
not access the network.

A headless Edge (Chromium 159) smoke run was also used during development to
load the unpacked extension, check the localized popup empty state, inject the
content script into a CDP-fulfilled `https://x.com/home` fixture, extract the
sample GIF metadata, render the popup list (`docs/screenshot-popup.png`),
confirm the service worker rejects a non-allow-listed URL, and complete a real
271,439-byte download through `chrome.downloads`. The smoke script depends on
a local Edge installation and is not part of CI.
