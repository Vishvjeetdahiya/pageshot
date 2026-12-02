import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const **dirname = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_DIR = path.resolve(**dirname, '..');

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
const lazySvgData =## Summary

Describe the changes introduced in this pull request and link any related issue (e.g., `Fixes #12`).

## Type of Change

- [ ] Bug fix
- [ ] Feature / enhancement
- [ ] Documentation / repository polish
- [ ] Tests / CI

## Verification

Confirm the checks run locally before opening this PR:

- [ ] `npm run validate` passes
- [ ] `npm test` passes
- [ ] `npm run verify:e2e` passes in Chromium (if applicable)
- [ ] Manually tested unpacked extension in Chromium / Chrome

## Permission & Privacy Check

- [ ] No unnecessary Chrome permissions or broad host permissions were added
- [ ] No remote telemetry, external scripts, or unreviewed third-party dependencies were introduced
