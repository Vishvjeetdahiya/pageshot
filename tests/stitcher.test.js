import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCacheKey,
  computeOutputCanvasGeometry,
  computeScrollPlan
} from '../shared/capture-math.js';

test('computeScrollPlan handles viewport-only capture', () => {
  const plan = computeScrollPlan({
    documentHeight: 3400,
    viewportHeight: 800,
    fullPage: false
  });
  assert.deepEqual(plan.offsets, [0]);
  assert.equal(plan.effectiveHeight, 800);
  assert.equal(plan.truncated, false);
});

test('computeScrollPlan handles short pages without extra scrolls', () => {
  const plan = computeScrollPlan({
    documentHeight: 500,
    viewportHeight: 800,
    fullPage: true
  });
  assert.deepEqual(plan.offsets, [0]);
  assert.equal(plan.effectiveHeight, 800);
  assert.equal(plan.truncated, false);
});

test('computeScrollPlan calculates aligned bottom offset for multi-slice pages', () => {
  const plan = computeScrollPlan({
    documentHeight: 2750,
    viewportHeight: 800,
    fullPage: true
  });
  // Max offset = 2750 - 800 = 1950
  assert.deepEqual(plan.offsets, [0, 800, 1600, 1950]);
  assert.equal(plan.effectiveHeight, 2750);
  assert.equal(plan.truncated, false);
});

test('computeScrollPlan truncates cleanly at maxCaptureHeightPx and maxSlices', () => {
  const heightCapped = computeScrollPlan({
    documentHeight: 40000,
    viewportHeight: 800,
    fullPage: true,
    maxCaptureHeightPx: 12000,
    maxSlices: 60
  });
  assert.equal(heightCapped.truncated, true);
  assert.equal(heightCapped.effectiveHeight, 12000);
  assert.equal(heightCapped.offsets[heightCapped.offsets.length - 1], 11200);

  const sliceCapped = computeScrollPlan({
    documentHeight: 20000,
    viewportHeight: 500,
    fullPage: true,
    maxCaptureHeightPx: 24000,
    maxSlices: 10
  });
  assert.equal(sliceCapped.truncated, true);
  assert.ok(sliceCapped.offsets.length <= 10);
});

test('computeOutputCanvasGeometry scales proportionally within canvas ceiling', () => {
  const normal = computeOutputCanvasGeometry({
    logicalWidth: 1280,
    logicalHeight: 3000,
    desiredScale: 2
  });
  assert.equal(normal.outputWidth, 2560);
  assert.equal(normal.outputHeight, 6000);
  assert.equal(normal.scaledDown, false);

  const clamped = computeOutputCanvasGeometry({
    logicalWidth: 1280,
    logicalHeight: 12000,
    desiredScale: 3,
    maxSidePx: 16384,
    maxAreaPx: 120_000_000
  });
  assert.equal(clamped.scaledDown, true);
  assert.ok(clamped.outputHeight <= 16384);
  assert.ok(clamped.outputWidth * clamped.outputHeight <= 120_000_000);
  assert.ok(clamped.scaleNotice);
});

test('computeCacheKey differentiates formats and options accurately', () => {
  const base = {
    url: 'https://example.com',
    options: {
      format: 'jpeg',
      quality: 90,
      scaleFactor: 1,
      useCurrentViewport: true,
      viewportWidth: 1280,
      viewportHeight: 800,
      fullPage: true,
      blockCookieBanners: false,
      blockAds: false,
      waitForLoad: true
    }
  };
  const keyA = computeCacheKey(base);
  const keyB = computeCacheKey({ ...base, options: { ...base.options, format: 'webp' } });
  const keyC = computeCacheKey({ ...base, options: { ...base.options, blockCookieBanners: true } });

  assert.notEqual(keyA, keyB);
  assert.notEqual(keyA, keyC);
});
