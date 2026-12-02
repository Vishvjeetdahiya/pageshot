/**
 * IndexedDB storage layer for captured screenshots, lightweight thumbnails, and render cache.
 * Separates metadata + thumbnails (`captures`) from heavy full-res blobs (`captureBlobs`)
 * so history lists and popup previews load quickly with low memory usage.
 */

const DB_NAME = 'pageshot-db';
const DB_VERSION = 1;
const STORE_META = 'captures';
const STORE_BLOBS = 'captureBlobs';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        const store = db.createObjectStore(STORE_META, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
        store.createIndex('cacheKey', 'cacheKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

export async function saveCapture(record, fullBlob, maxHistoryItems = 20) {
  const db = await openDb();
  try {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(record);
    tx.objectStore(STORE_BLOBS).put({ id: record.id, blob: fullBlob });
    await txDone(tx);

    await pruneCaptures(maxHistoryItems);
    return record;
  } finally {
    db.close();
  }
}

export async function pruneCaptures(maxHistoryItems = 20) {
  const limit = Math.max(1, Number(maxHistoryItems) || 20);
  const db = await openDb();
  try {
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const idx = tx.objectStore(STORE_META).index('createdAt');
      const req = idx.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    if (all.length <= limit) return 0;

    all.sort((a, b) => b.createdAt - a.createdAt);
    const toDelete = all.slice(limit);

    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    const metaStore = tx.objectStore(STORE_META);
    const blobStore = tx.objectStore(STORE_BLOBS);
    for (const item of toDelete) {
      metaStore.delete(item.id);
      blobStore.delete(item.id);
    }
    await txDone(tx);
    return toDelete.length;
  } finally {
    db.close();
  }
}

export async function getCaptureMeta(id) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function getCaptureFull(id) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_BLOBS], 'readonly');
      const metaReq = tx.objectStore(STORE_META).get(id);
      const blobReq = tx.objectStore(STORE_BLOBS).get(id);
      let meta = null;
      let blobRow = null;
      metaReq.onsuccess = () => { meta = metaReq.result || null; };
      blobReq.onsuccess = () => { blobRow = blobReq.result || null; };
      tx.oncomplete = () => {
        if (!meta) resolve(null);
        else resolve({ meta, fullBlob: blobRow?.blob || null });
      };
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getLatestCaptureMeta() {
  const items = await listCaptures({ limit: 1 });
  return items[0] || null;
}

export async function listCaptures({ limit = 100, search = '', format = 'all' } = {}) {
  const db = await openDb();
  try {
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    const query = search.trim().toLowerCase();
    let filtered = all.sort((a, b) => b.createdAt - a.createdAt);

    if (format && format !== 'all') {
      filtered = filtered.filter((item) => item.format === format);
    }

    if (query) {
      filtered = filtered.filter((item) => {
        const title = (item.title || '').toLowerCase();
        const url = (item.url || '').toLowerCase();
        return title.includes(query) || url.includes(query);
      });
    }

    return filtered.slice(0, limit);
  } finally {
    db.close();
  }
}

export async function findCachedCapture(cacheKey, ttlMs) {
  if (!cacheKey || !ttlMs || ttlMs <= 0) return null;
  const db = await openDb();
  try {
    const matches = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const idx = tx.objectStore(STORE_META).index('cacheKey');
      const req = idx.getAll(cacheKey);
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    if (!matches.length) return null;
    matches.sort((a, b) => b.createdAt - a.createdAt);
    const newest = matches[0];
    if (Date.now() - newest.createdAt > ttlMs) {
      return null;
    }

    const full = await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_META, STORE_BLOBS], 'readonly');
      const metaReq = tx.objectStore(STORE_META).get(newest.id);
      const blobReq = tx.objectStore(STORE_BLOBS).get(newest.id);
      let meta = null;
      let blobRow = null;
      metaReq.onsuccess = () => { meta = metaReq.result || null; };
      blobReq.onsuccess = () => { blobRow = blobReq.result || null; };
      tx.oncomplete = () => {
        resolve(meta && blobRow?.blob ? { meta, fullBlob: blobRow.blob } : null);
      };
      tx.onerror = () => reject(tx.error);
    });
    return full;
  } finally {
    db.close();
  }
}

export async function clearCacheKeys() {
  const db = await openDb();
  try {
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    for (const item of all) {
      if (item.cacheKey) {
        store.put({ ...item, cacheKey: null });
      }
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteCapture(id) {
  const db = await openDb();
  try {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function clearHistory() {
  const db = await openDb();
  try {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).clear();
    tx.objectStore(STORE_BLOBS).clear();
    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function getStorageStats() {
  const items = await listCaptures({ limit: 500 });
  const totalBytes = items.reduce((acc, item) => acc + (Number(item.fileSize) || 0), 0);
  return {
    count: items.length,
    totalBytes
  };
}
