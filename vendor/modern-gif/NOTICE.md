# Bundled GIF encoder

This directory vendors the browser bundle of the GIF encoder used by the
extension's local MP4-to-GIF conversion. Both packages are MIT licensed; their
license texts are included next to this file.

| File | Upstream | Version | License | Source |
| --- | --- | --- | --- | --- |
| `modern-gif.js` (upstream `dist/index.js`, bundles `modern-palette`) | [`modern-gif`](https://www.npmjs.com/package/modern-gif) | 2.1.0 | MIT | <https://github.com/qq15725/modern-gif> |
| bundled dependency | [`modern-palette`](https://www.npmjs.com/package/modern-palette) | 2.0.0 | MIT | <https://github.com/qq15725/modern-palette> |

- `LICENSE-modern-gif.txt`: modern-gif MIT license (Copyright (c) 2021-PRESENT wxm).
- `LICENSE-modern-palette.txt`: modern-palette MIT license (Copyright (c) 2021-PRESENT wxm).

The vendored file is the unmodified browser bundle published by upstream. It
runs entirely inside the extension's offscreen document; it does not contact
the network. The CLI scripts (`scripts/convert_to_gif.py`) still use ffmpeg,
which is a separate optional tool and is not bundled here.
