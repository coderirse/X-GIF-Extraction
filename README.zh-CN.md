# X GIF Extractor（X GIF 提取器）

一个注重隐私的 Chromium 浏览器扩展（Manifest V3）：保存 X（Twitter）帖子中 GIF 的**原始文件**，并在需要时于浏览器本地把它转成真正的动态 **GIF**。项目另附带独立脚本，可用于更丰富的 ffmpeg 转换预设，或在不打开浏览器的情况下抓取原文件。

> X 不以 `.gif` 文件存储动图。帖子里的 GIF 实际是 `https://video.twimg.com/tweet_video/<mediaId>.mp4` 上的无声 H.264 MP4。扩展可以保存这份 CDN 原始字节，也可以在本地解码后重新编码成真正的 GIF；不录屏，也不上传。

[English README](README.md) · [工作原理](docs/HOW_IT_WORKS.md) · [隐私政策](docs/PRIVACY.md) · [更新记录](CHANGELOG.md)

![扩展弹窗界面](docs/screenshot-popup.png)

## 功能

- 扫描当前 X 页面已加载的 GIF。
- **自选保存格式**：可勾选 **MP4 原文件**、**GIF（本地转换）**，或两者都选；弹窗会记住你的选择。只勾选一种格式时，单项保存仍弹出浏览器“另存为”对话框；如果同一项同时勾选了两种格式，两个文件会直接写入浏览器的下载目录，避免连续弹出两次保存对话框。
- **保存单个 / 全部保存**：每个条目的按钮按所选格式保存该 GIF；**全部保存**会按所选格式保存所有条目。
- **扩展内置 GIF 转换**：Chrome 解码原始 MP4，再由随扩展分发的 MIT 许可 [modern-gif](https://github.com/qq15725/modern-gif) 编码器生成真正的动态 GIF（15 fps、最多 255 色、无限循环）。转换在扩展的 offscreen 文档中本地完成；**不使用 GPL 版 ffmpeg，不下载 WebAssembly 或任何远程代码**。
- **严格白名单**：只接受 `https://video.twimg.com/tweet_video/<id>.mp4`，并且后台 Service Worker 会再次校验所有下载请求。本地生成的 GIF 必须是由扩展自己的 offscreen 文档创建的 blob URL。
- **安全文件名**：格式为 `X-GIF_<作者>_<推文ID>_<媒体ID>.(mp4|gif)`，只保留安全的 ASCII 文件名字符。
- **本地运行、注重隐私**：无统计、无远程代码、不上传页面内容；GIF 转换也完全在本机进行。
- **中英双语界面**：支持 `zh_CN` 与 `en`。
- **扩展免构建**：纯 JavaScript 加约 32 KB 的内置编码器，加载仓库根目录即可作为未打包扩展使用。
- **配套命令行工具**：按帖子地址抓取、用 ffmpeg 的 `quality` / `wechat` 预设转换、校验 GIF。

## 安装（未打包）

要求：**Chrome 或 Edge 116+**（或其他支持 Manifest V3 与 offscreen API 的 Chromium 浏览器）。

先克隆仓库：

```bash
git clone https://github.com/coderirse/X-GIF-Extraction.git
cd X-GIF-Extraction
```

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 打开 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择包含 `manifest.json` 的仓库根目录。
4. 可选：在扩展菜单中把 **X GIF 提取器** 固定到工具栏。

如果安装或更新扩展前就已经打开了 `x.com` 标签页，刷新一次即可；不刷新直接打开弹窗时扩展也会尝试自动注入扫描脚本。更新扩展源码后，请在 `chrome://extensions` 中点击扩展卡片上的刷新按钮，再刷新 X 标签页。

## 使用方法

1. 打开 `https://x.com`，进入时间线或单个帖子，找到含 GIF 的帖子。
2. 滚动到 GIF 可见并已加载（X 会懒加载媒体）。
3. 点击工具栏的 **X GIF 提取器** 图标。
4. 在 **保存格式** 中勾选 **MP4 原文件**、**GIF（本地转换）**，也可以两个都勾。
5. 点击条目的按钮（会显示 **保存原文件**、**保存 GIF** 或 **保存 MP4 + GIF**），或点击 **全部保存**。

转换 GIF 时按钮会显示进度。请保持弹窗打开直到当前保存结束（**全部保存** 会按条目顺序处理，保持弹窗打开尤其重要）。

- **只选一种格式**：单项保存弹出该文件的“另存为”对话框；**全部保存** 为每个条目各发起一个下载。
- **同一项同时选两种格式**：两个文件直接保存到浏览器下载目录，不连续弹出保存对话框。
- 如果 Chrome 开启了 **下载前询问每个文件的保存位置**，那么即使扩展请求保存到下载目录，Chrome 仍会逐个弹出保存对话框。这是浏览器设置，不是扩展设置。
- 勾选的格式会保存在扩展自己的本地存储（`localStorage`）中，下次打开弹窗仍会沿用。

如果提示“当前页面没有发现 GIF”：

- 把 GIF 滚到可见区域，重新打开弹窗后点 **重新扫描**。
- 确认当前标签页是 `x.com`（或 `twitter.com` / `www.twitter.com`）。
- 安装或更新后刷新一次 X 页面。

## 内置 GIF 转换是怎么工作的

勾选 **GIF** 后，扩展会：

1. 在 Service Worker 中再次校验 X CDN 原始地址；
2. 让扩展的 offscreen 文档直接从 `video.twimg.com` 获取原始 MP4；
3. 用 `<video>` 元素以 15 fps 逐帧定位并绘制到 canvas，再交给内置的 `modern-gif` 编码器（255 色、不抖动、无限循环）编码；
4. 校验 GIF89a/GIF87a 文件头，把本地生成的 blob URL 交给 Service Worker，以安全的 `.gif` 文件名下载。

参考样片 480×640、8 秒（`Hap14KKbwAAqwo_`）会得到有效的 GIF89a：120 帧、总时长 8.0 秒、无限循环。在 Chrome 159 中实测为 **4,767,873 字节**（原 MP4 为 271,439 字节）。同一份样片用 ffmpeg CLI 的 `quality` 预设（sierra 抖动）则得到 **8,040,759 字节**，两者并不完全一致。需要保持源帧率、更多编码参数或 `wechat` 预设时，请使用命令行工具。

内置转换的限制：固定 15 fps、最多 255 色（256 项调色板）、不做抖动、最多 1,800 帧（15 fps 下 120 秒）、输入不超过 200 MiB。它依赖浏览器自带的 H.264 解码器（正式版 Chrome/Edge 均支持）。较大的 GIF 会更慢、占用更多内存。转换只在本机进行；完整流程见 [工作原理](docs/HOW_IT_WORKS.md)。

## 隐私与权限

扩展完全在本机运行，不联系开发者或任何统计服务，也不会上传页面内容、Cookie 或下载历史。你请求 GIF 时，原始 MP4 直接从 X 的 CDN 获取并在本地转换；MP4 和 GIF 都不会发送到其他任何地方。

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 读取当前标签页地址，确认处于 X 页面。 |
| `scripting` | 对安装/更新前就打开的 X 标签页重新注入扫描脚本。 |
| `downloads` | 通过浏览器下载所选的 MP4 或本地生成的 GIF。 |
| `offscreen` | 在弹窗之外运行内置 GIF 编码器，并保存生成的 blob URL 直到下载开始。 |
| 访问 `x.com`、`twitter.com`、`www.twitter.com` | 在 X 页面中识别 GIF 的 `<video>` 元素；不访问其他网站。 |

弹窗会直接从 `pbs.twimg.com` 加载封面缩略图，下载直接来自 `video.twimg.com`，没有中间代理服务器。GIF 转换会直接从 `video.twimg.com` 获取所选 MP4（该 CDN 允许跨源请求），因此不需要额外申请站点权限。完整说明见 [docs/PRIVACY.md](docs/PRIVACY.md)。

## 配套命令行工具（可选）

这些脚本不属于浏览器扩展，扩展的运行和构建也不需要它们。它们适合自动化、用 ffmpeg 做更多样的 GIF 转换，以及复现项目背后的调研。

要求：**Python 3.10+**。安装可选依赖：

```bash
python -m pip install -r requirements.txt
```

`requirements.txt` 包含 `Pillow`（校验与预览帧）和 `imageio-ffmpeg`（没有系统 ffmpeg 时使用的内置 ffmpeg）。

### 1. 不打开浏览器，按帖子地址抓取

`fetch_x_gif.py` 通过第三方公开的 [fxtwitter](https://github.com/FxEmbed/FxEmbed) API 解析帖子，然后下载 `video.twimg.com/tweet_video/...` 的原始字节；只依赖 Python 标准库。

```bash
python scripts/fetch_x_gif.py https://x.com/SteveForgeLab/status/2138099067272167632 -o downloads
python scripts/fetch_x_gif.py 2138099067272167632 -o downloads --thumbnail
```

可用参数：`--api-base`（或环境变量 `FX_API_BASE`）、`--thumbnail`、`--force`、`--timeout`。如果网络需要代理，设置 `HTTPS_PROXY`，例如 `http://127.0.0.1:8080`。

> fxtwitter 是独立的第三方服务，其可用性和条款不受本项目控制。浏览器扩展**不**使用它。

### 2. 用 ffmpeg 把原 MP4 转成真正的 GIF

```bash
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o output.gif
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o wechat.gif --profile wechat
```

| 预设 | 调色板 | 抖动 | 帧率 | 用途 |
| --- | --- | --- | --- | --- |
| `quality`（默认） | 256 色 | `sierra2_4a` | 源帧率 | 观感最好的通用 GIF。 |
| `wechat` | 96 色 | `none` | 15 | 适合作为微信普通图片发送。对 480×640、8 秒的样片产出 **4,788,741 字节（4.57 MiB）**，低于常见的微信图片 GIF 5 MiB 门槛。 |

`wechat` 只是面向图片消息的体积/画质折中预设，不是微信官方规范；调研依据和注意事项见 [工作原理](docs/HOW_IT_WORKS.md#wechat-display-size-and-file-size-notes-2026-12-31)。扩展内置转换与这些 ffmpeg 预设是两套独立实现。

可覆盖 `--max-colors`、`--stats-mode`、`--dither`、`--diff-mode`、`--fps`，或用 `--ffmpeg <路径>` 指定 ffmpeg。脚本会依次从 `FFMPEG`、`PATH`、`imageio-ffmpeg` 自动寻找 ffmpeg。

### 3. 校验 GIF

```bash
python scripts/verify_gif.py output.gif
python scripts/verify_gif.py wechat.gif --preview preview.png --frame 60
```

检查 GIF 容器、解码每一帧，报告帧数、循环标记、每帧时长、抽样帧哈希、文件大小，并可选导出某一帧为 PNG 预览。

## 开发

要求：**Node.js 20+**（测试使用内置 `node:test`，本项目在 Node 24 上验证）以及 Python 3.10+（仅可选脚本/工具需要）。扩展本身不需要执行 `npm install`。

```bash
npm test                 # 22 项 Node 单元测试（共享逻辑、manifest、本地化、offscreen 资源）
npm run check            # 对所有扩展脚本和内置编码器执行 node --check
python -m py_compile scripts/*.py tools/*.py
python tools/generate_icons.py        # 重新生成 icons/（需要 Pillow）
npm run package          # 生成 dist/x-gif-extractor-v0.2.0.zip（包含 vendor/，用于商店上传）
```

本地试用扩展：

1. 打开 `chrome://extensions` 并开启开发者模式。
2. 点击 **加载已解压的扩展程序**，选择仓库根目录。
3. 修改内容脚本、弹窗文件或 Service Worker 后，刷新 x.com 标签页。
4. 调试 GIF 转换时，在真实的含 GIF 帖子（或上面的参考样帖）上打开弹窗，勾选 **GIF（本地转换）**，确认下载的 `.gif` 能用 `scripts/verify_gif.py` 正常校验。

### 目录结构

```text
manifest.json              # MV3 清单（仓库根目录可直接作为未打包扩展加载）
src/
  shared.js                # 纯函数：URL 白名单、元数据提取、文件名、下载校验、格式偏好等
  content.js               # 内容脚本：响应 SCAN_GIFS 消息
  background.js            # Service Worker：校验后下载、offscreen GIF 任务、本地 blob 校验
  popup.html/popup.css/popup.js  # 弹窗界面、格式勾选、单项/全部保存流程
  gif-converter.js         # 本地 <video> + canvas + modern-gif 的 MP4 -> GIF 转换
  offscreen.html/offscreen.js    # MV3 offscreen 文档：获取原文件、转换、保存 GIF blob URL
_locales/en, _locales/zh_CN
icons/                     # 生成的 16/32/48/128 PNG 图标
vendor/modern-gif/         # 内置 modern-gif 2.1.0 + modern-palette（MIT），含许可证与 NOTICE
scripts/                   # 可选命令行：fetch_x_gif.py、convert_to_gif.py、verify_gif.py
tools/                     # generate_icons.py、package_extension.py
tests/extension.test.mjs   # node:test 测试套件（22 项）
docs/HOW_IT_WORKS.md       # 技术原理与调研记录
docs/PRIVACY.md            # 隐私政策
.github/workflows/ci.yml   # CI：语法检查 + 单元测试
```

## 已知限制

- X 会懒加载媒体。只列出当前页面已经渲染出来的 GIF；继续滚动加载后点 **重新扫描**。
- X 的 DOM 可能改版。如果 X 调整推文结构，`src/shared.js` 里的 `extractItemFromVideo` 可能需要更新。
- 只列出 `/tweet_video/` 下的 GIF 媒体；`/amplify_video/`、`/ext_tw_video/` 下的普通视频在这个 MVP 中故意不包含。
- X 的“GIF”原文件是 MP4，不是 `.gif`；需要真 GIF 时请在弹窗勾选 **GIF（本地转换）**，或使用 `scripts/convert_to_gif.py`。
- 内置 GIF 转换固定 15 fps、最多 255 色、不做抖动、最多 1,800 帧、输入不超过 200 MiB，输出与 ffmpeg CLI 预设不同。需要源帧率、抖动选项或 `wechat` 预设时请使用命令行。
- 仅支持 Chromium MV3（offscreen API 需要 Chrome/Edge 116+）；Firefox/Safari 尚未测试或打包。
- 微信的显示大小和限制可能随版本变化；`wechat` 预设只是经验优化，不保证官方兼容。
- 下载媒体可能受版权和 X 条款约束，请只保存你有权使用的内容。

## 参与贡献

欢迎提 Issue 和 Pull Request。提交前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并运行 `npm test`、`npm run check`。

## 许可证

[MIT](LICENSE) © 2026 X GIF Extractor contributors。

内置 GIF 编码器：[modern-gif](https://github.com/qq15725/modern-gif) 2.1.0 与 modern-palette 2.0.0，均为 MIT 许可；详见 [vendor/modern-gif/NOTICE.md](vendor/modern-gif/NOTICE.md)。可选命令行工具使用的 ffmpeg 不由本项目打包分发。

本项目与 X Corp.、Twitter 或微信/腾讯没有关联。
