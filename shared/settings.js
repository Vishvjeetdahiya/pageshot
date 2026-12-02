import { DEFAULT_SETTINGS, STORAGE_KEYS } from './constants.js';
import { normalizeCaptureOptions } from './validation.js';

function sanitizeStoredSettings(raw = {}) {
  const merged = { ...DEFAULT_SETTINGS, ...raw };
  const normalizedOptions = normalizeCaptureOptions(merged);

  const maxHistoryItems = [10, 20, 50, 100].includes(Number(merged.maxHistoryItems))
    ? Number(merged.maxHistoryItems)
    : DEFAULT_SETTINGS.maxHistoryItems;

  const cacheTtlMinutes = [1, 5, 15, 30, 60].includes(Number(merged.cacheTtlMinutes))
    ? Number(merged.cacheTtlMinutes)
    : DEFAULT_SETTINGS.cacheTtlMinutes;

  const rawMaxH = Number(merged.maxCaptureHeightPx);
  const maxCaptureHeightPx = Number.isFinite(rawMaxH)
    ? Math.min(48000, Math.max(4000, Math.round(rawMaxH)))
    : DEFAULT_SETTINGS.maxCaptureHeightPx;

  return {
    ...merged,
    ...normalizedOptions,
    maxHistoryItems,
    cacheTtlMinutes,
    maxCaptureHeightPx,
    saveAs: Boolean(merged.saveAs),
    autoOpenPreviewTab: Boolean(merged.autoOpenPreviewTab),
    advancedExpanded: Boolean(merged.advancedExpanded),
    defaultsUpdatedAt: Number(merged.defaultsUpdatedAt) || 0
  };
}

export async function getSettings() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.settings);
  return sanitizeStoredSettings(res?.[STORAGE_KEYS.settings] || {});
}

export async function saveSettings(partial, { markDefaultsUpdated = false } = {}) {
  const current = await getSettings();
  const extra = markDefaultsUpdated ? { defaultsUpdatedAt: Date.now() } : {};
  const next = sanitizeStoredSettings({ ...current, ...partial, ...extra });
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: next });
  return next;
}

export async function resetSettings() {
  const next = sanitizeStoredSettings({ ...DEFAULT_SETTINGS, defaultsUpdatedAt: Date.now() });
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: next });
  return next;
}

export async function getPopupDraft() {
  const res = await chrome.storage.local.get(STORAGE_KEYS.lastDraft);
  return res?.[STORAGE_KEYS.lastDraft] || null;
}

export async function savePopupDraft(draft) {
  await chrome.storage.local.set({ [STORAGE_KEYS.lastDraft]: draft });
}
