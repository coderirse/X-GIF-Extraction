# Privacy Policy / 隐私政策

**Effective date / 生效日期:** 2026-12-31

**Applies to / 适用范围:** the "X GIF Extractor" browser extension published
from this repository. The optional command-line scripts are separate developer
tools and are also covered by the "Local scripts" section below.

## English

### What the extension does

X GIF Extractor scans the X (x.com / twitter.com) page that you choose to run
it on, lists GIF media that the page has already loaded, and downloads the
original media file from X's CDN when you click a save button. If you tick
**GIF (converted locally)**, it also fetches that original MP4 directly from
X's CDN and converts it to a real GIF on your computer before saving it.

### Data collection

- **We do not collect, transmit, sell, or share any personal data.**
- The extension has no analytics, telemetry, advertising, crash reporting, or
  remote logging.
- Page content, tweet text, author handles, cookies, browsing history and
  download history are never sent to the developer or any third party.
- No remote code is loaded or executed. All code, including the GIF encoder,
  ships inside the extension package.

### Local processing

- On an X page, the extension reads `<video>` elements and nearby tweet metadata
  solely to show the popup list and to name the downloaded file.
- Poster thumbnails shown in the popup are loaded directly from
  `https://pbs.twimg.com`. The original media is downloaded directly from
  `https://video.twimg.com` through the browser's download manager.
- **GIF conversion is local.** When you request a GIF, an extension offscreen
  document fetches the selected original MP4 directly from
  `https://video.twimg.com`, decodes its frames with the browser's video
  decoder, and encodes the GIF with the bundled MIT-licensed `modern-gif`
  encoder. The MP4 bytes and the generated GIF stay in your browser; the
  generated GIF is held as a local blob URL only long enough for the browser
  download to start and complete.
- These requests go directly from your browser to X's CDN. The developer does
  not operate a server that receives them.
- The chosen files are saved to the location you select (single-format
  download with Save As) or to your browser's Downloads folder (Save all, and
  a single item when both formats are selected). If your browser is configured
  to ask where to save each file, the browser will prompt for each download.
- The popup remembers which format checkboxes you ticked in the extension's
  own local storage. That preference stays on your computer and is not
  uploaded.

### Permissions

| Permission | Purpose |
| --- | --- |
| `activeTab` | Read the active tab's URL to confirm it is an X page. |
| `scripting` | Inject the local scanner into an already-open X tab after install/update. |
| `downloads` | Save the selected media file through the browser. |
| `offscreen` | Run the bundled GIF encoder outside the popup and keep the locally generated blob URL available until its download starts. |
| Host access to `x.com`, `twitter.com`, `www.twitter.com` | Find GIF videos on X pages. |

The extension does not request access to any other website. Fetching the
selected original MP4 for GIF conversion goes to `video.twimg.com`, which
allows this cross-origin request; no extra host permission is needed.

### Third parties

The extension does not use the fxtwitter API or any other third-party API. It
only loads media from X's own CDN domains (`video.twimg.com`, `pbs.twimg.com`).
X's own privacy policy applies to your use of X. The bundled GIF encoder is
part of the extension package, runs locally and makes no network requests of
its own.

### Local scripts

The optional scripts in `scripts/` run on your computer. `fetch_x_gif.py`
contacts the third-party fxtwitter API to resolve a post URL that you supply;
that request is made by you directly and is subject to fxtwitter's own policies.
`convert_to_gif.py` and `verify_gif.py` work only with local files. The scripts
do not collect or transmit telemetry.

### Changes and contact

Changes to this policy will be recorded in this file and in the repository
history. For privacy questions, open an issue in the project's public
repository (without including sensitive information).

## 中文

### 扩展做什么

X GIF 提取器只在你主动点击扩展时扫描当前 X（x.com / twitter.com）页面，列出页面已经加载的 GIF 媒体，并在你点击保存按钮后从 X 的 CDN 下载原始媒体文件。如果你勾选了 **GIF（本地转换）**，扩展还会直接从 X 的 CDN 获取这份原始 MP4，并在你的电脑上把它转成真正的 GIF 后保存。

### 数据收集

- **不收集、不上传、不出售、不共享任何个人数据。**
- 没有统计、遥测、广告、崩溃报告或远程日志。
- 页面内容、推文文本、作者账号、Cookie、浏览历史和下载历史都不会发送给开发者或任何第三方。
- 不加载或执行任何远程代码，全部代码（包括 GIF 编码器）都随扩展包分发。

### 本地处理

- 在 X 页面上，扩展读取 `<video>` 元素及附近推文元数据，仅用于在弹窗中显示列表和生成下载文件名。
- 弹窗中的封面缩略图直接从 `https://pbs.twimg.com` 加载；原文件通过浏览器下载管理器直接从 `https://video.twimg.com` 下载。
- **GIF 转换在本地完成。** 当你请求 GIF 时，扩展的 offscreen 文档会直接从 `https://video.twimg.com` 获取所选原始 MP4，用浏览器自带的视频解码器解码每一帧，再由随扩展分发的 MIT 许可 `modern-gif` 编码器生成 GIF。MP4 字节和生成的 GIF 都留在浏览器内；生成的 GIF 只以本地 blob URL 的形式短暂保留，直到浏览器下载开始并完成。
- 这些请求由你的浏览器直接发往 X 的 CDN，开发者没有接收这些数据的服务器。
- 保存位置由你选择（只选一种格式时的单项“另存为”），或保存到浏览器默认下载目录（全部保存；单个条目同时勾选两种格式时也是如此）。如果浏览器开启了“下载前询问每个文件的保存位置”，浏览器会逐个询问。
- 弹窗在扩展自己的本地存储中记住你勾选的格式偏好。该偏好只保存在本机，不会上传。

### 权限

| 权限 | 用途 |
| --- | --- |
| `activeTab` | 读取当前标签页地址，确认是 X 页面。 |
| `scripting` | 安装/更新后，对已打开的 X 标签页注入本地扫描脚本。 |
| `downloads` | 通过浏览器保存所选媒体文件。 |
| `offscreen` | 在弹窗之外运行内置 GIF 编码器，并保留本地生成的 blob URL，直到下载开始。 |
| 访问 `x.com`、`twitter.com`、`www.twitter.com` | 在 X 页面中查找 GIF 视频。 |

扩展不请求访问任何其他网站。GIF 转换时获取所选原始 MP4 的请求发往 `video.twimg.com`，该 CDN 允许这种跨源请求，因此无需额外申请站点权限。

### 第三方

浏览器扩展不使用 fxtwitter API 或任何其他第三方 API，只从 X 自有 CDN 域名（`video.twimg.com`、`pbs.twimg.com`）加载媒体。你对 X 的使用适用 X 自己的隐私政策。内置 GIF 编码器是扩展包的一部分，只在本地运行，自身不发起任何网络请求。

### 本地脚本

`scripts/` 中的可选脚本在你自己的电脑上运行。`fetch_x_gif.py` 会使用你提供的帖子地址访问第三方 fxtwitter API，该请求由你直接发起，受 fxtwitter 自身政策约束。`convert_to_gif.py` 和 `verify_gif.py` 只处理本地文件，不收集或传输遥测数据。

### 变更与联系

本政策的变更会记录在本文件和仓库历史中。隐私相关问题请在本项目公开仓库提交 Issue（不要包含敏感信息）。
