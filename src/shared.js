/*
 * X GIF Extractor - shared helpers.
 *
 * Classic script (UMD): loaded by the MV3 content script, the popup and the
 * service worker (via importScripts), and also requirable from Node tests.
 * No DOM access happens at load time.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.XGifShared = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GIF_HOST = 'video.twimg.com';
  const GIF_PATH_RE = /^\/tweet_video\/([A-Za-z0-9_-]+)\.mp4$/;
  const POSTER_HOST = 'pbs.twimg.com';
  const POSTER_PATH_RE = /^\/tweet_video_thumb\/([A-Za-z0-9_-]+)\.(?:jpg|jpeg|png|webp)$/i;
  const X_HOSTS = new Set(['x.com', 'twitter.com', 'www.twitter.com']);
  const TWEET_URL_RE = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)(?:[/?#]|$)/i;
  const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
  const MEDIA_ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

  /**
   * Parse an X animated-GIF media URL.
   * X serves every "GIF" as H.264 MP4 from
   * https://video.twimg.com/tweet_video/<mediaId>.mp4
   *
   * @returns {{url: string, mediaId: string}|null}
   */
  function parseGifUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    let u;
    try {
      u = new URL(raw.trim());
    } catch (_) {
      return null;
    }
    if (u.protocol !== 'https:') return null;
    if (u.hostname !== GIF_HOST) return null;
    if (u.port && u.port !== '443') return null;
    if (u.username || u.password) return null;
    const match = GIF_PATH_RE.exec(u.pathname);
    if (!match) return null;
    return {
      url: `https://${GIF_HOST}/tweet_video/${match[1]}.mp4`,
      mediaId: match[1]
    };
  }

  function isSafePosterUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    let u;
    try {
      u = new URL(raw.trim());
    } catch (_) {
      return false;
    }
    return u.protocol === 'https:' &&
      u.hostname === POSTER_HOST &&
      !u.port &&
      !u.username &&
      !u.password &&
      POSTER_PATH_RE.test(u.pathname);
  }

  /**
   * Return a safe poster URL or derive X's standard thumbnail URL from the
   * media id.  Returns null if neither is possible.
   */
  function normalizePosterUrl(raw, mediaId) {
    if (isSafePosterUrl(raw)) {
      const u = new URL(raw.trim());
      return `https://${POSTER_HOST}${u.pathname}`;
    }
    if (typeof mediaId === 'string' && MEDIA_ID_RE.test(mediaId)) {
      return `https://${POSTER_HOST}/tweet_video_thumb/${mediaId}.jpg`;
    }
    return null;
  }

  function isXPageUrl(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return false;
    let u;
    try {
      u = new URL(raw.trim());
    } catch (_) {
      return false;
    }
    return u.protocol === 'https:' && X_HOSTS.has(u.hostname);
  }

  /**
   * Parse a tweet permalink such as https://x.com/user/status/123.
   */
  function parseTweetStatusUrl(raw) {
    if (typeof raw !== 'string') return null;
    const match = TWEET_URL_RE.exec(raw.trim());
    if (!match) return null;
    return {
      authorHandle: match[1],
      tweetId: match[2],
      url: `https://x.com/${match[1]}/status/${match[2]}`
    };
  }

  /**
   * Keep filenames plain ASCII so downloads work identically on Windows,
   * macOS and Linux.  Path separators and control characters are removed.
   */
  function sanitizeFilename(input, fallback) {
    let value = typeof input === 'string' ? input : '';
    if (typeof value.normalize === 'function') value = value.normalize('NFKC');
    value = value.replace(/[^A-Za-z0-9._-]+/g, '_');
    value = value.replace(/_+/g, '_');
    value = value.replace(/^[._-]+|[._-]+$/g, '');
    if (value.length > 96) value = value.slice(0, 96).replace(/[._-]+$/g, '');
    if (!value) {
      return typeof fallback === 'string' && fallback ? fallback : 'file';
    }
    return value;
  }

  function buildBaseFilename(item) {
    const safeItem = item && typeof item === 'object' ? item : {};
    const parsed = parseGifUrl(safeItem.url);
    const mediaId = parsed
      ? parsed.mediaId
      : sanitizeFilename(safeItem.mediaId, 'media');
    const author = HANDLE_RE.test(String(safeItem.authorHandle || ''))
      ? safeItem.authorHandle
      : 'unknown';
    const tweetId = /^\d{1,25}$/.test(String(safeItem.tweetId || ''))
      ? String(safeItem.tweetId)
      : 'no-tweet-id';
    return `X-GIF_${author}_${tweetId}_${mediaId}`;
  }

  function buildDownloadFilename(item) {
    return `${buildBaseFilename(item)}.mp4`;
  }

  function buildGifDownloadFilename(item) {
    return `${buildBaseFilename(item)}.gif`;
  }

  /**
   * Validate a download request arriving from the popup before the service
   * worker calls chrome.downloads.download.  The URL host/path is strictly
   * allow-listed and the filename is reduced to a safe basename ending in
   * .mp4 so a compromised page cannot turn this into an arbitrary download.
   */
  function validateDownloadRequest(message) {
    const parsed = parseGifUrl(message && message.url);
    if (!parsed) return { ok: false, error: 'URL_NOT_ALLOWED' };
    let filename = '';
    if (message && typeof message.filename === 'string') {
      filename = sanitizeFilename(message.filename, '');
    }
    if (!filename) filename = `X-GIF_${parsed.mediaId}.mp4`;
    if (!/\.mp4$/i.test(filename)) filename += '.mp4';
    return {
      ok: true,
      url: parsed.url,
      filename,
      saveAs: !!(message && message.saveAs === true)
    };
  }

  /**
   * Validate a "save as GIF" job request from the popup before it is
   * forwarded to the offscreen converter.  Only allow-listed X CDN media may
   * be fetched and only a safe basename ending in .gif may be requested.
   */
  function validateGifJobRequest(message) {
    const parsed = parseGifUrl(message && message.url);
    if (!parsed) return { ok: false, error: 'URL_NOT_ALLOWED' };
    let filename = '';
    if (message && typeof message.filename === 'string') {
      filename = sanitizeFilename(message.filename, '');
    }
    if (!filename) filename = `X-GIF_${parsed.mediaId}.gif`;
    if (!/\.gif$/i.test(filename)) filename += '.gif';
    return {
      ok: true,
      url: parsed.url,
      filename,
      saveAs: !!(message && message.saveAs === true)
    };
  }

  /**
   * Validate the blob URL produced by the extension's own offscreen document
   * before the service worker starts the local GIF download.  Only blob URLs
   * from this extension's origin are accepted; arbitrary data/http URLs are
   * rejected here.
   */
  function validateLocalGifDownloadRequest(message, extensionId) {
    const blobUrl = message && message.blobUrl;
    const prefix = typeof extensionId === 'string' && extensionId
      ? `blob:chrome-extension://${extensionId}/`
      : '';
    if (!prefix || typeof blobUrl !== 'string' ||
        !blobUrl.startsWith(prefix) || blobUrl.length > 2048) {
      return { ok: false, error: 'URL_NOT_ALLOWED' };
    }
    let filename = '';
    if (message && typeof message.filename === 'string') {
      filename = sanitizeFilename(message.filename, '');
    }
    if (!filename) filename = 'X-GIF.gif';
    if (!/\.gif$/i.test(filename)) filename += '.gif';
    return {
      ok: true,
      url: blobUrl,
      filename,
      saveAs: !!(message && message.saveAs === true)
    };
  }

  function isGifBytes(bytes) {
    if (!bytes || typeof bytes.length !== 'number' || bytes.length < 6) return false;
    const a = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
    const b = String.fromCharCode(bytes[3], bytes[4], bytes[5]);
    return a === 'GIF' && (b === '87a' || b === '89a');
  }

  /**
   * Build per-frame GIF delays (milliseconds, multiples of 10) so the sum
   * tracks frameCount / fps as closely as GIF's centisecond precision allows.
   */
  function computeGifFrameDelays(frameCount, fps) {
    const count = Math.max(0, Math.floor(Number(frameCount) || 0));
    const rate = Number.isFinite(fps) && fps > 0 ? fps : 15;
    const delays = [];
    let previous = 0;
    for (let i = 1; i <= count; i += 1) {
      const centiseconds = Math.round((i * 100) / rate);
      delays.push((centiseconds - previous) * 10);
      previous = centiseconds;
    }
    return delays;
  }

  /**
   * Popup format preference helpers.  A missing key means the historical
   * default (MP4 only); an explicit empty selection is stored as "none".
   */
  function parseFormatPreference(raw) {
    if (raw === null || raw === undefined) return { mp4: true, gif: false };
    const tokens = String(raw).toLowerCase().split(',').map((part) => part.trim());
    return {
      mp4: tokens.includes('mp4'),
      gif: tokens.includes('gif')
    };
  }

  function serializeFormatPreference(selection) {
    const tokens = [];
    if (selection && selection.mp4 === true) tokens.push('mp4');
    if (selection && selection.gif === true) tokens.push('gif');
    return tokens.length ? tokens.join(',') : 'none';
  }

  function normalizeText(raw) {
    if (typeof raw !== 'string') return '';
    return raw.replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  /**
   * Normalize one scanned item.  Used both by the content script output and
   * again by the popup before display/download.
   */
  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const parsed = parseGifUrl(raw.url);
    if (!parsed) return null;
    const tweet = parseTweetStatusUrl(raw.tweetUrl);
    let authorHandle = null;
    if (HANDLE_RE.test(String(raw.authorHandle || '')) && raw.authorHandle !== 'i') {
      authorHandle = raw.authorHandle;
    } else if (tweet && tweet.authorHandle !== 'i') {
      authorHandle = tweet.authorHandle;
    }
    const width = Number(raw.width);
    const height = Number(raw.height);
    return {
      mediaId: parsed.mediaId,
      url: parsed.url,
      posterUrl: normalizePosterUrl(raw.posterUrl, parsed.mediaId),
      tweetUrl: tweet ? tweet.url : null,
      tweetId: tweet ? tweet.tweetId : null,
      authorHandle,
      text: normalizeText(raw.text),
      width: Number.isFinite(width) && width > 0 ? Math.round(width) : null,
      height: Number.isFinite(height) && height > 0 ? Math.round(height) : null
    };
  }

  function absoluteUrl(href, base) {
    if (typeof href !== 'string' || !href) return '';
    try {
      return new URL(href, base || 'https://x.com').href;
    } catch (_) {
      return '';
    }
  }

  /**
   * Extract GIF metadata for one <video> element.
   * Works with the real DOM and with plain test doubles.
   */
  function extractItemFromVideo(video, pageUrl) {
    if (!video || typeof video !== 'object') return null;

    const candidates = [];
    if (typeof video.currentSrc === 'string' && video.currentSrc) candidates.push(video.currentSrc);
    if (typeof video.src === 'string' && video.src) candidates.push(video.src);
    if (typeof video.getAttribute === 'function') {
      const attrSrc = video.getAttribute('src');
      if (attrSrc) candidates.push(attrSrc);
    }
    if (typeof video.querySelectorAll === 'function') {
      let sources = [];
      try {
        sources = Array.from(video.querySelectorAll('source'));
      } catch (_) {
        sources = [];
      }
      for (const source of sources) {
        if (!source) continue;
        if (typeof source.src === 'string' && source.src) candidates.push(source.src);
        else if (typeof source.getAttribute === 'function') {
          const src = source.getAttribute('src');
          if (src) candidates.push(src);
        }
      }
    }

    let parsed = null;
    for (const candidate of candidates) {
      parsed = parseGifUrl(absoluteUrl(candidate, pageUrl));
      if (parsed) break;
    }
    if (!parsed) return null;

    let article = null;
    if (typeof video.closest === 'function') {
      try {
        article = video.closest('article[data-testid="tweet"]');
      } catch (_) {
        article = null;
      }
    }

    let tweet = null;
    let text = '';
    let authorHandle = null;

    if (article && typeof article.querySelectorAll === 'function') {
      let firstStatus = '';
      let timedStatus = '';
      const anchors = Array.from(article.querySelectorAll('a[href]'));
      for (const anchor of anchors) {
        if (!anchor || typeof anchor.getAttribute !== 'function') continue;
        const href = absoluteUrl(anchor.getAttribute('href'), pageUrl);
        if (!parseTweetStatusUrl(href)) continue;
        if (!firstStatus) firstStatus = href;
        let hasTime = false;
        if (typeof anchor.querySelector === 'function') {
          try {
            hasTime = !!anchor.querySelector('time');
          } catch (_) {
            hasTime = false;
          }
        }
        if (hasTime) {
          timedStatus = href;
          break;
        }
      }
      tweet = parseTweetStatusUrl(timedStatus || firstStatus);
      if (tweet && tweet.authorHandle !== 'i') authorHandle = tweet.authorHandle;

      if (!authorHandle && typeof article.querySelector === 'function') {
        let userBlock = null;
        try {
          userBlock = article.querySelector('[data-testid="User-Name"]');
        } catch (_) {
          userBlock = null;
        }
        if (userBlock && typeof userBlock.querySelectorAll === 'function') {
          for (const anchor of Array.from(userBlock.querySelectorAll('a[href]'))) {
            if (!anchor || typeof anchor.getAttribute !== 'function') continue;
            const href = anchor.getAttribute('href') || '';
            const abs = absoluteUrl(href, pageUrl);
            let candidate = '';
            try {
              const parsedUrl = new URL(abs);
              if (parsedUrl.hostname === 'x.com' || parsedUrl.hostname === 'twitter.com' || parsedUrl.hostname === 'www.twitter.com') {
                candidate = parsedUrl.pathname.replace(/^\/+|\/+$/g, '');
              }
            } catch (_) {
              candidate = '';
            }
            if (HANDLE_RE.test(candidate)) {
              authorHandle = candidate;
              break;
            }
          }
        }
      }

      if (typeof article.querySelector === 'function') {
        try {
          const textEl = article.querySelector('[data-testid="tweetText"]');
          if (textEl) {
            const rawText = (typeof textEl.innerText === 'string' && textEl.innerText) ||
              (typeof textEl.textContent === 'string' ? textEl.textContent : '');
            text = normalizeText(rawText);
          }
        } catch (_) {
          text = '';
        }
      }
    }

    const width = Number(video.videoWidth);
    const height = Number(video.videoHeight);

    return normalizeItem({
      url: parsed.url,
      mediaId: parsed.mediaId,
      posterUrl: video.poster || null,
      tweetUrl: tweet ? tweet.url : null,
      authorHandle,
      text,
      width: Number.isFinite(width) && width > 0 ? width : null,
      height: Number.isFinite(height) && height > 0 ? height : null
    });
  }

  /**
   * Scan a document for loaded X GIF videos.  X lazy-loads media, so only
   * GIFs that the page has already rendered are returned.
   */
  function scanDocument(doc, pageUrl) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    let videos = [];
    try {
      videos = Array.from(doc.querySelectorAll('video'));
    } catch (_) {
      return [];
    }
    const seen = new Set();
    const items = [];
    for (const video of videos) {
      const item = extractItemFromVideo(video, pageUrl || (doc.location && doc.location.href));
      if (!item) continue;
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      items.push(item);
    }
    return items;
  }

  return {
    GIF_HOST,
    parseGifUrl,
    isSafePosterUrl,
    normalizePosterUrl,
    isXPageUrl,
    parseTweetStatusUrl,
    sanitizeFilename,
    buildBaseFilename,
    buildDownloadFilename,
    buildGifDownloadFilename,
    validateDownloadRequest,
    validateGifJobRequest,
    validateLocalGifDownloadRequest,
    isGifBytes,
    computeGifFrameDelays,
    parseFormatPreference,
    serializeFormatPreference,
    normalizeItem,
    extractItemFromVideo,
    scanDocument
  };
});
