/*
 * X GIF Extractor - MV3 service worker.
 *
 * The popup never passes an arbitrary URL to chrome.downloads directly:
 * every original-media request is re-validated here against the X GIF CDN
 * allow-list.  GIF conversion runs in an offscreen document; the only local
 * URL this worker will download is a blob URL created by that document.
 */
importScripts('shared.js');

const shared = globalThis.XGifShared;
const OFFSCREEN_PATH = 'src/offscreen.html';
const OFFSCREEN_TARGET = 'xgif-offscreen';
const IDLE_CLOSE_MS = 30000;
const JOB_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const pendingBlobDownloads = new Map(); // downloadId -> blobUrl
let idleCloseTimer = 0;
let offscreenEnsurePromise = null;

function errorMessage(error, fallback) {
  return error && error.message ? error.message : fallback;
}

function broadcast(message) {
  try {
    const result = chrome.runtime.sendMessage(message);
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch (_) {
    // No listener (for example the popup was closed); safe to ignore.
  }
}

function isOffscreenSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id || typeof sender.url !== 'string') {
    return false;
  }
  return sender.url === chrome.runtime.getURL(OFFSCREEN_PATH);
}

async function hasOffscreenDocument() {
  if (!chrome.offscreen || typeof chrome.offscreen.hasDocument !== 'function') return false;
  try {
    return await chrome.offscreen.hasDocument();
  } catch (_) {
    return false;
  }
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) return;
  if (!offscreenEnsurePromise) {
    offscreenEnsurePromise = (async () => {
      try {
        await chrome.offscreen.createDocument({
          url: OFFSCREEN_PATH,
          reasons: ['BLOBS'],
          justification:
            'Decode the selected X GIF video, encode a GIF locally, and keep its blob URL alive until the browser download completes.'
        });
      } catch (error) {
        // Another context may have created the single allowed document first.
        if (!(await hasOffscreenDocument())) throw error;
      }
    })().finally(() => {
      offscreenEnsurePromise = null;
    });
  }
  await offscreenEnsurePromise;
}

function cancelIdleClose() {
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = 0;
  }
}

function scheduleIdleClose() {
  cancelIdleClose();
  idleCloseTimer = setTimeout(async function () {
    idleCloseTimer = 0;
    if (pendingBlobDownloads.size > 0) return;
    try {
      if (await hasOffscreenDocument()) await chrome.offscreen.closeDocument();
    } catch (_) {
      // The document may already be gone; nothing else to clean up.
    }
  }, IDLE_CLOSE_MS);
}

async function forwardGifJob(job) {
  cancelIdleClose();
  await ensureOffscreenDocument();
  cancelIdleClose();
  const message = { target: OFFSCREEN_TARGET, type: 'OFFSCREEN_GIF_JOB', job };
  let response = null;
  try {
    response = await chrome.runtime.sendMessage(message);
  } catch (_) {
    response = null;
  }
  if (!response || response.ok !== true) {
    // The offscreen document may have been closing; recreate and retry once.
    await ensureOffscreenDocument();
    cancelIdleClose();
    response = await chrome.runtime.sendMessage(message);
  }
  return response;
}

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (!message || typeof message.type !== 'string') return undefined;

  if (message.type === 'DOWNLOAD_GIF') {
    const request = shared.validateDownloadRequest(message);
    if (!request.ok) {
      sendResponse({ ok: false, error: request.error });
      return false;
    }

    try {
      chrome.downloads.download(
        {
          url: request.url,
          filename: request.filename,
          saveAs: request.saveAs,
          conflictAction: 'uniquify'
        },
        function (downloadId) {
          const lastError = chrome.runtime.lastError;
          if (lastError || typeof downloadId !== 'number') {
            sendResponse({
              ok: false,
              error: lastError && lastError.message ? lastError.message : 'DOWNLOAD_FAILED'
            });
          } else {
            sendResponse({ ok: true, downloadId, filename: request.filename });
          }
        }
      );
    } catch (error) {
      sendResponse({
        ok: false,
        error: errorMessage(error, 'DOWNLOAD_FAILED')
      });
      return false;
    }

    return true;
  }

  if (message.type === 'SAVE_GIF') {
    if (!sender || sender.tab || sender.id !== chrome.runtime.id) {
      sendResponse({ ok: false, error: 'INVALID_SENDER' });
      return false;
    }
    if (typeof message.jobId !== 'string' || !JOB_ID_RE.test(message.jobId)) {
      sendResponse({ ok: false, error: 'INVALID_JOB' });
      return false;
    }
    const request = shared.validateGifJobRequest(message);
    if (!request.ok) {
      sendResponse({ ok: false, error: request.error });
      return false;
    }

    const job = {
      jobId: message.jobId,
      url: request.url,
      filename: request.filename,
      saveAs: request.saveAs
    };
    forwardGifJob(job).then(function (response) {
      if (response && response.ok === true) {
        sendResponse({ ok: true, accepted: true, jobId: job.jobId });
      } else {
        sendResponse({
          ok: false,
          error: response && response.error ? response.error : 'OFFSCREEN_FAILED'
        });
      }
    }).catch(function (error) {
      sendResponse({ ok: false, error: errorMessage(error, 'OFFSCREEN_FAILED') });
    });
    return true;
  }

  if (message.type === 'OFFSCREEN_GIF_READY') {
    if (!isOffscreenSender(sender)) {
      sendResponse({ ok: false, error: 'INVALID_SENDER' });
      return false;
    }
    if (typeof message.jobId !== 'string' || !JOB_ID_RE.test(message.jobId)) {
      sendResponse({ ok: false, error: 'INVALID_JOB' });
      return false;
    }
    const request = shared.validateLocalGifDownloadRequest(message, chrome.runtime.id);
    if (!request.ok) {
      sendResponse({ ok: false, error: request.error });
      return false;
    }

    try {
      chrome.downloads.download(
        {
          url: request.url,
          filename: request.filename,
          saveAs: request.saveAs,
          conflictAction: 'uniquify'
        },
        function (downloadId) {
          const lastError = chrome.runtime.lastError;
          if (lastError || typeof downloadId !== 'number') {
            sendResponse({
              ok: false,
              error: lastError && lastError.message ? lastError.message : 'DOWNLOAD_FAILED'
            });
            return;
          }
          pendingBlobDownloads.set(downloadId, request.url);
          broadcast({
            type: 'GIF_JOB_COMPLETE',
            jobId: message.jobId,
            ok: true,
            filename: request.filename,
            downloadId
          });
          sendResponse({ ok: true, downloadId, filename: request.filename });
        }
      );
    } catch (error) {
      sendResponse({ ok: false, error: errorMessage(error, 'DOWNLOAD_FAILED') });
      return false;
    }
    return true;
  }

  if (message.type === 'OFFSCREEN_IDLE') {
    if (isOffscreenSender(sender)) scheduleIdleClose();
    return undefined;
  }

  return undefined;
});

chrome.downloads.onChanged.addListener(function (delta) {
  if (!delta || !delta.state) return;
  const state = delta.state.current;
  if (state !== 'complete' && state !== 'interrupted') return;
  const blobUrl = pendingBlobDownloads.get(delta.id);
  if (!blobUrl) return;
  pendingBlobDownloads.delete(delta.id);
  try {
    const result = chrome.runtime.sendMessage({
      target: OFFSCREEN_TARGET,
      type: 'OFFSCREEN_RELEASE_BLOB',
      blobUrl
    });
    if (result && typeof result.catch === 'function') result.catch(() => {});
  } catch (_) {
    // The offscreen document may already be closed.
  }
});
