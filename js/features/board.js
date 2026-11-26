'use strict';

/* ============================================================
   Tablero
   ============================================================ */
const randomRot = () => Math.round((Math.random() * 7 - 3.5) * 10) / 10;
const rootPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const round4 = (v) => Math.round(v * 10000) / 10000;
/* Antes en pantallas angostas las notas se acomodaban solas en columnas. Ahora se mueven y cambian
   de tamaño igual que en el PC (con el dedo), así que ya no existe ese modo. */
const isFlowLayout = () => false;

/** Busca un hueco libre. Devuelve la posición como fracción del tablero (0 a 1). */
function findSlot() {
  const wrap = $('#items');
  const W = wrap.clientWidth || 900, H = wrap.clientHeight || 500;
  const rem = rootPx();
  const gapX = 14 * rem, gapY = 10.5 * rem, pad = 1.5 * rem;
  const cols = Math.max(1, Math.floor((W - pad) / gapX));
  const rows = Math.max(1, Math.floor((H - pad) / gapY));
  const busy = (x, y) => state.items.some((o) => Math.abs(o.x * W - x) < 9 * rem && Math.abs(o.y * H - y) < 7 * rem);
  for (let i = 0; i < cols * rows; i++) {
    const x = pad + (i % cols) * gapX + Math.random() * rem;
    const y = pad * 1.5 + Math.floor(i / cols) * gapY + Math.random() * rem;
    if (!busy(x, y)) return { x: round4(x / W), y: round4(y / H) };
  }
  return { x: round4(Math.random() * 0.7), y: round4(Math.random() * 0.6) }; // tablero lleno
}

function newItemBase(type, extra = {}) {
  const { x, y } = findSlot();
  return {
    id: uid(), type, title: '', x, y, w: type === 'image' ? PHOTO_W : NOTE_W,
    rot: randomRot(), z: ++maxZ, pin: Math.floor(Math.random() * 4), imageUrl: '', ...extra,
  };
}

function addItem(type) {
  const extra = type === 'note' ? { body: '' } : type === 'tasks' ? { tasks: [] } : type === 'draw' ? { hasDrawing: false } : { links: [] };
  const it = newItemBase(type, extra);
  state.items.push(it);
  save();
  renderBoard();
  openItem(it.id, true);
}

function deleteItem(id) {
  const it = byId(id);
  if ((it?.type === 'image' && it.source === 'file') || it?.type === 'draw') dropImage(id);
  state.items = state.items.filter((i) => i.id !== id);
  const wasPinned = state.settings.dockId === id; // era la nota fijada
  if (wasPinned) state.settings.dockId = '';
  save();
  renderBoard();
  if (wasPinned) renderDock();
  refreshNotesList();
}

/* --- Colocar las notas: la posición se guarda como fracción del tablero y se ajusta para que siempre quepan --- */
function placeItem(node, it) {
  if (isFlowLayout()) return;
  const wrap = $('#items');
  const W = wrap.clientWidth, H = wrap.clientHeight;
  node.style.left = `${clamp(it.x * W, 0, Math.max(0, W - node.offsetWidth))}px`;
  node.style.top = `${clamp(it.y * H, 0, Math.max(0, H - node.offsetHeight))}px`;
}
function placeAll() {
  for (const node of $('#items').children) {
    const it = byId(node.dataset.id);
    if (it) placeItem(node, it);
  }
}
let placeQueued = false;
function schedulePlace() {
  if (placeQueued) return;
  placeQueued = true;
  requestAnimationFrame(() => { placeQueued = false; placeAll(); });
}

function imgEl(src, alt) {
  if (!src) return h('span', { class: 'img-missing', text: t('common.imageNA') });
  const img = h('img', { src, alt, loading: 'lazy', draggable: 'false', referrerpolicy: 'no-referrer' });
  img.addEventListener('load', schedulePlace);
  img.addEventListener('error', () => {
    img.replaceWith(h('span', { class: 'img-missing', text: t('common.imageNA') }));
    schedulePlace();
  });
  return img;
}

/* --- Progreso de una lista de tareas: anillo con el porcentaje --- */
function taskProgress(it) {
  const total = it.tasks.length;
  const done = it.tasks.filter((t) => t.done).length;
  return { total, done, pct: total ? Math.round((done * 100) / total) : 0 };
}
function taskRing({ pct }) {
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const svg = mk('svg', { viewBox: '0 0 44 44', class: `task-ring${pct === 100 ? ' ring-done' : ''}`, 'aria-hidden': 'true', focusable: 'false' });
  svg.append(
    mk('circle', { class: 'ring-track', cx: 22, cy: 22, r: 17, fill: 'none', 'stroke-width': 7 }),
    mk('circle', { class: 'ring-arc', cx: 22, cy: 22, r: 17, fill: 'none', 'stroke-width': 7, pathLength: 100, 'stroke-dasharray': `${pct} ${100 - pct}`, transform: 'rotate(-90 22 22)' }),
  );
  const txt = mk('text', { class: `ring-pct${pct === 100 ? ' small' : ''}`, x: 22, y: 22, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
  txt.textContent = `${pct}%`;
  svg.append(txt);
  return svg;
}

function renderItem(it) {
  const label = it.type === 'image' ? (it.note || t('type.image')) : (it.title || t('common.untitled'));
  const prog = it.type === 'tasks' && it.tasks.length ? taskProgress(it) : null;
  const node = h('div', {
    class: `item ${TYPES[it.type].cls} type-${it.type} pin${it.pin}`,
    role: 'button', tabindex: '0',
    'aria-label': `${TYPES[it.type].label}: ${label}${prog ? t('item.ringAria', { done: prog.done, total: prog.total }) : ''}`,
    dataset: { id: it.id },
  });
  if (prog) node.classList.add('has-ring');
  node.style.setProperty('--w', `${it.w}rem`);
  node.style.setProperty('--rot', `${it.rot}deg`);
  node.style.zIndex = it.z;
  const face = h('div', { class: 'face' });
  if (it.type === 'image') {
    face.append(imgEl(imageSrcOf(it), it.note || t('type.image')));
  } else if (it.type === 'alert') {
    face.append(...alertFace(it));
    setUrgency(node, urgencyOf(it));
  } else {
    const src = imageSrcOf(it);
    if (src) face.append(imgEl(src, it.type === 'draw' ? t('type.draw') : ''));
    face.append(h('span', { class: 'item-title', text: it.title || t('common.untitled') }));
  }
  node.append(
    h('span', { class: 'pin-dot', 'aria-hidden': 'true' }),
    face,
    ...(prog ? [taskRing(prog)] : []),
    /* estrella para fijar la nota a la derecha (las alertas no se fijan); con teclado se usa el listado de notas o la ventana de la nota */
    ...(it.type !== 'alert' ? [h('span', { class: 'star-btn', title: t('pin.title'), 'aria-hidden': 'true' }, lucide('star'))] : []),
    h('span', { class: 'resize-handle', 'aria-hidden': 'true' }),
  );
  return node;
}

/** Vuelve a dibujar una sola nota (sin tocar las demás). */
function refreshItemNode(id) {
  const it = byId(id);
  const old = [...$('#items').children].find((n) => n.dataset.id === id);
  if (!it || !old) return;
  const node = renderItem(it);
  old.replaceWith(node);
  placeItem(node, it);
  applySearch();
}

let lastFlow = null;
function renderBoard() {
  lastFlow = isFlowLayout();
  /* En pantallas angostas se ordenan por su posición (de arriba a abajo, de izquierda a derecha) */
  const onBoard = state.items.filter((i) => i.id !== state.settings.dockId); // la nota fijada vive en el panel de la derecha
  const list = lastFlow
    ? [...onBoard].sort((a, b) => Math.round(a.y * 6) - Math.round(b.y * 6) || a.x - b.x)
    : onBoard;
  $('#items').replaceChildren(...list.map(renderItem));
  $('#empty').hidden = state.items.length > 0;
  placeAll();
  applySearch();
}

/* --- Arrastrar (un clic sin mover abre la ventana) y cambiar tamaño --- */
function startDrag(e, node, it, flow) {
  const wrap = $('#items');
  const startX = e.clientX, startY = e.clientY;
  const origLeft = parseFloat(node.style.left) || 0;
  const origTop = parseFloat(node.style.top) || 0;
  let moved = false;
  try { node.setPointerCapture(e.pointerId); } catch { /* no crítico */ }

  const onMove = (ev) => {
    if (flow) return; // en pantallas angostas solo se abre
    const dx = ev.clientX - startX, dy = ev.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < (ev.pointerType === 'touch' ? 10 : 5)) return; // con el dedo se tolera un temblor mayor
    if (!moved) {
      moved = true;
      node.classList.add('dragging');
      it.z = ++maxZ;
      node.style.zIndex = it.z;
    }
    const W = wrap.clientWidth, H = wrap.clientHeight;
    const left = clamp(origLeft + dx, 0, Math.max(0, W - node.offsetWidth));
    const top = clamp(origTop + dy, 0, Math.max(0, H - node.offsetHeight));
    node.style.left = `${left}px`;
    node.style.top = `${top}px`;
    it.x = round4(left / W);
    it.y = round4(top / H);
  };
  const onUp = (ev) => {
    node.removeEventListener('pointermove', onMove);
    node.removeEventListener('pointerup', onUp);
    node.removeEventListener('pointercancel', onUp);
    node.classList.remove('dragging');
    if (moved) save();
    else if (ev.type === 'pointerup') openItem(it.id);
  };
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerup', onUp);
  node.addEventListener('pointercancel', onUp);
}

function startResize(e, node, it) {
  e.preventDefault();
  const wrap = $('#items');
  const rem = rootPx();
  const startX = e.clientX;
  const startW = node.offsetWidth;
  const startLeft = parseFloat(node.style.left) || 0;
  node.classList.add('resizing');
  try { node.setPointerCapture(e.pointerId); } catch { /* no crítico */ }

  const onMove = (ev) => {
    const W = wrap.clientWidth;
    const px = clamp(startW + (ev.clientX - startX), MIN_W * rem, Math.min(MAX_W * rem, W));
    it.w = Math.round((px / rem) * 100) / 100;
    node.style.setProperty('--w', `${it.w}rem`);
    node.style.left = `${clamp(startLeft, 0, Math.max(0, W - px))}px`; // si no cabe a la derecha, se corre a la izquierda
  };
  const onUp = () => {
    node.removeEventListener('pointermove', onMove);
    node.removeEventListener('pointerup', onUp);
    node.removeEventListener('pointercancel', onUp);
    node.classList.remove('resizing');
    const W = wrap.clientWidth, H = wrap.clientHeight;
    it.x = round4((parseFloat(node.style.left) || 0) / W);
    placeItem(node, it); // si ahora sobresale por abajo, la sube
    it.y = round4((parseFloat(node.style.top) || 0) / H);
    save();
  };
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerup', onUp);
  node.addEventListener('pointercancel', onUp);
}

function setupBoard() {
  const wrap = $('#items');

  wrap.addEventListener('dragstart', (e) => e.preventDefault());

  wrap.addEventListener('pointerdown', (e) => {
    const node = e.target.closest('.item');
    if (!node || e.button !== 0) return;
    if (e.target.closest('.star-btn')) return; // la estrella no arrastra ni abre la nota: solo fija
    const it = byId(node.dataset.id);
    if (!it) return;
    const flow = isFlowLayout();
    if (!flow && e.target.closest('.resize-handle')) startResize(e, node, it);
    else startDrag(e, node, it, flow);
  });
  wrap.addEventListener('click', (e) => {
    const star = e.target.closest('.star-btn');
    if (!star) return;
    e.stopPropagation();
    pinItem(star.closest('.item').dataset.id);
  });

  wrap.addEventListener('keydown', (e) => {
    const node = e.target;
    if (node.classList?.contains('item') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openItem(node.dataset.id);
    }
  });

  /* Soltar imágenes del PC directamente sobre el tablero */
  const board = $('#board');
  board.addEventListener('dragover', (e) => {
    if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); board.classList.add('dropping'); }
  });
  board.addEventListener('dragleave', (e) => { if (!board.contains(e.relatedTarget)) board.classList.remove('dropping'); });
  board.addEventListener('drop', async (e) => {
    e.preventDefault();
    board.classList.remove('dropping');
    const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) { toast(t('board.dropHint')); return; }
    for (const f of files) {
      try { await addImageFromFile(f, ''); } catch (err) { toast(err.message); }
    }
  });
  /* Si se suelta un archivo fuera del tablero, no abrir la imagen en la pestaña */
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  /* Al cambiar el tamaño de la ventana las notas se reacomodan en proporción */
  window.addEventListener('resize', () => { if (isFlowLayout() !== lastFlow) renderBoard(); else schedulePlace(); });
  window.addEventListener('load', schedulePlace);
}
