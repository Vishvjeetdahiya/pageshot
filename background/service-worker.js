import {
  CAPTURE_LIMITS,
  IMAGE_FORMATS,
  STORAGE_KEYS
} from '../shared/constants.js';
import {
  computeCacheKey,
  computeOutputCanvasGeometry,
  computeScrollPlan
} from '../shared/capture-math.js';
import {
  findCachedCapture,
  getCaptureFull,
  saveCapture
} from '../shared/db.js';
import { getSettings } from '../shared/settings.js';
import {
  buildScreenshotFilename,
  normalizeCaptureOptions,
  validateCaptureUrl
} from '../shared/validation.js';

const CDP_SINGLE_SHOT_MAX_DEVICE_PX = 16000;
const CDP_AD_BLOCK_URL_PATTERNS = [
  '*://*.doubleclick.net/*',
  '*://*.googlesyndication.com/*',
  '*://*.googleadservices.com/*',
  '*://*.adnxs.com/*',
  '*://*.taboola.com/*',
  '*://*.outbrain.com/*',
  '*://*.amazon-adsystem.com/*',
  '*://*.criteo.com/*',
  '*://*.pubmatic.com/*'
];

let activeJobControl = null;
let lastCaptureVisibleTime = 0;
let cachedAgentSource = null;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function base64ToBlob(base64, mimeType) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Failed to read screenshot blob.'));
    reader.readAsDataURL(blob);
  });
}

async function getCaptureAgentSource() {
  if (cachedAgentSource) return cachedAgentSource;
  const res = await fetch(chrome.runtime.getURL('content/capture-agent.js'));
  cachedAgentSource = await res.text();
  return cachedAgentSource;
}

async function publishJobState(jobState) {
  try {
    await chrome.storage.local.set({ [STORAGE_KEYS.activeJob]: jobState });
  } catch {
    // Ignore storage write errors during shutdown
  }
  try {
    await chrome.runtime.sendMessage({ type: 'CAPTURE_PROGRESS', job: jobState });
  } catch {
    // Popup or listener may be closed
  }
}

async function setBadge(text, color = '#4F46E5') {
  try {
    await chrome.action.setBadgeBackgroundColor({ color });
    await chrome.action.setBadgeText({ text });
    if (text) {
      setTimeout(() => {
        chrome.action.setBadgeText({ text: '' }).catch(() => {});
      }, 4500);
    }
  } catch {
    // Ignore badge errors
  }
}

async function hasOpenPopup() {
  if (typeof chrome.runtime.getContexts !== 'function') {
    return false;
  }
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['POPUP'] });
    return contexts.length > 0;
  } catch {
    return false;
  }
}

async function waitForTabComplete(tabId, { requireNonBlank = false, timeoutMs = CAPTURE_LIMITS.pageLoadTimeoutMs } = {}) {
  let tab = await chrome.tabs.get(tabId);
  const isCommitted = (t) => !requireNonBlank || (t.url && !t.url.startsWith('about:blank') && !t.pendingUrl);
  if (tab.status === 'complete' && isCommitted(tab)) {
    await delay(120);
    return tab;
  }

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      resolve();
    }, timeoutMs);

    const onUpdated = (updatedTabId, _changeInfo, updatedTab) => {
      if (updatedTabId === tabId && updatedTab.status === 'complete' && isCommitted(updatedTab)) {
        cleanup();
        resolve();
      }
    };

    const onRemoved = (removedTabId) => {
      if (removedTabId === tabId) {
        cleanup();
        reject(new Error('The target tab was closed before capture completed.'));
      }
    };

    const cleanup = () => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.tabs.onRemoved.removeListener(onRemoved);
    };

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.onRemoved.addListener(onRemoved);
  });

  await delay(150);
  return chrome.tabs.get(tabId);
}

async function navigateAndWaitViaCdp(cdp, tabId, targetUrl, { waitForLoad = true, timeoutMs = CAPTURE_LIMITS.pageLoadTimeoutMs } = {}) {
  let loadResolve;
  const loadPromise = new Promise((resolve) => {
    loadResolve = resolve;
  });

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    chrome.debugger.onEvent.removeListener(onEvent);
    loadResolve();
  };

  const targetEvent = waitForLoad ? 'Page.loadEventFired' : 'Page.domContentEventFired';
  const timer = setTimeout(finish, timeoutMs);
  const onEvent = (source, method) => {
    if (source.tabId === tabId && method === targetEvent) {
      finish();
    }
  };
  chrome.debugger.onEvent.addListener(onEvent);

  const navResult = await cdp('Page.navigate', { url: targetUrl });
  if (navResult?.errorText) {
    finish();
    throw new Error(`Unable to load ${targetUrl}: ${navResult.errorText}`);
  }

  await loadPromise;
  await delay(140);
}

async function createThumbnailFromCanvas(sourceCanvas) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const maxW = CAPTURE_LIMITS.thumbnailMaxWidth;
  const maxH = CAPTURE_LIMITS.thumbnailMaxHeight;

  const scale = Math.min(1, maxW / srcW);
  const thumbW = Math.max(1, Math.round(srcW * scale));
  const fullScaledH = Math.max(1, Math.round(srcH * scale));
  const thumbH = Math.min(maxH, fullScaledH);
  const croppedPreview = fullScaledH > maxH;

  const srcCropH = Math.min(srcH, Math.round(thumbH / scale));

  const thumbCanvas = new OffscreenCanvas(thumbW, thumbH);
  const ctx = thumbCanvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, thumbW, thumbH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, srcW, srcCropH, 0, 0, thumbW, thumbH);

  const blob = await thumbCanvas.convertToBlob({ type: 'image/webp', quality: 0.84 });
  return { thumbnailBlob: blob, previewCropped: croppedPreview };
}

async function createThumbnailFromBlob(fullBlob) {
  const bitmap = await createImageBitmap(fullBlob);
  try {
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    const maxW = CAPTURE_LIMITS.thumbnailMaxWidth;
    const maxH = CAPTURE_LIMITS.thumbnailMaxHeight;

    const scale = Math.min(1, maxW / srcW);
    const thumbW = Math.max(1, Math.round(srcW * scale));
    const fullScaledH = Math.max(1, Math.round(srcH * scale));
    const thumbH = Math.min(maxH, fullScaledH);
    const croppedPreview = fullScaledH > maxH;
    const srcCropH = Math.min(srcH, Math.round(thumbH / scale));

    const thumbCanvas = new OffscreenCanvas(thumbW, thumbH);
    const ctx = thumbCanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, thumbW, thumbH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, srcW, srcCropH, 0, 0, thumbW, thumbH);

    const blob = await thumbCanvas.convertToBlob({ type: 'image/webp', quality: 0.84 });
    return {
      width: srcW,
      height: srcH,
      thumbnailBlob: blob,
      previewCropped: croppedPreview
    };
  } finally {
    bitmap.close();
  }
}

async function encodeTileBitmaps({ tiles, logicalWidth, logicalHeight, options }) {
  const geometry = computeOutputCanvasGeometry({
    logicalWidth,
    logicalHeight,
    desiredScale: options.scaleFactor
  });

  const canvas = new OffscreenCanvas(geometry.outputWidth, geometry.outputHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to initialize OffscreenCanvas 2D context.');
  }

  if (options.format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, geometry.outputWidth, geometry.outputHeight);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let destY = 0;
  for (const tile of tiles) {
    const targetH = Math.min(
      geometry.outputHeight - destY,
      Math.max(1, Math.round((tile.cssHeight / logicalHeight) * geometry.outputHeight))
    );
    if (destY >= geometry.outputHeight || targetH <= 0) break;

    ctx.drawImage(
      tile.bitmap,
      0,
      0,
      tile.bitmap.width,
      tile.bitmap.height,
      0,
      destY,
      geometry.outputWidth,
      targetH
    );
    destY += targetH;
  }

  const formatMeta = IMAGE_FORMATS[options.format] || IMAGE_FORMATS.png;
  const convertOptions = { type: formatMeta.mimeType };
  if (formatMeta.supportsQuality) {
    convertOptions.quality = options.quality / 100;
  }

  const fullBlob = await canvas.convertToBlob(convertOptions);
  if (!fullBlob || fullBlob.size <= 0) {
    throw new Error('Rendered image was empty.');
  }

  const thumb = await createThumbnailFromCanvas(canvas);
  return {
    fullBlob,
    imageWidth: geometry.outputWidth,
    imageHeight: geometry.outputHeight,
    effectiveScale: geometry.effectiveScale,
    scaleNotice: geometry.scaleNotice,
    thumbnailBlob: thumb.thumbnailBlob,
    previewCropped: thumb.previewCropped
  };
}

/**
 * Primary capture engine using Chrome DevTools Protocol (chrome.debugger)
 * for true one-shot beyond-viewport screenshots without scroll-and-stitch seams.
 */
async function captureViaCdp({
  tabId,
  targetUrl,
  isNewTab,
  options,
  settings,
  jobId,
  startedAt,
  checkCancelled
}) {
  const debugTarget = { tabId };
  let detachedReason = null;
  let isolatedContextId = null;
  let metricsOverridden = false;
  let agentPrepared = false;
  const tileBitmaps = [];
  const warnings = [];

  const onDetach = (source, reason) => {
    if (source.tabId === tabId) {
      detachedReason = reason || 'canceled_by_user';
    }
  };
  chrome.debugger.onDetach.addListener(onDetach);

  const cdp = async (method, params = {}) => {
    if (detachedReason) {
      throw new Error('Capture stopped because Chrome debugging was detached.');
    }
    return chrome.debugger.sendCommand(debugTarget, method, params);
  };

  const ensureIsolatedAgent = async () => {
    if (isolatedContextId) {
      try {
        const probe = await cdp('Runtime.evaluate', {
          contextId: isolatedContextId,
          expression: 'Boolean(window.__pageshotCaptureApi)',
          returnByValue: true
        });
        if (probe?.result?.value) return isolatedContextId;
      } catch {
        isolatedContextId = null;
      }
    }

    const tree = await cdp('Page.getFrameTree');
    const frameId = tree.frameTree.frame.id;
    const iso = await cdp('Page.createIsolatedWorld', {
      frameId,
      worldName: 'pageshot_capture_world'
    });
    isolatedContextId = iso.executionContextId;

    const agentSource = await getCaptureAgentSource();
    await cdp('Runtime.evaluate', {
      contextId: isolatedContextId,
      expression: agentSource,
      awaitPromise: false
    });
    return isolatedContextId;
  };

  const callAgent = async (methodName, arg = undefined) => {
    const contextId = await ensureIsolatedAgent();
    const argJson = arg === undefined ? 'undefined' : JSON.stringify(arg);
    const res = await cdp('Runtime.evaluate', {
      contextId,
      expression: `window.__pageshotCaptureApi[${JSON.stringify(methodName)}](${argJson})`,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          `Page helper ${methodName} failed.`
      );
    }
    return res.result?.value;
  };

  try {
    await chrome.debugger.attach(debugTarget, '1.3');
    await cdp('Page.enable');

    checkCancelled();

    if (isNewTab) {
      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: 'Configuring page and network...',
        progress: 14,
        url: targetUrl,
        startedAt
      });

      await cdp('Network.enable');
      if (!options.useCache) {
        await cdp('Network.setCacheDisabled', { cacheDisabled: true });
      }
      if (options.blockAds) {
        await cdp('Network.setBlockedURLs', { urls: CDP_AD_BLOCK_URL_PATTERNS });
      }

      if (!options.useCurrentViewport) {
        await cdp('Emulation.setDeviceMetricsOverride', {
          width: options.viewportWidth,
          height: options.viewportHeight,
          deviceScaleFactor: options.scaleFactor,
          mobile: options.viewportWidth <= 500
        });
        metricsOverridden = true;
      } else if (options.scaleFactor !== 1) {
        await cdp('Emulation.setDeviceMetricsOverride', {
          width: 1280,
          height: 800,
          deviceScaleFactor: options.scaleFactor,
          mobile: false
        });
        metricsOverridden = true;
      }

      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: 'Loading target website...',
        progress: 24,
        url: targetUrl,
        startedAt
      });

      await navigateAndWaitViaCdp(cdp, tabId, targetUrl, { waitForLoad: options.waitForLoad });
      isolatedContextId = null;
    } else if (options.waitForLoad) {
      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: 'Waiting for page load...',
        progress: 16,
        url: targetUrl,
        startedAt
      });
      await waitForTabComplete(tabId, { requireNonBlank: false });
    }

    checkCancelled();

    const baseMetrics = await callAgent('metrics');
    const targetVpWidth = options.useCurrentViewport
      ? baseMetrics.viewportWidth
      : options.viewportWidth;
    const targetVpHeight = options.useCurrentViewport
      ? baseMetrics.viewportHeight
      : options.viewportHeight;
    const targetScale = options.scaleFactor;
    const needsMetricsOverride =
      !options.useCurrentViewport || Math.abs((baseMetrics.dpr || 1) - targetScale) > 0.05;

    if (needsMetricsOverride) {
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: targetVpWidth,
        height: targetVpHeight,
        deviceScaleFactor: targetScale,
        mobile: !options.useCurrentViewport && targetVpWidth <= 500
      });
      metricsOverridden = true;
      await delay(160);
    }

    checkCancelled();
    await publishJobState({
      id: jobId,
      status: 'capturing',
      stage: options.fullPage
        ? 'Preparing layout and loading lazy images...'
        : 'Preparing viewport...',
      progress: 42,
      url: targetUrl,
      startedAt
    });

    const prep = await callAgent('prepareCdpCapture', {
      options,
      maxCaptureHeightPx: settings.maxCaptureHeightPx
    });
    agentPrepared = true;

    // Give background tabs a brief unthrottled Service Worker settle beat after scroll-reset
    if (isNewTab) {
      await delay(220);
    }

    checkCancelled();
    await publishJobState({
      id: jobId,
      status: 'capturing',
      stage: 'Capturing full-resolution screenshot...',
      progress: 72,
      url: targetUrl,
      startedAt
    });

    const layoutMetrics = await cdp('Page.getLayoutMetrics');
    const formatMeta = IMAGE_FORMATS[options.format] || IMAGE_FORMATS.png;
    const captureWidth = targetVpWidth;

    let captureHeight;
    if (!options.fullPage) {
      captureHeight = targetVpHeight;
    } else {
      const measuredCssH = Math.ceil(layoutMetrics.cssContentSize?.height || prep.documentHeight || targetVpHeight);
      captureHeight = Math.max(targetVpHeight, measuredCssH);
      if (captureHeight > settings.maxCaptureHeightPx) {
        captureHeight = settings.maxCaptureHeightPx;
        warnings.push(
          `Page height (${measuredCssH.toLocaleString()} px) exceeded the configured ${settings.maxCaptureHeightPx.toLocaleString()} px capture cap.`
        );
      }
    }

    const totalDeviceW = Math.round(captureWidth * targetScale);
    const totalDeviceH = Math.round(captureHeight * targetScale);

    let resultData;

    if (!options.fullPage) {
      // Viewport-only capture at user's current scroll position
      const shotParams = {
        format: formatMeta.id,
        fromSurface: true,
        captureBeyondViewport: true,
        clip: {
          x: prep.scrollX || 0,
          y: prep.scrollY || 0,
          width: targetVpWidth,
          height: targetVpHeight,
          scale: 1
        }
      };
      if (formatMeta.supportsQuality) {
        shotParams.quality = options.quality;
      }

      const shot = await cdp('Page.captureScreenshot', shotParams);
      const fullBlob = base64ToBlob(shot.data, formatMeta.mimeType);
      const thumb = await createThumbnailFromBlob(fullBlob);
      resultData = {
        fullBlob,
        imageWidth: thumb.width,
        imageHeight: thumb.height,
        effectiveScale: targetScale,
        thumbnailBlob: thumb.thumbnailBlob,
        previewCropped: thumb.previewCropped
      };
    } else if (
      totalDeviceW <= CDP_SINGLE_SHOT_MAX_DEVICE_PX &&
      totalDeviceH <= CDP_SINGLE_SHOT_MAX_DEVICE_PX
    ) {
      // Pure one-shot CDP capture beyond viewport (no scroll-and-stitch seams!)
      const shotParams = {
        format: formatMeta.id,
        captureBeyondViewport: true,
        fromSurface: true,
        clip: {
          x: 0,
          y: 0,
          width: captureWidth,
          height: captureHeight,
          scale: 1
        }
      };
      if (formatMeta.supportsQuality) {
        shotParams.quality = options.quality;
      }

      const shot = await cdp('Page.captureScreenshot', shotParams);
      const fullBlob = base64ToBlob(shot.data, formatMeta.mimeType);
      const thumb = await createThumbnailFromBlob(fullBlob);
      resultData = {
        fullBlob,
        imageWidth: thumb.width,
        imageHeight: thumb.height,
        effectiveScale: targetScale,
        thumbnailBlob: thumb.thumbnailBlob,
        previewCropped: thumb.previewCropped
      };
    } else {
      // Extra-tall page (> 16,000 device pixels): tile via CDP clip offsets and assemble cleanly
      const tileCssHeight = Math.max(600, Math.floor(15000 / targetScale));
      const tileCount = Math.ceil(captureHeight / tileCssHeight);

      for (let i = 0; i < tileCount; i += 1) {
        checkCancelled();
        const tileY = i * tileCssHeight;
        const tileH = Math.min(tileCssHeight, captureHeight - tileY);
        if (tileH <= 0) break;

        if (i > 0) {
          await callAgent('prepareTileSlice', { index: i });
        }

        await publishJobState({
          id: jobId,
          status: 'capturing',
          stage: `Capturing high-resolution tile ${i + 1} of ${tileCount}...`,
          progress: Math.min(86, 70 + Math.round(((i + 1) / tileCount) * 16)),
          url: targetUrl,
          startedAt
        });

        const shot = await cdp('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          fromSurface: true,
          clip: {
            x: 0,
            y: tileY,
            width: captureWidth,
            height: tileH,
            scale: 1
          }
        });
        const tileBlob = base64ToBlob(shot.data, 'image/png');
        const bitmap = await createImageBitmap(tileBlob);
        tileBitmaps.push({ bitmap, cssHeight: tileH });
      }

      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: 'Encoding full-page screenshot...',
        progress: 90,
        url: targetUrl,
        startedAt
      });

      const encoded = await encodeTileBitmaps({
        tiles: tileBitmaps,
        logicalWidth: captureWidth,
        logicalHeight: captureHeight,
        options
      });
      if (encoded.scaleNotice) {
        warnings.push(encoded.scaleNotice);
      }
      resultData = encoded;
    }

    if (resultData.previewCropped) {
      warnings.push('Popup thumbnail shows the upper portion; open Full Preview to inspect the complete height.');
    }

    return {
      ...resultData,
      title: prep.title || '',
      url: prep.url || targetUrl,
      viewportWidth: targetVpWidth,
      viewportHeight: targetVpHeight,
      warnings
    };
  } finally {
    chrome.debugger.onDetach.removeListener(onDetach);
    for (const t of tileBitmaps) {
      try {
        t.bitmap.close();
      } catch {
        // Ignore
      }
    }

    if (agentPrepared && !isNewTab && !detachedReason) {
      try {
        await callAgent('restorePage');
      } catch {
        // Ignore
      }
    }

    if (metricsOverridden && !isNewTab && !detachedReason) {
      try {
        await cdp('Emulation.clearDeviceMetricsOverride');
      } catch {
        // Ignore
      }
    }

    if (!detachedReason) {
      try {
        await chrome.debugger.detach(debugTarget);
      } catch {
        // Already detached or closed
      }
    }
  }
}

/* ---------- Fallback Scroll-and-Stitch Engine (used only if DevTools is already open on active tab) ---------- */

async function captureVisibleTabThrottled(windowId) {
  const elapsed = Date.now() - lastCaptureVisibleTime;
  if (elapsed < CAPTURE_LIMITS.minCaptureIntervalMs) {
    await delay(CAPTURE_LIMITS.minCaptureIntervalMs - elapsed);
  }
  let attempt = 0;
  while (attempt < 3) {
    attempt += 1;
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
      lastCaptureVisibleTime = Date.now();
      return dataUrl;
    } catch (err) {
      const msg = err?.message || '';
      if (/MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|rate|quota/i.test(msg) && attempt < 3) {
        await delay(550 * attempt);
        continue;
      }
      throw new Error(msg || 'Failed to capture visible browser viewport.');
    }
  }
  throw new Error('Exceeded capture retry limit.');
}

async function captureViaFallbackVisibleTab({ tabId, windowId, targetUrl, options, settings, jobId, startedAt, checkCancelled }) {
  const warnings = ['Chrome DevTools was already attached to this tab; captured using scroll-and-stitch fallback.'];
  const slices = [];
  let agentInjected = false;

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content/capture-agent.js'] });
    agentInjected = true;

    const prep = await chrome.tabs.sendMessage(tabId, { type: 'AGENT_PREPARE_CAPTURE', options });
    if (!prep?.ok) {
      throw new Error(prep?.error || 'Could not prepare page for capture.');
    }

    const stepHeight = prep.hasInnerScroller
      ? Math.max(100, prep.innerScrollerRect?.height || prep.viewportHeight)
      : prep.viewportHeight;
    const totalScrollableHeight = prep.hasInnerScroller
      ? Math.max(stepHeight, prep.scrollerScrollHeight || prep.documentHeight)
      : prep.documentHeight;

    let plan = computeScrollPlan({
      documentHeight: totalScrollableHeight,
      viewportHeight: stepHeight,
      fullPage: options.fullPage,
      maxCaptureHeightPx: settings.maxCaptureHeightPx,
      maxSlices: CAPTURE_LIMITS.maxSlices
    });

    for (let i = 0; i < plan.offsets.length; i += 1) {
      checkCancelled();
      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: options.fullPage ? `Capturing fallback section ${i + 1} of ${plan.offsets.length}...` : 'Capturing viewport...',
        progress: Math.min(84, 25 + Math.round(((i + 1) / plan.offsets.length) * 58)),
        url: targetUrl,
        startedAt
      });

      const sliceInfo = await chrome.tabs.sendMessage(tabId, {
        type: 'AGENT_PREPARE_SLICE',
        index: i,
        targetY: plan.offsets[i],
        fullPage: options.fullPage,
        waitForLoad: options.waitForLoad,
        postScrollDelayMs: CAPTURE_LIMITS.postScrollDelayMs
      });
      if (!sliceInfo?.ok) throw new Error(sliceInfo?.error || 'Scroll failed.');

      const dataUrl = await captureVisibleTabThrottled(windowId);
      const res = await fetch(dataUrl);
      const bitmap = await createImageBitmap(await res.blob());
      slices.push({
        bitmap,
        actualScrollY: sliceInfo.actualScrollY,
        scrollerScrollTop: sliceInfo.scrollerScrollTop || 0,
        viewportWidth: sliceInfo.viewportWidth,
        viewportHeight: sliceInfo.viewportHeight
      });
    }

    const first = slices[0];
    const vpW = first.viewportWidth;
    const vpH = first.viewportHeight;
    const nativeScaleY = first.bitmap.height / Math.max(1, vpH);
    const totalH = options.fullPage
      ? Math.min(settings.maxCaptureHeightPx, slices.reduce((m, s) => Math.max(m, s.actualScrollY + s.viewportHeight), vpH))
      : vpH;
    const geometry = computeOutputCanvasGeometry({
      logicalWidth: vpW,
      logicalHeight: totalH,
      desiredScale: options.scaleFactor
    });
    const canvas = new OffscreenCanvas(geometry.outputWidth, geometry.outputHeight);
    const ctx = canvas.getContext('2d');
    if (options.format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, geometry.outputWidth, geometry.outputHeight);
    }

    let prevBottom = 0;
    for (let i = 0; i < slices.length; i += 1) {
      const s = slices[i];
      const top = options.fullPage ? s.actualScrollY : 0;
      const bottom = top + s.viewportHeight;
      if (bottom <= prevBottom) continue;
      const cropTop = i === 0 ? 0 : Math.max(0, prevBottom - top);
      const destStart = i === 0 ? 0 : Math.max(top, prevBottom);
      const destY = Math.round(destStart * geometry.effectiveScale);
      if (destY >= geometry.outputHeight) break;
      const destH = Math.min(Math.max(1, Math.round((s.viewportHeight - cropTop) * geometry.effectiveScale)), geometry.outputHeight - destY);
      const srcY = Math.max(0, Math.min(s.bitmap.height - 1, Math.round(cropTop * nativeScaleY)));
      const srcH = Math.max(1, Math.min(s.bitmap.height - srcY, Math.round((destH / geometry.effectiveScale) * nativeScaleY)));
      ctx.drawImage(s.bitmap, 0, srcY, s.bitmap.width, srcH, 0, destY, geometry.outputWidth, destH);
      prevBottom = destStart + destH / geometry.effectiveScale;
    }

    const formatMeta = IMAGE_FORMATS[options.format] || IMAGE_FORMATS.png;
    const fullBlob = await canvas.convertToBlob({
      type: formatMeta.mimeType,
      quality: formatMeta.supportsQuality ? options.quality / 100 : undefined
    });
    const thumb = await createThumbnailFromCanvas(canvas);
    return {
      fullBlob,
      imageWidth: geometry.outputWidth,
      imageHeight: geometry.outputHeight,
      effectiveScale: geometry.effectiveScale,
      thumbnailBlob: thumb.thumbnailBlob,
      previewCropped: thumb.previewCropped,
      title: prep.title || '',
      url: prep.url || targetUrl,
      viewportWidth: vpW,
      viewportHeight: vpH,
      warnings
    };
  } finally {
    for (const s of slices) {
      try { s.bitmap.close(); } catch {}
    }
    if (agentInjected) {
      try { await chrome.tabs.sendMessage(tabId, { type: 'AGENT_RESTORE_PAGE' }); } catch {}
    }
  }
}

/* ---------- Main Orchestration ---------- */

async function runCaptureJob(request) {
  const startedAt = Date.now();
  const jobId = `cap_${startedAt}_${Math.random().toString(36).slice(2, 8)}`;
  const control = { id: jobId, cancelled: false };
  activeJobControl = control;

  const activeTabId = request.activeTabId || null;
  const activeWindowId = request.activeWindowId || null;
  const activeTabUrl = request.activeTabUrl || '';

  let targetUrl = String(request.url || '');
  let tempTabId = null;

  const checkCancelled = () => {
    if (control.cancelled) {
      throw new Error('Screenshot capture was cancelled.');
    }
  };

  try {
    const settings = await getSettings();
    const options = normalizeCaptureOptions(request.options || settings);
    const urlValidation = validateCaptureUrl(request.url);
    if (!urlValidation.valid) {
      throw new Error(urlValidation.message);
    }

    targetUrl = urlValidation.normalizedUrl;
    const cacheKey = computeCacheKey({ url: targetUrl, options });

    await publishJobState({
      id: jobId,
      status: 'capturing',
      stage: 'Checking cache...',
      progress: 5,
      url: targetUrl,
      startedAt
    });

    if (options.useCache && !request.forceRefresh) {
      const ttlMs = settings.cacheTtlMinutes * 60_000;
      const cached = await findCachedCapture(cacheKey, ttlMs);
      if (cached?.meta && cached.fullBlob) {
        await publishJobState({
          id: jobId,
          status: 'completed',
          stage: 'Loaded from cache',
          progress: 100,
          captureId: cached.meta.id,
          fromCache: true,
          url: targetUrl,
          completedAt: Date.now()
        });
        await setBadge('✓', '#059669');
        return { ok: true, captureId: cached.meta.id, fromCache: true };
      }
    }

    const isSameAsActiveTab = Boolean(activeTabId && activeTabUrl && activeTabUrl === targetUrl);
    let captureTabId = activeTabId;
    let isNewTab = false;

    if (!isSameAsActiveTab) {
      await publishJobState({
        id: jobId,
        status: 'capturing',
        stage: 'Opening background capture tab...',
        progress: 10,
        url: targetUrl,
        startedAt
      });

      const created = await chrome.tabs.create({ url: 'about:blank', active: false });
      tempTabId = created.id;
      captureTabId = created.id;
      isNewTab = true;
    }

    checkCancelled();

    let captureResult;
    try {
      captureResult = await captureViaCdp({
        tabId: captureTabId,
        targetUrl,
        isNewTab,
        options,
        settings,
        jobId,
        startedAt,
        checkCancelled
      });
    } catch (cdpErr) {
      const msg = cdpErr?.message || '';
      if (!isNewTab && activeWindowId && /Another debugger is already attached/i.test(msg)) {
        captureResult = await captureViaFallbackVisibleTab({
          tabId: captureTabId,
          windowId: activeWindowId,
          targetUrl,
          options,
          settings,
          jobId,
          startedAt,
          checkCancelled
        });
      } else {
        throw cdpErr;
      }
    }

    const formatMeta = IMAGE_FORMATS[options.format] || IMAGE_FORMATS.png;
    const captureId = `shot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const record = {
      id: captureId,
      url: captureResult.url || targetUrl,
      title: captureResult.title || urlValidation.hostname,
      createdAt: Date.now(),
      durationMs: Date.now() - startedAt,
      format: options.format,
      mimeType: formatMeta.mimeType,
      quality: formatMeta.supportsQuality ? options.quality : null,
      scaleFactor: options.scaleFactor,
      effectiveScale: Number(captureResult.effectiveScale.toFixed(2)),
      viewportWidth: captureResult.viewportWidth,
      viewportHeight: captureResult.viewportHeight,
      requestedViewportWidth: options.useCurrentViewport ? captureResult.viewportWidth : options.viewportWidth,
      requestedViewportHeight: options.useCurrentViewport ? captureResult.viewportHeight : options.viewportHeight,
      imageWidth: captureResult.imageWidth,
      imageHeight: captureResult.imageHeight,
      fileSize: captureResult.fullBlob.size,
      thumbnailBlob: captureResult.thumbnailBlob,
      previewCropped: captureResult.previewCropped,
      options,
      cacheKey,
      warnings: captureResult.warnings || []
    };

    await saveCapture(record, captureResult.fullBlob, settings.maxHistoryItems);

    await publishJobState({
      id: jobId,
      status: 'completed',
      stage: 'Screenshot ready',
      progress: 100,
      captureId,
      fromCache: false,
      url: record.url,
      completedAt: Date.now()
    });
    await setBadge('✓', '#059669');

    if (!request.suppressAutoOpen) {
      const popupOpen = await hasOpenPopup();
      if (settings.autoOpenPreviewTab || !popupOpen) {
        await chrome.tabs.create({
          url: chrome.runtime.getURL(`preview/preview.html?id=${encodeURIComponent(captureId)}`)
        });
      }
    }

    return { ok: true, captureId, fromCache: false };
  } catch (err) {
    const errorMessage = err?.message || 'Screenshot capture failed.';
    await publishJobState({
      id: jobId,
      status: control.cancelled ? 'cancelled' : 'error',
      stage: control.cancelled ? 'Capture cancelled' : 'Capture failed',
      progress: 0,
      error: errorMessage,
      url: targetUrl,
      completedAt: Date.now()
    });
    if (!control.cancelled) {
      await setBadge('!', '#DC2626');
    }
    return { ok: false, error: errorMessage, cancelled: control.cancelled };
  } finally {
    if (tempTabId) {
      try {
        await chrome.tabs.remove(tempTabId);
      } catch {
        // Already closed
      }
    }
    if (activeJobControl?.id === jobId) {
      activeJobControl = null;
    }
  }
}

async function handleDownloadCapture({ captureId, saveAs }) {
  const full = await getCaptureFull(captureId);
  if (!full?.fullBlob || !full.meta) {
    throw new Error('Screenshot data is no longer available.');
  }
  const filename = buildScreenshotFilename(full.meta.url, full.meta.format, full.meta.createdAt);
  const dataUrl = await blobToDataUrl(full.fullBlob);
  return chrome.downloads.download({
    url: dataUrl,
    filename,
    saveAs: Boolean(saveAs)
  });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'START_CAPTURE') {
    if (activeJobControl) {
      sendResponse({ ok: false, busy: true, error: 'A screenshot capture is already in progress.' });
      return false;
    }
    runCaptureJob(message.payload || {})
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Capture failed.' }));
    return true;
  }

  if (message.type === 'CANCEL_CAPTURE') {
    if (activeJobControl) {
      activeJobControl.cancelled = true;
      sendResponse({ ok: true });
    } else {
      sendResponse({ ok: false });
    }
    return false;
  }

  if (message.type === 'GET_ACTIVE_JOB') {
    chrome.storage.local.get(STORAGE_KEYS.activeJob)
      .then((res) => sendResponse({ ok: true, job: res?.[STORAGE_KEYS.activeJob] || null, running: Boolean(activeJobControl) }))
      .catch(() => sendResponse({ ok: true, job: null, running: false }));
    return true;
  }

  if (message.type === 'DOWNLOAD_CAPTURE') {
    handleDownloadCapture(message.payload || {})
      .then((downloadId) => sendResponse({ ok: true, downloadId }))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Download failed.' }));
    return true;
  }

  return false;
});
