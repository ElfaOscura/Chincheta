'use strict';

/* --- IndexedDB (imágenes subidas desde el PC) --- */
let dbPromise;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE, { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}
async function tx(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(DB_STORE, mode);
    let req;
    try { req = fn(t.objectStore(DB_STORE)); } catch (err) { reject(err); return; }
    t.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const putImage = (id, blob) => tx('readwrite', (s) => s.put({ id, blob }));
const delImage = (id) => tx('readwrite', (s) => s.delete(id));
const clearImages = () => tx('readwrite', (s) => s.clear());
const allImages = () => tx('readonly', (s) => s.getAll());

async function loadImageURLs() {
  try {
    for (const row of await allImages()) imageURLs.set(row.id, URL.createObjectURL(row.blob));
  } catch (err) {
    console.warn('IndexedDB no disponible', err);
    toast(t('err.idb'));
  }
}
function setImageURL(id, blob) {
  const old = imageURLs.get(id);
  if (old) URL.revokeObjectURL(old);
  imageURLs.set(id, URL.createObjectURL(blob));
}
function dropImage(id) {
  const u = imageURLs.get(id);
  if (u) URL.revokeObjectURL(u);
  imageURLs.delete(id);
  delImage(id).catch(() => {});
}

const byId = (id) => state.items.find((i) => i.id === id);
function imageSrcOf(it) {
  if (it.type === 'draw') return imageURLs.get(it.id) || '';
  if (it.type === 'image') return it.source === 'file' ? (imageURLs.get(it.id) || '') : it.src;
  return it.imageUrl || '';
}

/** Reduce y comprime la imagen antes de guardarla. */
async function prepareImage(file) {
  if (!file.type.startsWith('image/')) throw new Error(t('img.err.notImage'));
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    if (file.size > 8 * 1024 * 1024) throw new Error(t('img.err.size'));
    return file;
  }
  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error(t('img.err.open')); }
  const MAX = 1600;
  const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', 0.88));
  if (!blob) throw new Error(t('img.err.process'));
  return blob;
}
