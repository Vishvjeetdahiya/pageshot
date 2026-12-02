import { CAPTURE_LIMITS } from './constants.js';

/**
 * Computes exact vertical scroll positions for stitching a webpage without gaps or duplicates.
 */
export function computeScrollPlan({
  documentHeight,
  viewportHeight,
  fullPage = true,
  maxCaptureHeightPx = 24000,
  maxSlices = CAPTURE_LIMITS.maxSlices
}) {
  const safeVpHeight = Math.max(1, Math.round(viewportHeight));
  const safeDocHeight = Math.max(safeVpHeight, Math.round(documentHeight));

  if (!fullPage) {
    return {
      offsets: [0],
      effectiveHeight: safeVpHeight,
      truncated: false,
      truncationReason: null
    };
  }

  let effectiveHeight = safeDocHeight;
  let truncated = false;
  let truncationReason = null;

  if (effectiveHeight > maxCaptureHeightPx) {
    effectiveHeight = maxCaptureHeightPx;
    truncated = true;
    truncationReason = `Page height (${safeDocHeight.toLocaleString()} px) exceeded the configured ${maxCaptureHeightPx.toLocaleString()} px capture cap.`;
  }

  const maxOffset = Math.max(0, effectiveHeight - safeVpHeight);
  const offsets = [0];

  if (maxOffset > 0) {
    let next = safeVpHeight;
    while (next < maxOffset && offsets.length < maxSlices - 1) {
      offsets.push(next);
      next += safeVpHeight;
    }

    if (offsets.length >= maxSlices - 1 && next < maxOffset) {
      const cappedEnd = offsets[offsets.length - 1] + safeVpHeight;
      effectiveHeight = Math.min(effectiveHeight, cappedEnd + safeVpHeight);
      const finalOffset = Math.max(0, effectiveHeight - safeVpHeight);
      if (finalOffset > offsets[offsets.length - 1]) {
        offsets.push(finalOffset);
      }
      truncated = true;
      truncationReason = `Capture reached the ${maxSlices}-slice safety limit to protect browser memory.`;
    } else if (maxOffset > offsets[offsets.length - 1]) {
      offsets.push(maxOffset);
    }
  }

  return {
    offsets,
    effectiveHeight,
    truncated,
    truncationReason
  };
}

/**
 * Computes target canvas pixel dimensions while clamping safely below browser canvas ceilings.
 */
export function computeOutputCanvasGeometry({
  logicalWidth,
  logicalHeight,
  desiredScale = 1,
  maxSidePx = CAPTURE_LIMITS.maxCanvasSidePx,
  maxAreaPx = CAPTURE_LIMITS.maxCanvasAreaPx
}) {
  const safeW = Math.max(1, Math.round(logicalWidth));
  const safeH = Math.max(1, Math.round(logicalHeight));
  const targetScale = Math.max(0.25, Number(desiredScale) || 1);

  let effectiveScale = targetScale;
  let scaledDown = false;
  let scaleNotice = null;

  if (safeW * effectiveScale > maxSidePx) {
    effectiveScale = maxSidePx / safeW;
    scaledDown = true;
  }
  if (safeH * effectiveScale > maxSidePx) {
    effectiveScale = Math.min(effectiveScale, maxSidePx / safeH);
    scaledDown = true;
  }

  const area = safeW * effectiveScale * (safeH * effectiveScale);
  if (area > maxAreaPx) {
    effectiveScale = Math.min(effectiveScale, Math.sqrt(maxAreaPx / (safeW * safeH)));
    scaledDown = true;
  }

  const outputWidth = Math.max(1, Math.round(safeW * effectiveScale));
  const outputHeight = Math.max(1, Math.round(safeH * effectiveScale));

  if (scaledDown) {
    scaleNotice = `Output dimensions were proportionally scaled to ${outputWidth.toLocaleString()} × ${outputHeight.toLocaleString()} px to stay within Chromium's single-canvas limit.`;
  }

  return {
    outputWidth,
    outputHeight,
    effectiveScale,
    scaledDown,
    scaleNotice
  };
}

/**
 * Builds a deterministic cache key for identical URL + render settings.
 */
export function computeCacheKey({ url, options }) {
  const viewportKey = options.useCurrentViewport
    ? 'current'
    : `${options.viewportWidth}x${options.viewportHeight}`;

  return JSON.stringify({
    u: url,
    f: options.format,
    q: options.format === 'png' ? 100 : options.quality,
    s: options.scaleFactor,
    v: viewportKey,
    fp: options.fullPage,
    bc: options.blockCookieBanners,
    ba: options.blockAds,
    wl: options.waitForLoad
  });
}
