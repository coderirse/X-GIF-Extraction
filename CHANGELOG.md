# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses
[Semantic Versioning](https://semver.org/).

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
