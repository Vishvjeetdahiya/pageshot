import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScreenshotFilename,
  formatBytes,
  formatDimensions,
  normalizeCaptureOptions,
  validateCaptureUrl,
  validateViewport
} from '../shared/validation.js';

test('validateCaptureUrl accepts and normalizes valid web URLs', () => {
  const exact = validateCaptureUrl('https://screenshotone.com/docs?ref=ext');
  assert.equal(exact.valid, true);
  assert.equal(exact.normalizedUrl, 'https://screenshotone.com/docs?ref=ext');
  assert.equal(exact.origin, 'https://screenshotone.com');

  const bareDomain = validateCaptureUrl('example.com/pricing');
  assert.equal(bareDomain.valid, true);
  assert.equal(bareDomain.normalizedUrl, 'https://example.com/pricing');

  const localhost = validateCaptureUrl('localhost:3000/dashboard');
  assert.equal(localhost.valid, true);
  assert.equal(localhost.normalizedUrl, 'http://localhost:3000/dashboard');

  const domainPort = validateCaptureUrl('api.example.com:8443/v1');
  assert.equal(domainPort.valid, true);
  assert.equal(domainPort.normalizedUrl, 'https://api.example.com:8443/v1');

  const fileUrl = validateCaptureUrl('file:///tmp/index.html');
  assert.equal(fileUrl.valid, true);
  assert.equal(fileUrl.isFileUrl, true);
});

test('validateCaptureUrl rejects empty, malformed, and restricted URLs', () => {
  assert.equal(validateCaptureUrl('').reasonCode, 'EMPTY');
  assert.equal(validateCaptureUrl('   ').reasonCode, 'EMPTY');
  assert.equal(validateCaptureUrl('not a url').reasonCode, 'INVALID_URL');
  assert.equal(validateCaptureUrl('chrome://extensions').reasonCode, 'RESTRICTED_SCHEME');
  assert.equal(validateCaptureUrl('edge://settings').reasonCode, 'RESTRICTED_SCHEME');
  assert.equal(validateCaptureUrl('about:blank').reasonCode, 'RESTRICTED_SCHEME');
  assert.equal(validateCaptureUrl('javascript:alert(1)').reasonCode, 'RESTRICTED_SCHEME');
  assert.equal(
    validateCaptureUrl('https://chromewebstore.google.com/detail/xyz').reasonCode,
    'WEBSTORE_RESTRICTED'
  );
  assert.equal(
    validateCaptureUrl('https://chrome.google.com/webstore/category/extensions').reasonCode,
    'WEBSTORE_RESTRICTED'
  );
  assert.equal(validateCaptureUrl('ftp://example.com/file').reasonCode, 'UNSUPPORTED_PROTOCOL');
});

test('validateViewport enforces numeric bounds', () => {
  assert.deepEqual(validateViewport(1440, 900), { valid: true, width: 1440, height: 900 });
  assert.equal(validateViewport(100, 800).valid, false);
  assert.equal(validateViewport(1280, 100).valid, false);
  assert.equal(validateViewport(5000, 800).valid, false);
  assert.equal(validateViewport('abc', 800).valid, false);
});

test('normalizeCaptureOptions clamps and sanitizes values', () => {
  const opts = normalizeCaptureOptions({
    format: 'invalid',
    quality: 140,
    scaleFactor: 9,
    viewportWidth: 99999,
    viewportHeight: 10,
    fullPage: 1,
    blockCookieBanners: 0
  });
  assert.equal(opts.format, 'png');
  assert.equal(opts.quality, 100);
  assert.equal(opts.scaleFactor, 1);
  assert.equal(opts.viewportWidth, 3840);
  assert.equal(opts.viewportHeight, 240);
  assert.equal(opts.fullPage, true);
  assert.equal(opts.blockCookieBanners, false);
});

test('buildScreenshotFilename creates safe timestamped names', () => {
  const ts = new Date(2026, 11, 2, 8, 5, 9).getTime();
  const filename = buildScreenshotFilename('https://www.Docs.Example.com/guide?a=1', 'jpeg', ts);
  assert.equal(filename, 'pageshot-docs.example.com-20261202-080509.jpg');
});

test('formatBytes and formatDimensions format cleanly', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.50 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
  assert.match(formatDimensions(1440, 3200), /1,?440 × 3,?200 px/);
});
