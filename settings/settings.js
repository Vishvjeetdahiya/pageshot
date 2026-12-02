import { IMAGE_FORMATS } from '../shared/constants.js';
import {
  clearCacheKeys,
  clearHistory,
  getStorageStats,
  pruneCaptures
} from '../shared/db.js';
import {
  getSettings,
  resetSettings,
  saveSettings
} from '../shared/settings.js';
import { formatBytes, validateViewport } from '../shared/validation.js';

const els = {
  savePill: document.getElementById('save-pill'),
  settingsError: document.getElementById('settings-error'),

  formatButtons: Array.from(document.querySelectorAll('[data-format]')),
  prefQuality: document.getElementById('pref-quality'),
  prefQualityLabel: document.getElementById('pref-quality-label'),
  scaleButtons: Array.from(document.querySelectorAll('[data-scale]')),

  prefCurrentVp: document.getElementById('pref-current-vp'),
  prefVpWidth: document.getElementById('pref-vp-width'),
  prefVpHeight: document.getElementById('pref-vp-height'),

  prefFullPage: document.getElementById('pref-full-page'),
  prefBlockCookies: document.getElementById('pref-block-cookies'),
  prefBlockAds: document.getElementById('pref-block-ads'),
  prefWaitLoad: document.getElementById('pref-wait-load'),
  prefUseCache: document.getElementById('pref-use-cache'),

  prefMaxHistory: document.getElementById('pref-max-history'),
  prefCacheTtl: document.getElementById('pref-cache-ttl'),
  prefMaxHeight: document.getElementById('pref-max-height'),
  prefSaveAs: document.getElementById('pref-save-as'),
  prefAutoPreview: document.getElementById('pref-auto-preview'),

  storageInfo: document.getElementById('storage-info'),
  btnClearCache: document.getElementById('btn-clear-cache'),
  btnClearHistory: document.getElementById('btn-clear-history'),
  btnResetDefaults: document.getElementById('btn-reset-defaults'),
  maintenanceFeedback: document.getElementById('maintenance-feedback')
};

let saveTimer = null;

function flashSaved() {
  els.savePill.classList.remove('hidden');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    els.savePill.classList.add('hidden');
  }, 1600);
}

function showError(msg) {
  if (!msg) {
    els.settingsError.classList.add('hidden');
    els.settingsError.textContent = '';
    return;
  }
  els.settingsError.textContent = msg;
  els.settingsError.classList.remove('hidden');
}

function showMaintenanceMsg(msg) {
  els.maintenanceFeedback.textContent = msg;
  els.maintenanceFeedback.classList.remove('hidden');
}

function syncQuality(format, quality) {
  const fmt = IMAGE_FORMATS[format] || IMAGE_FORMATS.png;
  els.prefQuality.disabled = !fmt.supportsQuality;
  els.prefQualityLabel.textContent = fmt.supportsQuality ? `${quality}%` : 'Lossless';
}

function renderForm(settings) {
  els.formatButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.format === settings.format);
  });

  els.prefQuality.value = String(settings.quality);
  syncQuality(settings.format, settings.quality);

  els.scaleButtons.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.scale) === settings.scaleFactor);
  });

  els.prefCurrentVp.checked = Boolean(settings.useCurrentViewport);
  els.prefVpWidth.value = String(settings.viewportWidth);
  els.prefVpHeight.value = String(settings.viewportHeight);

  els.prefFullPage.checked = Boolean(settings.fullPage);
  els.prefBlockCookies.checked = Boolean(settings.blockCookieBanners);
  els.prefBlockAds.checked = Boolean(settings.blockAds);
  els.prefWaitLoad.checked = Boolean(settings.waitForLoad);
  els.prefUseCache.checked = Boolean(settings.useCache);

  els.prefMaxHistory.value = String(settings.maxHistoryItems);
  els.prefCacheTtl.value = String(settings.cacheTtlMinutes);
  els.prefMaxHeight.value = String(settings.maxCaptureHeightPx);
  els.prefSaveAs.checked = Boolean(settings.saveAs);
  els.prefAutoPreview.checked = Boolean(settings.autoOpenPreviewTab);
}

async function refreshStorageInfo() {
  const stats = await getStorageStats();
  els.storageInfo.textContent = `${stats.count} capture${stats.count === 1 ? '' : 's'} currently stored locally (${formatBytes(stats.totalBytes)}).`;
}

async function persist(partial) {
  showError(null);
  const updated = await saveSettings(partial, { markDefaultsUpdated: true });
  flashSaved();
  return updated;
}

function bindEvents() {
  els.formatButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const format = btn.dataset.format;
      els.formatButtons.forEach((b) => b.classList.toggle('active', b === btn));
      syncQuality(format, Number(els.prefQuality.value));
      await persist({ format });
    });
  });

  els.prefQuality.addEventListener('input', () => {
    const activeFmt = els.formatButtons.find((b) => b.classList.contains('active'))?.dataset.format || 'png';
    syncQuality(activeFmt, Number(els.prefQuality.value));
  });
  els.prefQuality.addEventListener('change', async () => {
    await persist({ quality: Number(els.prefQuality.value) });
  });

  els.scaleButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const scaleFactor = Number(btn.dataset.scale);
      els.scaleButtons.forEach((b) => b.classList.toggle('active', b === btn));
      await persist({ scaleFactor });
    });
  });

  els.prefCurrentVp.addEventListener('change', () => persist({ useCurrentViewport: els.prefCurrentVp.checked }));

  const saveViewportDims = async () => {
    const check = validateViewport(els.prefVpWidth.value, els.prefVpHeight.value);
    if (!check.valid) {
      showError(check.message);
      return;
    }
    await persist({ viewportWidth: check.width, viewportHeight: check.height });
  };

  els.prefVpWidth.addEventListener('change', saveViewportDims);
  els.prefVpHeight.addEventListener('change', saveViewportDims);

  els.prefFullPage.addEventListener('change', () => persist({ fullPage: els.prefFullPage.checked }));
  els.prefBlockCookies.addEventListener('change', () => persist({ blockCookieBanners: els.prefBlockCookies.checked }));
  els.prefBlockAds.addEventListener('change', () => persist({ blockAds: els.prefBlockAds.checked }));
  els.prefWaitLoad.addEventListener('change', () => persist({ waitForLoad: els.prefWaitLoad.checked }));
  els.prefUseCache.addEventListener('change', () => persist({ useCache: els.prefUseCache.checked }));

  els.prefMaxHistory.addEventListener('change', async () => {
    const maxHistoryItems = Number(els.prefMaxHistory.value);
    await persist({ maxHistoryItems });
    await pruneCaptures(maxHistoryItems);
    await refreshStorageInfo();
  });

  els.prefCacheTtl.addEventListener('change', () => persist({ cacheTtlMinutes: Number(els.prefCacheTtl.value) }));
  els.prefMaxHeight.addEventListener('change', () => persist({ maxCaptureHeightPx: Number(els.prefMaxHeight.value) }));
  els.prefSaveAs.addEventListener('change', () => persist({ saveAs: els.prefSaveAs.checked }));
  els.prefAutoPreview.addEventListener('change', () => persist({ autoOpenPreviewTab: els.prefAutoPreview.checked }));

  els.btnClearCache.addEventListener('click', async () => {
    await clearCacheKeys();
    showMaintenanceMsg('Screenshot render cache cleared. Next capture will render fresh.');
  });

  let confirmClear = false;
  els.btnClearHistory.addEventListener('click', async () => {
    if (!confirmClear) {
      confirmClear = true;
      els.btnClearHistory.textContent = 'Click again to confirm deletion';
      setTimeout(() => {
        confirmClear = false;
        els.btnClearHistory.textContent = 'Clear Capture History';
      }, 4000);
      return;
    }
    confirmClear = false;
    els.btnClearHistory.textContent = 'Clear Capture History';
    await clearHistory();
    await refreshStorageInfo();
    showMaintenanceMsg('All locally stored screenshots were deleted.');
  });

  els.btnResetDefaults.addEventListener('click', async () => {
    const defaults = await resetSettings();
    renderForm(defaults);
    flashSaved();
    showMaintenanceMsg('All preferences have been restored to defaults.');
  });
}

async function init() {
  const settings = await getSettings();
  renderForm(settings);
  bindEvents();
  await refreshStorageInfo();
}

init();
