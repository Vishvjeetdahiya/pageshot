import { IMAGE_FORMATS, STORAGE_KEYS } from '../shared/constants.js';
import { copyBlobToClipboard, downloadBlob } from '../shared/clipboard.js';
import {
  clearHistory,
  deleteCapture,
  getCaptureFull,
  getLatestCaptureMeta,
  getStorageStats,
  listCaptures
} from '../shared/db.js';
import {
  getPopupDraft,
  getSettings,
  savePopupDraft,
  saveSettings
} from '../shared/settings.js';
import {
  buildScreenshotFilename,
  formatBytes,
  formatDimensions,
  formatRelativeTime,
  getDisplayHost,
  normalizeCaptureOptions,
  validateCaptureUrl,
  validateViewport
} from '../shared/validation.js';

const els = {
  viewCapture: document.getElementById('view-capture'),
  viewPreview: document.getElementById('view-preview'),
  viewHistory: document.getElementById('view-history'),

  btnNavHistory: document.getElementById('btn-nav-history'),
  btnNavHelp: document.getElementById('btn-nav-help'),
  btnNavSettings: document.getElementById('btn-nav-settings'),
  historyDot: document.getElementById('history-dot'),

  urlInput: document.getElementById('url-input'),
  btnResetUrl: document.getElementById('btn-reset-url'),
  btnClearUrl: document.getElementById('btn-clear-url'),
  urlStatusBanner: document.getElementById('url-status-banner'),

  formatButtons: Array.from(document.querySelectorAll('[data-format]')),
  qualitySlider: document.getElementById('quality-slider'),
  qualityValue: document.getElementById('quality-value'),
  scaleButtons: Array.from(document.querySelectorAll('[data-scale]')),

  optCurrentViewport: document.getElementById('opt-current-viewport'),
  currentViewportLabel: document.getElementById('current-viewport-label'),
  viewportWidth: document.getElementById('viewport-width'),
  viewportHeight: document.getElementById('viewport-height'),
  viewportPresets: document.getElementById('viewport-presets'),
  presetChips: Array.from(document.querySelectorAll('.preset-chip')),

  optFullPage: document.getElementById('opt-full-page'),
  btnToggleAdvanced: document.getElementById('btn-toggle-advanced'),
  advancedPanel: document.getElementById('advanced-options-panel'),
  advancedSummary: document.getElementById('advanced-summary'),
  optBlockCookies: document.getElementById('opt-block-cookies'),
  optBlockAds: document.getElementById('opt-block-ads'),
  optWaitLoad: document.getElementById('opt-wait-load'),
  optUseCache: document.getElementById('opt-use-cache'),

  captureErrorBox: document.getElementById('capture-error-box'),
  captureProgressBox: document.getElementById('capture-progress-box'),
  captureProgressStage: document.getElementById('capture-progress-stage'),
  captureProgressFill: document.getElementById('capture-progress-fill'),
  btnCancelCapture: document.getElementById('btn-cancel-capture'),
  btnRender: document.getElementById('btn-render'),
  renderIcon: document.getElementById('render-icon'),
  renderSpinner: document.getElementById('render-spinner'),
  renderLabel: document.getElementById('render-label'),
  btnViewLast: document.getElementById('btn-view-last'),

  btnBackToCapture: document.getElementById('btn-back-to-capture'),
  previewStatusBadge: document.getElementById('preview-status-badge'),
  previewWarningBox: document.getElementById('preview-warning-box'),
  previewScrollBox: document.getElementById('preview-scroll-box'),
  previewThumbImg: document.getElementById('preview-thumb-img'),
  btnExpandOverlay: document.getElementById('btn-expand-overlay'),
  previewTitle: document.getElementById('preview-title'),
  previewUrl: document.getElementById('preview-url'),
  previewDimensions: document.getElementById('preview-dimensions'),
  previewFormat: document.getElementById('preview-format'),
  previewSize: document.getElementById('preview-size'),
  previewScale: document.getElementById('preview-scale'),
  btnDownloadShot: document.getElementById('btn-download-shot'),
  btnCopyShot: document.getElementById('btn-copy-shot'),
  copyBtnLabel: document.getElementById('copy-btn-label'),
  btnOpenFullPreview: document.getElementById('btn-open-full-preview'),
  btnCaptureAgain: document.getElementById('btn-capture-again'),
  btnChangeSettings: document.getElementById('btn-change-settings'),
  previewActionFeedback: document.getElementById('preview-action-feedback'),

  btnHistoryBack: document.getElementById('btn-history-back'),
  btnOpenFullHistory: document.getElementById('btn-open-full-history'),
  popupHistoryStats: document.getElementById('popup-history-stats'),
  btnPopupClearHistory: document.getElementById('btn-popup-clear-history'),
  popupClearConfirm: document.getElementById('popup-clear-confirm'),
  btnConfirmClearYes: document.getElementById('btn-confirm-clear-yes'),
  btnConfirmClearNo: document.getElementById('btn-confirm-clear-no'),
  popupHistoryList: document.getElementById('popup-history-list'),
  popupHistoryEmpty: document.getElementById('popup-history-empty'),
  btnEmptyCapture: document.getElementById('btn-empty-capture')
};

const state = {
  settings: null,
  activeTab: null,
  detectedViewport: null,
  isFileAccessAllowed: true,
  capturing: false,
  currentPreviewId: null,
  currentPreviewRecord: null,
  currentThumbUrl: null,
  historyThumbUrls: []
};

function switchView(viewName) {
  els.viewCapture.classList.toggle('hidden', viewName !== 'capture');
  els.viewPreview.classList.toggle('hidden', viewName !== 'preview');
  els.viewHistory.classList.toggle('hidden', viewName !== 'history');
}

function showCaptureError(message) {
  if (!message) {
    els.captureErrorBox.classList.add('hidden');
    els.captureErrorBox.textContent = '';
    return;
  }
  els.captureErrorBox.textContent = message;
  els.captureErrorBox.classList.remove('hidden');
}

function setUrlBanner(type, message) {
  els.urlStatusBanner.className = 'alert';
  if (!message) {
    els.urlStatusBanner.classList.add('hidden');
    els.urlStatusBanner.textContent = '';
    return;
  }
  els.urlStatusBanner.classList.add(`alert-${type}`);
  els.urlStatusBanner.textContent = message;
}

function getFormOptions() {
  const activeFormatBtn = els.formatButtons.find((b) => b.classList.contains('active'));
  const activeScaleBtn = els.scaleButtons.find((b) => b.classList.contains('active'));
  return normalizeCaptureOptions({
    format: activeFormatBtn?.dataset.format || 'png',
    quality: Number(els.qualitySlider.value),
    scaleFactor: Number(activeScaleBtn?.dataset.scale || 1),
    useCurrentViewport: els.optCurrentViewport.checked,
    viewportWidth: Number(els.viewportWidth.value),
    viewportHeight: Number(els.viewportHeight.value),
    fullPage: els.optFullPage.checked,
    blockCookieBanners: els.optBlockCookies.checked,
    blockAds: els.optBlockAds.checked,
    waitForLoad: els.optWaitLoad.checked,
    useCache: els.optUseCache.checked
  });
}

function applyOptionsToForm(opts) {
  els.formatButtons.forEach((btn) => {
    const active = btn.dataset.format === opts.format;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  });

  els.qualitySlider.value = String(opts.quality);
  syncQualityDisplay(opts.format, opts.quality);

  els.scaleButtons.forEach((btn) => {
    const active = Number(btn.dataset.scale) === opts.scaleFactor;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  });

  els.optCurrentViewport.checked = Boolean(opts.useCurrentViewport);
  els.viewportWidth.value = String(opts.viewportWidth);
  els.viewportHeight.value = String(opts.viewportHeight);
  syncViewportControls();

  els.optFullPage.checked = Boolean(opts.fullPage);
  els.optBlockCookies.checked = Boolean(opts.blockCookieBanners);
  els.optBlockAds.checked = Boolean(opts.blockAds);
  els.optWaitLoad.checked = Boolean(opts.waitForLoad);
  els.optUseCache.checked = Boolean(opts.useCache);
  syncAdvancedSummary();
}

function syncQualityDisplay(format, quality) {
  const fmt = IMAGE_FORMATS[format] || IMAGE_FORMATS.png;
  els.qualitySlider.disabled = !fmt.supportsQuality;
  els.qualityValue.textContent = fmt.supportsQuality ? `${quality}%` : 'Lossless';
}

function syncViewportControls() {
  const useCurrent = els.optCurrentViewport.checked;
  const widthWrap = els.viewportWidth.closest('.dimension-field');
  const heightWrap = els.viewportHeight.closest('.dimension-field');

  els.viewportWidth.disabled = useCurrent;
  els.viewportHeight.disabled = useCurrent;
  widthWrap?.classList.toggle('is-disabled', useCurrent);
  heightWrap?.classList.toggle('is-disabled', useCurrent);
  els.viewportPresets.classList.toggle('hidden', useCurrent);

  if (useCurrent && state.detectedViewport) {
    els.viewportWidth.value = String(state.detectedViewport.width);
    els.viewportHeight.value = String(state.detectedViewport.height);
    els.currentViewportLabel.textContent = `Current (${state.detectedViewport.width}×${state.detectedViewport.height})`;
  } else {
    els.currentViewportLabel.textContent = 'Use current viewport';
  }

  const curW = Number(els.viewportWidth.value);
  const curH = Number(els.viewportHeight.value);
  els.presetChips.forEach((chip) => {
    const match = Number(chip.dataset.w) === curW && Number(chip.dataset.h) === curH;
    chip.classList.toggle('active', match);
  });
}

function syncAdvancedSummary() {
  const active = [];
  if (els.optBlockCookies.checked) active.push('Cookies');
  if (els.optBlockAds.checked) active.push('Ads');
  if (els.optWaitLoad.checked) active.push('Wait');
  if (els.optUseCache.checked) active.push('Cache');
  els.advancedSummary.textContent = active.length ? active.join(' · ') : 'None';
}

function setAdvancedExpanded(expanded) {
  els.btnToggleAdvanced.setAttribute('aria-expanded', String(expanded));
  els.advancedPanel.classList.toggle('hidden', !expanded);
}

function syncUrlUiState() {
  const raw = els.urlInput.value.trim();
  els.btnClearUrl.classList.toggle('hidden', raw.length === 0);

  const activeUrl = state.activeTab?.url || '';
  const activeValid = validateCaptureUrl(activeUrl).valid;
  const isDifferentFromActive = Boolean(activeValid && raw && raw !== activeUrl);
  els.btnResetUrl.classList.toggle('hidden', !isDifferentFromActive);

  if (!raw) {
    els.urlInput.classList.remove('is-invalid');
    setUrlBanner(null, '');
    return;
  }

  const check = validateCaptureUrl(raw);
  if (!check.valid) {
    els.urlInput.classList.add('is-invalid');
    const level = check.reasonCode === 'RESTRICTED_SCHEME' || check.reasonCode === 'WEBSTORE_RESTRICTED'
      ? 'warning'
      : 'error';
    setUrlBanner(level, check.message);
    return;
  }

  els.urlInput.classList.remove('is-invalid');
  if (check.isFileUrl && !state.isFileAccessAllowed) {
    setUrlBanner(
      'warning',
      'Local file:// access is currently disabled for PageShot. Enable "Allow access to file URLs" in chrome://extensions.'
    );
  } else {
    setUrlBanner(null, '');
  }
}

function setCapturingState(isCapturing, stage = 'Preparing capture...', progress = 10) {
  state.capturing = isCapturing;
  els.btnRender.disabled = isCapturing;
  els.renderIcon.classList.toggle('hidden', isCapturing);
  els.renderSpinner.classList.toggle('hidden', !isCapturing);
  els.renderLabel.textContent = isCapturing ? 'Rendering...' : 'Render Screenshot';
  els.captureProgressBox.classList.toggle('hidden', !isCapturing);
  if (isCapturing) {
    els.captureProgressStage.textContent = stage;
    els.captureProgressFill.style.width = `${Math.max(6, Math.min(100, progress))}%`;
  }
}

async function persistDraft() {
  try {
    await savePopupDraft({
      options: getFormOptions(),
      updatedAt: Date.now()
    });
  } catch {
    // Non-critical
  }
}

async function detectActiveTabAndViewport() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const detectedUrl = tab?.url || tab?.pendingUrl || '';
  state.activeTab = tab ? { ...tab, url: detectedUrl } : null;

  if (typeof chrome.extension?.isAllowedFileSchemeAccess === 'function') {
    state.isFileAccessAllowed = await chrome.extension.isAllowedFileSchemeAccess().catch(() => true);
  }

  if (detectedUrl) {
    els.urlInput.value = detectedUrl;
  }

  const urlCheck = validateCaptureUrl(detectedUrl);
  if (tab?.id && urlCheck.valid && (!urlCheck.isFileUrl || state.isFileAccessAllowed)) {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => ({
          width: window.innerWidth,
          height: window.innerHeight,
          dpr: window.devicePixelRatio || 1
        })
      });
      const metrics = results?.[0]?.result;
      if (metrics?.width && metrics?.height) {
        state.detectedViewport = metrics;
      }
    } catch {
      // Page may still be loading or restricted
    }
  }

  syncViewportControls();
  syncUrlUiState();
}

async function refreshLatestCaptureIndicator() {
  const [latest, stats] = await Promise.all([
    getLatestCaptureMeta().catch(() => null),
    getStorageStats().catch(() => ({ count: 0, totalBytes: 0 }))
  ]);
  els.historyDot.classList.toggle('hidden', stats.count === 0);
  els.btnViewLast.classList.toggle('hidden', !latest);
  if (latest) {
    els.btnViewLast.dataset.captureId = latest.id;
  }
}

async function openPreviewInPopup(captureId, { fromCache = false } = {}) {
  const data = await getCaptureFull(captureId);
  if (!data?.meta) {
    showCaptureError('Saved screenshot could not be loaded from local storage.');
    return;
  }

  const { meta, fullBlob } = data;
  state.currentPreviewId = captureId;
  state.currentPreviewRecord = { meta, fullBlob };

  if (state.currentThumbUrl) {
    URL.revokeObjectURL(state.currentThumbUrl);
    state.currentThumbUrl = null;
  }

  const previewSource = meta.thumbnailBlob || fullBlob;
  if (previewSource) {
    state.currentThumbUrl = URL.createObjectURL(previewSource);
    els.previewThumbImg.src = state.currentThumbUrl;
  }

  els.previewTitle.textContent = meta.title || getDisplayHost(meta.url);
  els.previewUrl.textContent = meta.url;
  els.previewDimensions.textContent = formatDimensions(meta.imageWidth, meta.imageHeight);
  els.previewFormat.textContent = (meta.format || 'png').toUpperCase();
  els.previewSize.textContent = formatBytes(meta.fileSize);
  els.previewScale.textContent = `${meta.scaleFactor || 1}x`;

  els.previewStatusBadge.textContent = fromCache ? 'Cached' : 'Captured';
  els.previewStatusBadge.className = fromCache ? 'badge badge-indigo' : 'badge badge-success';

  const warnings = Array.isArray(meta.warnings) ? meta.warnings : [];
  if (warnings.length) {
    els.previewWarningBox.textContent = warnings[0];
    els.previewWarningBox.classList.remove('hidden');
  } else {
    els.previewWarningBox.classList.add('hidden');
  }

  els.previewActionFeedback.classList.add('hidden');
  els.copyBtnLabel.textContent = 'Copy';
  switchView('preview');
  await refreshLatestCaptureIndicator();
}

async function startCapture({ forceRefresh = false } = {}) {
  if (state.capturing) return;
  showCaptureError(null);

  const urlCheck = validateCaptureUrl(els.urlInput.value);
  if (!urlCheck.valid) {
    showCaptureError(urlCheck.message);
    els.urlInput.focus();
    return;
  }

  if (urlCheck.isFileUrl && !state.isFileAccessAllowed) {
    showCaptureError('Enable "Allow access to file URLs" in chrome://extensions for PageShot to capture local files.');
    return;
  }

  const options = getFormOptions();
  if (!options.useCurrentViewport) {
    const vpCheck = validateViewport(els.viewportWidth.value, els.viewportHeight.value);
    if (!vpCheck.valid) {
      showCaptureError(vpCheck.message);
      return;
    }
    options.viewportWidth = vpCheck.width;
    options.viewportHeight = vpCheck.height;
  }

  els.urlInput.value = urlCheck.normalizedUrl;
  syncUrlUiState();
  await persistDraft();

  const capturePayload = {
    url: urlCheck.normalizedUrl,
    options,
    forceRefresh,
    activeTabId: state.activeTab?.id || null,
    activeWindowId: state.activeTab?.windowId || null,
    activeTabUrl: state.activeTab?.url || ''
  };

  setCapturingState(true, 'Starting capture...', 8);
  switchView('capture');

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'START_CAPTURE',
      payload: capturePayload
    });

    if (!response?.ok) {
      setCapturingState(false);
      if (!response?.cancelled) {
        showCaptureError(response?.error || 'Screenshot capture failed.');
      }
      return;
    }

    setCapturingState(false);
    await openPreviewInPopup(response.captureId, { fromCache: Boolean(response.fromCache) });
  } catch (err) {
    setCapturingState(false);
    showCaptureError(err?.message || 'Unable to communicate with background service worker.');
  }
}

async function renderPopupHistory() {
  for (const url of state.historyThumbUrls) {
    URL.revokeObjectURL(url);
  }
  state.historyThumbUrls = [];

  const [items, stats] = await Promise.all([
    listCaptures({ limit: 25 }),
    getStorageStats()
  ]);

  els.popupClearConfirm.classList.add('hidden');
  els.popupHistoryStats.textContent = `${stats.count} capture${stats.count === 1 ? '' : 's'} · ${formatBytes(stats.totalBytes)}`;
  els.btnPopupClearHistory.classList.toggle('hidden', stats.count === 0);
  els.popupHistoryEmpty.classList.toggle('hidden', items.length > 0);
  els.popupHistoryList.classList.toggle('hidden', items.length === 0);
  els.popupHistoryList.textContent = '';

  for (const item of items) {
    const row = document.createElement('div');
    row.className = 'history-item';

    const thumb = document.createElement('img');
    thumb.className = 'history-thumb';
    thumb.alt = item.title || item.url;
    if (item.thumbnailBlob) {
      const url = URL.createObjectURL(item.thumbnailBlob);
      state.historyThumbUrls.push(url);
      thumb.src = url;
    }

    const info = document.createElement('div');
    info.className = 'history-info';

    const titleEl = document.createElement('div');
    titleEl.className = 'history-title';
    titleEl.textContent = item.title || getDisplayHost(item.url);

    const urlEl = document.createElement('div');
    urlEl.className = 'history-url';
    urlEl.textContent = getDisplayHost(item.url);

    const metaEl = document.createElement('div');
    metaEl.className = 'history-meta-line';
    metaEl.textContent = `${formatDimensions(item.imageWidth, item.imageHeight)} · ${(item.format || 'png').toUpperCase()} · ${formatRelativeTime(item.createdAt)}`;

    info.append(titleEl, urlEl, metaEl);

    const openItem = () => openPreviewInPopup(item.id);
    thumb.addEventListener('click', openItem);
    info.addEventListener('click', openItem);

    const actions = document.createElement('div');
    actions.className = 'history-item-actions';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'icon-btn';
    dlBtn.title = 'Download screenshot';
    dlBtn.setAttribute('aria-label', 'Download screenshot');
    dlBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
    dlBtn.addEventListener('click', async () => {
      const res = await chrome.runtime.sendMessage({
        type: 'DOWNLOAD_CAPTURE',
        payload: { captureId: item.id, saveAs: state.settings?.saveAs }
      }).catch(() => null);
      if (!res?.ok) {
        const full = await getCaptureFull(item.id);
        if (!full?.fullBlob) return;
        const filename = buildScreenshotFilename(full.meta.url, full.meta.format, full.meta.createdAt);
        await downloadBlob(full.fullBlob, filename, { saveAs: state.settings?.saveAs });
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn';
    delBtn.title = 'Delete from history';
    delBtn.setAttribute('aria-label', 'Delete from history');
    delBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;
    delBtn.addEventListener('click', async () => {
      await deleteCapture(item.id);
      await renderPopupHistory();
      await refreshLatestCaptureIndicator();
    });

    actions.append(dlBtn, delBtn);
    row.append(thumb, info, actions);
    els.popupHistoryList.appendChild(row);
  }
}

function openExtensionPage(path) {
  chrome.tabs.create({ url: chrome.runtime.getURL(path) });
}

function bindEvents() {
  els.btnNavHistory.addEventListener('click', async () => {
    await renderPopupHistory();
    switchView('history');
  });

  els.btnNavHelp.addEventListener('click', () => openExtensionPage('help/help.html'));
  els.btnNavSettings.addEventListener('click', () => openExtensionPage('settings/settings.html'));

  els.urlInput.addEventListener('input', syncUrlUiState);
  els.urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      startCapture();
    }
  });

  els.btnClearUrl.addEventListener('click', () => {
    els.urlInput.value = '';
    syncUrlUiState();
    els.urlInput.focus();
  });

  els.btnResetUrl.addEventListener('click', () => {
    if (state.activeTab?.url) {
      els.urlInput.value = state.activeTab.url;
      syncUrlUiState();
    }
  });

  els.formatButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      els.formatButtons.forEach((b) => {
        const isSelf = b === btn;
        b.classList.toggle('active', isSelf);
        b.setAttribute('aria-checked', String(isSelf));
      });
      syncQualityDisplay(btn.dataset.format, Number(els.qualitySlider.value));
      persistDraft();
    });
  });

  els.qualitySlider.addEventListener('input', () => {
    const activeFmt = els.formatButtons.find((b) => b.classList.contains('active'))?.dataset.format || 'png';
    syncQualityDisplay(activeFmt, Number(els.qualitySlider.value));
  });
  els.qualitySlider.addEventListener('change', persistDraft);

  els.scaleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      els.scaleButtons.forEach((b) => {
        const isSelf = b === btn;
        b.classList.toggle('active', isSelf);
        b.setAttribute('aria-checked', String(isSelf));
      });
      persistDraft();
    });
  });

  els.optCurrentViewport.addEventListener('change', () => {
    if (!els.optCurrentViewport.checked && state.settings) {
      els.viewportWidth.value = String(state.settings.viewportWidth || 1280);
      els.viewportHeight.value = String(state.settings.viewportHeight || 800);
    }
    syncViewportControls();
    persistDraft();
  });

  [els.viewportWidth, els.viewportHeight].forEach((input) => {
    input.addEventListener('input', () => {
      const curW = Number(els.viewportWidth.value);
      const curH = Number(els.viewportHeight.value);
      els.presetChips.forEach((chip) => {
        chip.classList.toggle('active', Number(chip.dataset.w) === curW && Number(chip.dataset.h) === curH);
      });
    });
    input.addEventListener('change', persistDraft);
  });

  els.presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      els.optCurrentViewport.checked = false;
      els.viewportWidth.value = chip.dataset.w;
      els.viewportHeight.value = chip.dataset.h;
      syncViewportControls();
      persistDraft();
    });
  });

  els.btnToggleAdvanced.addEventListener('click', async () => {
    const next = els.btnToggleAdvanced.getAttribute('aria-expanded') !== 'true';
    setAdvancedExpanded(next);
    await saveSettings({ advancedExpanded: next });
  });

  [els.optFullPage, els.optBlockCookies, els.optBlockAds, els.optWaitLoad, els.optUseCache].forEach((cb) => {
    cb.addEventListener('change', () => {
      syncAdvancedSummary();
      persistDraft();
    });
  });

  els.btnRender.addEventListener('click', () => startCapture({ forceRefresh: false }));

  els.btnCancelCapture.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'CANCEL_CAPTURE' }).catch(() => {});
  });

  els.btnViewLast.addEventListener('click', () => {
    const id = els.btnViewLast.dataset.captureId;
    if (id) openPreviewInPopup(id);
  });

  // Preview View Actions
  els.btnBackToCapture.addEventListener('click', () => switchView('capture'));
  els.btnChangeSettings.addEventListener('click', () => switchView('capture'));

  const openFullPreviewPage = () => {
    if (!state.currentPreviewId) return;
    openExtensionPage(`preview/preview.html?id=${encodeURIComponent(state.currentPreviewId)}`);
  };

  els.previewScrollBox.addEventListener('click', openFullPreviewPage);
  els.btnExpandOverlay.addEventListener('click', openFullPreviewPage);
  els.btnOpenFullPreview.addEventListener('click', openFullPreviewPage);

  els.btnDownloadShot.addEventListener('click', async () => {
    const rec = state.currentPreviewRecord;
    if (!rec?.meta?.id) return;
    els.previewActionFeedback.classList.add('hidden');
    try {
      const res = await chrome.runtime.sendMessage({
        type: 'DOWNLOAD_CAPTURE',
        payload: { captureId: rec.meta.id, saveAs: state.settings?.saveAs }
      }).catch(() => null);
      if (!res?.ok && rec.fullBlob) {
        const filename = buildScreenshotFilename(rec.meta.url, rec.meta.format, rec.meta.createdAt);
        await downloadBlob(rec.fullBlob, filename, { saveAs: state.settings?.saveAs });
      } else if (res && !res.ok) {
        throw new Error(res.error || 'Download failed.');
      }
    } catch (err) {
      els.previewActionFeedback.textContent = err?.message || 'Download failed.';
      els.previewActionFeedback.classList.remove('hidden');
    }
  });

  els.btnCopyShot.addEventListener('click', async () => {
    const rec = state.currentPreviewRecord;
    if (!rec?.fullBlob) return;
    els.previewActionFeedback.classList.add('hidden');
    const result = await copyBlobToClipboard(rec.fullBlob);
    if (result.ok) {
      els.copyBtnLabel.textContent = 'Copied!';
      setTimeout(() => {
        els.copyBtnLabel.textContent = 'Copy';
      }, 1800);
    } else {
      els.previewActionFeedback.textContent = result.error;
      els.previewActionFeedback.classList.remove('hidden');
    }
  });

  els.btnCaptureAgain.addEventListener('click', () => {
    if (state.currentPreviewRecord?.meta?.url) {
      els.urlInput.value = state.currentPreviewRecord.meta.url;
      syncUrlUiState();
    }
    startCapture({ forceRefresh: true });
  });

  // History View Actions
  els.btnHistoryBack.addEventListener('click', () => switchView('capture'));
  els.btnEmptyCapture.addEventListener('click', () => switchView('capture'));
  els.btnOpenFullHistory.addEventListener('click', () => openExtensionPage('history/history.html'));

  els.btnPopupClearHistory.addEventListener('click', () => {
    els.popupClearConfirm.classList.remove('hidden');
  });
  els.btnConfirmClearNo.addEventListener('click', () => {
    els.popupClearConfirm.classList.add('hidden');
  });
  els.btnConfirmClearYes.addEventListener('click', async () => {
    await clearHistory();
    await renderPopupHistory();
    await refreshLatestCaptureIndicator();
  });

  const handleJobUpdate = (job) => {
    if (!job) return;
    if (job.status === 'capturing') {
      setCapturingState(true, job.stage || 'Capturing...', job.progress || 20);
    } else if (job.status === 'completed' && state.capturing && job.captureId) {
      setCapturingState(false);
      openPreviewInPopup(job.captureId, { fromCache: Boolean(job.fromCache) });
    } else if (job.status === 'error' && state.capturing) {
      setCapturingState(false);
      showCaptureError(job.error || 'Screenshot capture failed.');
    } else if (job.status === 'cancelled' && state.capturing) {
      setCapturingState(false);
    }
  };

  // Background capture progress listener
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'CAPTURE_PROGRESS') {
      handleJobUpdate(message.job);
    }
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEYS.activeJob]?.newValue) {
      handleJobUpdate(changes[STORAGE_KEYS.activeJob].newValue);
    }
  });
}

async function init() {
  const [settings, draft, jobRes] = await Promise.all([
    getSettings(),
    getPopupDraft(),
    chrome.runtime.sendMessage({ type: 'GET_ACTIVE_JOB' }).catch(() => ({ running: false, job: null }))
  ]);

  state.settings = settings;
  const useDraft = Boolean(draft?.options && (draft.updatedAt || 0) >= (settings.defaultsUpdatedAt || 0));
  const initialOptions = useDraft ? normalizeCaptureOptions(draft.options) : settings;

  applyOptionsToForm(initialOptions);
  setAdvancedExpanded(Boolean(settings.advancedExpanded));
  bindEvents();

  await Promise.all([
    detectActiveTabAndViewport(),
    refreshLatestCaptureIndicator()
  ]);

  if (jobRes?.running && jobRes.job?.status === 'capturing') {
    setCapturingState(true, jobRes.job.stage || 'Capturing...', jobRes.job.progress || 20);
  }
  window.addEventListener('pagehide', () => {
    if (state.currentThumbUrl) {
      URL.revokeObjectURL(state.currentThumbUrl);
      state.currentThumbUrl = null;
    }
    for (const url of state.historyThumbUrls) {
      URL.revokeObjectURL(url);
    }
    state.historyThumbUrls = [];
  });
}

init();
