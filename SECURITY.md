# Security Policy

## Supported Versions

Security fixes apply to the latest release on the `main` branch (`1.0.x`).

| Version | Supported |
| :--- | :--- |
| `1.0.x` | Yes |

## Reporting a Vulnerability

If you discover a security issue in PageShot (for example: unintended privilege escalation across extension contexts, unsafe DOM injection on preview/history pages, or sensitive URL/storage leakage), please **do not open a public issue** with exploit details before a fix is ready.

Instead, report it privately through GitHub Security Advisories:

- Open a private report at [`https://github.com/Vishvjeetdahiya/pageshot/security/advisories/new`](https://github.com/Vishvjeetdahiya/pageshot/security/advisories/new)

Please include:

- A clear description of the vulnerability and affected files
- Exact steps to reproduce (or a minimal HTML test page / extension payload)
- Expected vs. actual security boundary behavior

## Security & Privacy Architecture

PageShot is engineered to minimize privilege exposure:

- **Minimal Manifest V3 Permissions**: Declares only `activeTab`, `scripting`, `storage`, `downloads`, and `debugger`, with **no** `host_permissions`, **no** `optional_host_permissions`, and **no** `<all_urls>` access.
- **No Remote Code Execution**: Zero external scripts, CDNs, eval calls, or remote fonts; bundled typography (`Inter`) and SVG icons reside completely inside `assets/`.
- **Verified Internal Messaging**: `background/service-worker.js` rejects runtime messages whose `sender.id` does not match `chrome.runtime.id`.
- **Restricted Scheme Guards**: `chrome://`, `chrome-extension://`, `edge://`, `about:`, `view-source:`, `devtools://`, Chrome Web Store URLs, and `file://` (unless explicitly permitted) are blocked or handled explicitly before script injection or debugger attachment.
- **Local-Only Storage**: Captured images, thumbnails, cache keys, and user defaults are stored solely in Chrome's local `chrome.storage.local` and extension IndexedDB (`pageshot-db`).
- **Debugger Lifetime**: `chrome.debugger` attaches only for the duration of an active capture job and detaches in a `finally` block (and clears if the target tab closes or capture is canceled).
