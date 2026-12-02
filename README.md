<div align="center">

<img src="assets/icons/icon.svg" alt="PageShot logo" width="72" height="72" />

# PageShot

**Full-Page Website Screenshot Extension for Chrome & Chromium (Manifest V3)**

Capture seamless, pixel-accurate, full-page website screenshots locally using the Chrome DevTools Protocol — with custom viewports, HiDPI scaling, clean element filtering, and zero external servers.

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-4f46e5.svg)](manifest.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-0ea5e9.svg)](LICENSE)
[![Zero Telemetry](https://img.shields.io/badge/Privacy-100%25%20Local-10b981.svg)](SECURITY.md)
[![GitHub Stars](https://img.shields.io/github/stars/Vishvjeetdahiya/pageshot?style=flat)](https://github.com/Vishvjeetdahiya/pageshot/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/Vishvjeetdahiya/pageshot)](https://github.com/Vishvjeetdahiya/pageshot/issues)

<br />

<img src="docs/screenshots/overview.png" alt="PageShot overview showing Popup Configuration, Instant Preview, and Full-Resolution Studio" width="920" />

</div>

---

## Why PageShot?

Traditional scroll-and-stitch screenshot extensions call `chrome.tabs.captureVisibleTab()` repeatedly while scrolling down the page and glue viewport slices together. On modern websites, that approach produces broken captures:

- **Duplicated or sliced fixed headers and sidebars** across stitched frames
- **Horizontal seam artifacts** caused by fractional scroll offsets and `devicePixelRatio` rounding
- **Strict rate limits** (~2 visible-tab captures per second) that slow down long pages

**PageShot solves this locally** by orchestrating the Chrome DevTools Protocol (`chrome.debugger` 1.3) directly inside an isolated Manifest V3 service worker — combining DOM warmup and optional filtering with `Page.captureScreenshot` (`captureBeyondViewport: true`) and `Emulation.setDeviceMetricsOverride`. Inspired by [ScreenshotOne](https://screenshotone.com), with **no cloud API, no account, and no data leaving your browser**.

---

## Features

- **Active Tab Auto-Detection & Manual URLs**: Automatically reads the active tab's URL and viewport size when opened, validates manual URLs (`http://`, `https://`, optional `file://`), and blocks unsupported browser pages (`chrome://`, `devtools://`, Chrome Web Store) with clear feedback.
- **Format, Quality & HiDPI Scaling**: Export in **PNG** (lossless), **JPEG**, or **WebP**, tune lossy quality from `1` to `100`, and render at **1x**, **2x**, or **3x** device scale factor without altering your window zoom.
- **Custom Viewports & Device Presets**: Match the current tab dimensions automatically or override custom dimensions (`320–3840` × `240–3840 px`) with one-click presets for **Desktop** (`1440×900`), **Laptop** (`1280×800`), and **Mobile** (`390×844`).
- **Smart Page Cleanup & Settling**:
  - **Capture the entire webpage** beyond the visible fold, including inner `100vh` scroll containers when detected
  - **Block cookie banners** via curated consent-UI selectors and overlay containment
  - **Block advertisements** using both CSS/iframe suppression and CDP `Network.setBlockedURLs` rules
  - **Wait for page to finish loading** (document completion, `document.fonts.ready`, progressive lazy-image scroll warmup, and animation stabilization)
  - **Use local cache** to reuse matching recent renders within a configurable TTL
- **One-Shot CDP Capture Engine + Tall-Page Tiling**: Captures single-shot full-page renders up to Chrome's `16,000 px` single-pass height threshold, switches automatically to gapless CDP clip tiling composited via `OffscreenCanvas` for taller pages, and falls back gracefully to scroll-and-stitch if DevTools is already open on the active tab.
- **Popup & Dedicated Studio Workspace**:
  - **Toolbar Popup**: Fast capture setup, cancelable live progress indicator, instant scrollable preview card, clipboard copy, download, and quick history access.
  - **Full Preview Studio**: Dedicated full-resolution viewer with Fit-to-Width mode, stepped zoom (`25%` to `200%`), capture metadata pills, PNG-normalized clipboard copy, download, and re-capture.
  - **Searchable Local History**: Filter IndexedDB captures by title, hostname, or format; inspect sizes; download; copy; or clear selectively.
  - **Persistent Settings & Help**: Configure defaults, retention limits (`10–100`), cache TTL (`1–60` min), max capture height (`12,000–48,000 px`), Save As prompt, and auto-open studio preference.

---

## Screenshots

### Toolbar Popup Workflow

<table>
  <tr>
    <td align="center" width="33.3%">
      <img src="docs/screenshots/popup.png" alt="PageShot compact popup UI" width="260" /><br />
      <sub><strong>1. Configure &amp; Capture</strong><br />Auto-detected URL, format, scale, and viewport controls</sub>
    </td>
    <td align="center" width="33.3%">
      <img src="docs/screenshots/capture-options.png" alt="PageShot expanded viewport presets and advanced options" width="260" /><br />
      <sub><strong>2. Presets &amp; Advanced Options</strong><br />Device presets, cookie/ad filtering, load wait, and cache</sub>
    </td>
    <td align="center" width="33.3%">
      <img src="docs/screenshots/popup-preview.png" alt="PageShot popup preview card after capture" width="260" /><br />
      <sub><strong>3. Instant Popup Preview</strong><br />Scrollable preview, metadata pills, Copy, Download, and Full Preview</sub>
    </td>
  </tr>
</table>

### Studio Pages

<details open>
<summary><strong>Full Preview Studio, Zoomed Inspection, History, Settings &amp; Help</strong></summary>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/preview.png" alt="Full Preview Studio fit-width view" /><br />
      <sub><strong>Full Preview Studio</strong> — Fit-width viewer, zoom bar, and metadata strip</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/preview-zoomed.png" alt="Full Preview Studio at 100% zoom" /><br />
      <sub><strong>100% Pixel Inspection</strong> — Crisp full-resolution review, Copy, and Capture Again</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/history.png" alt="Capture History library view" /><br />
      <sub><strong>Capture History</strong> — Search, format filter, storage tracker, and quick actions</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/settings.png" alt="PageShot Settings page" /><br />
      <sub><strong>Settings &amp; Storage Limits</strong> — Defaults, retention, TTL, max height, and data reset</sub>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/help.png" alt="PageShot Help and troubleshooting reference" width="640" /><br />
      <sub><strong>Built-in Help &amp; FAQ</strong> — Quick guide, option explanations, and troubleshooting notes</sub>
    </td>
  </tr>
</table>

</details>

---

## Installation

PageShot has **zero build steps and zero runtime dependencies** — you can load it directly from source in any Chromium-based browser.

1. **Clone the repository**

   ```bash
   git clone https://github.com/Vishvjeetdahiya/pageshot.git
   cd pageshot
   ```

2. **Open browser extensions**
   - Navigate to `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
   - Enable **Developer mode** in the top-right corner.

3. **Load unpacked**
   - Click **Load unpacked** and select the cloned `pageshot/` folder.
   - *(Recommended)* Pin **PageShot** to your browser toolbar for one-click access.
   - *(Optional)* To capture local `file://` HTML files, open the extension details card on `chrome://extensions` and enable **Allow access to file URLs**.

---

## Usage

1. Navigate to any webpage you want to capture and click the **PageShot** toolbar icon.
2. Confirm or edit the pre-filled **Website URL**.
3. Choose **Format** (`PNG`, `JPEG`, or `WebP`), **Quality** (`1–100%` for lossy formats), and **Scale factor** (`1x`, `2x`, `3x`).
4. Keep **Current viewport** enabled to match the active tab automatically, or switch it off to set custom width/height or pick **Desktop** (`1440×900`), **Laptop** (`1280×800`), or **Mobile** (`390×844`).
5. Toggle **Capture the entire webpage** or expand **Advanced options** (`Block cookie banners`, `Block advertisements`, `Wait for page to finish loading`, `Use cache`).
6. Click **Render Screenshot**.
   - While `chrome.debugger` runs, Chromium displays its standard top notice banner (*"PageShot started debugging this browser"*) and dismisses it automatically when finished.
7. Once done, download directly, click **Copy** to put the PNG-compatible image onto your clipboard, or open **Full Preview** for zoomed inspection.

---

## Configuration & Options Reference

### Capture Controls

| Setting | Options / Range | Default | Notes |
| :--- | :--- | :--- | :--- |
| **Format** | `PNG`, `JPEG`, `WebP` | `PNG` | `PNG` is lossless (`supportsQuality: false`); `JPEG` and `WebP` encode with quality slider. |
| **Quality** | `1` – `100` | `90` | Applied cleanly during JPEG / WebP encoding. |
| **Scale Factor** | `1x`, `2x`, `3x` | `1x` | Passed to CDP `Emulation.setDeviceMetricsOverride` for crisp Retina exports. |
| **Viewport** | Current tab or `320–3840` × `240–3840 px` | Current tab (`1280×800` fallback) | Presets: Desktop `1440×900`, Laptop `1280×800`, Mobile `390×844`. |
| **Full Page** | `true` / `false` | `true` | Captures complete vertical document scroll height vs. visible viewport only. |
| **Block Cookie Banners** | `true` / `false` | `false` | Temporarily hides common CMP/consent elements and restores styles after capture. |
| **Block Advertisements** | `true` / `false` | `false` | Suppresses ad containers/iframes and blocks known ad domains over CDP when using background tabs. |
| **Wait for Page Load** | `true` / `false` | `true` | Waits for page completion, `document.fonts.ready`, lazy image decode, and scroll settle delay. |
| **Use Cache** | `true` / `false` | `false` | Reuses a matching local IndexedDB entry when URL and render options match within TTL. |

### Extension Preferences (`settings/settings.html`)

| Preference | Options | Default | Purpose |
| :--- | :--- | :--- | :--- |
| **History Retention** | `10`, `20`, `50`, `100` captures | `20` | Automatically prunes oldest IndexedDB entries when count exceeds retention limit. |
| **Cache Expiration (TTL)** | `1`, `5`, `15`, `30`, `60` minutes | `5` min | Controls how long cached renders qualify for instant reuse. |
| **Max Full-Page Height** | `12,000`, `24,000`, `36,000`, `48,000 px` | `24,000 px` | Clamps infinite-scroll height before output dimensions hit browser canvas ceilings. |
| **Ask Where to Save** | `true` / `false` | `false` | Passes `saveAs` to Chrome Downloads (`chrome.downloads.download` / anchor fallback). |
| **Auto-Open Full Preview** | `true` / `false` | `false` | Automatically opens `preview/preview.html` in a new tab after capture completes. |

---

## Architecture

### Capture Pipeline

```
┌───────────────────────────┐
│ Popup / Studio Pages      │  URL validation, defaults, drafts, live progress UI
└─────────────┬─────────────┘
              │ chrome.runtime.sendMessage (same extension ID verified)
              ▼
┌───────────────────────────┐
│ Service Worker            │  Job lifecycle, cache key lookup, CDP orchestration,
│ background/service-worker │  clip tiling compositor (OffscreenCanvas), IndexedDB save
└──────┬──────────────┬─────┘
       │              │
       │              ▼
       │  ┌──────────────────────────┐
       │  │ content/capture-agent.js │  Animation freeze, cookie/ad hiding, scroll-root
       │  └──────────────────────────┘  discovery, lazy-image warmup, DOM restore
       ▼
┌────────────────────────────────────────┐
│ Chrome DevTools Protocol (debugger 1.3)│
├────────────────────────────────────────┤
│ • ≤ 16,000 px height: Single-shot      │
│   Page.captureScreenshot               │
│   (captureBeyondViewport: true)        │
│ • > 16,000 px height: Gapless CDP clip │
│   tiles + OffscreenCanvas compositing  │
│ • DevTools already open fallback:      │
│   captureVisibleTab scroll-and-stitch  │
└────────────────────────────────────────┘
              │
              ▼
┌───────────────────────────┐
│ Local Storage & IndexedDB │  chrome.storage.local (settings/job state) +
│ (pageshot-db)             │  IndexedDB captures (metadata + WebP thumb) & captureBlobs
└───────────────────────────┘
```

### Project Structure

```text
pageshot/
├── manifest.json                 # Manifest V3 config and minimal permissions
├── package.json                  # Project metadata and Node validation/test scripts
├── background/
│   └── service-worker.js         # CDP one-shot & tiled engine, fallback stitcher, downloads
├── content/
│   └── capture-agent.js          # Page preparation, banner/ad hiding, scroll warmup, restore
├── popup/
│   ├── popup.html / .css / .js   # Primary toolbar popup UI and preview flow
├── preview/
│   ├── preview.html / .css / .js # Dedicated full-resolution studio viewer with zoom controls
├── history/
│   ├── history.html / .css / .js # Searchable IndexedDB capture library & storage manager
├── settings/
│   ├── settings.html / .css / .js# Persistent defaults, retention, limits, and reset actions
├── help/
│   ├── help.html / .css / .js    # Feature guide and troubleshooting FAQ
├── shared/
│   ├── constants.js              # Formats, presets, limits, default settings, restricted schemes
│   ├── validation.js             # URL/viewport validation, filenames, formatting helpers
│   ├── capture-math.js           # Scroll slice planning, canvas area ceilings, cache keys
│   ├── settings.js               # chrome.storage.local settings & draft persistence
│   ├── db.js                     # IndexedDB wrapper (thumbnails, full blobs, auto-pruning)
│   ├── clipboard.js              # PNG-transcoded clipboard copy & file download helpers
│   └── styles.css                # Shared typography, tokens, buttons, switches, and alerts
├── assets/
│   ├── icons/                    # SVG source mark + 16/32/48/128 PNG extension icons
│   └── fonts/                    # Bundled Inter variable font + SIL OFL 1.1 license
├── docs/
│   ├── social-preview.png        # 1280×640 repository banner
│   └── screenshots/              # Chromium-captured UI and studio screenshots
└── tests/
    ├── validate-extension.mjs    # Manifest V3, permission, asset & syntax verification
    ├── validation.test.js        # Unit tests for URL, viewport, options, and formatting
    ├── stitcher.test.js          # Unit tests for scroll math, canvas limits, and cache keys
    └── e2e-chromium.mjs          # Headless Chromium extension E2E test suite via CDP
```

---

## Development & Testing

**Prerequisites**: Node.js `20+` (used solely to run local verification scripts) and Chrome or Chromium for end-to-end testing. No `npm install` is required.

```bash
# 1. Verify manifest permissions, local HTML/CSS references, and JS module syntax
npm run validate

# 2. Run Node unit tests for validation, scroll math, and cache keys
npm test

# 3. Run full headless Chromium end-to-end capture tests
npm run verify:e2e
```

If Chromium is not located at `/usr/bin/chromium` on your system, pass `CHROME_PATH`:

```bash
CHROME_PATH=/path/to/chromium npm run verify:e2e
```

---

## Permissions & Security Model

PageShot adheres strictly to least-privilege Manifest V3 boundaries and declares **no** `host_permissions` or `<all_urls>` access:

| Permission | Why PageShot Requests It |
| :--- | :--- |
| `activeTab` | Reads the active tab's URL, title, and viewport dimensions only after you click the PageShot toolbar icon. |
| `scripting` | Injects `content/capture-agent.js` on demand to warm up lazy-loaded images, suppress banners/ads during capture, and restore DOM styles afterward. |
| `storage` | Persists extension preferences, draft form values, and active job progress locally via `chrome.storage.local`. |
| `downloads` | Saves rendered PNG, JPEG, and WebP files cleanly to your browser downloads folder. |
| `debugger` | Attaches Chrome DevTools Protocol (`1.3`) strictly during an active capture for true one-shot `Page.captureScreenshot` rendering, custom viewport emulation without window resizing, and HiDPI scaling, then detaches automatically. |

Review [`SECURITY.md`](SECURITY.md) for architecture details and private vulnerability reporting instructions.

---

## Browser Compatibility & Limitations

- **Supported browsers**: Google Chrome, Chromium, Microsoft Edge, Brave, Vivaldi, and Opera on desktop platforms supporting Manifest V3 and `chrome.debugger`.
- **Chromium debugging notice**: While a capture is running, Chromium displays an informational banner stating that PageShot is debugging the browser. This is standard browser behavior for any extension using `chrome.debugger` and clears as soon as the capture completes or is canceled.
- **DevTools open on active tab**: Chrome allows only one debugger client per tab. When DevTools is already open on the active tab, PageShot automatically detects this conflict and falls back to its clean scroll-and-stitch capture path.
- **Restricted pages**: Internal browser URLs (`chrome://`, `devtools://`, `edge://`, `about:`), extension stores (`chromewebstore.google.com`, `microsoftedge.microsoft.com/addons`), and synthetic URIs (`javascript:`, `data:`, `blob:`) are blocked from script attachment by browser security policy.
- **Texture & height limits**: Chrome enforces Skia texture and canvas limits (`16,384 px` single-side canvas safety ceiling and `120,000,000 px²` area cap in `CAPTURE_LIMITS`). Pages above `16,000 px` output height are captured as CDP clip tiles; extremely long infinite-scroll feeds are clamped according to your configured **Maximum full-page height** setting.

---

## Privacy

- **100% local execution**: No external screenshot servers, remote APIs, telemetry, crash reporting, or third-party CDNs are loaded or contacted.
- **Local storage**: Captured images, WebP thumbnails, and render metadata reside exclusively in your browser's extension storage (`chrome.storage.local` and IndexedDB database `pageshot-db`) and can be cleared anytime from **History** or **Settings**.

---

## Contributing & Community

Contributions are welcome! Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) before opening an issue or pull request, and check [`CHANGELOG.md`](CHANGELOG.md) for notable project updates.

- Report bugs using the [Bug Report template](https://github.com/Vishvjeetdahiya/pageshot/issues/new?template=bug_report.yml)
- Suggest improvements using the [Feature Request template](https://github.com/Vishvjeetdahiya/pageshot/issues/new?template=feature_request.yml)

---

## License & Credits

- Released under the [MIT License](LICENSE) — Copyright © 2026 [Vishvjeet Dahiya](https://github.com/Vishvjeetdahiya).
- Bundles the open-source [Inter](https://rsms.me/inter/) variable font (`assets/fonts/Inter-Variable.woff2`) under the SIL Open Font License 1.1 ([`assets/fonts/INTER_LICENSE.txt`](assets/fonts/INTER_LICENSE.txt)).
- UI ergonomics and workflow inspired by [ScreenshotOne](https://screenshotone.com).
