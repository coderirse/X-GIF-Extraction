# AGENTS.md — X GIF Extractor 接手说明

> 给后续 AI / 维护者的第一手说明。先读本文件，再按需读
> [`README.zh-CN.md`](README.zh-CN.md)、[`README.md`](README.md)、
> [`docs/HOW_IT_WORKS.md`](docs/HOW_IT_WORKS.md)。

## 1. 项目定位

- **做什么**：保存 X（Twitter）帖子中 GIF 的**原始文件**，并可在扩展内本地转成真 GIF（弹窗勾选 MP4 / GIF / 两者）；另提供把原文件转成真 GIF、校验 GIF 的命令行工具。
- **关键事实**：X 的“GIF”在服务器上是无声 H.264 MP4，地址固定为 `https://video.twimg.com/tweet_video/<mediaId>.mp4`。保存 MP4 时原样下载，不录屏、不二次压缩；只有用户勾选 GIF 时才在本地重编码。
- **形态**：
  - 一个免构建、零运行时依赖的 Chromium Manifest V3 扩展（仓库根目录可直接「加载已解压的扩展程序」）；内置约 32 KB 的 MIT 许可 `modern-gif` 编码器。
  - `scripts/` 下是**独立可选**的 Python 命令行工具；扩展运行不依赖它们。
- **用户沟通**：用户使用中文；默认中文汇报。开源文档保持英文 `README.md` + 中文 `README.zh-CN.md` 同步。
- **许可证**：MIT（版权人目前写的是通用占位 `X GIF Extractor contributors`；改协议/作者名需用户确认）。内置 `modern-gif` / `modern-palette` 同为 MIT，许可证文本在 `vendor/modern-gif/`；**不要引入 GPL 的 ffmpeg.wasm**（体积大且会改变分发许可义务）。

## 2. 当前状态（2026-12-31，v0.2.0）

- **已完成并验证**：
  - 扩展：扫描当前 X 页面已加载的 GIF；弹窗提供 **MP4 原文件 / GIF（本地转换）** 勾选（可只选一种或两种都选，偏好存扩展自己的 `localStorage`）；单项与「全部保存」；GIF 在 offscreen 文档中用 Chrome 原生视频解码 + 内置 `modern-gif` 编码器本地生成（15 fps、255 色、不抖动、无限循环）；中英双语弹窗；图标；后台 URL/文件名/本地 blob 校验。
  - CLI：`fetch_x_gif.py`（真实网络抓取）、`convert_to_gif.py`（`quality` / `wechat` 预设）、`verify_gif.py`（全帧校验）。
  - 工程化：`tests/extension.test.mjs` 22 项单测通过；`npm run check` 通过；Python 语法检查通过；`tools/package_extension.py` 可打包（含 `vendor/`）；GitHub Actions CI 配置已写。
  - 真实 Chrome 159（已登录 profile）验证通过：加载/重载未打包扩展、真实 X 公开样帖扫描到 1 个 GIF、勾选 GIF、弹窗进度显示、全部保存（MP4 + GIF）后用 `chrome.downloads` 保存两个文件并校验：MP4 为原样 271,439 字节且 SHA-256 与基线一致；GIF 为有效 GIF89a、480×640、120 帧、总时长 8,000 ms、无限循环、4,767,873 字节。测试文件已删除，未留 Download 垃圾。
  - 旧的 headless Edge（Chromium 159）冒烟也仍有效：加载未打包扩展、弹窗渲染、CDP 模拟 X 页面扫描、拒绝非白名单 URL、真实下载 271,439 字节。
- **发布状态**：已开源至 <https://github.com/coderirse/X-GIF-Extraction>（公开仓库，默认分支 `main`），尚未上架 Chrome Web Store / Edge Add-ons。`.gitignore` 已忽略 `dist/`、`*.zip`、`__pycache__`、下载的媒体文件等。
- **未验证 / 已知空白**：
  - 未在 Firefox / Safari 测试。
  - 真实 Chrome 验证使用公开样帖（1 个 GIF），尚未在含多个 GIF、长视频或 30 fps 源的真实时间线上做大样本验证。
  - 本机 Chrome 159 品牌版无头模式不加载 `--load-extension`，需要自动化的场景可用 Edge；手动加载 Chrome 已实测。
  - `docs/screenshot-popup.png` 是 v0.2.0 弹窗在 headless Edge 159 + CDP 模拟 X 页面下的真实截图（已勾选 MP4 与 GIF、按钮显示“保存 MP4 + GIF”、页脚 v0.2.0；封面请求被拦截，显示渐变占位），不是手绘；重拍时更新 README/AGENTS。
  - 原任务里的「手机微信显示偏小」属用户手机端行为，未在手机实测；本仓库只提供 `wechat` 转码预设。

## 3. 每次进入先做

1. 确认工作目录是项目仓库根目录（包含 `manifest.json` 与 `package.json`），不要误操作其他项目。
2. 读本文件；改行为前读 `README.zh-CN.md`、`docs/HOW_IT_WORKS.md` 相关章节。
3. 若已有 `.git`：先 `git status`、`git log --oneline -5`，确认工作区是否干净。当前无 `.git` 时不要擅自丢弃任何文件。
4. 改动前先跑一遍基线：

   ```powershell
   npm test
   npm run check
   ```

   当前预期：**22/22 通过**，check 退出码 0。

## 4. 目录与职责

| 路径 | 职责 | 注意 |
| --- | --- | --- |
| `manifest.json` | MV3 清单：权限、content scripts、service worker、popup、图标、i18n | 版本号必须与 `package.json` 同步（单测检查）；`minimum_chrome_version: "116"` 是 offscreen API 的 `hasDocument()` 所需（CSS 的 `color-mix()` 只需 111）；权限含 `offscreen`；保持默认 CSP（内置编码器是纯 JS，不需要 `wasm-unsafe-eval`） |
| `src/shared.js` | **核心纯逻辑**（UMD 经典脚本）：URL 白名单、推文链接解析、poster 归一化、文件名（`.mp4` / `.gif`）、MP4 下载请求校验、GIF 任务/本地 blob 校验、GIF 文件头校验、帧延时计算、格式偏好解析、`extractItemFromVideo` / `scanDocument` | 被 content script、service worker（`importScripts`）、popup、offscreen 页面和 Node 测试共同加载；**不要改成 ESM**，除非同步改所有加载方式；不要在加载时访问 DOM |
| `src/content.js` | 内容脚本：监听 `SCAN_GIFS`，调用 `XGifShared.scanDocument(document)` 返回结果 | 用 `globalThis.__xGifExtractorContentLoaded` 防重复注入；走隔离世界，不向页面注入脚本 |
| `src/background.js` | MV3 Service Worker：接收 `DOWNLOAD_GIF`（MP4）与 `SAVE_GIF`（转 GIF）；管理 offscreen 文档；把 `OFFSCREEN_GIF_READY` 的本地 blob 校验后用 `chrome.downloads.download` 下载；下载结束后释放 blob，空闲 30 s 后关闭 offscreen | 不要信任 popup 传来的 URL/文件名；`OFFSCREEN_GIF_READY` 只接受来自自己 offscreen 文档、匹配扩展源 `blob:chrome-extension://<id>/` 的地址；保持 `return true` 异步通道 |
| `src/popup.html` / `popup.css` / `popup.js` | 弹窗界面与流程：取当前标签页 → 发 `SCAN_GIFS`（失败则 `chrome.scripting.executeScript` 兜底注入）→ 渲染卡片与格式勾选（MP4 / GIF）→ 按缺失格式发 `DOWNLOAD_GIF` / `SAVE_GIF` → 展示转换进度与保存状态 | 所有页面文本（作者、推文）只用 `textContent` / DOM API，**禁止用页面数据拼 `innerHTML`**；只选一种格式时单项保存用 Save As；同一项两种都选时两个文件都进下载目录（避免连续对话框）；「全部保存」由 popup 串行驱动，转换中保持弹窗打开 |
| `src/gif-converter.js` | 在 offscreen 文档中把 MP4 Blob 转成 GIF：隐藏 `<video>` 定位/逐帧绘制到 canvas + `modernGif.Encoder`（15 fps、maxColors 255、无抖动、无限循环） | 依赖 `globalThis.XGifShared` 与 `globalThis.modernGif`（由 `offscreen.html` 先加载）；MP4 限 200 MiB、最多 1,800 帧；不要在此处发起网络请求 |
| `src/offscreen.html` / `src/offscreen.js` | MV3 offscreen 文档：接收 `OFFSCREEN_GIF_JOB`，校验后 `fetch` 白名单 MP4、调用转换器、生成 GIF blob URL 并交给后台下载；下载完成后释放 blob | 只能 fetch 通过 `validateGifJobRequest` 的地址；任务串行队列；blob 10 分钟兜底回收；不接受 content script 发来的消息（`sender.tab` 忽略）；空闲时发 `OFFSCREEN_IDLE` |
| `vendor/modern-gif/` | 内置 `modern-gif` 2.1.0 浏览器 bundle（含 `modern-palette` 2.0.0）、两份 MIT 许可证文本、`NOTICE.md` | 与 upstream `dist/index.js` 对应（约 32 KB）；不要改成远程 CDN 或 npm 运行时依赖；升级时更新 NOTICE/许可证并跑真实转换回归 |
| `_locales/en/messages.json`、`_locales/zh_CN/messages.json` | 界面文案 | 两个 locale 必须 key 完全一致（单测检查）；新增文案两边都加 |
| `icons/` | 16/32/48/128 PNG 图标 | 由 `tools/generate_icons.py` 生成，不要手改二进制 |
| `scripts/fetch_x_gif.py` | 用公开 fxtwitter API 按帖子 URL / 状态 ID 抓原始 MP4，可选 `--thumbnail` | 仅标准库；网络走系统代理或 `HTTPS_PROXY`；**扩展本身不使用 fxtwitter** |
| `scripts/convert_to_gif.py` | ffmpeg 调色板两段式转真 GIF，预设 `quality` / `wechat` | 自动找 ffmpeg：`--ffmpeg` → `FFMPEG` → PATH → `imageio-ffmpeg`；`wechat` 是为样片调的经验预设，不是微信官方规范 |
| `scripts/verify_gif.py` | Pillow 全帧解码校验、报告帧数/循环/时长/采样哈希，可选导出预览帧 | 依赖 Pillow |
| `tools/generate_icons.py` | 用 Pillow 生成图标 | 需要 Pillow |
| `tools/package_extension.py` | 把运行时文件打进 `dist/x-gif-extractor-v<version>.zip` | 需要 Python；产物被 `.gitignore` 忽略 |
| `tests/extension.test.mjs` | `node:test` 单测：URL 白名单、解析、文件名（mp4/gif）、下载校验、GIF 任务/本地 blob 校验、GIF 文件头、帧延时、格式偏好、DOM 扫描（测试替身）、manifest 权限、offscreen/vendor 资源、locale key 对齐 | 不要为了过测试削弱安全断言；改逻辑时同步更新/新增测试 |
| `docs/HOW_IT_WORKS.md` | 技术原理、样帖数据、转码试验、微信调研与参考链接 | 调研结论标注了日期与第三方来源，不是官方规范 |
| `docs/PRIVACY.md` | 扩展隐私政策（英中） | 新增权限/数据类型时必须同步更新 |
| `README.md` / `README.zh-CN.md` | 用户与贡献者文档 | 两者内容保持同步；行为/命令/预设变化要两边都改 |
| `CONTRIBUTING.md` / `CHANGELOG.md` / `.github/workflows/ci.yml` | 贡献指南、变更记录、CI | 版本变化写 CHANGELOG（Keep a Changelog 风格） |

## 5. 扩展数据流（必懂）

1. 用户在 x.com 点击扩展图标 → `popup.js` 用 `chrome.tabs.query({active, currentWindow})` 取当前标签页，`isXPageUrl` 检查域名。
2. popup 向当前标签页发 `{type: "SCAN_GIFS"}`；若 content script 不存在（安装/更新前就打开的页面），用 `chrome.scripting.executeScript` 注入 `src/shared.js` + `src/content.js` 后重试。
3. `content.js` 调 `scanDocument(document)`：遍历所有 `<video>`，从 `currentSrc` / `src` / `<source>` 中找符合 `https://video.twimg.com/tweet_video/<id>.mp4` 的地址；从最近的 `article[data-testid="tweet"]` 提取 permalink、作者、`tweetText`、poster、`videoWidth/Height`；按 URL 去重。
4. popup 再 `normalizeItem` 一次后渲染，并显示 **MP4 原文件 / GIF（本地转换）** 勾选（偏好保存在扩展自己的 `localStorage`，键 `xgif.formats`；默认仅 MP4）。保存 MP4 发 `{type: "DOWNLOAD_GIF", url, filename, saveAs}`；保存 GIF 发 `{type: "SAVE_GIF", jobId, url, filename, saveAs}`，之后由 `GIF_JOB_PROGRESS` / `GIF_JOB_COMPLETE` 广播驱动进度与完成状态。
5. `background.js` 对 MP4 调 `validateDownloadRequest`（再验 host/path、强制 `.mp4` 安全文件名），对 GIF 任务调 `validateGifJobRequest`（URL 仍只允许 `video.twimg.com/tweet_video/`，文件名为安全 `.gif`）。两者最后都经 `chrome.downloads.download`。
6. **单格式单项保存**：`saveAs: true`（弹另存为对话框，GIF 在转换完成后弹）。**同一项同时勾选 MP4+GIF**：两个文件都用 `saveAs: false` 写下载目录，避免第一个另存为对话框关闭 popup 导致后续格式丢失。**全部保存**：`saveAs: false`，由 popup 串行驱动；若浏览器开启“下载前询问每个文件的保存位置”，Chrome 仍会逐个弹框（浏览器设置）。
7. **GIF 任务流程**：`SAVE_GIF` → background `ensureOffscreenDocument()`（`chrome.offscreen.createDocument`，`reasons: ['BLOBS']`，min Chrome 116 的 `hasDocument()`）→ 向 offscreen 文档转发任务 → offscreen 用 `validateGifJobRequest` 复验 → `fetch(job.url, {credentials:'omit'})`（`video.twimg.com` 返回 `Access-Control-Allow-Origin: *`，无需新增 host 权限）→ `src/gif-converter.js` 用隐藏 `<video>` + canvas 逐帧取帧 → `modernGif.Encoder`（15 fps、maxColors 255、colorTableSize 256、无抖动、无限循环）→ 检查 GIF87a/89a 文件头 → `URL.createObjectURL(gifBlob)` → `OFFSCREEN_GIF_READY`。
8. **本地 GIF 下载**：background 只接受来自 `src/offscreen.html` 的 `OFFSCREEN_GIF_READY`，用 `validateLocalGifDownloadRequest(message, chrome.runtime.id)` 要求 `blob:chrome-extension://<id>/...`、安全 `.gif` 文件名；开始下载后广播 `GIF_JOB_COMPLETE {ok:true}`。`chrome.downloads.onChanged` 在 complete/interrupted 时让 offscreen `URL.revokeObjectURL`；offscreen 在无任务/无 blob 时发 `OFFSCREEN_IDLE`，background 30 s 后 `chrome.offscreen.closeDocument()`，另有 10 分钟 blob 兜底回收。

## 6. 常用命令

```powershell
# 在仓库根目录
npm test                 # 22 项 Node 单测
npm run check            # node --check：shared/content/background/popup/gif-converter/offscreen 与 vendor/modern-gif/modern-gif.js
npm run package          # dist/x-gif-extractor-v0.2.0.zip（含 vendor/，需 Python，产物不入库）

# Python 工具（可选，建议 Python 3.10+；依赖见 requirements.txt）
python -m pip install -r requirements.txt
python scripts/fetch_x_gif.py https://x.com/SteveForgeLab/status/2138099067272167632 -o downloads
python scripts/convert_to_gif.py downloads/X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4 -o wechat.gif --profile wechat
python scripts/verify_gif.py wechat.gif --preview preview.png --frame 60
python tools/generate_icons.py
python -m py_compile scripts/*.py tools/*.py
```

- 开发时验证环境（2026-12-31）：Node `v24.18.0`；Python `3.12.14`（含 Pillow 12.3.0）与 `3.14.2`；Edge `159.0.4402.78`；Chrome `159.0.8154.113`；`imageio-ffmpeg 0.8.2` 内置 ffmpeg `win-x86_64-v9.0.2`。CI 用 Node 20 / Python 3.12。
- 若网络需代理：设置 `HTTPS_PROXY`（例如 `http://127.0.0.1:8080`），不要把个人代理地址写进仓库。
- 扩展不需要 `npm install` / 打包步骤；改了源码后在 `chrome://extensions` 或 `edge://extensions` 点“重新加载”，并刷新 X 标签页。
- 真实 Chrome 159 端到端验证（2026-12-31）：公开样帖、弹窗勾选 GIF、全部保存 MP4+GIF、核对下载文件内容（结果见第 9 节）；测试下载文件已删除，未改动用户 Chrome 下载设置。

## 7. 修改指南

### 7.1 X DOM 改版 / 扫描失效

- 首先检查 `src/shared.js` 的 `extractItemFromVideo`：X 推文容器是 `article[data-testid="tweet"]`；作者/时间/正文分别取 status link、`User-Name`、`tweetText`。
- X 懒加载：只扫描当前已渲染的 `<video>`；弹窗空结果不代表帖子没 GIF，先滚到可见再 Rescan。
- 普通视频在 `/amplify_video/`、`/ext_tw_video/`，当前**故意不抓**；如要支持，需要新增白名单、UI 文案、文档与安全测试，不能只是放宽正则。
- 修改解析/扫描后：更新 `tests/extension.test.mjs` 的 DOM 替身；若方便，用无头 Edge + CDP Fetch 模拟 `https://x.com/home` 做冒烟（测试脚本未入库，可重建；本次已验证的流程见 `docs/HOW_IT_WORKS.md` 末尾）。

### 7.2 安全 / 下载

- 允许下载的 URL **仅限**：`https:`、host 精确等于 `video.twimg.com`、无用户名/密码、端口为空或 443、pathname 匹配 `/tweet_video/<A-Za-z0-9_->.mp4`；query/hash 丢弃。改宽白名单必须经用户明确要求并做安全评审。
- poster 只允许 `https://pbs.twimg.com/tweet_video_thumb/<id>.(jpg|jpeg|png|webp)`；否则按 mediaId 派生 X 标准封面地址或省略。
- 文件名一律 `X-GIF_<author|unknown>_<tweetId|no-tweet-id>_<mediaId>.(mp4|gif)`；后台仍会做 ASCII 清洗与对应扩展名强制。`validateGifJobRequest` 负责 GIF 任务，`validateDownloadRequest` 仍只管 MP4。
- offscreen 只能 fetch 通过 `validateGifJobRequest` 的 X CDN 原始地址；background 给 `chrome.downloads.download` 的本地 URL 只能来自 `src/offscreen.html` 且匹配 `blob:chrome-extension://<runtime.id>/`（`validateLocalGifDownloadRequest`）。**不要放宽为任意 blob/data/http URL，也不要移除 sender 校验**（`sender.tab` 拒绝、`isOffscreenSender` 校验 `sender.url`）。
- 不要移除后台的二次校验，不要让 popup 直接调 `chrome.downloads`。
- 不要添加远程代码、analytics/telemetry、第三方 CDN、或把页面内容发到外部服务；这是隐私承诺（见 `docs/PRIVACY.md`）。
- 不要擅自增加 host 权限；当前只需 `x.com`、`twitter.com`、`www.twitter.com` 的 host 权限 + `activeTab` / `downloads` / `scripting` / `offscreen`。GIF 转换 fetch 的是 `video.twimg.com`（CORS 允许），不需要新增 host 权限。
- 不要把 `ffmpeg.wasm` 加进来：官方较新 core 是 GPL 且体积 25–125 MB（部分 0.13 构建还启用了 `--enable-nonfree`），会改变 MIT 项目的分发许可义务。当前内置编码器只有约 32 KB 纯 JS，许可证和来源见 `vendor/modern-gif/NOTICE.md`。

### 7.3 UI / i18n

- 新增界面文案：同时改 `_locales/en/messages.json` 与 `_locales/zh_CN/messages.json`；`popup.html` 用 `data-i18n` / `data-i18n-title`，`popup.js` 用 `t(key, [substitutions])`。
- 弹窗宽度 400px；结果卡片、空状态、错误状态、toast 样式都在 `src/popup.css`；支持系统深浅色（`prefers-color-scheme`）。
- 截图 `docs/screenshot-popup.png` 是 v0.2.0 的真实扩展弹窗截图：headless Edge 159 加载未打包扩展，CDP Fetch 模拟 `https://x.com/home` fixture，`chrome.action.openPopup()` 打开扩展弹窗，勾选 GIF 后截图（本地 fixture 的封面请求被拦截，显示渐变占位）。重拍时应来自真实扩展弹窗而非手绘，并更新本说明。

### 7.4 CLI / 转码

- **扩展内置转换**（`src/gif-converter.js` + `vendor/modern-gif/`，与 CLI 独立）：固定 `GIF_FPS=15`、`MAX_FRAMES=1800`、`modernGif.Encoder({ maxColors:255, colorTableSize:256, looped:true, loopCount:0 })`、不做抖动；输入上限 200 MiB（`src/offscreen.js` 的 `MAX_INPUT_BYTES`）。帧延时用 `shared.computeGifFrameDelays(frameCount, 15)`，结果必须是 10 ms 的倍数（modern-gif 对 delay 做整除），120 帧合计 8000 ms、节奏为 70/60/70/70/60…。改这些参数要同步更新 README 中英文、`docs/HOW_IT_WORKS.md`、`CHANGELOG.md` 与第 9 节的内置回归基线，并用真实含 GIF 帖子重测。
- `fetch_x_gif.py` 只用 Python 标准库；fxtwitter 是第三方公开 API，**不要**把它的调用挪进扩展；它不可用时可通过 `--api-base` / `FX_API_BASE` 切换兼容端点，不要擅自改成抓 X 页面或使用用户 Cookie。
- `convert_to_gif.py` 的两个预设是回归基线：
  - `quality`：`max_colors=256, stats_mode=full, dither=sierra2_4a, diff_mode=rectangle`，不设 fps（保持源帧率）
  - `wechat`：`max_colors=96, stats_mode=full, dither=none, diff_mode=rectangle, fps=15`
  - ffmpeg 命令含 `-map [v] -loop 0 -an`。
- 改转码参数必须更新 `docs/HOW_IT_WORKS.md`、两份 README 和 `CHANGELOG.md`；若改变样片结果，同时更新回归基线（见第 9 节）。
- 样片之外的视频尺寸/帧率：`wechat` 的 4.57 MiB 结果只对 480×640、8 秒、15 fps 样片成立；不要把它写死成“任何 GIF 都小于 5 MiB”。

### 7.5 版本 / 发布

- 版本同时改 `manifest.json` 与 `package.json`（单测检查一致），写 `CHANGELOG.md`。
- 发布包：`npm run package` → `dist/x-gif-extractor-v<version>.zip`（当前 **24 个运行时文件**，含 `src/gif-converter.js`、`src/offscreen.*` 与 `vendor/modern-gif/` 的 4 个文件；不含 `scripts/`、`tests/`、`tools/`、`docs/HOW_IT_WORKS.md`）。
- 上架 Chrome Web Store / Edge Add-ons 前：准备公开仓库 URL、支持联系方式、隐私政策公开链接（当前 `docs/PRIVACY.md`）、商店截图与权限说明；不要提交 `dist/`、`__pycache__/`、`tests/.tmp/`。
- 若用户要求 `git init/commit/push`，先确认远端地址与许可证/版权人；不要把任何 token/密码写入仓库。

## 8. 安全与隐私红线（不要破坏）

- **不收集/不上传任何数据**；无 analytics、无远程配置、无远程代码。
- 扩展只访问 x.com / twitter.com / www.twitter.com；弹窗封面来自 `pbs.twimg.com`，下载来自 `video.twimg.com`，均直接由浏览器发起。GIF 转换时 offscreen 文档只是直接从 `video.twimg.com` 获取所选 MP4（CORS 允许），不向任何第三方发送数据。
- 不读取或上传页面 Cookie、页面 localStorage、私信、通知等；只读当前页面可见 DOM 的 GIF 所需字段。弹窗只在扩展自己的 `localStorage` 保存格式勾选偏好（`xgif.formats`），不上传。
- 不在 `chrome.downloads.download` 中使用未经校验的 URL/文件名：MP4 走 `validateDownloadRequest`；GIF 走 `validateGifJobRequest`（任务）+ `validateLocalGifDownloadRequest`（off-screen 生成的扩展源 blob）。
- 不把真实用户数据、截图、路径、Cookie、token 提交进仓库或文档。
- 无头测试实际下载文件后要核对并删除测试产物（例如浏览器下载目录中的 `X-GIF_smoke_test.mp4`），不要在用户 Downloads 留垃圾。

## 9. 测试与回归基线

- 每次提交前：`npm test` + `npm run check` + Python 语法检查。
- 样帖 fixture（测试/文档通用）：
  - 帖子：`https://x.com/SteveForgeLab/status/2138099067272167632`
  - 媒体 ID：`Hap14KKbwAAqwo_`
  - 原文件：`271,439` 字节；SHA-256 `7D3E57EB0BD77DB044EAB6C441F718B77E8E100B150E8B29AEDA04B7AC98DA73`；480×640、120 帧、15.02 fps、7.99 s、H.264 Main + yuv420p、无音频
  - `verify_gif.py` 的样片 `quality`：`8,040,759` 字节；SHA-256 `4AFDDCE2BAF09B7B4867BB4A408A4E074C116817E9695307D6287FCABBA915B0`
  - `wechat` 预设：`4,788,741` 字节；SHA-256 `B6DBE1B532AA4F3359FDD74015D428C1A1B85E86DCD230FEA4CD92CA0CDC4286`
- 以上 GIF 哈希与本地 ffmpeg `9.0.2 / imageio-ffmpeg 0.8.2` 对应；**换 ffmpeg 版本字节可能不同**，应优先校验尺寸/帧数/时长/体积/画质而不是死磕哈希。
- **扩展内置转换基线（Chrome 159, 2026-12-31）**：同一样帖下载的 GIF 为 `4,767,873` 字节；SHA-256 `F4212218CB60BEF0222D77A285616398043156F9E17A8EA0101E743F45E86E0A`；GIF89a、480×640、120 帧、总时长 8,000 ms、无限循环。MP4 与 CLI 基线不变（`271,439` 字节，SHA-256 `7D3E57…DA73`）。内置结果受 Chrome 视频解码/逐帧取帧版本影响，**优先校验 GIF 文件头、尺寸、帧数、总时长、循环与体积**；换 Chrome 版本或改编码参数后重测并更新本段。
- 无头 Edge 冒烟已验证点：扩展加载、非 X 页面提示、模拟 X 页面 `SCAN_GIFS` 返回正确元数据、弹窗渲染、`URL_NOT_ALLOWED`、真实下载 271,439 字节。该测试脚本是临时的，未入库；不要把它当 CI 依赖（Edge 路径/版本依机器而异）。

## 10. 已知限制 / 待办候选（按需，不要擅自扩大范围）

- 仅支持 X 的 GIF 媒体（`/tweet_video/`），不抓普通视频；不支持 Firefox/Safari。
- 只扫描已加载 DOM；X 大量内容需滚动触发懒加载。
- 真实 Chrome 仅在公开单 GIF 样帖上验证过；多 GIF 时间线、长视频、30 fps 源、并发点击与异常网络未做大样本验证。
- 扩展现在可以直接保存 MP4、转换并保存 GIF，或两者都保存；CLI 仍用于源帧率/sierra 抖动/`wechat` 预设等高级 ffmpeg 转换。
- 内置 GIF 转换固定 15 fps、最多 255 色、无抖动、最多 1,800 帧、输入不超过 200 MiB；输出与 ffmpeg CLI 预设不同（见第 9 节）。
- `wechat` 预设基于 2026-12-31 的第三方资料和单个样片；不是官方规范，也未在手机上实测。
- 两份 README 已包含 GitHub 克隆地址；仓库改名或转移后需同步 `README.md`、`README.zh-CN.md` 与本文件中的链接。
- 后续候选：商店素材、更多真实 X 页面 DOM 适配、增加普通视频支持、Firefox 打包。未明确要求前不要擅自做破坏性改动。

## 11. 完成定义（DoD）

- [ ] 行为/命令/预设改动：单测与 check 通过，必要时更新 `tests/extension.test.mjs`。
- [ ] 安全边界（白名单、后台二次校验、文件名清洗、隐私承诺）未被削弱。
- [ ] `README.md`、`README.zh-CN.md`、`docs/HOW_IT_WORKS.md`、`CHANGELOG.md`、两份 locale 已按改动同步。
- [ ] 无临时文件/缓存/测试下载残留（`tests/.tmp/`、`__pycache__/`、`dist/` 不入库；清理自己下载的测试文件）。
- [ ] 最终中文汇报：改了什么、怎么验证、还差什么。
