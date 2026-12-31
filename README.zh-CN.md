# X GIF Extractor（X GIF 提取器）

一个注重隐私的 Chromium 浏览器扩展（Manifest V3），用来保存 X（Twitter）帖子中 GIF 的**原始文件**；附带几个小脚本，可把原文件转成真正的 `.gif`。

> X 不以 `.gif` 文件存储动图。帖子里的 GIF 实际是 `https://video.twimg.com/tweet_video/<mediaId>.mp4` 上的无声 H.264 MP4。扩展下载的就是这份 CDN 原始字节，不是录屏，也不重新编码。

[English README](README.md) · [工作原理](docs/HOW_IT_WORKS.md) · [隐私政策](docs/PRIVACY.md) · [更新记录](CHANGELOG.md)

![扩展弹窗界面](docs/screenshot-popup.png)

## 功能

- 扫描当前 X 页面已加载的 GIF。
- **保存原文件**：单个文件弹出浏览器“另存为”对话框；**全部保存**：直接保存到浏览器下载目录。
- **严格白名单**：只接受 `https://video.twimg.com/tweet_video/<id>.mp4`，并且后台 Service Worker 会再次校验。
- **安全文件名**：格式为 `X-GIF_<作者>_<推文ID>_<媒体ID>.mp4`，只保留安全的 ASCII 文件名字符。
- **本地运行**：无统计、无远程代码、不上传页面内容。
- **中英双语界面**：跟随浏览器语言，支持 `zh_CN` 与 `en`。
- **免构建、零运行依赖**：纯 JavaScript，加载仓库根目录即可作为未打包扩展使用。
- **配套命令行工具**：按帖子地址抓取、转真 GIF、微信图片版优化、GIF 校验。

## 安装（未打包）

先克隆仓库：

```bash
git clone https://github.com/coderirse/X-GIF-Extraction.git
cd X-GIF-Extraction
```

适用于 Chrome、Edge、Brave 等支持 Manifest V3 的 Chromium 浏览器：

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 打开 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择包含 `manifest.json` 的仓库根目录。
4. 可选：在扩展菜单中把 **X GIF 提取器** 固定到工具栏。

如果安装或更新扩展前就已经打开了 `x.com` 标签页，刷新一次即可；不刷新直接打开弹窗时扩展也会尝试自动注入扫描脚本。

## 使用方法

1. 打开 `https://x.com`，进入时间线或单个帖子，找到含 GIF 的帖子。
2. 滚动到 GIF 可见并已加载（X 会懒加载媒体）。
3. 点击工具栏的 **X GIF 提取器** 图标。
4. 点击某一项的 **保存原文件**，在浏览器弹窗中选择保存位置；点击 **全部保存** 则全部下载到浏览器默认下载目录。

如果提示“当前页面没有发现 GIF”：

- 把 GIF 滚到可见区域，重新打开弹窗后点 **重新扫描**。
- 确认当前标签页是 `x.com`（或 `twitter.com` / `www.twitter.com`）。
- 安装或更新后刷新一次 X 页面。

保存下来的是 X CDN 的 MP4 原文件。要得到真正的 `.gif`，请使用下面的转换工具。

## 隐私与权限

扩展完全在本机运行，不联系开发者或任何统计服务，也不会上传页面内容、Cookie 或下载历史。

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 读取当前标签页地址，确认处于 X 页面。 |
| `scripting` | 对安装/更新前就打开的 X 标签页重新注入扫描脚本。 |
| `downloads` | 通过浏览器下载所选的 GIF 原文件。 |
| 访问 `x.com`、`twitter.com`、`www.twitter.com` | 在 X 页面中识别 GIF 的 `<video>` 元素；不访问其他网站。 |

弹窗会直接从 `pbs.twimg.com` 加载封面缩略图，下载直接来自 `video.twimg.com`，没有中间代理服务器。完整说明见 [docs/PRIVACY.md](docs/PRIVACY.md)。

## 配套命令行工具（可选）

这些脚本不是浏览器扩展运行所必需的，只用于自动化、转换为真 GIF 以及复现项目背后的调研。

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

### 2. 把原 MP4 转成真正的 GIF

```bash
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o output.gif
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o wechat.gif --profile wechat
```

| 预设 | 调色板 | 抖动 | 帧率 | 用途 |
| --- | --- | --- | --- | --- |
| `quality`（默认） | 256 色 | `sierra2_4a` | 源帧率 | 观感最好的通用 GIF。 |
| `wechat` | 96 色 | `none` | 15 | 适合作为微信普通图片发送。对 480×640、8 秒的样片产出 **4,788,741 字节（4.57 MiB）**，低于常见的微信图片 GIF 5 MiB 门槛。 |

`wechat` 只是面向图片消息的体积/画质折中预设，不是微信官方规范；调研依据和注意事项见 [工作原理](docs/HOW_IT_WORKS.md#wechat-display-size-and-file-size-notes-2026-12-31)。

可覆盖 `--max-colors`、`--stats-mode`、`--dither`、`--diff-mode`、`--fps`，或用 `--ffmpeg <路径>` 指定 ffmpeg。脚本会依次从 `FFMPEG`、`PATH`、`imageio-ffmpeg` 自动寻找 ffmpeg。

### 3. 校验 GIF

```bash
python scripts/verify_gif.py output.gif
python scripts/verify_gif.py wechat.gif --preview preview.png --frame 60
```

检查 GIF 容器、解码每一帧，报告帧数、循环标记、每帧时长、抽样帧哈希、文件大小，并可选导出某一帧为 PNG 预览。

## 开发

要求：**Node.js 20+**（测试使用内置 `node:test`，本项目在 Node 24 上验证）以及 Python 3.10+（仅可选脚本/工具需要）。

```bash
npm test                 # 共享逻辑、manifest、本地化文件的单元测试
npm run check            # 对所有扩展脚本执行 node --check
python -m py_compile scripts/*.py tools/*.py
python tools/generate_icons.py        # 重新生成 icons/（需要 Pillow）
npm run package          # 生成 dist/x-gif-extractor-v0.1.0.zip（用于商店上传）
```

### 目录结构

```text
manifest.json              # MV3 清单（仓库根目录可直接作为未打包扩展加载）
src/
  shared.js                # 纯函数：URL 白名单、元数据提取、文件名、下载请求校验
  content.js               # 内容脚本：响应 SCAN_GIFS 消息
  background.js            # Service Worker：校验请求后调用 chrome.downloads.download
  popup.html/popup.css/popup.js
_locales/en, _locales/zh_CN
icons/                     # 生成的 16/32/48/128 px PNG 图标
scripts/                   # 可选命令行：fetch_x_gif.py、convert_to_gif.py、verify_gif.py
tools/                     # generate_icons.py、package_extension.py
tests/extension.test.mjs   # node:test 测试套件
docs/HOW_IT_WORKS.md       # 技术原理与调研记录
docs/PRIVACY.md            # 隐私政策
.github/workflows/ci.yml   # CI：语法检查 + 单元测试
```

## 已知限制

- X 会懒加载媒体。只列出当前页面已经渲染出来的 GIF；继续滚动加载后点 **重新扫描**。
- X 的 DOM 可能改版。如果 X 调整推文结构，`src/shared.js` 里的 `extractItemFromVideo` 可能需要更新。
- 只列出 `/tweet_video/` 下的 GIF 媒体；`/amplify_video/`、`/ext_tw_video/` 下的普通视频在这个 MVP 中故意不包含。
- X 的“GIF”原文件是 MP4，不是 `.gif`；需要真 GIF 时请用 `scripts/convert_to_gif.py`。
- 仅支持 Chromium MV3；Firefox/Safari 尚未测试或打包。
- 微信的显示大小和限制可能随版本变化；`wechat` 预设只是经验优化，不保证官方兼容。
- 下载媒体可能受版权和 X 条款约束，请只保存你有权使用的内容。

## 参与贡献

欢迎提 Issue 和 Pull Request。提交前请先阅读 [CONTRIBUTING.md](CONTRIBUTING.md)，并运行 `npm test`、`npm run check`。

## 许可证

[MIT](LICENSE) © 2026 X GIF Extractor contributors。

本项目与 X Corp.、Twitter 或微信/腾讯没有关联。
