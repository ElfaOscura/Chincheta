'use strict';

/* ============================================================
   Respaldo: guardar y cargar
   ============================================================ */
const blobToDataURL = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

function dataURLToBlob(u) {
  if (typeof u !== 'string') return null;
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(u);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

async function exportData() {
  try {
    const images = {};
    const wanted = new Set(state.items.filter((i) => (i.type === 'image' && i.source === 'file') || i.type === 'draw').map((i) => i.id));
    for (const row of await allImages()) {
      if (wanted.has(row.id)) images[row.id] = await blobToDataURL(row.blob);
    }
    const payload = { app: EXPORT_SLUG, version: 1, layout: LAYOUT_VERSION, settings: state.settings, exportedAt: new Date().toISOString(), items: state.items, events: state.events, images };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const now = new Date();
    const stamp = `${dateKey(now)}_${pad(now.getHours())}${pad(now.getMinutes())}`;
    const a = h('a', { href: URL.createObjectURL(blob), download: `${EXPORT_SLUG}-respaldo-${stamp}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast(t('backup.saved'));
  } catch (err) {
    console.error(err);
    toast(t('backup.fail'));
  }
}

async function importData(file) {
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { toast(t('backup.invalid')); return; }
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.events)) { toast(t('backup.invalid')); return; }

  const ok = await confirmDialog(t('backup.confirm'), t('backup.replace'));
  if (!ok) return;

  const next = sanitizeState(data);
  const imgs = data.images && typeof data.images === 'object' ? data.images : {};
  try {
    await clearImages();
    for (const u of imageURLs.values()) URL.revokeObjectURL(u);
    imageURLs.clear();
    for (const it of next.items) {
      if (!((it.type === 'image' && it.source === 'file') || it.type === 'draw')) continue;
      const blob = dataURLToBlob(imgs[it.id]);
      if (blob) { await putImage(it.id, blob); setImageURL(it.id, blob); }
    }
  } catch (err) {
    console.error(err);
    toast(t('backup.imgFail'));
  }
  state = next;
  recalcMaxZ();
  save();
  renderAll();
  toast(t('backup.loaded'));
}

function setupBackup() {
  $('#export-btn').addEventListener('click', exportData);
  const fileIn = $('#import-file');
  $('#import-btn').addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0];
    fileIn.value = '';
    if (f) await importData(f);
  });
}
