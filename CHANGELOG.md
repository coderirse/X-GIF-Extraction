# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

## [0.2.0] - 2026-12-31

### Added

- In-extension MP4-to-GIF conversion: the popup now offers **MP4 original**,
  **GIF (converted locally)** and both at once, remembered locally between
  popup opens.
- Per-item and **Save all** saving for any combination of formats; a single
  item with both formats selected writes both files to Downloads, while a
  single selected format keeps the Save As behaviour.
- GIF conversion in an extension offscreen document: Chrome's native video
  decoder plus the bundled MIT-licensed `modern-gif` 2.1.0 / `modern-palette`
  2.0.0 encoder (~32 KB), 15 fps, 255 colours, infinite loop, no dithering,
  no remote code and no new site permissions. Optional progress display in
  the popup while converting.
- Service-worker validation for GIF jobs and for the extension-origin blob
  URLs produced by the offscreen document; stale blob cleanup and an idle
  offscreen-document shutdown.
- Unit tests for GIF filenames, GIF job and local-blob validation, GIF
  signatures, frame-delay rounding, format preferences, manifest permissions
  and offscreen/vendor assets (22 tests total).

### Changed

- Added the `offscreen` permission and raised `minimum_chrome_version` to
  116 (the offscreen API and `hasDocument()`); host permissions are unchanged.
- Updated the popup copy, English/Chinese locales, privacy policy, READMEs,
  technical notes and packaging script (the store zip now includes `vendor/`).
- The built-in converter's reference output for the 480x640 sample is
  4,767,873 bytes (120 frames, 8,000 ms, infinite loop); the ffmpeg CLI
  `quality` profile remains unchanged at 8,040,759 bytes.

## [0.1.0] - 2026-12-31

### Added

- Manifest V3 browser extension for Chromium browsers (Chrome, Edge, etc.):
  scans loaded GIF media on x.com / twitter.com and saves the original file
  from `video.twimg.com/tweet_video/`.
- Popup UI in English and Simplified Chinese, with single-file Save As and
  bulk download to the browser's Downloads folder.
- Strict URL allow-list, safe filename generation and re-validation in the
  service worker before `chrome.downloads.download` is called.
- Companion Python scripts:
  - `scripts/fetch_x_gif.py` — resolve a post via fxtwitter and download the
    untouched MP4 without a browser.
  - `scripts/convert_to_gif.py` — encode a real GIF with `quality` and
    `wechat` profiles.
  - `scripts/verify_gif.py` — validate frames, timing, loop flag and export a
    preview frame.
- Node unit tests, GitHub Actions CI, icon generator and store packaging tool.
- Documentation of how X stores GIFs, the WeChat size findings, privacy notes
  and MIT license.
