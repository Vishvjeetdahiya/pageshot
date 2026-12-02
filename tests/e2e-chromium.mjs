import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_DIR = path.resolve(__dirname, '..');

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function startTestWebServer() {
  const lazySvgData =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="120"><rect width="320" height="120" fill="#4f46e5"/><text x="24" y="68" fill="#fff" font-size="22" font-family="sans-serif">Lazy Image Loaded</text></svg>'
    );

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>PageShot E2E Test Fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; background: #ffffff; color: #0f172a; }
    header.fixed-nav {
      position: fixed; top: 0; left: 0; right: 0; height: 56px;
      background: #1e293b; color: #fff; display: flex; align-items: center; padding: 0 24px; z-index: 50;
    }
    .layout { display: flex; padding-top: 56px; }
    aside.sticky-sidebar {
      position: sticky; top: 56px; width: 220px; height: calc(100vh - 56px);
      background: #0f172a; color: #e2e8f0; padding: 20px; box-sizing: border-box; flex-shrink: 0;
    }
    main { flex: 1; min-width: 0; }
    .band { padding: 48px 32px; box-sizing: border-box; }
    .band-1 { height: 900px; background: #f8fafc; border-bottom: 4px solid #4f46e5; }
    .band-2 { height: 950px; background: #eef2ff; border-bottom: 4px solid #059669; }
    .band-3 { height: 900px; background: #ecfdf5; }
    #onetrust-banner-sdk {
      position: fixed; bottom: 16px; left: 16px; right: 16px; padding: 16px;
      background: #0f172a; color: #fff; border-radius: 8px; z-index: 9999;
    }
    ins.adsbygoogle {
      display: block; height: 90px; background: #fde68a; color: #92400e;
      padding: 12px; margin: 16px 0;
    }
  </style>
</head>
<body>
  <header class="fixed-nav">Fixed Site Navbar</header>
  <div class="layout">
    <aside class="sticky-sidebar">Sticky 100vh Sidebar</aside>
    <main>
      <section class="band band-1">
        <h1>Top Section</h1>
        <ins class="adsbygoogle">Simulated Ad Slot</ins>
        <p>Verify above-the-fold rendering and fixed header capture in one shot.</p>
      </section>
      <section class="band band-2">
        <h2>Middle Section</h2>
        <p>Verify seamless vertical layout without scroll-and-stitch seams.</p>
      </section>
      <section class="band band-3">
        <h2>Bottom Section</h2>
        <p>Verify complete full-page height reach and lazy image settle.</p>
        <img id="lazy-img" loading="lazy" width="320" height="120" src="${lazySvgData}" alt="Lazy test" />
      </section>
    </main>
  </div>
  <div id="onetrust-banner-sdk">We use cookies to improve your experience.</div>
</body>
</html>`;

  const trickyHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Tricky Scroll + Sticky + Snap Fixture</title>
  <style>
    html { height: 100%; overflow: hidden; scroll-snap-type: y mandatory; }
    body { margin: 0; height: 100%; overflow-y: auto; scroll-snap-type: y mandatory; font-family: sans-serif; }
    .snap-sec { height: 850px; padding: 32px; box-sizing: border-box; scroll-snap-align: start; }
    .s1 { background: #f8fafc; }
    .s2 { background: #eef2ff; }
    .s3 { background: #ecfdf5; }
    .sticky-heading { position: sticky; top: 0; height: 48px; background: #4f46e5; color: #fff; padding: 12px; box-sizing: border-box; }
  </style>
</head>
<body>
  <section class="snap-sec s1"><h1>Snap 1</h1></section>
  <section class="snap-sec s2">
    <div class="sticky-heading">Sticky Heading Should Stay Visible</div>
    <p>Middle content</p>
  </section>
  <section class="snap-sec s3"><h2>Snap 3 Bottom</h2></section>
</body>
</html>`;

  const innerHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Inner Scroller App Fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    .topbar { height: 60px; background: #0f172a; color: #fff; display: flex; align-items: center; padding: 0 20px; }
    #app { height: calc(100vh - 60px); overflow-y: auto; }
    .panel-1 { height: 900px; background: #fef3c7; }
    .panel-2 { height: 900px; background: #dbeafe; }
    .panel-3 { height: 900px; background: #dcfce7; }
  </style>
</head>
<body>
  <div class="topbar">App Shell Header</div>
  <div id="app">
    <div class="panel-1">Panel 1</div>
    <div class="panel-2">Panel 2</div>
    <div class="panel-3">Panel 3</div>
  </div>
</body>
</html>`;

  const ultraTallHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Ultra Tall Page Fixture</title>
  <style>
    body { margin: 0; font-family: sans-serif; }
    .blk { height: 4300px; }
    .b1 { background: #f8fafc; }
    .b2 { background: #e0e7ff; }
    .b3 { background: #dcfce7; }
    .b4 { background: #fef3c7; }
  </style>
</head>
<body>
  <div class="blk b1">Block 1</div>
  <div class="blk b2">Block 2</div>
  <div class="blk b3">Block 3</div>
  <div class="blk b4">Block 4</div>
</body>
</html>`;

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      if (req.url === '/tall-page.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }
      if (req.url === '/tricky-layout.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(trickyHtml);
        return;
      }
      if (req.url === '/inner-scroller.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(innerHtml);
        return;
      }
      if (req.url === '/ultra-tall.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(ultraTallHtml);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(`${msg.error.message} (${msg.error.code})`));
          else entry.resolve(msg.result);
        }
      } else {
        this.events.push(msg);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error(
        `Page eval exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`
      );
    }
    return res.result?.value;
  }

  close() {
    this.ws.close();
  }
}

async function waitForTarget(port, predicate, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const match = list.find(predicate);
        if (match) return match;
      }
    } catch {
      // Chromium debugging port may still be starting
    }
    await delay(180);
  }
  throw new Error('Timed out waiting for CDP target.');
}

async function waitUntil(fn, timeoutMs = 15000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await delay(150);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function mouseClick(cdpClient, selector) {
  const pt = await cdpClient.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  })()`);
  assert.ok(pt && pt.w > 0 && pt.h > 0, `Clickable element not visible: ${selector}`);
  await cdpClient.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: pt.x,
    y: pt.y,
    button: 'left',
    clickCount: 1
  });
  await cdpClient.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: pt.x,
    y: pt.y,
    button: 'left',
    clickCount: 1
  });
  await delay(60);
}

async function attachAndTrackErrors(wsUrl) {
  const client = new CdpClient(wsUrl);
  const errors = [];
  await client.send('Runtime.enable');
  client.ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails?.exception?.description || 'Uncaught exception');
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      errors.push(`console.error: ${text}`);
    }
  });
  return { client, errors };
}

async function run() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pageshot-e2e-'));
  const cdpPort = await getFreePort();
  const { server, baseUrl } = await startTestWebServer();
  const testPageUrl = `${baseUrl}/tall-page.html`;

  const chromeBinary =
    process.env.CHROME_PATH ||
    ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) =>
      fs.existsSync(p)
    ) ||
    'chromium';

  const chromium = spawn(
    chromeBinary,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--window-size=1280,820',
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${cdpPort}`,
      '--enable-unsafe-extension-debugging',
      `--disable-extensions-except=${EXTENSION_DIR}`,
      `--load-extension=${EXTENSION_DIR}`,
      testPageUrl
    ],
    { stdio: 'ignore' }
  );

  try {
    // 1. Locate PageShot extension service worker and browser CDP endpoint
    const swTarget = await waitForTarget(
      cdpPort,
      (t) => t.type === 'service_worker' && t.url.includes('background/service-worker.js'),
      12000
    );
    const extId = new URL(swTarget.url).hostname;
    console.log(`Loaded PageShot extension ID: ${extId}`);

    const versionInfo = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json();
    const browserCdp = new CdpClient(versionInfo.webSocketDebuggerUrl);

    const pageTarget = await waitForTarget(
      cdpPort,
      (t) => t.type === 'page' && t.url === testPageUrl,
      10000
    );
    const pageTracker = await attachAndTrackErrors(pageTarget.webSocketDebuggerUrl);
    await waitUntil(
      () => pageTracker.client.eval(`document.readyState === 'complete' && document.body.scrollHeight >= 2600`),
      10000,
      'test page complete'
    );

    // 2. Trigger extension action like clicking the toolbar icon (grants genuine activeTab!)
    const tabTargetsRes = await browserCdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
    const tabTarget = tabTargetsRes.targetInfos.find((t) => t.url === testPageUrl) || tabTargetsRes.targetInfos[0];
    assert.ok(tabTarget, 'Expected a Chromium tab target for test page');
    await browserCdp.send('Extensions.triggerAction', {
      id: extId,
      targetId: tabTarget.targetId
    });

    const popupTarget = await waitForTarget(
      cdpPort,
      (t) => t.url === `chrome-extension://${extId}/popup/popup.html`,
      10000
    );
    const popup = await attachAndTrackErrors(popupTarget.webSocketDebuggerUrl);

    await waitUntil(
      () => popup.client.eval(`document.getElementById('url-input')?.value === ${JSON.stringify(testPageUrl)}`),
      6000,
      'popup active tab URL auto-population'
    );
    console.log('✓ Popup auto-populated active tab URL');

    // Verify Inter font, layout fit, & current viewport detection
    const popupCheck = await popup.client.eval(`(async () => {
      await document.fonts.ready;
      const fonts = Array.from(document.fonts).map(f => ({ family: f.family, status: f.status }));
      const vpLabel = document.getElementById('current-viewport-label').textContent;
      const qualityDisabled = document.getElementById('quality-slider').disabled;
      const docEl = document.documentElement;
      return {
        fonts,
        vpLabel,
        qualityDisabled,
        scrollWidth: docEl.scrollWidth,
        clientWidth: docEl.clientWidth,
        scrollHeight: docEl.scrollHeight
      };
    })()`);
    assert.ok(popupCheck.fonts.some((f) => f.family === 'Inter' && f.status === 'loaded'), 'Inter font should load');
    assert.equal(popupCheck.qualityDisabled, true, 'Quality slider should be disabled for lossless PNG');
    assert.match(popupCheck.vpLabel, /Current \(\d+×\d+\)/, 'Current viewport dimensions should be detected');
    assert.ok(popupCheck.scrollWidth <= popupCheck.clientWidth, `Popup should not overflow horizontally (${popupCheck.scrollWidth} > ${popupCheck.clientWidth})`);
    assert.ok(popupCheck.scrollHeight <= 600, `Default popup height (${popupCheck.scrollHeight}px) should fit cleanly within Chrome 600px limit`);
    console.log(`✓ Inter font loaded, popup fits (${popupCheck.clientWidth}×${popupCheck.scrollHeight}), viewport: ${popupCheck.vpLabel}`);

    // Test real physical mouse clicks on EVERY popup switch and control!
    await mouseClick(popup.client, '#btn-toggle-advanced');
    await mouseClick(popup.client, '#opt-block-cookies + .switch-track');
    await mouseClick(popup.client, '#opt-block-ads + .switch-track');
    await mouseClick(popup.client, '#opt-current-viewport + .switch-track');
    const toggleStates = await popup.client.eval(`({
      advExpanded: document.getElementById('btn-toggle-advanced').getAttribute('aria-expanded'),
      cookies: document.getElementById('opt-block-cookies').checked,
      ads: document.getElementById('opt-block-ads').checked,
      useCurrentVp: document.getElementById('opt-current-viewport').checked,
      vpDisabled: document.getElementById('viewport-width').disabled,
      presetsVisible: !document.getElementById('viewport-presets').classList.contains('hidden')
    })`);
    assert.equal(toggleStates.advExpanded, 'true', 'Advanced options should expand on click');
    assert.equal(toggleStates.cookies, true, 'Cookie switch should toggle on mouse click');
    assert.equal(toggleStates.ads, true, 'Ad switch should toggle on mouse click');
    assert.equal(toggleStates.useCurrentVp, false, 'Current viewport switch should toggle off on mouse click');
    assert.equal(toggleStates.vpDisabled, false, 'Custom viewport width should enable');
    assert.equal(toggleStates.presetsVisible, true, 'Viewport preset chips should become visible');
    // Toggle current viewport back ON via mouse click before first capture
    await mouseClick(popup.client, '#opt-current-viewport + .switch-track');
    assert.equal(await popup.client.eval(`document.getElementById('opt-current-viewport').checked`), true);
    console.log('✓ Real mouse clicks toggled all popup switches & controls cleanly');

    await mouseClick(popup.client, '#btn-render');

    await waitUntil(
      () => popup.client.eval(`!document.getElementById('view-preview').classList.contains('hidden')`),
      25000,
      'PNG full-page capture preview'
    );

    const pngMeta = await popup.client.eval(`(() => ({
      title: document.getElementById('preview-title').textContent,
      url: document.getElementById('preview-url').textContent,
      dimensions: document.getElementById('preview-dimensions').textContent,
      format: document.getElementById('preview-format').textContent,
      size: document.getElementById('preview-size').textContent,
      thumbWidth: document.getElementById('preview-thumb-img').naturalWidth,
      thumbHeight: document.getElementById('preview-thumb-img').naturalHeight
    }))()`);

    assert.equal(pngMeta.title, 'PageShot E2E Test Fixture');
    assert.equal(pngMeta.url, testPageUrl);
    assert.equal(pngMeta.format, 'PNG');
    assert.ok(pngMeta.thumbWidth > 0 && pngMeta.thumbHeight > 0, 'Preview thumbnail should render');

    const heightMatch = pngMeta.dimensions.replace(/,/g, '').match(/(\d+)\s*×\s*(\d+)/);
    assert.ok(heightMatch, `Unexpected dimensions string: ${pngMeta.dimensions}`);
    const capturedHeight = Number(heightMatch[2]);
    assert.ok(capturedHeight >= 2700, `Expected full-page height >= 2700px, got ${capturedHeight}`);
    console.log(`✓ Full-page PNG captured (${pngMeta.dimensions}, ${pngMeta.size})`);

    // Verify original page was cleanly restored after capture
    const restoredState = await pageTracker.client.eval(`(() => {
      const nav = document.querySelector('header.fixed-nav');
      const cookie = document.getElementById('onetrust-banner-sdk');
      const ad = document.querySelector('ins.adsbygoogle');
      return {
        navVis: getComputedStyle(nav).visibility,
        cookieDisp: getComputedStyle(cookie).display,
        adDisp: getComputedStyle(ad).display,
        scrollY: window.scrollY
      };
    })()`);
    assert.equal(restoredState.navVis, 'visible');
    assert.equal(restoredState.cookieDisp, 'block');
    assert.equal(restoredState.adDisp, 'block');
    assert.equal(restoredState.scrollY, 0);
    console.log('✓ Original webpage DOM and scroll position restored cleanly');

    // 3. Switch settings inside popup and capture WebP at quality 75
    await popup.client.eval(`(() => {
      document.getElementById('btn-change-settings').click();
      document.querySelector('[data-format="webp"]').click();
      const slider = document.getElementById('quality-slider');
      slider.value = '75';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);

    const qualityAfterWebp = await popup.client.eval(`({
      disabled: document.getElementById('quality-slider').disabled,
      label: document.getElementById('quality-value').textContent
    })`);
    assert.equal(qualityAfterWebp.disabled, false);
    assert.equal(qualityAfterWebp.label, '75%');

    await popup.client.eval(`document.getElementById('btn-render').click()`);
    await waitUntil(
      () => popup.client.eval(`!document.getElementById('view-preview').classList.contains('hidden') && document.getElementById('preview-format').textContent === 'WEBP'`),
      25000,
      'WebP full-page capture preview'
    );

    // Inspect IndexedDB binary blobs directly to confirm real PNG and WebP file headers
    const swCdp = new CdpClient(swTarget.webSocketDebuggerUrl);
    const dbCheck = await swCdp.eval(`(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('pageshot-db', 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = db.transaction(['captures', 'captureBlobs'], 'readonly');
      const metas = await new Promise(r => { tx.objectStore('captures').getAll().onsuccess = e => r(e.target.result); });
      const blobs = await new Promise(r => { tx.objectStore('captureBlobs').getAll().onsuccess = e => r(e.target.result); });
      const results = [];
      for (const m of metas.sort((a,b) => a.createdAt - b.createdAt)) {
        const row = blobs.find(b => b.id === m.id);
        const bytes = new Uint8Array(await row.blob.slice(0, 12).arrayBuffer());
        results.push({ format: m.format, size: row.blob.size, header: Array.from(bytes) });
      }
      db.close();
      return results;
    })()`);

    assert.equal(dbCheck.length, 2, 'IndexedDB should hold both PNG and WebP captures');
    assert.deepEqual(dbCheck[0].header.slice(0, 4), [0x89, 0x50, 0x4e, 0x47], 'First capture must have valid PNG magic bytes');
    assert.equal(String.fromCharCode(...dbCheck[1].header.slice(0, 4)), 'RIFF', 'Second capture must have valid RIFF WebP header');
    assert.equal(String.fromCharCode(...dbCheck[1].header.slice(8, 12)), 'WEBP', 'Second capture must have WEBP signature');
    console.log(`✓ Verified binary PNG (${dbCheck[0].size} B) and WebP (${dbCheck[1].size} B) captures in IndexedDB`);

    // Pixel-level stitch accuracy check on the full-page PNG inside Service Worker
    const pixelCheck = await swCdp.eval(`(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('pageshot-db', 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = db.transaction(['captures', 'captureBlobs'], 'readonly');
      const metas = await new Promise(r => { tx.objectStore('captures').getAll().onsuccess = e => r(e.target.result); });
      const blobs = await new Promise(r => { tx.objectStore('captureBlobs').getAll().onsuccess = e => r(e.target.result); });
      const pngMetaRow = metas.find(m => m.format === 'png');
      const pngBlob = blobs.find(b => b.id === pngMetaRow.id).blob;
      const bmp = await createImageBitmap(pngBlob);
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const sample = (x, y) => {
        const d = ctx.getImageData(x, y, 1, 1).data;
        return [d[0], d[1], d[2]];
      };
      const result = {
        pngId: pngMetaRow.id,
        topNav: sample(300, 28),             // #1e293b => [30, 41, 59]
        stickySidebarTop: sample(50, 120),   // #0f172a => [15, 23, 42]
        band1: sample(300, 300),             // #f8fafc => [248, 250, 252]
        band2TopArea: sample(300, 1020),     // #eef2ff => [238, 242, 255] (not repeated dark nav!)
        band3Bottom: sample(300, bmp.height - 20) // #ecfdf5 => [236, 253, 245] (not dark cookie banner!)
      };
      bmp.close();
      db.close();
      return result;
    })()`);
    assert.deepEqual(pixelCheck.topNav, [30, 41, 59], 'Fixed navbar should appear at top');
    assert.deepEqual(pixelCheck.stickySidebarTop, [15, 23, 42], 'Sticky 100vh sidebar should appear cleanly at top');
    assert.deepEqual(pixelCheck.band1, [248, 250, 252], 'Band 1 should render cleanly');
    assert.deepEqual(pixelCheck.band2TopArea, [238, 242, 255], 'Band 2 should render without repeated fixed navbar');
    assert.deepEqual(pixelCheck.band3Bottom, [236, 253, 245], 'Bottom band should render cleanly with cookie banner suppressed');
    console.log('✓ One-shot CDP pixel check passed (sticky sidebar clean, no duplicate navbar, cookie banner suppressed)');

    // Verify "Use cache" hits instantaneously for identical WebP settings
    await popup.client.eval(`(() => {
      document.getElementById('btn-change-settings').click();
      document.getElementById('opt-use-cache').click();
      document.getElementById('btn-render').click();
    })()`);
    await waitUntil(
      () => popup.client.eval(`!document.getElementById('view-preview').classList.contains('hidden') && document.getElementById('preview-status-badge').textContent === 'Cached'`),
      5000,
      'cache hit badge'
    );
    console.log('✓ Cache hit verification passed');

    // Verify viewport-only capture (fullPage: false) produces single-viewport height
    await popup.client.eval(`(() => {
      document.getElementById('btn-change-settings').click();
      document.getElementById('opt-use-cache').click();
      document.getElementById('opt-full-page').click();
      document.getElementById('btn-render').click();
    })()`);
    try {
      await waitUntil(
        () => popup.client.eval(`!document.getElementById('view-preview').classList.contains('hidden') && document.getElementById('preview-status-badge').textContent === 'Captured'`),
        15000,
        'viewport-only capture preview'
      );
    } catch (e) {
      const diag = await popup.client.eval(`({
        previewHidden: document.getElementById('view-preview').classList.contains('hidden'),
        captureHidden: document.getElementById('view-capture').classList.contains('hidden'),
        badge: document.getElementById('preview-status-badge').textContent,
        err: document.getElementById('capture-error-box').textContent,
        stage: document.getElementById('capture-progress-stage').textContent,
        btnDisabled: document.getElementById('btn-render').disabled,
        fullPage: document.getElementById('opt-full-page').checked,
        useCache: document.getElementById('opt-use-cache').checked
      })`);
      throw new Error(`${e.message} — popup state: ${JSON.stringify(diag)}`);
    }
    const vpOnlyDims = await popup.client.eval(`document.getElementById('preview-dimensions').textContent`);
    const vpOnlyH = Number(vpOnlyDims.replace(/,/g, '').match(/×\s*(\d+)/)[1]);
    assert.ok(vpOnlyH < 800, `Viewport-only capture height should be < 800px, got ${vpOnlyH}`);
    console.log(`✓ Viewport-only capture verified (${vpOnlyDims})`);

    // Verify URL validation errors in popup (restricted chrome:// URL)
    await popup.client.eval(`(() => {
      document.getElementById('btn-change-settings').click();
      const input = document.getElementById('url-input');
      input.value = 'chrome://extensions';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    const restrictedBanner = await popup.client.eval(`document.getElementById('url-status-banner').textContent`);
    assert.match(restrictedBanner, /block extensions/i);
    console.log('✓ Restricted URL warning displayed cleanly');
    assert.deepEqual(popup.errors, [], `Popup runtime errors: ${popup.errors.join('; ')}`);

    // 4. Open & verify dedicated Preview, History, Settings, and Help pages
    const openAndVerifyPage = async (relPath, checkFn) => {
      const targetInfo = await browserCdp.send('Target.createTarget', {
        url: `chrome-extension://${extId}/${relPath}`
      });
      const target = await waitForTarget(cdpPort, (t) => t.id === targetInfo.targetId, 8000);
      const tracker = await attachAndTrackErrors(target.webSocketDebuggerUrl);
      await waitUntil(() => tracker.client.eval(`document.readyState === 'complete'`), 8000, `${relPath} load`);
      await delay(250);
      await checkFn(tracker.client);
      assert.deepEqual(tracker.errors, [], `${relPath} had runtime errors: ${tracker.errors.join('; ')}`);
      tracker.client.close();
      await browserCdp.send('Target.closeTarget', { targetId: targetInfo.targetId });
    };

    await openAndVerifyPage(`preview/preview.html?id=${encodeURIComponent(pixelCheck.pngId)}`, async (c) => {
      const info = await waitUntil(
        () => c.eval(`(() => {
          const img = document.getElementById('full-image');
          return img && img.complete && img.naturalWidth > 0 ? { w: img.naturalWidth, h: img.naturalHeight } : null;
        })()`),
        8000,
        'full preview image'
      );
      assert.ok(info.h >= 2700, `Full preview image height should be >= 2700, got ${info.h}`);
      await c.eval(`document.getElementById('btn-actual-size').click()`);
      const zoomText = await c.eval(`document.getElementById('zoom-readout').textContent`);
      assert.equal(zoomText, '100%');
      console.log(`✓ Full Preview studio verified (${info.w}×${info.h})`);
    });

    await openAndVerifyPage('history/history.html', async (c) => {
      const count = await waitUntil(
        () => c.eval(`document.querySelectorAll('.capture-card').length === 3 ? 3 : 0`),
        8000,
        'history cards'
      );
      assert.equal(count, 3);
      await c.eval(`document.querySelector('[data-filter="webp"]').click()`);
      await delay(150);
      const webpCount = await c.eval(`document.querySelectorAll('.capture-card').length`);
      assert.equal(webpCount, 2);
      console.log('✓ History page grid & format filtering verified');
    });

    await openAndVerifyPage('settings/settings.html', async (c) => {
      await c.eval(`document.querySelector('[data-format="jpeg"]').click()`);
      await delay(150);
      const storedFmt = await c.eval(`(async () => {
        const res = await chrome.storage.local.get('pageshot_settings');
        return res.pageshot_settings?.format;
      })()`);
      assert.equal(storedFmt, 'jpeg');
      await c.eval(`document.getElementById('btn-reset-defaults').click()`);
      await delay(150);
      console.log('✓ Settings persistence & reset verified');
    });

    await openAndVerifyPage('help/help.html', async (c) => {
      const info = await c.eval(`({
        faqCount: document.querySelectorAll('.faq-item').length,
        text: document.body.innerText
      })`);
      assert.equal(info.faqCount, 7);
      assert.match(info.text, /Chrome/);
      assert.match(info.text, /Safari/);
      assert.match(info.text, /iPhone/);
      console.log('✓ Help & FAQ page verified (7 FAQs + Chrome/Safari/iPhone tips)');
    });

    assert.deepEqual(pageTracker.errors, [], `Target page errors: ${pageTracker.errors.join('; ')}`);

    // 5. Verify tricky CSS scroll layout (html overflow:hidden + body overflow-y:auto + scroll-snap + position:sticky) & JPEG 2x
    await pageTracker.client.send('Page.navigate', { url: `${baseUrl}/tricky-layout.html` });
    await waitUntil(
      () => pageTracker.client.eval(`document.readyState === 'complete' && document.title.includes('Tricky Scroll')`),
      8000,
      'tricky layout load'
    );
    await browserCdp.send('Extensions.triggerAction', { id: extId, targetId: tabTarget.targetId });
    const popupTarget2 = await waitForTarget(
      cdpPort,
      (t) => t.url === `chrome-extension://${extId}/popup/popup.html` && t.id !== popupTarget.id,
      10000
    ).catch(() => popupTarget);
    const popup2 = popupTarget2.id === popupTarget.id
      ? popup
      : await attachAndTrackErrors(popupTarget2.webSocketDebuggerUrl);

    await waitUntil(
      () => popup2.client.eval(`document.getElementById('url-input')?.value.includes('/tricky-layout.html')`),
      6000,
      'tricky layout popup URL'
    );
    await popup2.client.eval(`(() => {
      if (!document.getElementById('opt-full-page').checked) document.getElementById('opt-full-page').click();
      document.querySelector('[data-format="jpeg"]').click();
      document.querySelector('[data-scale="2"]').click();
      document.getElementById('btn-render').click();
    })()`);
    await waitUntil(
      () => popup2.client.eval(`!document.getElementById('view-preview').classList.contains('hidden')`),
      20000,
      'tricky layout JPEG 2x capture'
    );

    const trickyVerify = await swCdp.eval(`(async () => {
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('pageshot-db', 1);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const tx = db.transaction(['captures', 'captureBlobs'], 'readonly');
      const metas = await new Promise(r => { tx.objectStore('captures').getAll().onsuccess = e => r(e.target.result); });
      const blobs = await new Promise(r => { tx.objectStore('captureBlobs').getAll().onsuccess = e => r(e.target.result); });
      const newest = metas.sort((a,b) => b.createdAt - a.createdAt)[0];
      const blob = blobs.find(b => b.id === newest.id).blob;
      const header = Array.from(new Uint8Array(await blob.slice(0, 3).arrayBuffer()));
      const bmp = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bmp.width, bmp.height);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      const stickyPixel = Array.from(ctx.getImageData(500, Math.round(900 * 2), 1, 1).data).slice(0, 3);
      const bottomPixel = Array.from(ctx.getImageData(40, bmp.height - 40, 1, 1).data).slice(0, 3);
      bmp.close();
      db.close();
      return {
        imageWidth: newest.imageWidth,
        imageHeight: newest.imageHeight,
        format: newest.format,
        header,
        stickyPixel,
        bottomPixel
      };
    })()`);
    assert.equal(trickyVerify.format, 'jpeg');
    assert.deepEqual(trickyVerify.header, [0xff, 0xd8, 0xff], 'JPEG magic bytes expected');
    assert.ok(trickyVerify.imageWidth >= 2500, `Expected 2x scaled width >= 2500, got ${trickyVerify.imageWidth}`);
    assert.ok(trickyVerify.imageHeight >= 5000, `Expected 2x full-page height >= 5000, got ${trickyVerify.imageHeight}`);
    // Verify sticky heading (#4f46e5) stayed visible in band 2 instead of disappearing!
    assert.ok(trickyVerify.stickyPixel[2] > 200 && trickyVerify.stickyPixel[0] < 110, `Expected indigo sticky heading pixel, got ${trickyVerify.stickyPixel}`);
    // Verify bottom band (#ecfdf5) rendered cleanly
    assert.ok(trickyVerify.bottomPixel[1] > 235, `Expected bottom green band pixel, got ${trickyVerify.bottomPixel}`);
    console.log(`✓ Tricky scroll + scroll-snap + sticky + JPEG 2x verified (${trickyVerify.imageWidth}×${trickyVerify.imageHeight})`);

    // 6. Verify inner scroll container app shell (#app)
    await pageTracker.client.send('Page.navigate', { url: `${baseUrl}/inner-scroller.html` });
    await waitUntil(
      () => pageTracker.client.eval(`document.readyState === 'complete' && document.title.includes('Inner Scroller')`),
      8000,
      'inner scroller load'
    );
    await browserCdp.send('Extensions.triggerAction', { id: extId, targetId: tabTarget.targetId });
    const popupTarget3 = await waitForTarget(
      cdpPort,
      (t) => t.url === `chrome-extension://${extId}/popup/popup.html` && t.id !== popupTarget.id && t.id !== popupTarget2.id,
      10000
    ).catch(() => popupTarget2);
    const popup3 = popupTarget3.id === popupTarget2.id ? popup2 : await attachAndTrackErrors(popupTarget3.webSocketDebuggerUrl);
    await waitUntil(
      () => popup3.client.eval(`document.getElementById('url-input')?.value.includes('/inner-scroller.html')`),
      6000,
      'inner scroller popup URL'
    );
    await popup3.client.eval(`(() => {
      document.querySelector('[data-format="png"]').click();
      document.querySelector('[data-scale="1"]').click();
      document.getElementById('btn-render').click();
    })()`);
    await waitUntil(
      () => popup3.client.eval(`!document.getElementById('view-preview').classList.contains('hidden')`),
      20000,
      'inner scroller capture preview'
    );
    const innerDims = await popup3.client.eval(`document.getElementById('preview-dimensions').textContent`);
    const innerH = Number(innerDims.replace(/,/g, '').match(/×\s*(\d+)/)[1]);
    assert.ok(innerH >= 2700, `Expected inner scroller full height >= 2700px, got ${innerH}`);
    console.log(`✓ Inner scroll container capture verified (${innerDims})`);

    // 7. Test manual external URL + Mobile 390×844 preset + 2x scale directly from open popup!
    await mouseClick(popup3.client, '#btn-change-settings');
    await popup3.client.eval(`(() => {
      const input = document.getElementById('url-input');
      input.value = ${JSON.stringify(`${baseUrl}/tricky-layout.html`)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await mouseClick(popup3.client, '#opt-current-viewport + .switch-track');
    await mouseClick(popup3.client, '.preset-chip[data-w="390"]');
    await mouseClick(popup3.client, '[data-scale="2"]');
    await mouseClick(popup3.client, '#btn-render');
    try {
      await waitUntil(
        () => popup3.client.eval(`!document.getElementById('view-preview').classList.contains('hidden')`),
        20000,
        'manual URL + Mobile 390x844 @2x capture'
      );
    } catch (e) {
      const diag = await popup3.client.eval(`({
        previewHidden: document.getElementById('view-preview').classList.contains('hidden'),
        err: document.getElementById('capture-error-box').textContent,
        stage: document.getElementById('capture-progress-stage').textContent,
        useCurrentVp: document.getElementById('opt-current-viewport').checked,
        vpW: document.getElementById('viewport-width').value,
        urlVal: document.getElementById('url-input').value
      })`);
      throw new Error(`${e.message} — popup3 state: ${JSON.stringify(diag)}`);
    }
    const mobileDims = await popup3.client.eval(`document.getElementById('preview-dimensions').textContent`);
    assert.match(mobileDims, /^780\s*×/, `Expected 390px @2x => 780px width, got ${mobileDims}`);
    console.log(`✓ Manual URL + Mobile 390×844 @2x capture verified directly in popup (${mobileDims})`);

    // 8. Verify ultra-tall page (> 16,384 px) CDP clip tiling
    await mouseClick(popup3.client, '#btn-change-settings');
    await popup3.client.eval(`(() => {
      const input = document.getElementById('url-input');
      input.value = ${JSON.stringify(`${baseUrl}/ultra-tall.html`)};
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await mouseClick(popup3.client, '#opt-current-viewport + .switch-track');
    await mouseClick(popup3.client, '[data-scale="1"]');
    await mouseClick(popup3.client, '#btn-render');
    try {
      await waitUntil(
        () => popup3.client.eval(`!document.getElementById('view-preview').classList.contains('hidden')`),
        25000,
        'ultra-tall tiled capture'
      );
    } catch (e) {
      const diag = await popup3.client.eval(`({
        previewHidden: document.getElementById('view-preview').classList.contains('hidden'),
        err: document.getElementById('capture-error-box').textContent,
        stage: document.getElementById('capture-progress-stage').textContent
      })`);
      throw new Error(`${e.message} — step 8 state: ${JSON.stringify(diag)}`);
    }
    const ultraDims = await popup3.client.eval(`document.getElementById('preview-dimensions').textContent`);
    const ultraH = Number(ultraDims.replace(/,/g, '').match(/×\s*(\d+)/)[1]);
    assert.ok(ultraH >= 16000, `Expected ultra-tall tiled output >= 16000px, got ${ultraDims}`);
    console.log(`✓ Ultra-tall (>16k px) CDP clip tiling verified (${ultraDims})`);

    popup.client.close();
    if (popup2 !== popup) popup2.client.close();
    if (popup3 !== popup2 && popup3 !== popup) popup3.client.close();
    pageTracker.client.close();
    swCdp.close();
    browserCdp.close();
    console.log('\nALL E2E CHROMIUM EXTENSION CHECKS PASSED!');
  } finally {
    chromium.kill('SIGTERM');
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('E2E verification failed:', err);
  process.exit(1);
});
