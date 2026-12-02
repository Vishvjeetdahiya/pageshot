# Contributing to PageShot

Thanks for your interest in improving PageShot. Contributions — bug fixes, capture edge-case improvements, accessibility enhancements, test coverage, and documentation updates — are welcome.

## Project Principles

- **Zero runtime dependencies & zero build step**: PageShot runs directly from native ES modules in Chrome/Chromium Manifest V3. Avoid introducing bundlers, frameworks, or external runtime scripts unless there is a clear, discussed necessity.
- **Minimal permissions**: Never add broad host permissions (`<all_urls>`, `http://*/*`) or unnecessary Chrome APIs without a concrete security rationale.
- **Local-first privacy**: Captures, settings, and cache entries remain locally inside Chrome extension storage (`chrome.storage.local` and IndexedDB). Do not add analytics, telemetry, or external network calls.

## Prerequisites

- **Node.js 20+** (built-in `node:test`, `node:assert/strict`, and native `fetch` / `WebSocket` used by tests)
- **Chromium or Google Chrome** with Manifest V3 extension support

## Local Setup

1. Clone the repository:

   ```bash
   git clone https://github.com/Vishvjeetdahiya/pageshot.git
   cd pageshot
   ```

2. Load the unpacked extension in Chrome or Chromium:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked** and select the cloned `pageshot/` directory

3. After modifying files in `background/`, `content/`, `popup/`, `preview/`, `history/`, `settings/`, `help/`, or `shared/`:
   - Click **Reload** on the PageShot card in `chrome://extensions` (or reopen the popup for UI-only changes).

## Verification Checks

Run the full local suite before opening a pull request:

```bash
npm run validate
npm test
npm run verify:e2e
```

What each script verifies:

| Script | Purpose |
| :--- | :--- |
| `npm run validate` | Validates `manifest.json` structure, minimal permissions, HTML/CSS local asset references, and ES module syntax (`node --check`). |
| `npm test` | Runs Node unit tests covering URL/viewport validation, filename formatting, scroll planning, output geometry ceilings, and cache keys. |
| `npm run verify:e2e` | Launches headless Chromium with PageShot loaded unpacked, drives real extension popup captures via CDP, tests WebP/JPEG/cache/cancellation/settings/history/error paths, and inspects console errors. |

> **Tip**: `tests/e2e-chromium.mjs` defaults to `/usr/bin/chromium`. If Chrome/Chromium is installed elsewhere on your machine, set `CHROME_PATH=/path/to/chrome` before running `npm run verify:e2e`.

## Code Conventions

- Use ES modules (`import` / `export`) consistently in `shared/`, `popup/`, `preview/`, `history/`, `settings/`, `help/`, and `background/`. Keep `content/capture-agent.js` compatible with programmatic `chrome.scripting.executeScript` injection (classic script wrapped in an IIFE guard).
- Reuse shared constants, validation helpers, and UI patterns across modules rather than duplicating logic.
- Quote or sanitize all user-supplied or page-supplied text before inserting into the DOM (prefer `textContent` over `innerHTML`).
- Keep UI styles aligned with the shared stylesheets and custom properties in `shared/styles.css`.

## Submitting a Pull Request

1. Create a focused branch (`fix/...`, `feat/...`, or `docs/...`) from `main`.
2. Make clear, minimal edits and add or update unit/E2E tests for behavior changes.
3. Verify `npm run validate`, `npm test`, and `npm run verify:e2e` pass locally.
4. Open a pull request using the repository PR template describing what changed, why, and how it was tested.
