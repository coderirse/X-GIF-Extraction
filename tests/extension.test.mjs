import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const shared = require('../src/shared.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const SAMPLE_URL = 'https://video.twimg.com/tweet_video/Hap14KKbwAAqwo_.mp4';
const SAMPLE_ID = 'Hap14KKbwAAqwo_';
const SAMPLE_TWEET = 'https://x.com/SteveForgeLab/status/2138099067272167632';

test('parseGifUrl accepts the canonical X GIF media URL', () => {
  assert.deepEqual(shared.parseGifUrl(SAMPLE_URL), { url: SAMPLE_URL, mediaId: SAMPLE_ID });
});

test('parseGifUrl strips query/hash and normalizes relative URLs', () => {
  assert.deepEqual(
    shared.parseGifUrl(`${SAMPLE_URL}?tag=12#frag`),
    { url: SAMPLE_URL, mediaId: SAMPLE_ID }
  );
  assert.equal(shared.parseGifUrl('/tweet_video/abc.mp4'), null);
});

test('parseGifUrl rejects unsafe or non-GIF URLs', () => {
  const rejected = [
    'http://video.twimg.com/tweet_video/abc.mp4',
    'https://video.twimg.com.evil.example/tweet_video/abc.mp4',
    'https://evil.example/tweet_video/abc.mp4',
    'https://video.twimg.com/ext_tw_video/abc.mp4',
    'https://video.twimg.com/amplify_video/abc.mp4',
    'https://video.twimg.com/tweet_video/abc.m3u8',
    'https://video.twimg.com/tweet_video/../secret.mp4',
    'https://video.twimg.com/tweet_video/a/b.mp4',
    'https://user:pass@video.twimg.com/tweet_video/abc.mp4',
    'https://video.twimg.com:8443/tweet_video/abc.mp4',
    'javascript:alert(1)',
    'blob:https://x.com/1234',
    '',
    null,
    42
  ];
  for (const url of rejected) {
    assert.equal(shared.parseGifUrl(url), null, `expected rejection for ${String(url)}`);
  }
});

test('parseTweetStatusUrl normalizes x.com/twitter.com permalinks', () => {
  assert.deepEqual(shared.parseTweetStatusUrl(SAMPLE_TWEET), {
    authorHandle: 'SteveForgeLab',
    tweetId: '2138099067272167632',
    url: SAMPLE_TWEET
  });
  assert.deepEqual(
    shared.parseTweetStatusUrl('https://twitter.com/some_user/status/123?s=20'),
    { authorHandle: 'some_user', tweetId: '123', url: 'https://x.com/some_user/status/123' }
  );
  assert.equal(shared.parseTweetStatusUrl('https://example.com/a/status/123'), null);
  assert.equal(shared.parseTweetStatusUrl('javascript:alert(1)'), null);
});

test('isXPageUrl only accepts supported X hosts over https', () => {
  assert.equal(shared.isXPageUrl('https://x.com/home'), true);
  assert.equal(shared.isXPageUrl('https://twitter.com/SteveForgeLab'), true);
  assert.equal(shared.isXPageUrl('http://x.com/home'), false);
  assert.equal(shared.isXPageUrl('https://x.com.evil.example/'), false);
  assert.equal(shared.isXPageUrl('https://example.com/'), false);
  assert.equal(shared.isXPageUrl(undefined), false);
});

test('sanitizeFilename removes path traversal and unsafe characters', () => {
  assert.equal(shared.sanitizeFilename('../../etc/passwd', 'fallback'), 'etc_passwd');
  assert.equal(shared.sanitizeFilename('a b*c?.mp4', 'fallback'), 'a_b_c_.mp4');
  assert.equal(shared.sanitizeFilename('', 'fallback'), 'fallback');
  assert.equal(shared.sanitizeFilename('...', 'fallback'), 'fallback');
  assert.equal(shared.sanitizeFilename('中文 名称'), 'file');
});

test('buildDownloadFilename produces the documented pattern', () => {
  assert.equal(
    shared.buildDownloadFilename({
      url: SAMPLE_URL,
      authorHandle: 'SteveForgeLab',
      tweetId: '2138099067272167632'
    }),
    'X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4'
  );
  assert.equal(
    shared.buildDownloadFilename({ url: SAMPLE_URL }),
    'X-GIF_unknown_no-tweet-id_Hap14KKbwAAqwo_.mp4'
  );
  assert.equal(
    shared.buildDownloadFilename({ url: SAMPLE_URL, authorHandle: '../evil', tweetId: 'abc' }),
    'X-GIF_unknown_no-tweet-id_Hap14KKbwAAqwo_.mp4'
  );
});

test('buildGifDownloadFilename swaps the extension for the same safe basename', () => {
  assert.equal(
    shared.buildGifDownloadFilename({
      url: SAMPLE_URL,
      authorHandle: 'SteveForgeLab',
      tweetId: '2138099067272167632'
    }),
    'X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.gif'
  );
  assert.equal(
    shared.buildGifDownloadFilename({ url: SAMPLE_URL }),
    'X-GIF_unknown_no-tweet-id_Hap14KKbwAAqwo_.gif'
  );
  assert.equal(
    shared.buildGifDownloadFilename({ url: SAMPLE_URL, authorHandle: '../evil', tweetId: 'abc' }),
    'X-GIF_unknown_no-tweet-id_Hap14KKbwAAqwo_.gif'
  );
});

test('normalizePosterUrl accepts only pbs.twimg.com thumbnails and falls back by media id', () => {
  assert.equal(
    shared.normalizePosterUrl('https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_.jpg?name=small', SAMPLE_ID),
    'https://pbs.twimg.com/tweet_video_thumb/Hap14KKbwAAqwo_.jpg'
  );
  assert.equal(
    shared.normalizePosterUrl('https://evil.example/tweet_video_thumb/x.jpg', SAMPLE_ID),
    `https://pbs.twimg.com/tweet_video_thumb/${SAMPLE_ID}.jpg`
  );
  assert.equal(
    shared.normalizePosterUrl('https://evil.example/tweet_video_thumb/x.jpg', '../../bad'),
    null
  );
  assert.equal(
    shared.normalizePosterUrl('https://pbs.twimg.com/tweet_video_thumb/x.jpg', '../../bad'),
    'https://pbs.twimg.com/tweet_video_thumb/x.jpg'
  );
});

test('validateDownloadRequest enforces the CDN allow-list and safe filename', () => {
  const good = shared.validateDownloadRequest({
    url: `${SAMPLE_URL}?tag=12`,
    filename: 'X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4',
    saveAs: true
  });
  assert.deepEqual(good, {
    ok: true,
    url: SAMPLE_URL,
    filename: 'X-GIF_SteveForgeLab_2138099067272167632_Hap14KKbwAAqwo_.mp4',
    saveAs: true
  });

  const noName = shared.validateDownloadRequest({ url: SAMPLE_URL, saveAs: 'yes' });
  assert.equal(noName.ok, true);
  assert.equal(noName.filename, `X-GIF_${SAMPLE_ID}.mp4`);
  assert.equal(noName.saveAs, false);

  const traversal = shared.validateDownloadRequest({
    url: SAMPLE_URL,
    filename: '../../Startup/evil.exe'
  });
  assert.equal(traversal.ok, true);
  assert.equal(traversal.filename.includes('..'), false);
  assert.equal(traversal.filename.includes('/'), false);
  assert.equal(traversal.filename.includes('\\'), false);
  assert.match(traversal.filename, /\.mp4$/);

  const noExt = shared.validateDownloadRequest({ url: SAMPLE_URL, filename: 'my-gif' });
  assert.equal(noExt.filename, 'my-gif.mp4');

  for (const url of [
    'https://evil.example/tweet_video/abc.mp4',
    'http://video.twimg.com/tweet_video/abc.mp4',
    'https://video.twimg.com/ext_tw_video/abc.mp4'
  ]) {
    assert.deepEqual(shared.validateDownloadRequest({ url }), { ok: false, error: 'URL_NOT_ALLOWED' });
  }
});

test('validateGifJobRequest only accepts X CDN URLs and .gif basenames', () => {
  const good = shared.validateGifJobRequest({
    url: `${SAMPLE_URL}?tag=12`,
    filename: 'X-GIF_a.gif',
    saveAs: 'yes'
  });
  assert.deepEqual(good, {
    ok: true,
    url: SAMPLE_URL,
    filename: 'X-GIF_a.gif',
    saveAs: false
  });

  const fallback = shared.validateGifJobRequest({ url: SAMPLE_URL });
  assert.equal(fallback.ok, true);
  assert.equal(fallback.filename, `X-GIF_${SAMPLE_ID}.gif`);

  const traversal = shared.validateGifJobRequest({
    url: SAMPLE_URL,
    filename: '../../evil.mp4'
  });
  assert.equal(traversal.filename, 'evil.mp4.gif');
  assert.equal(traversal.filename.includes('..'), false);
  assert.equal(traversal.filename.includes('/'), false);
  assert.equal(traversal.filename.includes('\\'), false);
  assert.match(traversal.filename, /\.gif$/);

  const noExt = shared.validateGifJobRequest({ url: SAMPLE_URL, filename: 'my-gif' });
  assert.equal(noExt.filename, 'my-gif.gif');

  for (const url of [
    'https://evil.example/tweet_video/abc.mp4',
    'http://video.twimg.com/tweet_video/abc.mp4',
    'https://video.twimg.com/amplify_video/abc.mp4',
    'blob:chrome-extension://abc/123'
  ]) {
    assert.deepEqual(shared.validateGifJobRequest({ url }), { ok: false, error: 'URL_NOT_ALLOWED' });
  }
});

test('validateLocalGifDownloadRequest accepts only this extension blob origin', () => {
  const blobUrl = 'blob:chrome-extension://abcdefghijklmnop/1234-5678';
  const extensionId = 'abcdefghijklmnop';
  assert.deepEqual(
    shared.validateLocalGifDownloadRequest(
      { blobUrl, filename: 'X-GIF_test.gif', saveAs: true },
      extensionId
    ),
    { ok: true, url: blobUrl, filename: 'X-GIF_test.gif', saveAs: true }
  );

  const rejected = [
    ['https://evil.example/a.gif', extensionId],
    ['data:image/gif;base64,R0lGODlhAQABAAAAACw=', extensionId],
    ['blob:https://x.com/1234', extensionId],
    ['blob:chrome-extension://other/1', extensionId],
    [blobUrl, ''],
    [blobUrl, null],
    [null, extensionId]
  ];
  for (const [url, id] of rejected) {
    assert.deepEqual(
      shared.validateLocalGifDownloadRequest({ blobUrl: url, filename: 'a.gif' }, id),
      { ok: false, error: 'URL_NOT_ALLOWED' }
    );
  }

  const traversal = shared.validateLocalGifDownloadRequest(
    { blobUrl, filename: '../../evil.exe' },
    extensionId
  );
  assert.equal(traversal.ok, true);
  assert.equal(traversal.filename, 'evil.exe.gif');
  assert.equal(traversal.filename.includes('..'), false);
  assert.equal(traversal.filename.includes('/'), false);
  assert.equal(traversal.filename.includes('\\'), false);

  assert.equal(
    shared.validateLocalGifDownloadRequest({ blobUrl }, extensionId).filename,
    'X-GIF.gif'
  );
});

test('isGifBytes only accepts GIF87a and GIF89a signatures', () => {
  const encoder = new TextEncoder();
  assert.equal(shared.isGifBytes(encoder.encode('GIF89a\x01\x00\x01\x00')), true);
  assert.equal(shared.isGifBytes(encoder.encode('GIF87a\x01\x00\x01\x00')), true);
  assert.equal(shared.isGifBytes(encoder.encode('GIF90a\x01\x00\x01\x00')), false);
  assert.equal(shared.isGifBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), false);
  assert.equal(shared.isGifBytes(new Uint8Array(2)), false);
  assert.equal(shared.isGifBytes(null), false);
});

test('computeGifFrameDelays keeps total duration at GIF centisecond precision', () => {
  const delays = shared.computeGifFrameDelays(120, 15);
  assert.equal(delays.length, 120);
  assert.equal(delays.reduce((sum, value) => sum + value, 0), 8000);
  assert.ok(delays.every((value) => value % 10 === 0 && (value === 60 || value === 70)));
  assert.deepEqual(shared.computeGifFrameDelays(0, 15), []);
  assert.equal(
    shared.computeGifFrameDelays(30, 15).reduce((sum, value) => sum + value, 0),
    2000
  );
});

test('format preference helpers distinguish default, explicit selection and none', () => {
  assert.deepEqual(shared.parseFormatPreference(null), { mp4: true, gif: false });
  assert.deepEqual(shared.parseFormatPreference('gif'), { mp4: false, gif: true });
  assert.deepEqual(shared.parseFormatPreference('MP4, gif'), { mp4: true, gif: true });
  assert.deepEqual(shared.parseFormatPreference('none'), { mp4: false, gif: false });
  assert.deepEqual(shared.parseFormatPreference('bogus'), { mp4: false, gif: false });
  assert.equal(shared.serializeFormatPreference({ mp4: true, gif: false }), 'mp4');
  assert.equal(shared.serializeFormatPreference({ mp4: false, gif: true }), 'gif');
  assert.equal(shared.serializeFormatPreference({ mp4: true, gif: true }), 'mp4,gif');
  assert.equal(shared.serializeFormatPreference({ mp4: false, gif: false }), 'none');
});

test('normalizeItem rejects invalid media and fills missing fields', () => {
  assert.equal(shared.normalizeItem({ url: 'https://evil.example/a.mp4' }), null);
  assert.equal(shared.normalizeItem(null), null);

  const item = shared.normalizeItem({
    url: SAMPLE_URL,
    tweetUrl: SAMPLE_TWEET,
    text: '  如何保存GIF啊\n第二行  ',
    width: '480',
    height: 640.4
  });
  assert.equal(item.mediaId, SAMPLE_ID);
  assert.equal(item.posterUrl, `https://pbs.twimg.com/tweet_video_thumb/${SAMPLE_ID}.jpg`);
  assert.equal(item.tweetUrl, SAMPLE_TWEET);
  assert.equal(item.tweetId, '2138099067272167632');
  assert.equal(item.authorHandle, 'SteveForgeLab');
  assert.equal(item.text, '如何保存GIF啊 第二行');
  assert.equal(item.width, 480);
  assert.equal(item.height, 640);

  const fallbackAuthor = shared.normalizeItem({
    url: SAMPLE_URL,
    authorHandle: '../evil',
    tweetUrl: SAMPLE_TWEET
  });
  assert.equal(fallbackAuthor.authorHandle, 'SteveForgeLab');
});

function makeAnchor(href, { hasTime = false } = {}) {
  return {
    getAttribute: (name) => (name === 'href' ? href : null),
    querySelector: (selector) => (selector === 'time' && hasTime ? { tagName: 'TIME' } : null)
  };
}

function makeArticle({
  statusHref = SAMPLE_TWEET,
  timed = true,
  handle = 'SteveForgeLab',
  text = '如何保存GIF啊'
} = {}) {
  const anchors = [makeAnchor(statusHref, { hasTime: timed })];
  const profileAnchors = [makeAnchor(`/${handle}`)];
  return {
    querySelectorAll: (selector) => (selector === 'a[href]' ? anchors : []),
    querySelector: (selector) => {
      if (selector === '[data-testid="User-Name"]') {
        return { querySelectorAll: (inner) => (inner === 'a[href]' ? profileAnchors : []) };
      }
      if (selector === '[data-testid="tweetText"]') return { innerText: text };
      return null;
    }
  };
}

function makeVideo({ src, poster = '', article = null, width = 480, height = 640, sources = [] } = {}) {
  return {
    currentSrc: src || '',
    src: src || '',
    poster,
    videoWidth: width,
    videoHeight: height,
    closest: (selector) => (selector === 'article[data-testid="tweet"]' ? article : null),
    querySelectorAll: (selector) => (selector === 'source' ? sources : [])
  };
}

test('scanDocument extracts GIFs, metadata, poster and ignores other videos', () => {
  const article = makeArticle();
  const videos = [
    makeVideo({
      src: SAMPLE_URL,
      poster: `https://pbs.twimg.com/tweet_video_thumb/${SAMPLE_ID}.jpg`,
      article
    }),
    makeVideo({ src: SAMPLE_URL, article }), // duplicate
    makeVideo({ src: 'https://video.twimg.com/amplify_video/123/676.mp4', article }),
    makeVideo({ src: 'https://video.twimg.com/ext_tw_video/123/pu/vid/640x360/a.mp4', article })
  ];
  const doc = { querySelectorAll: (selector) => (selector === 'video' ? videos : []) };
  const items = shared.scanDocument(doc, 'https://x.com/home');
  assert.equal(items.length, 1);
  assert.deepEqual(items[0], {
    mediaId: SAMPLE_ID,
    url: SAMPLE_URL,
    posterUrl: `https://pbs.twimg.com/tweet_video_thumb/${SAMPLE_ID}.jpg`,
    tweetUrl: SAMPLE_TWEET,
    tweetId: '2138099067272167632',
    authorHandle: 'SteveForgeLab',
    text: '如何保存GIF啊',
    width: 480,
    height: 640
  });
});

test('scanDocument handles <source> children and /i/status links with profile fallback', () => {
  const article = makeArticle({
    statusHref: '/i/status/123456789',
    timed: false,
    handle: 'FallbackUser',
    text: ''
  });
  const videos = [
    makeVideo({
      src: '',
      article,
      sources: [{ src: 'https://video.twimg.com/tweet_video/OnlySource_.mp4' }],
      width: 0,
      height: 0
    })
  ];
  const doc = { querySelectorAll: (selector) => (selector === 'video' ? videos : []) };
  const items = shared.scanDocument(doc, 'https://x.com/home');
  assert.equal(items.length, 1);
  assert.equal(items[0].url, 'https://video.twimg.com/tweet_video/OnlySource_.mp4');
  assert.equal(items[0].authorHandle, 'FallbackUser');
  assert.equal(items[0].tweetUrl, 'https://x.com/i/status/123456789');
  assert.equal(items[0].tweetId, '123456789');
  assert.equal(items[0].width, null);
  assert.equal(items[0].height, null);
  assert.equal(items[0].posterUrl, 'https://pbs.twimg.com/tweet_video_thumb/OnlySource_.jpg');
});

test('scanDocument tolerates missing articles and empty documents', () => {
  const videos = [makeVideo({ src: SAMPLE_URL, article: null })];
  const doc = { querySelectorAll: (selector) => (selector === 'video' ? videos : []) };
  const items = shared.scanDocument(doc);
  assert.equal(items.length, 1);
  assert.equal(items[0].tweetUrl, null);
  assert.equal(items[0].authorHandle, null);
  assert.deepEqual(shared.scanDocument(null), []);
  assert.deepEqual(shared.scanDocument({ querySelectorAll: () => [] }), []);
});

test('manifest is a valid MV3 extension and references existing files', () => {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.default_locale, 'zh_CN');
  assert.ok(manifest.permissions.includes('downloads'));
  assert.ok(manifest.permissions.includes('offscreen'));
  assert.ok(Number(manifest.minimum_chrome_version) >= 116);
  assert.equal(manifest.background.service_worker, 'src/background.js');
  assert.equal(manifest.action.default_popup, 'src/popup.html');
  assert.equal(existsSync(path.join(ROOT, manifest.background.service_worker)), true);
  assert.equal(existsSync(path.join(ROOT, manifest.action.default_popup)), true);
  for (const icon of Object.values(manifest.icons)) {
    assert.equal(existsSync(path.join(ROOT, icon)), true, `missing icon ${icon}`);
  }
  for (const script of manifest.content_scripts[0].js) {
    assert.equal(existsSync(path.join(ROOT, script)), true, `missing content script ${script}`);
  }
  for (const host of manifest.host_permissions) {
    assert.match(host, /^https:\/\/[^/]+\/\*$/);
  }
});

test('popup assets exist and locales share the same message keys', () => {
  const html = readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8');
  for (const asset of ['popup.css', 'shared.js', 'popup.js']) {
    assert.ok(html.includes(asset), `popup.html should reference ${asset}`);
    assert.equal(existsSync(path.join(ROOT, 'src', asset)), true, `missing src/${asset}`);
  }
  const zh = JSON.parse(readFileSync(path.join(ROOT, '_locales/zh_CN/messages.json'), 'utf8'));
  const en = JSON.parse(readFileSync(path.join(ROOT, '_locales/en/messages.json'), 'utf8'));
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const [key, value] of Object.entries(zh)) {
    assert.equal(typeof value.message, 'string', `${key} should have a message`);
    assert.ok(value.message.length > 0, `${key} should not be empty`);
  }
});

test('offscreen converter assets and bundled encoder are present', () => {
  const html = readFileSync(path.join(ROOT, 'src/offscreen.html'), 'utf8');
  for (const asset of ['shared.js', 'gif-converter.js', 'offscreen.js', 'modern-gif.js']) {
    assert.ok(html.includes(asset), `offscreen.html should reference ${asset}`);
  }
  for (const asset of [
    'src/offscreen.html',
    'src/offscreen.js',
    'src/gif-converter.js',
    'vendor/modern-gif/modern-gif.js',
    'vendor/modern-gif/LICENSE-modern-gif.txt',
    'vendor/modern-gif/LICENSE-modern-palette.txt',
    'vendor/modern-gif/NOTICE.md'
  ]) {
    assert.equal(existsSync(path.join(ROOT, asset)), true, `missing ${asset}`);
  }
  const popupHtml = readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8');
  assert.ok(popupHtml.includes('id="format-mp4"'));
  assert.ok(popupHtml.includes('id="format-gif"'));
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(pkg.version.startsWith('0.'));
});
