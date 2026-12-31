/*
 * X GIF Extractor - popup controller.
 */
(function () {
  'use strict';

  const shared = globalThis.XGifShared;
  const $ = (selector) => document.querySelector(selector);
  const FORMAT_STORAGE_KEY = 'xgif.formats';

  let currentTab = null;
  let items = [];
  let scanning = false;
  let busy = false;
  let toastTimer = 0;
  let formats = shared.parseFormatPreference(null);
  let savedFormats = new Map(); // item.url -> Set<'mp4'|'gif'>
  let jobCounter = 0;
  const pendingGifJobs = new Map(); // jobId -> {resolve, reject, onProgress}

  const els = {};

  function t(key, substitutions) {
    try {
      const message = chrome.i18n.getMessage(key, substitutions);
      return message || key;
    } catch (_) {
      return key;
    }
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const value = t(el.dataset.i18nTitle);
      el.title = value;
      el.setAttribute('aria-label', value);
    });
    let language = 'en';
    try {
      language = chrome.i18n.getUILanguage() || 'en';
    } catch (_) {
      language = 'en';
    }
    document.documentElement.lang = language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en';
    document.title = t('appName');
  }

  function setStatus(text) {
    els.status.textContent = text || '';
    els.status.hidden = !text;
  }

  function showToast(text) {
    window.clearTimeout(toastTimer);
    els.toast.textContent = text;
    els.toast.hidden = false;
    toastTimer = window.setTimeout(() => {
      els.toast.hidden = true;
    }, 5000);
  }

  function showState(titleKey, hintKey, withAction) {
    els.stateTitle.textContent = t(titleKey);
    els.stateHint.textContent = t(hintKey);
    els.stateAction.hidden = !withAction;
    els.state.hidden = false;
    els.results.hidden = true;
    els.saveAll.disabled = true;
    els.list.textContent = '';
    els.toast.hidden = true;
  }

  async function getActiveTab() {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      return tabs && tabs[0] ? tabs[0] : null;
    } catch (_) {
      return null;
    }
  }

  async function requestScan(tabId) {
    try {
      return await chrome.tabs.sendMessage(tabId, { type: 'SCAN_GIFS' });
    } catch (_) {
      // The page may have been open before the extension was installed or
      // updated. Inject the scanner once, then retry.
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['src/shared.js', 'src/content.js']
      });
      return chrome.tabs.sendMessage(tabId, { type: 'SCAN_GIFS' });
    }
  }

  function normalizeItems(rawItems) {
    const seen = new Set();
    const normalized = [];
    for (const raw of Array.isArray(rawItems) ? rawItems : []) {
      const item = shared.normalizeItem(raw);
      if (!item || seen.has(item.url)) continue;
      seen.add(item.url);
      normalized.push(item);
    }
    return normalized;
  }

  function hasSelectedFormat() {
    return formats.mp4 || formats.gif;
  }

  function selectedFormats() {
    const selected = [];
    if (formats.mp4) selected.push('mp4');
    if (formats.gif) selected.push('gif');
    return selected;
  }

  function isFormatSaved(item, format) {
    const set = savedFormats.get(item.url);
    return !!(set && set.has(format));
  }

  function markSaved(item, format) {
    let set = savedFormats.get(item.url);
    if (!set) {
      set = new Set();
      savedFormats.set(item.url, set);
    }
    set.add(format);
  }

  function missingFormats(item) {
    const missing = [];
    if (formats.mp4 && !isFormatSaved(item, 'mp4')) missing.push('mp4');
    if (formats.gif && !isFormatSaved(item, 'gif')) missing.push('gif');
    return missing;
  }

  function loadFormatPreference() {
    let raw = null;
    try {
      raw = window.localStorage.getItem(FORMAT_STORAGE_KEY);
    } catch (_) {
      raw = null;
    }
    formats = shared.parseFormatPreference(raw);
  }

  function saveFormatPreference() {
    try {
      window.localStorage.setItem(FORMAT_STORAGE_KEY, shared.serializeFormatPreference(formats));
    } catch (_) {
      // Private mode or a damaged profile: the selection still works for this popup.
    }
  }

  function syncFormatControls() {
    els.formatMp4.checked = formats.mp4;
    els.formatGif.checked = formats.gif;
    els.formatHint.hidden = hasSelectedFormat();
    els.formatMp4.disabled = busy || scanning;
    els.formatGif.disabled = busy || scanning;
  }

  function updateButton(button, item) {
    if (!button || !item) return;
    if (!hasSelectedFormat()) {
      button.disabled = true;
      button.dataset.state = 'idle';
      button.classList.remove('is-done');
      button.textContent = t('chooseFormat');
      return;
    }

    const missing = missingFormats(item);
    if (!missing.length) {
      button.disabled = true;
      button.dataset.state = 'saved';
      button.classList.add('is-done');
      button.textContent = t('saved');
      return;
    }

    button.dataset.state = 'idle';
    button.classList.remove('is-done');
    button.disabled = busy || scanning;
    if (missing.length === 2) button.textContent = t('saveBoth');
    else if (missing[0] === 'gif') button.textContent = t('saveGif');
    else button.textContent = t('saveOriginal');
  }

  function updateAllButtons() {
    const buttons = Array.from(els.list.querySelectorAll('.save-one'));
    for (let index = 0; index < buttons.length; index += 1) {
      updateButton(buttons[index], items[index]);
    }
    let actionable = false;
    for (const item of items) {
      if (missingFormats(item).length) {
        actionable = true;
        break;
      }
    }
    els.saveAll.disabled = busy || scanning || !items.length || !hasSelectedFormat() || !actionable;
  }

  function onFormatChanged() {
    if (busy) return;
    formats = { mp4: els.formatMp4.checked === true, gif: els.formatGif.checked === true };
    saveFormatPreference();
    syncFormatControls();
    updateAllButtons();
  }

  async function scan() {
    if (scanning || busy) return;
    scanning = true;
    items = [];
    savedFormats = new Map();
    els.rescan.disabled = true;
    els.saveAll.disabled = true;
    els.state.hidden = true;
    els.results.hidden = true;
    els.toast.hidden = true;
    els.list.textContent = '';
    syncFormatControls();
    setStatus(t('scanning'));

    try {
      if (!currentTab) currentTab = await getActiveTab();
      if (!currentTab || typeof currentTab.id !== 'number' || !shared.isXPageUrl(currentTab.url)) {
        setStatus('');
        showState('notXTitle', 'notXHint', false);
        return;
      }

      const response = await requestScan(currentTab.id);
      if (!response || response.ok !== true) {
        throw new Error(response && response.error ? response.error : 'SCAN_FAILED');
      }

      items = normalizeItems(response.items);
      setStatus('');
      if (!items.length) {
        showState('emptyTitle', 'emptyHint', true);
        return;
      }

      els.state.hidden = true;
      els.results.hidden = false;
      els.count.textContent = t('countFound', [String(items.length)]);
      renderList();
    } catch (_) {
      setStatus('');
      showState('scanFailedTitle', 'scanFailedHint', true);
    } finally {
      scanning = false;
      els.rescan.disabled = false;
      syncFormatControls();
      updateAllButtons();
    }
  }

  function makeElement(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (typeof text === 'string') el.textContent = text;
    return el;
  }

  function renderCard(item) {
    const card = makeElement('article', 'card');

    const thumb = makeElement('div', 'thumb');
    if (item.posterUrl) {
      const img = document.createElement('img');
      img.src = item.posterUrl;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => {
        img.remove();
        thumb.classList.add('thumb-fallback');
      });
      thumb.appendChild(img);
    } else {
      thumb.classList.add('thumb-fallback');
    }
    thumb.appendChild(makeElement('span', 'thumb-badge', 'GIF'));

    const meta = makeElement('div', 'meta');

    const author = makeElement('div', 'author');
    const authorLabel = item.authorHandle ? `@${item.authorHandle}` : t('unknownAuthor');
    if (item.tweetUrl) {
      const link = document.createElement('a');
      link.className = 'author-link';
      link.href = item.tweetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = authorLabel;
      author.appendChild(link);
    } else {
      author.textContent = authorLabel;
    }
    meta.appendChild(author);

    if (item.text) {
      meta.appendChild(makeElement('p', 'text', item.text));
    }

    let details = 'GIF';
    if (item.width && item.height) details += ` · ${item.width}×${item.height}`;
    details += ` · ${t('mediaId', [item.mediaId])}`;
    meta.appendChild(makeElement('div', 'media-meta', details));

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'button button-primary save-one';
    saveButton.addEventListener('click', () => {
      saveOne(item, saveButton);
    });
    meta.appendChild(saveButton);

    card.appendChild(thumb);
    card.appendChild(meta);
    return card;
  }

  function renderList() {
    els.list.textContent = '';
    const fragment = document.createDocumentFragment();
    for (const item of items) fragment.appendChild(renderCard(item));
    els.list.appendChild(fragment);
    updateAllButtons();
  }

  function gifProgressText(message) {
    switch (message.phase) {
      case 'queued':
        return t('gifQueued');
      case 'fetching':
        return t('gifFetching');
      case 'saving':
        return t('saving');
      case 'converting': {
        const ratio = Number(message.progress);
        if (Number.isFinite(ratio) && ratio > 0) {
          const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)));
          return t('convertingPercent', [String(percent)]);
        }
        return t('gifStarting');
      }
      default:
        return t('gifStarting');
    }
  }

  async function saveOneFormat(item, format, saveAs, button) {
    if (format === 'mp4') {
      if (button) button.textContent = t('saving');
      const response = await chrome.runtime.sendMessage({
        type: 'DOWNLOAD_GIF',
        url: item.url,
        filename: shared.buildDownloadFilename(item),
        saveAs
      });
      if (!response || response.ok !== true) {
        throw new Error(response && response.error ? response.error : 'DOWNLOAD_FAILED');
      }
      return;
    }

    if (button) button.textContent = t('gifStarting');
    setStatus(t('gifConverting'));
    jobCounter += 1;
    const jobId = `gif_${Date.now().toString(36)}_${jobCounter.toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const onProgress = button
      ? (message) => {
          button.textContent = gifProgressText(message);
        }
      : null;
    const jobPromise = new Promise((resolve, reject) => {
      pendingGifJobs.set(jobId, { resolve, reject, onProgress });
    });
    jobPromise.catch(() => {}); // observed later; avoid unhandled rejection while awaiting the ack

    try {
      let response;
      try {
        response = await chrome.runtime.sendMessage({
          type: 'SAVE_GIF',
          jobId,
          url: item.url,
          filename: shared.buildGifDownloadFilename(item),
          saveAs
        });
      } catch (error) {
        pendingGifJobs.delete(jobId);
        throw error;
      }
      if (!response || response.ok !== true) {
        pendingGifJobs.delete(jobId);
        throw new Error(response && response.error ? response.error : 'GIF_FAILED');
      }
      await jobPromise;
    } finally {
      pendingGifJobs.delete(jobId);
      setStatus('');
    }
  }

  async function saveOne(item, button) {
    if (busy || scanning) return;
    const missing = missingFormats(item);
    if (!missing.length) return;
    busy = true;
    els.rescan.disabled = true;
    syncFormatControls();
    updateAllButtons();

    // A single selected format keeps the existing Save As behaviour.  When
    // both formats are selected for one item, write both to the Downloads
    // folder so the popup does not disappear on the first Save As dialog.
    const saveAs = selectedFormats().length === 1;
    let failedFormat = null;
    let done = 0;
    for (const format of missing) {
      try {
        await saveOneFormat(item, format, saveAs, button);
      } catch (_) {
        failedFormat = format;
        break;
      }
      markSaved(item, format);
      done += 1;
      updateAllButtons();
    }

    busy = false;
    els.rescan.disabled = false;
    syncFormatControls();
    updateAllButtons();
    if (failedFormat) {
      showToast(failedFormat === 'gif' ? t('gifConvertFailed') : t('downloadFailed'));
    } else if (!saveAs && done > 0) {
      showToast(t('bulkStarted', [String(done)]));
    }
  }

  async function saveAll() {
    if (busy || scanning || !items.length || !hasSelectedFormat()) return;
    const buttons = Array.from(els.list.querySelectorAll('.save-one'));
    let total = 0;
    for (const item of items) total += missingFormats(item).length;
    if (!total) {
      showToast(t('alreadySaved'));
      return;
    }

    busy = true;
    els.rescan.disabled = true;
    syncFormatControls();
    updateAllButtons();

    let done = 0;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const button = buttons[index];
      const missing = missingFormats(item);
      for (const format of missing) {
        let ok = true;
        try {
          await saveOneFormat(item, format, false, button);
          markSaved(item, format);
          done += 1;
        } catch (_) {
          ok = false;
        }
        updateAllButtons();
        if (!ok) break;
      }
    }

    busy = false;
    els.rescan.disabled = false;
    syncFormatControls();
    updateAllButtons();
    showToast(done === total
      ? t('bulkStarted', [String(done)])
      : t('bulkPartial', [String(done), String(total)]));
  }

  chrome.runtime.onMessage.addListener(function (message, sender) {
    if (!message || typeof message.jobId !== 'string') return undefined;
    if (sender && sender.tab) return undefined;
    const pending = pendingGifJobs.get(message.jobId);
    if (!pending) return undefined;
    if (message.type === 'GIF_JOB_PROGRESS') {
      if (typeof pending.onProgress === 'function') pending.onProgress(message);
    } else if (message.type === 'GIF_JOB_COMPLETE') {
      pendingGifJobs.delete(message.jobId);
      if (message.ok === true) pending.resolve(message);
      else pending.reject(new Error(message.error || 'GIF_FAILED'));
    }
    return undefined;
  });

  async function init() {
    els.status = $('#status');
    els.state = $('#state');
    els.stateTitle = $('#state-title');
    els.stateHint = $('#state-hint');
    els.stateAction = $('#state-action');
    els.results = $('#results');
    els.count = $('#count');
    els.saveAll = $('#save-all');
    els.list = $('#list');
    els.toast = $('#toast');
    els.rescan = $('#rescan');
    els.version = $('#version');
    els.formatMp4 = $('#format-mp4');
    els.formatGif = $('#format-gif');
    els.formatHint = $('#format-hint');

    applyI18n();
    try {
      els.version.textContent = `v${chrome.runtime.getManifest().version}`;
    } catch (_) {
      els.version.textContent = '';
    }

    loadFormatPreference();
    syncFormatControls();
    updateAllButtons();

    els.rescan.addEventListener('click', scan);
    els.stateAction.addEventListener('click', scan);
    els.saveAll.addEventListener('click', saveAll);
    els.formatMp4.addEventListener('change', onFormatChanged);
    els.formatGif.addEventListener('change', onFormatChanged);

    currentTab = await getActiveTab();
    await scan();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
