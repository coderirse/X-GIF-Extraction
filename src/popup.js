/*
 * X GIF Extractor - popup controller.
 */
(function () {
  'use strict';

  const shared = globalThis.XGifShared;
  const $ = (selector) => document.querySelector(selector);

  let currentTab = null;
  let items = [];
  let scanning = false;
  let downloadingAll = false;
  let toastTimer = 0;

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

  async function scan() {
    if (scanning) return;
    scanning = true;
    items = [];
    els.rescan.disabled = true;
    els.saveAll.disabled = true;
    els.state.hidden = true;
    els.results.hidden = true;
    els.toast.hidden = true;
    els.list.textContent = '';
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
      els.saveAll.disabled = false;
      renderList();
    } catch (_) {
      setStatus('');
      showState('scanFailedTitle', 'scanFailedHint', true);
    } finally {
      scanning = false;
      els.rescan.disabled = false;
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
    saveButton.textContent = t('saveOriginal');
    saveButton.addEventListener('click', () => {
      downloadOne(item, saveButton);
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
  }

  async function downloadOne(item, button) {
    if (downloadingAll) return;
    const originalLabel = t('saveOriginal');
    button.disabled = true;
    button.textContent = t('saving');
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'DOWNLOAD_GIF',
        url: item.url,
        filename: shared.buildDownloadFilename(item),
        saveAs: true
      });
      if (response && response.ok) {
        button.dataset.state = 'saved';
        button.classList.add('is-done');
        button.textContent = t('saved');
      } else {
        button.disabled = false;
        button.textContent = originalLabel;
        showToast(t('downloadFailed'));
      }
    } catch (_) {
      button.disabled = false;
      button.textContent = originalLabel;
      showToast(t('downloadFailed'));
    }
  }

  async function saveAll() {
    if (downloadingAll || scanning || !items.length) return;
    downloadingAll = true;
    els.saveAll.disabled = true;
    els.rescan.disabled = true;

    const buttons = Array.from(els.list.querySelectorAll('.save-one'));
    buttons.forEach((button) => {
      if (button.dataset.state !== 'saved') button.disabled = true;
    });

    let done = 0;
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      const button = buttons[index];
      if (button && button.dataset.state === 'saved') {
        done += 1;
        continue;
      }
      try {
        const response = await chrome.runtime.sendMessage({
          type: 'DOWNLOAD_GIF',
          url: item.url,
          filename: shared.buildDownloadFilename(item),
          saveAs: false
        });
        if (response && response.ok) {
          done += 1;
          if (button) {
            button.dataset.state = 'saved';
            button.classList.add('is-done');
            button.textContent = t('saved');
            button.disabled = true;
          }
        } else if (button) {
          button.disabled = false;
          button.textContent = t('saveOriginal');
        }
      } catch (_) {
        if (button) {
          button.disabled = false;
          button.textContent = t('saveOriginal');
        }
      }
    }

    showToast(done === items.length
      ? t('bulkStarted', [String(done)])
      : t('bulkPartial', [String(done), String(items.length)]));

    downloadingAll = false;
    els.rescan.disabled = false;
    els.saveAll.disabled = false;
  }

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

    applyI18n();
    try {
      els.version.textContent = `v${chrome.runtime.getManifest().version}`;
    } catch (_) {
      els.version.textContent = '';
    }

    els.rescan.addEventListener('click', scan);
    els.stateAction.addEventListener('click', scan);
    els.saveAll.addEventListener('click', saveAll);

    currentTab = await getActiveTab();
    await scan();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
