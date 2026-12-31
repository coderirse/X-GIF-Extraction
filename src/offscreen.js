/*
 * X GIF Extractor - offscreen conversion worker.
 *
 * The service worker forwards allow-listed GIF jobs here.  This document
 * fetches the original MP4 from X's CDN, converts it locally (see
 * gif-converter.js), keeps the resulting GIF blob URL alive, and hands that
 * URL to the service worker for chrome.downloads.download.  It never receives
 * or creates arbitrary download URLs from page content.
 */
(function () {
  'use strict';

  const shared = globalThis.XGifShared;
  const converter = globalThis.XGifConverter;
  const TARGET = 'xgif-offscreen';
  const JOB_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const MAX_INPUT_BYTES = 200 * 1024 * 1024;
  const BLOB_TTL_MS = 10 * 60 * 1000;

  const seenJobs = new Set();
  const blobs = new Map(); // blobUrl -> revoke timer
  let queue = Promise.resolve();
  let pendingJobs = 0;

  function safeSend(message) {
    try {
      const result = chrome.runtime.sendMessage(message);
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch (_) {
      // The popup or service worker may be gone; conversion results are best effort.
    }
  }

  function broadcast(message) {
    safeSend(message);
  }

  function errorCode(error) {
    const raw = error && error.message ? error.message : String(error || 'CONVERSION_FAILED');
    return raw.replace(/\s+/g, ' ').slice(0, 160);
  }

  function notifyIdle() {
    if (pendingJobs === 0 && blobs.size === 0) {
      broadcast({ type: 'OFFSCREEN_IDLE' });
    }
  }

  function releaseBlob(blobUrl) {
    const timer = blobs.get(blobUrl);
    if (!timer) return;
    clearTimeout(timer);
    blobs.delete(blobUrl);
    try {
      URL.revokeObjectURL(blobUrl);
    } catch (_) {
      // ignore
    }
    notifyIdle();
  }

  function progress(jobId, phase, value) {
    broadcast({
      type: 'GIF_JOB_PROGRESS',
      jobId,
      phase,
      progress: typeof value === 'number' && Number.isFinite(value) ? value : null
    });
  }

  async function runJob(job) {
    try {
      progress(job.jobId, 'fetching', null);
      let response;
      try {
        response = await fetch(job.url, { credentials: 'omit', cache: 'no-store' });
      } catch (_) {
        throw new Error('FETCH_FAILED');
      }
      if (!response || !response.ok) throw new Error('FETCH_FAILED');

      const declared = Number(response.headers.get('content-length') || 0);
      if (declared > MAX_INPUT_BYTES) throw new Error('INPUT_TOO_LARGE');
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) throw new Error('EMPTY_INPUT');
      if (buffer.byteLength > MAX_INPUT_BYTES) throw new Error('INPUT_TOO_LARGE');

      progress(job.jobId, 'converting', 0);
      let lastRatio = -1;
      const bytes = await converter.convertMp4BlobToGif(
        new Blob([buffer], { type: 'video/mp4' }),
        {
          onProgress(ratio) {
            if (ratio !== 1 && ratio - lastRatio < 0.01) return;
            lastRatio = ratio;
            progress(job.jobId, 'converting', ratio);
          }
        }
      );
      if (!(bytes instanceof Uint8Array) || !shared.isGifBytes(bytes)) {
        throw new Error('INVALID_GIF_OUTPUT');
      }

      const blob = new Blob([bytes], { type: 'image/gif' });
      const blobUrl = URL.createObjectURL(blob);
      const timer = setTimeout(() => releaseBlob(blobUrl), BLOB_TTL_MS);
      blobs.set(blobUrl, timer);

      progress(job.jobId, 'saving', null);
      let result;
      try {
        result = await chrome.runtime.sendMessage({
          type: 'OFFSCREEN_GIF_READY',
          jobId: job.jobId,
          blobUrl,
          filename: job.filename,
          saveAs: job.saveAs
        });
      } catch (_) {
        result = null;
      }
      if (!result || result.ok !== true) {
        releaseBlob(blobUrl);
        throw new Error((result && result.error) || 'DOWNLOAD_FAILED');
      }
    } catch (error) {
      broadcast({
        type: 'GIF_JOB_COMPLETE',
        jobId: job.jobId,
        ok: false,
        error: errorCode(error)
      });
    } finally {
      pendingJobs -= 1;
      notifyIdle();
    }
  }

  function enqueue(job) {
    pendingJobs += 1;
    queue = queue.then(() => runJob(job)).catch((error) => {
      // runJob handles its own failures; keep the queue alive for later jobs.
      broadcast({
        type: 'GIF_JOB_COMPLETE',
        jobId: job.jobId,
        ok: false,
        error: errorCode(error)
      });
    });
  }

  chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
    if (!message || message.target !== TARGET) return undefined;
    if (sender && sender.tab) return undefined;
    if (sender && sender.id && sender.id !== chrome.runtime.id) return undefined;

    if (message.type === 'OFFSCREEN_GIF_JOB') {
      const job = message.job;
      if (!job || typeof job.jobId !== 'string' || !JOB_ID_RE.test(job.jobId)) {
        sendResponse({ ok: false, error: 'INVALID_JOB' });
        return false;
      }
      const request = shared.validateGifJobRequest(job);
      if (!request.ok) {
        sendResponse({ ok: false, error: request.error });
        return false;
      }
      if (seenJobs.has(job.jobId)) {
        sendResponse({ ok: true, accepted: true, duplicate: true });
        return false;
      }
      seenJobs.add(job.jobId);
      const cleanJob = {
        jobId: job.jobId,
        url: request.url,
        filename: request.filename,
        saveAs: request.saveAs
      };
      sendResponse({ ok: true, accepted: true });
      enqueue(cleanJob);
      return false;
    }

    if (message.type === 'OFFSCREEN_RELEASE_BLOB') {
      if (typeof message.blobUrl === 'string') releaseBlob(message.blobUrl);
      sendResponse({ ok: true });
      return false;
    }

    return undefined;
  });
})();
