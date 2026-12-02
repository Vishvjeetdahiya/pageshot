/**
 * PageShot In-Page Capture Agent
 * Supports both CDP Isolated-World execution (window.__pageshotCaptureApi)
 * and chrome.runtime messaging (when injected via chrome.scripting for fallback).
 */

(() => {
  if (window.__pageshotCaptureApi) {
    return;
  }

  const STYLE_ELEMENT_ID = '__pageshot_capture_css';
  const state = {
    prepared: false,
    initialScrollX: 0,
    initialScrollY: 0,
    hiddenFixedElements: [],
    unstuckStickyElements: [],
    hiddenFilterElements: [],
    unlockedScrollNodes: [],
    expandedInnerNodes: [],
    innerScroller: null,
    innerScrollerInitialTop: 0,
    innerScrollerRect: null
  };

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function nextAnimationFrames(count = 2) {
    if (document.hidden) {
      return delay(count * 32);
    }
    return Promise.race([
      new Promise((resolve) => {
        let remaining = count;
        const tick = () => {
          remaining -= 1;
          if (remaining <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
      delay(count * 60 + 80)
    ]);
  }

  async function waitForDocumentComplete(timeoutMs = 8000) {
    if (document.readyState === 'complete') return;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        window.removeEventListener('load', done);
        resolve();
      }, timeoutMs);
      const done = () => {
        clearTimeout(timer);
        window.removeEventListener('load', done);
        resolve();
      };
      window.addEventListener('load', done, { once: true });
    });
  }

  async function waitForFonts(timeoutMs = 2000) {
    if (!document.fonts?.ready) return;
    await Promise.race([document.fonts.ready.catch(() => {}), delay(timeoutMs)]);
  }

  function isElementInViewport(el) {
    const rect = el.getBoundingClientRect();
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom >= -250 &&
      rect.top <= window.innerHeight + 250 &&
      rect.right >= 0 &&
      rect.left <= window.innerWidth
    );
  }

  async function waitForVisibleImages(timeoutMs = 1500) {
    const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
      if (!isElementInViewport(img)) return false;
      if (img.loading === 'lazy') {
        img.loading = 'eager';
      }
      return Boolean(img.currentSrc || img.src) && !img.complete;
    });

    if (!imgs.length) return;

    await Promise.race([
      Promise.all(
        imgs.map(
          (img) =>
            new Promise((resolve) => {
              const finish = () => {
                img.removeEventListener('load', finish);
                img.removeEventListener('error', finish);
                if (typeof img.decode === 'function') {
                  img.decode().catch(() => {}).finally(resolve);
                } else {
                  resolve();
                }
              };
              img.addEventListener('load', finish, { once: true });
              img.addEventListener('error', finish, { once: true });
              if (img.complete) finish();
            })
        )
      ),
      delay(timeoutMs)
    ]);
  }

  function saveInlineProps(el, propNames) {
    const saved = {};
    for (const prop of propNames) {
      saved[prop] = {
        value: el.style.getPropertyValue(prop),
        priority: el.style.getPropertyPriority(prop)
      };
    }
    return {
      el,
      hadAttr: el.hasAttribute('style'),
      saved
    };
  }

  function restoreSavedProps(list, markerAttr) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const item = list[i];
      const { el } = item;
      if (!el?.isConnected) continue;
      if (markerAttr) {
        delete el.dataset[markerAttr];
      }
      if (!item.hadAttr) {
        el.removeAttribute('style');
      } else {
        for (const [prop, meta] of Object.entries(item.saved)) {
          if (meta.value) el.style.setProperty(prop, meta.value, meta.priority);
          else el.style.removeProperty(prop);
        }
      }
    }
    list.length = 0;
  }

  function saveAndHideFixed(el) {
    if (!el || el.nodeType !== 1 || el.dataset.__psHidden === '1') return;
    state.hiddenFixedElements.push(saveInlineProps(el, ['visibility', 'pointer-events']));
    el.dataset.__psHidden = '1';
    el.style.setProperty('visibility', 'hidden', 'important');
    el.style.setProperty('pointer-events', 'none', 'important');
  }

  function saveAndUnstick(el) {
    if (!el || el.nodeType !== 1 || el.dataset.__psUnstuck === '1') return;
    state.unstuckStickyElements.push(saveInlineProps(el, ['position']));
    el.dataset.__psUnstuck = '1';
    el.style.setProperty('position', 'relative', 'important');
  }

  function collapseElement(el) {
    if (!el || el.nodeType !== 1 || el.dataset.__psCollapsed === '1') return;
    state.hiddenFilterElements.push(saveInlineProps(el, ['display', 'visibility', 'pointer-events']));
    el.dataset.__psCollapsed = '1';
    el.style.setProperty('display', 'none', 'important');
  }

  function injectCaptureCss({ blockCookieBanners, blockAds }) {
    let styleEl = document.getElementById(STYLE_ELEMENT_ID);
    if (styleEl) styleEl.remove();

    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;

    const rules = [
      'html, body, * { scroll-behavior: auto !important; scroll-snap-type: none !important; }',
      '*, *::before, *::after { animation-duration: 0.001ms !important; animation-delay: 0ms !important; transition-duration: 0.001ms !important; transition-delay: 0ms !important; }',
      'html, body { overflow-anchor: none !important; }',
      'html { scrollbar-color: transparent transparent !important; }',
      'html::-webkit-scrollbar-thumb, body::-webkit-scrollbar-thumb { background: transparent !important; }'
    ];

    if (blockCookieBanners) {
      rules.push(`
        #onetrust-consent-sdk,
        #onetrust-banner-sdk,
        .onetrust-pc-dark-filter,
        #CybotCookiebotDialog,
        #CybotCookiebotDialogBodyUnderlay,
        #truste-consent-track,
        .truste_overlay,
        .truste_box_overlay,
        #qc-cmp2-container,
        .qc-cmp2-container,
        #didomi-host,
        .didomi-popup-container,
        #klaro,
        .klaro .cookie-modal,
        .klaro .cookie-notice,
        .osano-cm-window,
        #cmplz-cookiebanner-container,
        #cky-consent-bar,
        .cky-overlay,
        .cky-modal,
        #usercentrics-root,
        .fc-consent-root,
        div[id^="sp_message_container"],
        #cmpbox,
        #cmpbox2,
        .cmpboxBG,
        [data-cookiefirst-widget],
        #cookie-law-info-bar,
        .cc-window.cc-banner,
        #cookiebanner,
        #cookie-banner {
          display: none !important;
          visibility: hidden !important;
        }
      `);
    }

    if (blockAds) {
      rules.push(`
        ins.adsbygoogle,
        div[id^="google_ads_iframe"],
        div[id^="div-gpt-ad"],
        iframe[id^="google_ads_iframe"],
        [data-google-query-id],
        [data-ad-slot],
        [data-ad-unit],
        amp-ad,
        iframe[src*="doubleclick.net"],
        iframe[src*="googlesyndication.com"],
        iframe[src*="amazon-adsystem.com"],
        iframe[src*="adnxs.com"],
        iframe[src*="taboola.com"],
        iframe[src*="outbrain.com"],
        #taboola-below-article-thumbnails,
        .OUTBRAIN,
        [data-widget-id*="taboola"],
        [aria-label="advertisement" i],
        [aria-label="sponsored" i],
        .ad-banner,
        .ad-container,
        .ad-slot {
          display: none !important;
          visibility: hidden !important;
        }
      `);
    }

    styleEl.textContent = rules.join('\n');
    (document.head || document.documentElement).appendChild(styleEl);
  }

  function applyHeuristicFilters({ blockCookieBanners, blockAds }) {
    if (blockCookieBanners) {
      const candidates = document.querySelectorAll(
        '[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [class*="consent" i], [data-testid*="cookie" i], [role="dialog"], aside[aria-label*="cookie" i]'
      );
      for (const el of candidates) {
        if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;
        const text = (el.textContent || '').toLowerCase();
        const attr = `${el.id} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('aria-label') || ''}`.toLowerCase();
        const style = getComputedStyle(el);
        const isOverlay = style.position === 'fixed' || style.position === 'sticky' || Number(style.zIndex) >= 100;
        const looksCookie =
          /\b(cookie|cookies|consent|gdpr|privacy preferences|accept all|manage preferences)\b/.test(text) ||
          /(cookie-banner|cookie-consent|cookie-notice|onetrust|cookiebot|didomi|quantcast)/.test(attr);
        const rect = el.getBoundingClientRect();
        const notMainContent = rect.height < window.innerHeight * 0.88;

        if (isOverlay && looksCookie && notMainContent && rect.width > 120 && rect.height > 28) {
          collapseElement(el);
        }
      }

      for (const node of [document.documentElement, document.body]) {
        if (!node) continue;
        const comp = getComputedStyle(node);
        if (comp.overflowY === 'hidden' || comp.overflow === 'hidden') {
          state.unlockedScrollNodes.push(saveInlineProps(node, ['overflow', 'overflow-y']));
          node.style.setProperty('overflow-y', 'auto', 'important');
        }
      }
    }

    if (blockAds) {
      const adNodes = document.querySelectorAll('iframe, aside, div, section');
      for (const el of adNodes) {
        if (el.tagName === 'HTML' || el.tagName === 'BODY') continue;
        const idCls = `${el.id} ${typeof el.className === 'string' ? el.className : ''}`.toLowerCase();
        if (/(^|[\s_-])(ad-slot|ad-banner|ad-wrapper|ad-unit|sponsored-box|adsense)([\s_-]|$)/.test(idCls)) {
          const rect = el.getBoundingClientRect();
          if (rect.height > 0 && rect.height < window.innerHeight * 0.8) {
            collapseElement(el);
          }
        }
      }
    }
  }

  function testWindowCanScroll() {
    const root = document.scrollingElement || document.documentElement;
    if (!root) return false;
    const maxDocHeight = Math.max(root.scrollHeight, document.documentElement?.scrollHeight || 0);
    if (maxDocHeight <= window.innerHeight + 8) return false;

    const compHtml = getComputedStyle(document.documentElement);
    if (compHtml.overflowY === 'hidden') return false;

    const prev = window.scrollY;
    const probe = prev > 5 ? prev - 4 : 4;
    window.scrollTo(0, probe);
    const moved = Math.abs(window.scrollY - prev) >= 1;
    window.scrollTo(0, prev);
    return moved;
  }

  function findBestScrollTarget() {
    const root = document.scrollingElement || document.documentElement;
    const windowScrolls = testWindowCanScroll();
    const rootScrollHeight = root ? root.scrollHeight : window.innerHeight;

    let bestInner = null;
    let bestScore = 0;

    const candidates = [
      document.body,
      ...document.querySelectorAll('main, [role="main"], #__next, #root, #app, div, section, article')
    ].filter(Boolean);

    for (const el of candidates) {
      if (el === document.documentElement) continue;
      if (el === root && windowScrolls) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < window.innerWidth * 0.45 || rect.height < window.innerHeight * 0.45) continue;
      const scrollRange = el.scrollHeight - el.clientHeight;
      if (scrollRange <= 24) continue;

      const comp = getComputedStyle(el);
      const isScrollableStyle =
        comp.overflowY === 'auto' ||
        comp.overflowY === 'scroll' ||
        comp.overflowY === 'overlay' ||
        (el === document.body && comp.overflowY !== 'hidden');
      if (!isScrollableStyle) continue;

      const prevTop = el.scrollTop;
      const probeTop = prevTop > 5 ? prevTop - 4 : 4;
      el.scrollTop = probeTop;
      const moved = Math.abs(el.scrollTop - prevTop) >= 1;
      el.scrollTop = prevTop;
      if (!moved) continue;

      const score = scrollRange * (rect.width / Math.max(1, window.innerWidth));
      if (score > bestScore) {
        bestScore = score;
        bestInner = el;
      }
    }

    if (!windowScrolls && bestInner) {
      return bestInner;
    }
    if (bestInner && bestInner.scrollHeight > rootScrollHeight + 120) {
      return bestInner;
    }
    return null;
  }

  function scrollTargetTo(targetY) {
    if (state.innerScroller && state.innerScroller.isConnected) {
      state.innerScroller.scrollTop = Math.max(0, targetY);
      state.innerScroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    } else {
      const root = document.scrollingElement || document.documentElement;
      if (root) {
        root.scrollTop = Math.max(0, targetY);
      }
      window.scrollTo({ left: 0, top: Math.max(0, targetY), behavior: 'instant' });
      window.dispatchEvent(new Event('scroll'));
    }
  }

  function measureMetrics() {
    const docEl = document.scrollingElement || document.documentElement;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    if (state.innerScroller && state.innerScroller.isConnected) {
      const rect = state.innerScroller.getBoundingClientRect();
      state.innerScrollerRect = {
        left: Math.max(0, Math.round(rect.left)),
        top: Math.max(0, Math.round(rect.top)),
        width: Math.min(viewportWidth, Math.round(rect.width)),
        height: Math.min(viewportHeight, Math.round(rect.height))
      };
      return {
        viewportWidth,
        viewportHeight,
        dpr: window.devicePixelRatio || 1,
        scrollX: Math.round(window.scrollX),
        scrollY: Math.round(window.scrollY),
        documentWidth: viewportWidth,
        documentHeight: Math.max(viewportHeight, Math.round(rect.top + state.innerScroller.scrollHeight)),
        scrollerClientHeight: Math.round(state.innerScroller.clientHeight),
        scrollerScrollHeight: Math.round(state.innerScroller.scrollHeight),
        hasInnerScroller: true,
        innerScrollerRect: state.innerScrollerRect
      };
    }

    const documentWidth = Math.max(
      viewportWidth,
      docEl?.scrollWidth || 0,
      document.body?.scrollWidth || 0
    );
    const documentHeight = Math.max(
      viewportHeight,
      docEl?.scrollHeight || 0,
      document.documentElement?.scrollHeight || 0,
      document.body?.scrollHeight || 0
    );

    return {
      viewportWidth,
      viewportHeight,
      dpr: window.devicePixelRatio || 1,
      scrollX: Math.round(window.scrollX),
      scrollY: Math.round(window.scrollY),
      documentWidth,
      documentHeight,
      hasInnerScroller: false,
      innerScrollerRect: null
    };
  }

  function handleFixedAndStickyElements() {
    if (state.hiddenFixedElements.length > 0 || state.unstuckStickyElements.length > 0) return;

    const all = document.querySelectorAll('body *');
    const vpW = window.innerWidth;
    const vpH = window.innerHeight;

    for (const el of all) {
      if (el.id === STYLE_ELEMENT_ID || el.dataset.__psCollapsed === '1') continue;
      if (state.innerScroller && (el === state.innerScroller || el.contains(state.innerScroller))) {
        continue;
      }

      const comp = getComputedStyle(el);
      if (comp.display === 'none' || comp.visibility === 'hidden') continue;

      if (comp.position === 'sticky') {
        saveAndUnstick(el);
        continue;
      }

      if (comp.position === 'fixed') {
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        if (rect.height > vpH * 0.82 && rect.width > vpW * 0.82) continue;
        saveAndHideFixed(el);
      }
    }
  }

  function expandInnerScrollerForOneShot() {
    if (!state.innerScroller || !state.innerScroller.isConnected) return false;
    const scroller = state.innerScroller;

    // Expand scroller and locked 100vh ancestors so Blink renders full content height in Page.captureScreenshot
    const chain = [];
    let cur = scroller;
    while (cur && cur.nodeType === 1) {
      chain.push(cur);
      if (cur === document.documentElement) break;
      cur = cur.parentElement;
    }

    for (const node of chain) {
      state.expandedInnerNodes.push(saveInlineProps(node, ['height', 'max-height', 'overflow', 'overflow-y']));
      node.style.setProperty('height', 'auto', 'important');
      node.style.setProperty('max-height', 'none', 'important');
      node.style.setProperty('overflow-y', 'visible', 'important');
    }
    return true;
  }

  async function warmupLazyContent(maxHeightPx = 24000) {
    const scroller = state.innerScroller;
    const maxScroll = Math.min(
      maxHeightPx,
      scroller ? scroller.scrollHeight : Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0)
    );

    // Force eager loading on all images right away
    const allImgs = Array.from(document.querySelectorAll('img'));
    for (const img of allImgs) {
      if (img.loading === 'lazy') {
        img.loading = 'eager';
      }
    }

    const pendingImgs = allImgs.filter((img) => Boolean(img.currentSrc || img.src) && !img.complete);
    if (pendingImgs.length > 0 || maxScroll > window.innerHeight * 1.2) {
      // Sample evenly across the page (up to 8 hops) so IntersectionObservers fire without 50-second timer chains
      const hops = Math.min(8, Math.max(1, Math.ceil(maxScroll / Math.max(300, window.innerHeight))));
      const hopSize = maxScroll / hops;
      for (let i = 1; i <= hops; i += 1) {
        scrollTargetTo(Math.round(i * hopSize));
        // Yield microtask + macrotask only on visible tabs; avoid Chrome's 1000ms background timer throttling
        if (!document.hidden) {
          await nextAnimationFrames(1);
          await delay(90);
        }
      }
      if (pendingImgs.length > 0) {
        await waitForVisibleImages(1200);
      }
    }

    scrollTargetTo(0);
    if (!document.hidden) {
      await nextAnimationFrames(2);
      await delay(180);
    }
  }

  async function prepareCdpCapture({ options = {}, maxCaptureHeightPx = 24000 } = {}) {
    restorePage();

    state.prepared = true;
    state.initialScrollX = window.scrollX;
    state.initialScrollY = window.scrollY;

    if (options.waitForLoad) {
      await waitForDocumentComplete(8000);
      await waitForFonts(2000);
    }

    injectCaptureCss({
      blockCookieBanners: Boolean(options.blockCookieBanners),
      blockAds: Boolean(options.blockAds)
    });

    applyHeuristicFilters({
      blockCookieBanners: Boolean(options.blockCookieBanners),
      blockAds: Boolean(options.blockAds)
    });

    state.innerScroller = options.fullPage ? findBestScrollTarget() : null;
    state.innerScrollerInitialTop = state.innerScroller ? state.innerScroller.scrollTop : 0;

    if (options.fullPage) {
      if (options.waitForLoad) {
        await warmupLazyContent(maxCaptureHeightPx);
      } else {
        scrollTargetTo(0);
        await nextAnimationFrames(2);
      }

      if (state.innerScroller) {
        expandInnerScrollerForOneShot();
        await nextAnimationFrames(2);
        await delay(120);
      }
    } else if (options.waitForLoad) {
      await waitForVisibleImages(1200);
    }

    return {
      ok: true,
      title: document.title || '',
      url: window.location.href,
      ...measureMetrics()
    };
  }

  async function prepareTileSlice({ index }) {
    if (index > 0) {
      handleFixedAndStickyElements();
      await nextAnimationFrames(1);
    }
    return { ok: true };
  }

  async function prepareCapture(options = {}) {
    restorePage();

    state.prepared = true;
    state.initialScrollX = window.scrollX;
    state.initialScrollY = window.scrollY;

    if (options.waitForLoad) {
      await waitForDocumentComplete(8000);
      await waitForFonts(2000);
    }

    injectCaptureCss({
      blockCookieBanners: Boolean(options.blockCookieBanners),
      blockAds: Boolean(options.blockAds)
    });

    applyHeuristicFilters({
      blockCookieBanners: Boolean(options.blockCookieBanners),
      blockAds: Boolean(options.blockAds)
    });

    state.innerScroller = options.fullPage ? findBestScrollTarget() : null;
    state.innerScrollerInitialTop = state.innerScroller ? state.innerScroller.scrollTop : 0;

    if (options.fullPage) {
      scrollTargetTo(0);
    }

    await nextAnimationFrames(2);
    if (options.waitForLoad) {
      await waitForVisibleImages(1500);
    }

    return {
      ok: true,
      title: document.title || '',
      url: window.location.href,
      ...measureMetrics()
    };
  }

  async function prepareSlice({ index, targetY, fullPage, waitForLoad, postScrollDelayMs = 180 }) {
    if (fullPage && index > 0) {
      handleFixedAndStickyElements();
    }

    if (fullPage) {
      scrollTargetTo(targetY);
    }

    await nextAnimationFrames(2);
    await delay(postScrollDelayMs);

    if (fullPage && waitForLoad) {
      await waitForVisibleImages(1200);
    }

    const metrics = measureMetrics();
    const scrollerScrollTop =
      state.innerScroller && state.innerScroller.isConnected
        ? Math.round(state.innerScroller.scrollTop)
        : 0;

    return {
      ok: true,
      actualScrollX: Math.round(window.scrollX),
      actualScrollY: Math.round(window.scrollY),
      scrollerScrollTop,
      ...metrics
    };
  }

  function restorePage() {
    restoreSavedProps(state.expandedInnerNodes, null);
    restoreSavedProps(state.hiddenFixedElements, '__psHidden');
    restoreSavedProps(state.unstuckStickyElements, '__psUnstuck');
    restoreSavedProps(state.hiddenFilterElements, '__psCollapsed');
    restoreSavedProps(state.unlockedScrollNodes, null);

    const styleEl = document.getElementById(STYLE_ELEMENT_ID);
    if (styleEl) styleEl.remove();

    if (state.prepared) {
      if (state.innerScroller && state.innerScroller.isConnected) {
        state.innerScroller.scrollTop = state.innerScrollerInitialTop;
      }
      window.scrollTo({ left: state.initialScrollX, top: state.initialScrollY, behavior: 'instant' });
    }

    state.prepared = false;
    state.innerScroller = null;
    state.innerScrollerRect = null;
    return { ok: true };
  }

  function getMetrics() {
    return {
      ok: true,
      title: document.title || '',
      url: window.location.href,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      scrollX: Math.round(window.scrollX),
      scrollY: Math.round(window.scrollY)
    };
  }

  window.__pageshotCaptureApi = {
    ping: () => ({ ok: true }),
    metrics: getMetrics,
    prepareCdpCapture,
    prepareTileSlice,
    prepareCapture,
    prepareSlice,
    restorePage
  };

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || !message.type) return false;

      if (message.type === 'AGENT_PING') {
        sendResponse({ ok: true });
        return false;
      }

      if (message.type === 'AGENT_METRICS') {
        sendResponse(getMetrics());
        return false;
      }

      if (message.type === 'AGENT_PREPARE_CAPTURE') {
        prepareCapture(message.options || {})
          .then(sendResponse)
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to prepare page.' }));
        return true;
      }

      if (message.type === 'AGENT_PREPARE_SLICE') {
        prepareSlice(message)
          .then(sendResponse)
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'Failed to scroll page.' }));
        return true;
      }

      if (message.type === 'AGENT_RESTORE_PAGE') {
        try {
          sendResponse(restorePage());
        } catch (err) {
          sendResponse({ ok: false, error: err?.message || 'Restore failed.' });
        }
        return false;
      }

      return false;
    });
  }
})();
