import {
  IMAGE_FORMATS,
  RESTRICTED_HOST_PATHS,
  RESTRICTED_SCHEMES,
  SCALE_FACTORS,
  VIEWPORT_LIMITS
} from './constants.js';

/**
 * Normalizes and validates a user-provided capture URL.
 * Distinguishes between malformed inputs, restricted browser surfaces, and valid web URLs.
 */
export function validateCaptureUrl(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      reasonCode: 'EMPTY',
      message: 'Enter a website URL to capture.'
    };
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of RESTRICTED_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return {
        valid: false,
        reasonCode: 'RESTRICTED_SCHEME',
        message: `Browser pages (${scheme}) block extensions from injecting scripts or capturing screenshots.`
      };
    }
  }

  let candidate = trimmed;
  const hasExplicitSchemeWithSlashes = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(candidate);
  if (!hasExplicitSchemeWithSlashes) {
    const looksLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/.*)?$/i.test(candidate);
    const looksDomain = /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(:\d+)?(\/.*)?$/.test(candidate);
    if (looksLocal) {
      candidate = `http://${candidate}`;
    } else if (looksDomain) {
      candidate = `https://${candidate}`;
    } else if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)) {
      return {
        valid: false,
        reasonCode: 'INVALID_URL',
        message: 'Enter a valid http:// or https:// website URL.'
      };
    }
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return {
      valid: false,
      reasonCode: 'INVALID_URL',
      message: 'Enter a valid http:// or https:// website URL.'
    };
  }

  if (!['http:', 'https:', 'file:'].includes(parsed.protocol)) {
    return {
      valid: false,
      reasonCode: 'UNSUPPORTED_PROTOCOL',
      message: `Protocol "${parsed.protocol}" cannot be captured. Use http:// or https://.`
    };
  }

  if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.hostname) {
    return {
      valid: false,
      reasonCode: 'INVALID_URL',
      message: 'URL is missing a valid hostname.'
    };
  }

  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
    for (const rule of RESTRICTED_HOST_PATHS) {
      if (parsed.hostname === rule.host && parsed.pathname.startsWith(rule.prefix)) {
        return {
          valid: false,
          reasonCode: 'WEBSTORE_RESTRICTED',
          message: `The ${rule.label} blocks extension access by browser security policy.`
        };
      }
    }
  }

  return {
    valid: true,
    isFileUrl: parsed.protocol === 'file:',
    normalizedUrl: parsed.href,
    origin: parsed.protocol === 'file:' ? 'file://' : parsed.origin,
    hostname: parsed.hostname || 'local-file'
  };
}

/**
 * Validates and clamps custom viewport width and height values.
 */
export function validateViewport(widthInput, heightInput) {
  const width = Number(widthInput);
  const height = Number(heightInput);

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return {
      valid: false,
      message: 'Viewport width and height must be valid numbers.'
    };
  }

  const roundedW = Math.round(width);
  const roundedH = Math.round(height);

  if (roundedW < VIEWPORT_LIMITS.minWidth || roundedW > VIEWPORT_LIMITS.maxWidth) {
    return {
      valid: false,
      message: `Viewport width must be between ${VIEWPORT_LIMITS.minWidth} and ${VIEWPORT_LIMITS.maxWidth} px.`
    };
  }

  if (roundedH < VIEWPORT_LIMITS.minHeight || roundedH > VIEWPORT_LIMITS.maxHeight) {
    return {
      valid: false,
      message: `Viewport height must be between ${VIEWPORT_LIMITS.minHeight} and ${VIEWPORT_LIMITS.maxHeight} px.`
    };
  }

  return {
    valid: true,
    width: roundedW,
    height: roundedH
  };
}

/**
 * Sanitizes capture options to guarantee consistent valid values.
 */
export function normalizeCaptureOptions(input = {}) {
  const format = IMAGE_FORMATS[input.format] ? input.format : 'png';
  const rawQuality = Number(input.quality);
  const quality = Number.isFinite(rawQuality) ? Math.min(100, Math.max(10, Math.round(rawQuality))) : 90;
  const rawScale = Number(input.scaleFactor);
  const scaleFactor = SCALE_FACTORS.includes(rawScale) ? rawScale : 1;

  return {
    format,
    quality,
    scaleFactor,
    useCurrentViewport: Boolean(input.useCurrentViewport),
    viewportWidth: Math.min(
      VIEWPORT_LIMITS.maxWidth,
      Math.max(VIEWPORT_LIMITS.minWidth, Math.round(Number(input.viewportWidth) || 1280))
    ),
    viewportHeight: Math.min(
      VIEWPORT_LIMITS.maxHeight,
      Math.max(VIEWPORT_LIMITS.minHeight, Math.round(Number(input.viewportHeight) || 800))
    ),
    fullPage: Boolean(input.fullPage),
    blockCookieBanners: Boolean(input.blockCookieBanners),
    blockAds: Boolean(input.blockAds),
    waitForLoad: Boolean(input.waitForLoad),
    useCache: Boolean(input.useCache)
  };
}

/**
 * Builds a clean filesystem-safe download filename for a screenshot.
 */
export function buildScreenshotFilename(rawUrl, format = 'png', timestamp = Date.now()) {
  const meta = IMAGE_FORMATS[format] || IMAGE_FORMATS.png;
  let hostPart = 'webpage';
  try {
    const parsed = new URL(rawUrl);
    const base = parsed.hostname || parsed.pathname.split('/').filter(Boolean).pop() || 'webpage';
    hostPart = base
      .toLowerCase()
      .replace(/^www\./, '')
      .replace(/[^a-z0-9.-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'webpage';
  } catch {
    hostPart = 'webpage';
  }

  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `pageshot-${hostPart}-${stamp}.${meta.extension}`;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes / 1024;
  let unitIdx = 0;
  while (val >= 1024 && unitIdx < units.length - 1) {
    val /= 1024;
    unitIdx++;
  }
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[unitIdx]}`;
}

export function formatDimensions(width, height) {
  const w = Math.round(Number(width) || 0).toLocaleString();
  const h = Math.round(Number(height) || 0).toLocaleString();
  return `${w} × ${h} px`;
}

export function formatRelativeTime(timestamp, now = Date.now()) {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function getDisplayHost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'file:') {
      return `file://${parsed.pathname.split('/').pop() || 'local-file'}`;
    }
    return `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}`;
  } catch {
    return rawUrl || '';
  }
}
