/*
 * X GIF Extractor - content script.
 * Listens for SCAN_GIFS messages from the popup and returns metadata for the
 * GIF videos that X has already rendered into the current page.
 */
(function () {
  'use strict';

  if (globalThis.__xGifExtractorContentLoaded) return;
  globalThis.__xGifExtractorContentLoaded = true;

  chrome.runtime.onMessage.addListener(function (message, _sender, sendResponse) {
    if (!message || message.type !== 'SCAN_GIFS') return undefined;
    try {
      const shared = globalThis.XGifShared;
      const items = shared && typeof shared.scanDocument === 'function'
        ? shared.scanDocument(document, location.href)
        : [];
      sendResponse({ ok: true, items });
    } catch (error) {
      sendResponse({ ok: false, error: error && error.message ? error.message : String(error) });
    }
    return false;
  });
})();
