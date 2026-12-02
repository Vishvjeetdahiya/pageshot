import { copyBlobToClipboard, downloadBlob } from '../shared/clipboard.js';
import {
  clearHistory,
  deleteCapture,
  getCaptureFull,
  getStorageStats,
  listCaptures
} from '../shared/db.js';
import { getSettings } from '../shared/settings.js';
import {
  buildScreenshotFilename,
  formatBytes,
  formatDimensions,
  formatRelativeTime,
  getDisplayHost
} from '../shared/validation.js';

const els = {
  storageSummary: document.getElementById('storage-summary'),
  btnClearAll: document.getElementById('btn-clear-all'),
  clearConfirmBanner: document.getElementById('clear-confirm-banner'),
  btnClearConfirm: document.getElementById('btn-clear-confirm'),
  btnClearCancel: document.getElementById('btn-clear-cancel'),
  searchInput: document.getElementById('search-input'),
  filterButtons: Array.from(document.querySelectorAll('[data-filter]')),
  actionStatus: document.getElementById('action-status'),
  historyGrid: document.getElementById('history-grid'),
  historyEmpty: document.getElementById('history-empty'),
  emptyHeading: document.getElementById('empty-heading'),
  emptyBody: document.getElementById('empty-body')
};

const state = {
  settings: null,
  formatFilter: 'all',
  searchQuery: '',
  thumbUrls: []
};

function revokeThumbUrls() {
  for (const url of state.thumbUrls) {
    URL.revokeObjectURL(url);
  }
  state.thumbUrls = [];
}

function showStatusError(msg) {
  if (!msg) {
    els.actionStatus.classList.add('hidden');
    els.actionStatus.textContent = '';
    return;
  }
  els.actionStatus.textContent = msg;
  els.actionStatus.classList.remove('hidden');
}

async function renderHistory() {
  revokeThumbUrls();
  showStatusError(null);

  const [items, stats] = await Promise.all([
    listCaptures({
      limit: 100,
      search: state.searchQuery,
      format: state.formatFilter
    }),
    getStorageStats()
  ]);

  const limit = state.settings?.maxHistoryItems || 20;
  els.storageSummary.textContent = `${stats.count} capture${stats.count === 1 ? '' : 's'} stored locally · ${formatBytes(stats.totalBytes)} used (retaining latest ${limit})`;
  els.btnClearAll.classList.toggle('hidden', stats.count === 0);
  if (stats.count === 0) {
    els.clearConfirmBanner.classList.add('hidden');
  }

  els.historyGrid.textContent = '';
  if (items.length === 0) {
    els.historyGrid.classList.add('hidden');
    els.historyEmpty.classList.remove('hidden');
    const isFiltered = Boolean(state.searchQuery.trim() || state.formatFilter !== 'all');
    els.emptyHeading.textContent = isFiltered ? 'No matching captures' : 'No screenshots saved yet';
    els.emptyBody.textContent = isFiltered
      ? 'Try clearing your search query or switching the format filter.'
      : 'Open the PageShot toolbar icon on any website and click Render Screenshot to save captures locally.';
    return;
  }

  els.historyEmpty.classList.add('hidden');
  els.historyGrid.classList.remove('hidden');

  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'card capture-card';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'capture-thumb-wrap';
    thumbWrap.title = 'Open full preview';

    if (item.thumbnailBlob) {
      const img = document.createElement('img');
      img.className = 'capture-thumb';
      img.alt = item.title || item.url;
      const thumbUrl = URL.createObjectURL(item.thumbnailBlob);
      state.thumbUrls.push(thumbUrl);
      img.src = thumbUrl;
      thumbWrap.appendChild(img);
    }

    const fmtBadge = document.createElement('span');
    fmtBadge.className = 'capture-format-tag';
    fmtBadge.textContent = (item.format || 'png').toUpperCase();
    thumbWrap.appendChild(fmtBadge);

    const openPreview = () => {
      window.location.href = `../preview/preview.html?id=${encodeURIComponent(item.id)}`;
    };
    thumbWrap.addEventListener('click', openPreview);

    const body = document.createElement('div');
    body.className = 'capture-card-body';

    const title = document.createElement('div');
    title.className = 'capture-card-title';
    title.textContent = item.title || getDisplayHost(item.url);

    const urlEl = document.createElement('div');
    urlEl.className = 'capture-card-url';
    urlEl.textContent = item.url;

    const meta = document.createElement('div');
    meta.className = 'capture-card-meta';

    const dimBadge = document.createElement('span');
    dimBadge.className = 'badge';
    dimBadge.textContent = formatDimensions(item.imageWidth, item.imageHeight);

    const sizeBadge = document.createElement('span');
    sizeBadge.className = 'badge';
    sizeBadge.textContent = formatBytes(item.fileSize);

    const timeBadge = document.createElement('span');
    timeBadge.className = 'badge';
    timeBadge.textContent = formatRelativeTime(item.createdAt);

    meta.append(dimBadge, sizeBadge, timeBadge);

    const actions = document.createElement('div');
    actions.className = 'capture-card-actions';

    const leftActions = document.createElement('div');
    leftActions.className = 'capture-card-actions-left';

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 'btn btn-secondary btn-sm';
    previewBtn.textContent = 'Preview';
    previewBtn.addEventListener('click', openPreview);

    const downloadBtn = document.createElement('button');
    downloadBtn.type = 'button';
    downloadBtn.className = 'btn btn-primary btn-sm';
    downloadBtn.textContent = 'Download';
    downloadBtn.addEventListener('click', async () => {
      const full = await getCaptureFull(item.id);
      if (!full?.fullBlob) {
        showStatusError('Screenshot data is no longer available.');
        return;
      }
      const filename = buildScreenshotFilename(full.meta.url, full.meta.format, full.meta.createdAt);
      await downloadBlob(full.fullBlob, filename, { saveAs: state.settings?.saveAs });
    });

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-ghost btn-sm';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', async () => {
      const full = await getCaptureFull(item.id);
      if (!full?.fullBlob) return;
      const res = await copyBlobToClipboard(full.fullBlob);
      if (res.ok) {
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      } else {
        showStatusError(res.error);
      }
    });

    leftActions.append(previewBtn, downloadBtn, copyBtn);

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'icon-btn';
    deleteBtn.title = 'Delete screenshot';
    deleteBtn.setAttribute('aria-label', 'Delete screenshot');
    deleteBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`;
    deleteBtn.addEventListener('click', async () => {
      await deleteCapture(item.id);
      await renderHistory();
    });

    actions.append(leftActions, deleteBtn);
    body.append(title, urlEl, meta, actions);
    card.append(thumbWrap, body);
    els.historyGrid.appendChild(card);
  }
}

function bindEvents() {
  els.searchInput.addEventListener('input', () => {
    state.searchQuery = els.searchInput.value;
    renderHistory();
  });

  els.filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.formatFilter = btn.dataset.filter;
      els.filterButtons.forEach((b) => b.classList.toggle('active', b === btn));
      renderHistory();
    });
  });

  els.btnClearAll.addEventListener('click', () => {
    els.clearConfirmBanner.classList.remove('hidden');
  });

  els.btnClearCancel.addEventListener('click', () => {
    els.clearConfirmBanner.classList.add('hidden');
  });

  els.btnClearConfirm.addEventListener('click', async () => {
    await clearHistory();
    els.clearConfirmBanner.classList.add('hidden');
    await renderHistory();
  });

  window.addEventListener('pagehide', revokeThumbUrls);
}

async function init() {
  state.settings = await getSettings();
  bindEvents();
  await renderHistory();
}

init();
