import { STORAGE_KEYS } from '../shared/constants.js';
import { copyBlobToClipboard, downloadBlob } from '../shared/clipboard.js';
import { getCaptureFull, getLatestCaptureMeta } from '../shared/db.js';
import { getSettings } from '../shared/settings.js';
import {
  buildScreenshotFilename,
  formatBytes,
  formatDimensions,
  formatRelativeTime,
  validateCaptureUrl
} from '../shared/validation.js';

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];

const els = {
  docTitle: document.getElementById('doc-title'),
  docUrl: document.getElementById('doc-url'),
  btnFitWidth: document.getElementById('btn-fit-width'),
  btnActualSize: document.getElementById('btn-actual-size'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  zoomReadout: document.getElementById('zoom-readout'),
  btnRecapture: document.getElementById('btn-recapture'),
  btnCopy: document.getElementById('btn-copy'),
  copyLabel: document.getElementById('copy-label'),
  btnDownload: document.getElementById('btn-download'),

  metaStrip: document.getElementById('meta-strip'),
  metaDimensions: document.getElementById('meta-dimensions'),
  metaFormat: document.getElementById('meta-format'),
  metaSize: document.getElementById('meta-size'),
  metaScale: document.getElementById('meta-scale'),
  metaViewport: document.getElementById('meta-viewport'),
  metaTime: document.getElementById('meta-time'),
  metaFlags: document.getElementById('meta-flags'),

  previewBanner: document.getElementById('preview-banner'),
  pendingGrantCard: document.getElementById('pending-grant-card'),
  pendingTitle: document.getElementById('pending-title'),
  pendingDesc: document.getElementById('pending-desc'),
  pendingProgress: document.getElementById('pending-progress'),
  btnGrantCapture: document.getElementById('btn-grant-capture'),
  imageFrame: document.getElementById('image-frame'),
  fullImage: document.getElementById('full-image'),
  previewEmpty: document.getElementById('preview-empty')
};

const state = {
  record: null,
  imageUrl: null,
  settings: null,
  pendingJob: null,
  zoomMode: 'fit',
  zoomScale: 1
};

function showBanner(type, message) {
  if (!message) {
    els.previewBanner.className = 'preview-banner hidden';
    els.previewBanner.textContent = '';
    return;
  }
  els.previewBanner.className = `preview-banner alert alert-${type}`;
  els.previewBanner.textContent = message;
}

function applyZoom() {
  if (!state.record?.meta) return;
  const imgW = state.record.meta.imageWidth;

  els.btnFitWidth.classList.toggle('active', state.zoomMode === 'fit');
  els.btnActualSize.classList.toggle('active', state.zoomMode === 'scale' && state.zoomScale === 1);

  if (state.zoomMode === 'fit') {
    els.imageFrame.classList.remove('is-zoomed');
    els.fullImage.classList.add('mode-fit');
    els.fullImage.classList.remove('mode-zoom');
    els.fullImage.style.width = '';
    els.zoomReadout.textContent = 'Fit';
  } else {
    els.imageFrame.classList.add('is-zoomed');
    els.fullImage.classList.remove('mode-fit');
    els.fullImage.classList.add('mode-zoom');
    els.fullImage.style.width = `${Math.round(imgW * state.zoomScale)}px`;
    els.zoomReadout.textContent = `${Math.round(state.zoomScale * 100)}%`;
  }
}

function stepZoom(direction) {
  if (state.zoomMode === 'fit') {
    state.zoomMode = 'scale';
    state.zoomScale = direction > 0 ? 1 : 0.75;
    applyZoom();
    return;
  }

  let idx = ZOOM_STEPS.findIndex((s) => Math.abs(s - state.zoomScale) < 0.01);
  if (idx === -1) {
    idx = ZOOM_STEPS.findIndex((s) => s > state.zoomScale);
    if (idx === -1) idx = ZOOM_STEPS.length - 1;
  }
  const nextIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, idx + direction));
  state.zoomScale = ZOOM_STEPS[nextIdx];
  applyZoom();
}

function renderCapture(data) {
  if (state.imageUrl) {
    URL.revokeObjectURL(state.imageUrl);
    state.imageUrl = null;
  }

  if (!data?.meta || !data.fullBlob) {
    els.docTitle.textContent = 'Screenshot unavailable';
    els.docUrl.textContent = '';
    els.imageFrame.classList.add('hidden');
    els.metaStrip.classList.add('hidden');
    els.previewEmpty.classList.remove('hidden');
    els.btnDownload.disabled = true;
    els.btnCopy.disabled = true;
    els.btnRecapture.disabled = true;
    return;
  }

  state.record = data;
  const { meta, fullBlob } = data;
  state.imageUrl = URL.createObjectURL(fullBlob);
  els.fullImage.src = state.imageUrl;

  document.title = `${meta.title || 'Preview'} — PageShot`;
  els.docTitle.textContent = meta.title || meta.url;
  els.docUrl.textContent = meta.url;
  els.docUrl.href = meta.url;

  els.metaDimensions.textContent = formatDimensions(meta.imageWidth, meta.imageHeight);
  els.metaFormat.textContent = (meta.format || 'png').toUpperCase() + (meta.quality ? ` (${meta.quality}%)` : '');
  els.metaSize.textContent = formatBytes(meta.fileSize);
  els.metaScale.textContent = `${meta.scaleFactor || 1}x`;
  els.metaViewport.textContent = `Viewport ${meta.viewportWidth}×${meta.viewportHeight}`;
  els.metaTime.textContent = formatRelativeTime(meta.createdAt);

  const flags = [];
  if (meta.options?.fullPage) flags.push('Full page');
  else flags.push('Viewport only');
  if (meta.options?.blockCookieBanners) flags.push('Cookies hidden');
  if (meta.options?.blockAds) flags.push('Ads hidden');
  if (meta.durationMs) flags.push(`${(meta.durationMs / 1000).toFixed(1)}s`);
  els.metaFlags.textContent = flags.join(' · ');

  if (Array.isArray(meta.warnings) && meta.warnings.length > 0) {
    showBanner('warning', meta.warnings.join(' '));
  } else {
    showBanner(null, '');
  }

  els.pendingGrantCard.classList.add('hidden');
  els.previewEmpty.classList.add('hidden');
  els.metaStrip.classList.remove('hidden');
  els.imageFrame.classList.remove('hidden');
  els.btnDownload.disabled = false;
  els.btnCopy.disabled = false;
  els.btnRecapture.disabled = false;

  applyZoom();
}

async function handleRecapture() {
  const meta = state.record?.meta;
  if (!meta?.url) return;

  const check = validateCaptureUrl(meta.url);
  if (!check.valid) {
    showBanner('error', check.message);
    return;
  }

  els.btnRecapture.disabled = true;
  els.btnRecapture.textContent = 'Capturing...';
  showBanner('info', `Capturing fresh screenshot of ${meta.url}...`);

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'START_CAPTURE',
      payload: {
        url: check.normalizedUrl,
        options: meta.options,
        forceRefresh: true,
        suppressAutoOpen: true
      }
    });

    if (!response?.ok) {
      showBanner('error', response?.error || 'Re-capture failed.');
      return;
    }

    const updatedUrl = new URL(window.location.href);
    updatedUrl.searchParams.delete('pending');
    updatedUrl.searchParams.set('id', response.captureId);
    window.history.replaceState(null, '', updatedUrl.toString());

    const fresh = await getCaptureFull(response.captureId);
    renderCapture(fresh);
  } catch (err) {
    showBanner('error', err?.message || 'Unable to re-capture URL.');
  } finally {
    els.btnRecapture.disabled = false;
    els.btnRecapture.textContent = 'Capture Again';
  }
}

async function runPendingCapture() {
  const job = state.pendingJob;
  if (!job) return;

  els.btnGrantCapture.disabled = true;
  els.btnGrantCapture.textContent = 'Requesting access...';
  els.pendingProgress.className = 'alert alert-info';
  els.pendingProgress.classList.remove('hidden');
  els.pendingProgress.textContent = `Requesting access to ${job.hostname || job.url}...`;

  try {
    if (job.originPattern) {
      const granted = await chrome.permissions.request({ origins: [job.originPattern] });
      if (!granted) {
        els.pendingProgress.className = 'alert alert-warning';
        els.pendingProgress.textContent = `Permission for ${job.hostname} was denied. Grant site access to capture this page.`;
        els.btnGrantCapture.disabled = false;
        els.btnGrantCapture.textContent = 'Allow Access & Render Screenshot';
        return;
      }
    }

    els.btnGrantCapture.textContent = 'Rendering...';
    els.pendingProgress.textContent = 'Opening target page and capturing screenshot...';

    const response = await chrome.runtime.sendMessage({
      type: 'START_CAPTURE',
      payload: {
        ...job,
        activeTabId: null,
        activeWindowId: null,
        activeTabUrl: '',
        suppressAutoOpen: true
      }
    });

    if (!response?.ok) {
      els.pendingProgress.className = 'alert alert-error';
      els.pendingProgress.textContent = response?.error || 'Screenshot capture failed.';
      els.btnGrantCapture.disabled = false;
      els.btnGrantCapture.textContent = 'Retry Capture';
      return;
    }

    await chrome.storage.local.remove(STORAGE_KEYS.pendingCapture);
    const updatedUrl = new URL(window.location.href);
    updatedUrl.searchParams.delete('pending');
    updatedUrl.searchParams.set('id', response.captureId);
    window.history.replaceState(null, '', updatedUrl.toString());

    const data = await getCaptureFull(response.captureId);
    renderCapture(data);
  } catch (err) {
    els.pendingProgress.className = 'alert alert-error';
    els.pendingProgress.textContent = err?.message || 'Unable to start capture.';
    els.btnGrantCapture.disabled = false;
    els.btnGrantCapture.textContent = 'Retry Capture';
  }
}

function bindEvents() {
  els.btnFitWidth.addEventListener('click', () => {
    state.zoomMode = 'fit';
    applyZoom();
  });

  els.btnActualSize.addEventListener('click', () => {
    state.zoomMode = 'scale';
    state.zoomScale = 1;
    applyZoom();
  });

  els.btnZoomIn.addEventListener('click', () => stepZoom(1));
  els.btnZoomOut.addEventListener('click', () => stepZoom(-1));

  els.fullImage.addEventListener('click', () => {
    if (state.zoomMode === 'fit') {
      state.zoomMode = 'scale';
      state.zoomScale = 1;
    } else {
      state.zoomMode = 'fit';
    }
    applyZoom();
  });

  els.btnDownload.addEventListener('click', async () => {
    if (!state.record?.fullBlob) return;
    const { meta, fullBlob } = state.record;
    const filename = buildScreenshotFilename(meta.url, meta.format, meta.createdAt);
    await downloadBlob(fullBlob, filename, { saveAs: state.settings?.saveAs });
  });

  els.btnCopy.addEventListener('click', async () => {
    if (!state.record?.fullBlob) return;
    const res = await copyBlobToClipboard(state.record.fullBlob);
    if (res.ok) {
      els.copyLabel.textContent = 'Copied!';
      setTimeout(() => {
        els.copyLabel.textContent = 'Copy';
      }, 1800);
    } else {
      showBanner('error', res.error);
    }
  });

  els.btnRecapture.addEventListener('click', handleRecapture);
  els.btnGrantCapture.addEventListener('click', runPendingCapture);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'CAPTURE_PROGRESS' && message.job?.status === 'capturing' && state.pendingJob) {
      els.pendingProgress.className = 'alert alert-info';
      els.pendingProgress.classList.remove('hidden');
      els.pendingProgress.textContent = message.job.stage || 'Capturing...';
    }
  });
}

async function init() {
  bindEvents();
  state.settings = await getSettings();

  const params = new URLSearchParams(window.location.search);
  if (params.get('pending') === '1') {
    const res = await chrome.storage.local.get(STORAGE_KEYS.pendingCapture);
    const pending = res?.[STORAGE_KEYS.pendingCapture];
    if (pending?.url) {
      state.pendingJob = pending;
      els.docTitle.textContent = pending.hostname || pending.url;
      els.docUrl.textContent = pending.url;
      els.docUrl.href = pending.url;
      els.pendingTitle.textContent = `Allow access to ${pending.hostname || 'this site'}`;
      els.pendingDesc.textContent = `PageShot needs one-time site access to open and capture ${pending.url} at your chosen settings.`;
      els.btnDownload.disabled = true;
      els.btnCopy.disabled = true;
      els.btnRecapture.disabled = true;
      els.pendingGrantCard.classList.remove('hidden');
      return;
    }
  }

  let captureId = params.get('id');
  if (!captureId) {
    const latest = await getLatestCaptureMeta();
    captureId = latest?.id || null;
  }

  if (!captureId) {
    renderCapture(null);
    return;
  }

  const data = await getCaptureFull(captureId);
  renderCapture(data);
}

init();
