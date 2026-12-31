/*
 * X GIF Extractor - MV3 service worker.
 * The popup never passes an arbitrary URL to chrome.downloads directly:
 * every request is re-validated here against the X GIF CDN allow-list.
 */
importScripts('shared.js');

const shared = globalThis.XGifShared;

chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
  if (!message || message.type !== 'DOWNLOAD_GIF') return undefined;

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
      error: error && error.message ? error.message : 'DOWNLOAD_FAILED'
    });
    return false;
  }

  return true;
});
