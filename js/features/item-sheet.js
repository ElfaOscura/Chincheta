'use strict';

/* ============================================================
   Ventanas (modales)
   ============================================================ */
function enableBackdropClose(dlg) {
  let downOnBackdrop = false;
  dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && downOnBackdrop) dlg.close(); });
}

function confirmDialog(message, okLabel = t('common.delete'), danger = true) {
  return new Promise((resolve) => {
    const dlg = $('#confirm-dialog');
    $('#confirm-msg').textContent = message;
    $('#confirm-ok').textContent = okLabel;
    $('#confirm-ok').className = danger ? 'btn danger-solid' : 'btn primary'; // rojo solo cuando se va a borrar algo
    dlg.returnValue = '';
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'), { once: true });
    dlg.showModal();
  });
}

/* --- Post-it abierto --- */
let current = null; // { it, isNew, deleted }

function isEmptyItem(it) {
  if (it.title.trim() || it.imageUrl) return false;
  if (it.type === 'draw') return !it.hasDrawing;
  if (it.type === 'note') return !it.body.trim();
  if (it.type === 'tasks') return it.tasks.length === 0;
  if (it.type === 'links') return it.links.length === 0;
  return false;
}

function openItem(id, isNew = false) {
  const it = byId(id);
  if (!it) return;
  if (it.type === 'alert') { openAlertItem(id); return; }
  if (state.settings.dockId === id) { focusDock(); return; } // la nota fijada ya está abierta a la derecha
  current = { it, isNew, deleted: false };
  const dlg = $('#item-dialog');
  dlg.className = `modal ${TYPES[it.type].cls}`;
  dlg.setAttribute('aria-label', `${TYPES[it.type].label}${it.title ? `: ${it.title}` : ''}`);
  dlg.replaceChildren(buildItemSheet(it));
  dlg.showModal();
  if (isNew) dlg.querySelector('.title-input')?.focus();
}

/** Ejecuta fn con `current` apuntando a ctx (los editores de enlaces y dibujo se enganchan a `current` al crearse). */
function withCtx(ctx, fn) {
  const prev = current;
  current = ctx;
  try { return fn(); } finally { current = prev; }
}

/** Contenido de una nota. En una ventana (modal) o, con opts.dock, dentro del panel fijado a la derecha. */
function buildItemSheet(it, opts = {}) {
  const dock = !!opts.dock;
  const dlg = $('#item-dialog');
  const sheet = h('div', { class: 'sheet' });
  const star = h('button', {
    type: 'button', class: `icon-btn star-toggle${dock ? ' on' : ''}`,
    'aria-label': dock ? t('unpin.aria') : t('pin.aria'),
    title: dock ? t('unpin.title') : t('pin.title'),
    onclick: dock ? () => unpinItem() : async () => {
      if (!(await confirmPinReplace(it.id))) return;
      const flush = current?.flush; // si es un dibujo, guarda el último trazo antes de moverlo al panel
      if (flush) { try { await flush(); } catch { /* no crítico */ } }
      dlg.close();
      commitPin(it.id);
    },
  }, lucide('star'));
  sheet.append(h('div', { class: 'sheet-top' },
    h('span', { class: 'kind', text: dock ? t('dock.kind', { type: TYPES[it.type].label }) : TYPES[it.type].label }),
    h('div', { class: 'top-btns' },
      star,
      ...(dock ? [] : [h('button', { type: 'button', class: 'icon-btn close', 'aria-label': t('sheet.close'), onclick: () => dlg.close() }, '✕')]))));

  if (it.type === 'image') {
    sheet.append(...imageEditor(it));
  } else {
    sheet.append(h('input', {
      type: 'text', class: 'title-input', maxlength: 120, placeholder: t('sheet.title'), 'aria-label': t('sheet.title'),
      value: it.title,
      oninput: (e) => { it.title = e.target.value; save(); },
    }));
    if (it.type === 'draw') {
      if (!dock) sheet.classList.add('wide');
      sheet.append(drawEditor(it));
    } else {
      sheet.append(pictureField(it));
      if (it.type === 'note') sheet.append(noteEditor(it));
      if (it.type === 'tasks') sheet.append(tasksEditor(it));
      if (it.type === 'links') sheet.append(linksEditor(it));
    }
  }

  if (!dock && !isFlowLayout()) sheet.append(sizeControl(it));
  const del = h('button', {
    type: 'button', class: 'btn danger',
    onclick: async () => {
      if (!(await confirmDialog(t(it.type === 'image' ? 'sheet.confirmDelImage' : 'sheet.confirmDelNote')))) return;
      if (dock) { deleteItem(it.id); return; } // deleteItem también recoge el panel
      current.deleted = true;
      deleteItem(it.id);
      dlg.close();
    },
  }, t('common.delete'));
  sheet.append(h('div', { class: 'sheet-foot' },
    del,
    ...(dock ? [] : [h('button', { type: 'button', class: 'btn primary', onclick: () => dlg.close() }, t('sheet.done'))])));
  return sheet;
}

function sizeControl(it) {
  const input = h('input', {
    type: 'range', min: MIN_W, max: MAX_W, step: 0.25, value: it.w,
    'aria-label': t('sheet.size'),
    oninput: () => { it.w = Number(input.value); save(); },
  });
  return h('label', { class: 'size-field' }, h('span', { text: t('sheet.size') }), input);
}

function pictureField(it) {
  const preview = h('div', { class: 'pic-preview' });
  const msg = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const input = h('input', {
    type: 'text', class: 'field', value: it.imageUrl || '', autocomplete: 'off',
    placeholder: t('sheet.imageLink'), 'aria-label': t('sheet.imageLinkAria'),
  });
  const draw = () => {
    preview.replaceChildren();
    if (!it.imageUrl) return;
    const img = h('img', { src: it.imageUrl, alt: '', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => preview.replaceChildren(h('span', { class: 'img-missing', text: t('sheet.imgFail') })));
    preview.append(img);
  };
  input.addEventListener('change', () => {
    const raw = input.value.trim();
    if (!raw) { it.imageUrl = ''; msg.hidden = true; }
    else {
      const u = cleanUrl(raw);
      if (!u) {
        input.classList.add('invalid');
        msg.textContent = t('link.bad');
        msg.hidden = false;
        return;
      }
      it.imageUrl = u; input.value = u; msg.hidden = true;
    }
    input.classList.remove('invalid');
    save(); draw();
  });
  draw();
  return h('div', { class: 'pic-field' }, preview, input, msg);
}

function noteEditor(it) {
  return h('textarea', {
    class: 'lined', placeholder: t('sheet.notePh'), 'aria-label': t('sheet.noteAria'),
    value: it.body,
    oninput: (e) => { it.body = e.target.value; save(); },
  });
}

function tasksEditor(it) {
  const list = h('ul', { class: 'tasks' });
  const prog = h('p', { class: 'progress' });
  const newInput = h('input', { type: 'text', class: 'field', maxlength: 300, placeholder: t('tasks.new'), 'aria-label': t('tasks.new'), autocomplete: 'off' });

  const updateProgress = () => {
    const done = it.tasks.filter((x) => x.done).length;
    prog.textContent = it.tasks.length ? t('tasks.progress', { done, total: it.tasks.length }) : '';
  };
  const draw = () => {
    list.replaceChildren(...(it.tasks.length
      ? it.tasks.map(taskRow)
      : [h('li', { class: 'list-empty', text: t('tasks.empty') })]));
    updateProgress();
  };
  function taskRow(task) {
    const cb = h('input', {
      type: 'checkbox', checked: task.done, 'aria-label': t('tasks.doneAria'),
      onchange: () => { task.done = cb.checked; row.classList.toggle('done', task.done); save(); updateProgress(); },
    });
    const txt = h('input', {
      type: 'text', class: 'task-text', maxlength: 300, value: task.text, 'aria-label': t('tasks.task'),
      oninput: () => { task.text = txt.value; save(); },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); newInput.focus(); } },
    });
    const del = h('button', {
      type: 'button', class: 'icon-btn', 'aria-label': t('tasks.remove'),
      onclick: () => { it.tasks = it.tasks.filter((x) => x !== task); save(); draw(); },
    }, '✕');
    const row = h('li', { class: `task${task.done ? ' done' : ''}` }, cb, txt, del);
    return row;
  }

  const form = h('form', {
    class: 'add-row',
    onsubmit: (e) => {
      e.preventDefault();
      const text = newInput.value.trim();
      if (!text) return;
      it.tasks.push({ id: uid(), text, done: false });
      newInput.value = '';
      save(); draw(); newInput.focus();
    },
  }, newInput, h('button', { type: 'submit', class: 'btn small' }, t('link.add')));

  draw();
  return h('div', {}, list, prog, form);
}

function imageEditor(it) {
  const src = imageSrcOf(it);
  const missing = () => h('p', { class: 'img-missing', text: t('common.imageNA') });
  const pic = src
    ? h('img', {
      class: 'modal-photo', src, alt: it.note || t('type.image'), referrerpolicy: 'no-referrer',
      onerror: (e) => e.target.replaceWith(missing()),
    })
    : missing();
  const note = h('textarea', {
    class: 'lined short', placeholder: t('sheet.imgNotePh'), 'aria-label': t('sheet.imgNoteAria'),
    value: it.note,
    oninput: (e) => { it.note = e.target.value; save(); },
  });
  return [pic, note];
}

$('#item-dialog').addEventListener('close', async () => {
  if (!current) return;
  const { it, isNew, deleted, flush } = current;
  current = null;
  if (deleted) return;
  if (flush) { try { await flush(); } catch { /* no crítico */ } }
  if (isNew && isEmptyItem(it)) deleteItem(it.id);
  else { save(); renderBoard(); }
});

/* --- Agregar imagen --- */
async function addImageFromFile(file, note) {
  const blob = await prepareImage(file);
  const it = newItemBase('image', { source: 'file', src: '', note });
  try { await putImage(it.id, blob); }
  catch { throw new Error(t('img.err.store')); }
  setImageURL(it.id, blob);
  state.items.push(it);
  save(); renderBoard();
}
function addImageFromUrl(url, note) {
  const it = newItemBase('image', { source: 'url', src: url, note });
  state.items.push(it);
  save(); renderBoard();
}

function setupImageDialog() {
  const dlg = $('#image-dialog');
  const form = $('#image-form');
  const err = $('#img-error');
  const submit = $('#image-submit');
  const showErr = (m) => { err.textContent = m; err.hidden = false; };

  const open = () => { form.reset(); err.hidden = true; submit.disabled = false; dlg.showModal(); };
  $('#image-close').addEventListener('click', () => dlg.close());
  $('#image-cancel').addEventListener('click', () => dlg.close());
  enableBackdropClose(dlg);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.hidden = true;
    const file = $('#img-file').files[0];
    const rawUrl = $('#img-url').value.trim();
    const note = $('#img-note').value.trim();
    if (!file && !rawUrl) { showErr(t('img.err.choose')); return; }
    submit.disabled = true;
    try {
      if (file) await addImageFromFile(file, note);
      else {
        const u = cleanUrl(rawUrl);
        if (!u) { showErr(t('link.bad')); submit.disabled = false; return; }
        addImageFromUrl(u, note);
      }
      dlg.close();
    } catch (ex) {
      showErr(ex.message || t('img.err.add'));
      submit.disabled = false;
    }
  });
  return open;
}
