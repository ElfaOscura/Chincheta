'use strict';

/* ============================================================
   Datos: texto en localStorage, imágenes en IndexedDB
   ============================================================ */
let state = { layout: LAYOUT_VERSION, items: [], events: [], settings: { sound: true, dockId: '', dockW: DOCK_W } };
let maxZ = 1;
const imageURLs = new Map(); // id de imagen -> object URL

const str = (v, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, def = 0) => (Number.isFinite(v) ? v : def);

function sanitizeItem(it) {
  if (!it || !TYPES[it.type]) return null;
  const base = {
    id: str(it.id, 80) || uid(),
    type: it.type,
    title: str(it.title, 120),
    x: clamp(num(it.x, 0.05), 0, 1),
    y: clamp(num(it.y, 0.08), 0, 1),
    w: clamp(num(it.w, it.type === 'image' ? PHOTO_W : NOTE_W), MIN_W, MAX_W),
    rot: clamp(num(it.rot, 0), -6, 6),
    z: num(it.z, 1),
    pin: Math.abs(Math.trunc(num(it.pin, 0))) % 4,
    imageUrl: cleanUrl(it.imageUrl),
  };
  if (it.type === 'note') base.body = str(it.body, 20000);
  if (it.type === 'draw') base.hasDrawing = !!it.hasDrawing;
  if (it.type === 'alert') Object.assign(base, sanitizeAlertFields(it));
  if (it.type === 'tasks') {
    base.tasks = (Array.isArray(it.tasks) ? it.tasks : []).slice(0, 300)
      .map((t) => ({ id: str(t?.id, 80) || uid(), text: str(t?.text, 300), done: !!t?.done }));
  }
  if (it.type === 'links') {
    base.links = (Array.isArray(it.links) ? it.links : []).slice(0, 300)
      .map((l) => ({ id: str(l?.id, 80) || uid(), label: str(l?.label, 120), title: str(l?.title, 160), url: cleanUrl(l?.url) }))
      .filter((l) => l.url);
  }
  if (it.type === 'image') {
    base.source = it.source === 'file' ? 'file' : 'url';
    base.src = base.source === 'url' ? cleanUrl(it.src) : '';
    base.note = str(it.note, 5000);
  }
  return base;
}

function sanitizeEvent(e) {
  if (!e || typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return null;
  if (dateKey(parseKey(e.date)) !== e.date) return null;
  const title = str(e.title, 120).trim();
  if (!title) return null;
  return {
    id: str(e.id, 80) || uid(),
    date: e.date,
    title,
    text: str(e.text, 5000),
    type: e.type === 'birthday' ? 'birthday' : 'event', // los eventos guardados antes de esta versión son "event"
    created: num(e.created, 0),
  };
}

/** Datos de la versión anterior: x e y estaban en píxeles. Se pasan a fracción del tablero actual. */
function migrateItem(it) {
  if (!it || typeof it !== 'object') return it;
  const wrap = $('#items');
  const W = wrap.clientWidth || 1000, H = wrap.clientHeight || 500;
  const k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
  return { ...it, x: num(it.x, 30) * k / W, y: num(it.y, 30) * k / H };
}

function sanitizeState(d) {
  const legacy = d?.layout !== LAYOUT_VERSION;
  const items = Array.isArray(d?.items) ? d.items.map((it) => sanitizeItem(legacy ? migrateItem(it) : it)).filter(Boolean) : [];
  const dockId = str(d?.settings?.dockId, 80);
  return {
    layout: LAYOUT_VERSION,
    settings: {
      sound: d?.settings?.sound !== false,
      /* nota fijada a la derecha: solo una, y debe existir (las alertas no se fijan) */
      dockId: items.some((i) => i.id === dockId && i.type !== 'alert') ? dockId : '',
      dockW: clamp(num(d?.settings?.dockW, DOCK_W), DOCK_MIN, DOCK_MAX),
    },
    items,
    events: Array.isArray(d?.events) ? d.events.map(sanitizeEvent).filter(Boolean) : [],
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      state = sanitizeState(saved);
      if (saved?.layout !== LAYOUT_VERSION) save(); // deja guardado el formato nuevo
    }
  } catch (err) { console.warn('No se pudieron leer los datos guardados', err); }
  recalcMaxZ();
}
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (err) {
    console.error(err);
    toast(t('err.save'));
  }
}
function recalcMaxZ() { maxZ = state.items.reduce((m, i) => Math.max(m, i.z), 1); }
