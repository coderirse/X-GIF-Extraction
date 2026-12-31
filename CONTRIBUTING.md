# Contributing

Thanks for considering a contribution!

## Before you start

- Open an issue to discuss larger features or X DOM changes before writing a
  large patch.
- Keep the extension dependency-free and build-free: plain JavaScript that
  loads directly from the repository root as an unpacked Manifest V3 extension.
- Do not add analytics, remote code, or permissions beyond what is needed.
- GIF conversion must stay local and offline: fetch only the allow-listed
  `video.twimg.com/tweet_video/` original and use the bundled encoder or
  another clearly licensed, locally shipped implementation. Do not add a
  remote CDN, a hosted conversion service, or GPL/non-free ffmpeg.wasm builds
  without a licensing review. Keep the license texts and NOTICE in
  `vendor/modern-gif/` when updating the bundled encoder.
- Never broaden the download allow-list beyond `video.twimg.com/tweet_video/`
  without a security review.

## Development setup

Requirements: Node.js 20+ (the built-in `node:test` runner is used), and Python
3.10+ for optional CLI tools.

```bash
npm test
npm run check
python -m py_compile scripts/*.py tools/*.py
```

To try the extension locally:

1. Open `chrome://extensions` and enable Developer mode.
2. Load the repository root with **Load unpacked**.
3. Refresh an x.com tab after changing content scripts or the service worker.

## Pull requests

- Keep commits focused and explain the user-visible change.
- Add or update tests in `tests/extension.test.mjs` for logic changes.
- Update `README.md`, `README.zh-CN.md`, `docs/HOW_IT_WORKS.md`, and
  `CHANGELOG.md` when behavior or setup changes.
- Bump the version in `manifest.json` and `package.json` together (keep them in
  sync; a unit test checks this).
- Describe how you tested: unit tests, unpacked browser test (browser + version),
  offscreen GIF conversion on a real GIF post, or CLI smoke test.

## License

By contributing, you agree that your contributions are licensed under the MIT
License in this repository.
