# Changelog

All notable changes to PageShot are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Comprehensive repository documentation (`README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`).
- GitHub issue templates and pull request template under `.github/`.
- Manifest and asset integrity validation script (`npm run validate` via `tests/validate-extension.mjs`).
- Real Chromium-captured documentation screenshots and repository preview assets (`docs/screenshots/`, `docs/social-preview.png`).

### Changed

- Removed unused `optional_host_permissions` and obsolete permission-grant fallback code so the extension requests only its minimal Manifest V3 permission set (`activeTab`, `scripting`, `storage`, `downloads`, `debugger`).
- Unified duplicate offscreen thumbnail rendering helpers into a single `renderThumbnail` utility and added explicit runtime sender verification in `background/service-worker.js`.
- Improved IndexedDB cache lookup in `shared/db.js` to read metadata and blobs cleanly and added `pagehide` object URL revocation cleanup across UI pages.
- Updated Help FAQ copy to accurately describe `chrome.debugger` capture and DevTools fallback behavior.

## [1.0.0]

### Added

- Initial Manifest V3 implementation of PageShot with zero build steps or external runtime dependencies.
- CDP one-shot capture engine (`chrome.debugger` 1.3 with `Page.captureScreenshot` `captureBeyondViewport: true` and `Emulation.setDeviceMetricsOverride`), including automatic CDP clip tiling above 16,000 px and scroll-and-stitch `captureVisibleTab` fallback when DevTools is already open.
- Content-script capture preparation (`content/capture-agent.js`) for full-page scroll-target discovery, lazy-image warmup, cookie banner suppression, ad filtering, animation freezing, and DOM state restoration.
- Popup interface (`popup/popup.html`) with active-tab URL detection, URL validation, PNG/JPEG/WebP format and quality controls, 1x/2x/3x scale selector, custom viewport inputs and presets, live progress bar, thumbnail preview, and quick history.
- Studio views for zoomable Full Preview (`preview/preview.html`), searchable IndexedDB History (`history/history.html`), Persistent Settings (`settings/settings.html`), and Help (`help/help.html`).
- Unit tests (`tests/stitcher.test.js`, `tests/validation.test.js`) and real Chromium end-to-end verification (`tests/e2e-chromium.mjs`).
