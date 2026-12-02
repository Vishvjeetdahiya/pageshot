/**
 * Copies a screenshot Blob to the system clipboard.
 * Chromium's Async Clipboard API requires PNG; JPEG and WebP blobs are transparently
 * transcoded to PNG via OffscreenCanvas before writing.
 */
export async function copyBlobToClipboard(blob) {
  if (!blob) {
    return { ok: false, error: 'Screenshot image data is unavailable.' };
  }
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    return { ok: false, error: 'Clipboard image write is not supported in this browser context.' };
  }

  try {
    let pngBlob = blob;
    if (blob.type !== 'image/png') {
      const bitmap = await createImageBitmap(blob);
      try {
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        pngBlob = await canvas.convertToBlob({ type: 'image/png' });
      } finally {
        bitmap.close();
      }
    }

    await navigator.clipboard.write([
      new ClipboardItem({ 'image/png': pngBlob })
    ]);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err?.message || 'Unable to write screenshot to clipboard. Ensure the window is focused.'
    };
  }
}

/**
 * Triggers a clean browser download for a Blob using chrome.downloads when available,
 * falling back to anchor download if necessary.
 */
export async function downloadBlob(blob, filename, { saveAs = false } = {}) {
  if (!blob) {
    throw new Error('Cannot download empty screenshot.');
  }

  const objectUrl = URL.createObjectURL(blob);
  const cleanupLater = () => setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);

  if (chrome?.downloads?.download) {
    try {
      const downloadId = await chrome.downloads.download({
        url: objectUrl,
        filename,
        saveAs: Boolean(saveAs)
      });
      cleanupLater();
      return downloadId;
    } catch {
      // Fallback to standard anchor download if browser blocks downloads API for any reason.
    }
  }

  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  cleanupLater();
  return null;
}
