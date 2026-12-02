# PageShot — Full-Page Website Screenshot Extension

A minimal, developer-friendly **Manifest V3 browser extension** for capturing full-page website screenshots locally, inspired by ScreenshotOne's free full-page screenshot tool.

## Features

- **Active Tab Auto-Detection & Manual URLs**: Automatically populates the active tab's URL, supports manual editing with validation, and handles restricted browser URLs (`chrome://`, Web Store, `file://`) gracefully.
- **Image Configuration**: Export as **PNG** (lossless), **JPEG**, or **WebP** with adjustable quality slider and **1x / 2x / 3x** scale factor.
- **Viewport Controls**: Capture using the current browser viewport dimensions or specify custom dimensions with one-click Desktop, Laptop, and Mobile presets.
- **Capture Options**: Full-page capture, cookie banner suppression, ad slot & ad-network blocking, page-load/lazy-image settling, animation stabilization, and local render caching.
- **CDP One-Shot Capture Engine**: Uses `chrome.debugger` (`Page.captureScreenshot` with `captureBeyondViewport: true` and `Emulation.setDeviceMetricsOverride`) for seamless full-page rendering with true 1x/2x/3x scale and custom viewports without resizing browser windows, plus clean CDP clip tiling above 16,000 px and scroll-and-stitch fallback when DevTools is already open.
- **Popup & Dedicated Studio Pages**:
  - **Popup** (`popup/popup.html`): Focused capture workflow, live progress, lightweight thumbnail preview, and quick history.
  - **Full Preview** (`preview/preview.html`): Fit-to-width and zoomable full-resolution viewer with metadata, Download, Copy to Clipboard, and Capture Again.
  - **History** (`history/history.html`): Searchable, format-filterable local history backed by IndexedDB with automatic retention pruning.
  - **Settings** (`settings/settings.html`): Default format, quality, scale, viewport, capture options, retention limit, and cache TTL.
  - **Help & FAQ** (`help/help.html`): Architecture notes, Chrome/Safari/iPhone guidance, and frequently asked questions.

## Load Unpacked in Chrome / Chromium

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select `/home/pookie/Projects/Extensions/pageshot`

No build step or runtime npm dependencies are required.

## Verification

```bash
npm test
npm run verify:e2e
```
