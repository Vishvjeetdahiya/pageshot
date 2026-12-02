/**
 * Application-wide constants, defaults, and browser limits for PageShot.
 */

export const APP_NAME = 'PageShot';
export const APP_TAGLINE = 'Capture full-page website screenshots.';

export const IMAGE_FORMATS = {
  png: {
    id: 'png',
    label: 'PNG',
    mimeType: 'image/png',
    extension: 'png',
    supportsQuality: false
  },
  jpeg: {
    id: 'jpeg',
    label: 'JPEG',
    mimeType: 'image/jpeg',
    extension: 'jpg',
    supportsQuality: true
  },
  webp: {
    id: 'webp',
    label: 'WebP',
    mimeType: 'image/webp',
    extension: 'webp',
    supportsQuality: true
  }
};

export const SCALE_FACTORS = [1, 2, 3];

export const VIEWPORT_LIMITS = {
  minWidth: 320,
  maxWidth: 3840,
  minHeight: 240,
  maxHeight: 3840
};

export const VIEWPORT_PRESETS = [
  { id: 'desktop', label: 'Desktop', width: 1440, height: 900 },
  { id: 'laptop', label: 'Laptop', width: 1280, height: 800 },
  { id: 'mobile', label: 'Mobile', width: 390, height: 844 }
];

export const CAPTURE_LIMITS = {
  maxCanvasSidePx: 16384,
  maxCanvasAreaPx: 120_000_000,
  minCaptureIntervalMs: 520,
  maxSlices: 60,
  pageLoadTimeoutMs: 20_000,
  imageSettleTimeoutMs: 1600,
  postScrollDelayMs: 180,
  thumbnailMaxWidth: 760,
  thumbnailMaxHeight: 1800
};

export const DEFAULT_SETTINGS = {
  format: 'png',
  quality: 90,
  scaleFactor: 1,
  useCurrentViewport: true,
  viewportWidth: 1280,
  viewportHeight: 800,
  fullPage: true,
  blockCookieBanners: false,
  blockAds: false,
  waitForLoad: true,
  useCache: false,
  maxHistoryItems: 20,
  cacheTtlMinutes: 5,
  maxCaptureHeightPx: 24000,
  saveAs: false,
  autoOpenPreviewTab: false,
  advancedExpanded: false
};

export const STORAGE_KEYS = {
  settings: 'pageshot_settings',
  activeJob: 'pageshot_active_job',
  lastDraft: 'pageshot_popup_draft',
  pendingCapture: 'pageshot_pending_capture'
};

export const RESTRICTED_SCHEMES = [
  'chrome:',
  'chrome-extension:',
  'chrome-search:',
  'chrome-untrusted:',
  'devtools:',
  'edge:',
  'brave:',
  'vivaldi:',
  'opera:',
  'about:',
  'view-source:',
  'javascript:',
  'data:',
  'blob:'
];

export const RESTRICTED_HOST_PATHS = [
  { host: 'chrome.google.com', prefix: '/webstore', label: 'Chrome Web Store' },
  { host: 'chromewebstore.google.com', prefix: '/', label: 'Chrome Web Store' },
  { host: 'microsoftedge.microsoft.com', prefix: '/addons', label: 'Edge Add-ons Store' }
];
