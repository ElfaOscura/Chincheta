'use strict';

/* ============================================================
   Calendario y eventos
   ============================================================ */
const cal = { year: 0, month: 0, selected: '', editing: null };
let lastToday = todayKey();

const byCreated = (a, b) => a.created - b.created;
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Día en que cae un cumpleaños en un año dado (el 29 de febrero pasa al 28 en los años normales). */
function birthdayKey(ev, year) {
  const md = ev.date.slice(5);
  return `${String(year).padStart(4, '0')}-${md === '02-29' && !isLeap(year) ? '02-28' : md}`;
}
function occursOn(ev, key) {
  return ev.type === 'birthday' ? key === birthdayKey(ev, Number(key.slice(0, 4))) : ev.date === key;
}
/** Primera fecha igual o posterior a `from` en que ocurre el evento (null si ya pasó). */
function nextOccurrence(ev, from) {
  if (ev.type !== 'birthday') return ev.date >= from ? ev.date : null;
  const y = Number(from.slice(0, 4));
  const k = birthdayKey(ev, y);
  return k >= from ? k : birthdayKey(ev, y + 1);
}
const eventsOn = (key) => state.events.filter((e) => occursOn(e, key)).sort(byCreated);

function upcomingEvents() {
  const today = todayKey();
  return state.events
    .map((ev) => ({ ev, key: nextOccurrence(ev, today) }))
    .filter((x) => x.key)
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.ev.created - b.ev.created));
}

function isValidDate(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const y = Number(v.slice(0, 4));
  return y >= 1900 && y <= 2100 && dateKey(parseKey(v)) === v;
}

function renderDateBtn() {
  const d = new Date();
  $('#dp-month').textContent = `${cap(MESES[d.getMonth()])} ${d.getFullYear()}`;
  $('#dp-day').textContent = d.getDate();
  $('#dp-weekday').textContent = cap(DIAS[d.getDay()]);
}

function whenLabel(key) {
  const diff = dayDiff(todayKey(), key);
  if (diff === 0) return t('when.today');
  if (diff === 1) return t('when.tomorrow');
  if (diff === -1) return t('when.yesterday');
  if (diff > 1 && diff < 7) return t('when.inDays', { n: diff });
  const y = parseKey(key).getFullYear();
  return cap(y !== new Date().getFullYear() ? fmtFull(key) : fmtLong(key));
}

/* --- Tarjetas "Eventos siguientes" (3 + "Ver listado de eventos") --- */
function renderUpcoming() {
  const up = upcomingEvents();
  const slots = up.slice(0, 3).map(({ ev, key }) => {
    const d = parseKey(key);
    const et = EVENT_TYPES[ev.type];
    return h('li', { class: 'up-slot' }, h('button', {
      type: 'button', class: `up-card ${et.cls}`,
      'aria-label': `${et.label}, ${fmtLong(key)}: ${ev.title}`,
      onclick: () => openCalendar(key),
    },
    h('span', { class: 'up-bar' },
      h('span', { class: 'up-date' }, h('b', { text: d.getDate() }), ' ', MESES_CORTOS[d.getMonth()]),
      h('span', { class: 'ico', 'aria-hidden': 'true', text: et.icon })),
    h('span', { class: 'up-body', text: ev.title })));
  });
  if (!up.length) slots.push(h('li', { class: 'up-empty', text: t('up.empty') }));
  /* Arriba: los 3 próximos eventos. Abajo: los botones (listado de eventos, notas, alertas, crear nota). */
  const quick = [
    h('li', { class: 'up-slot' }, h('button', {
      type: 'button', class: 'up-card more',
      'aria-label': t('up.moreAria', { n: state.events.length }),
      onclick: openEventsDialog,
    }, lucide('list', 'more-ico'), h('span', { text: t('up.more') }))),
    notesListSlot(),
    alertsBellSlot(),
    createNoteSlot(),
  ];
  $('#upcoming').replaceChildren(...slots);
  $('#quick').replaceChildren(...quick);
  updateBell();
}

/* --- Ventana del calendario --- */
function openCalendar(key = todayKey(), editId = null) {
  const d = parseKey(key);
  cal.year = d.getFullYear(); cal.month = d.getMonth(); cal.selected = key; cal.editing = null;
  resetEventForm(key);
  renderCalendar();
  const dlg = $('#cal-dialog');
  if (!dlg.open) dlg.showModal();
  if (editId) editEvent(editId);
}

function selectDay(key, keepForm = false) {
  const d = parseKey(key);
  cal.year = d.getFullYear(); cal.month = d.getMonth(); cal.selected = key;
  if (!keepForm) {
    if (cal.editing) { cal.editing = null; resetEventForm(key); }
    else $('#ev-date').value = key; // lo que ya escribiste se conserva
  }
  renderCalendar();
}

function renderCalendar() {
  $('#cal-title').textContent = `${cap(MESES[cal.month])} ${cal.year}`;
  const offset = (new Date(cal.year, cal.month, 1).getDay() + 6) % 7; // semana empieza en lunes
  const days = new Date(cal.year, cal.month + 1, 0).getDate();
  const total = Math.ceil((offset + days) / 7) * 7;
  const today = todayKey();

  const cells = DIAS_CORTOS_LUN.map((n) => h('div', { class: 'cal-dow', text: n }));
  for (let i = 0; i < total; i++) {
    const d = new Date(cal.year, cal.month, 1 - offset + i);
    const key = dateKey(d);
    const evs = eventsOn(key);
    const cls = ['cal-day-btn'];
    if (d.getMonth() !== cal.month) cls.push('other');
    if (key === today) cls.push('today');
    if (key === cal.selected) cls.push('selected');
    cells.push(h('button', {
      type: 'button', class: cls.join(' '),
      'aria-pressed': key === cal.selected ? 'true' : 'false',
      'aria-label': `${fmtFull(key)}${evs.length ? `, ${tn('cal.events', evs.length)}` : ''}`,
      onclick: () => selectDay(key),
    },
    h('span', { class: 'num', text: d.getDate() }),
    evs.length ? h('span', { class: 'dots', 'aria-hidden': 'true' }, evs.slice(0, 3).map((e) => h('i', { class: EVENT_TYPES[e.type].cls }))) : null));
  }
  $('#cal-grid').replaceChildren(...cells);
  renderDay();
}

function eventButtons(e, onEdit) {
  return h('div', { class: 'ev-btns' },
    actBtn('edit', t('ev.editAria', { name: e.title }), onEdit),
    actBtn('delete', t('ev.delAria', { name: e.title }), () => removeEvent(e.id)));
}

function renderDay() {
  $('#day-title').textContent = cap(fmtFull(cal.selected));
  const evs = eventsOn(cal.selected);
  const list = $('#day-events');
  if (!evs.length) {
    list.replaceChildren(h('li', { class: 'day-empty', text: t('ev.dayEmpty') }));
    return;
  }
  list.replaceChildren(...evs.map((e) => {
    const et = EVENT_TYPES[e.type];
    return h('li', { class: `ev ${et.cls}` },
      h('div', { class: 'ev-body' },
        h('strong', {}, h('span', { class: 'ico', 'aria-hidden': 'true', text: et.icon }), ' ', e.title),
        e.type === 'birthday' ? h('span', { class: 'ev-tag', text: t('ev.tagBirthday') }) : null,
        e.text ? h('p', { text: e.text }) : null),
      eventButtons(e, () => editEvent(e.id)));
  }));
}

/* --- Formulario de evento --- */
const formType = () => document.querySelector('input[name="ev-type"]:checked')?.value || 'event';
function setFormType(type) {
  const radio = document.querySelector(`input[name="ev-type"][value="${type}"]`);
  if (radio) radio.checked = true;
  $('#ev-type-hint').textContent = t(type === 'birthday' ? 'ev.hint.birthday' : 'ev.hint.event');
}
function resetEventForm(key = cal.selected) {
  $('#ev-title').value = '';
  $('#ev-text').value = '';
  $('#ev-date').value = key;
  $('#ev-error').hidden = true;
  $('#form-title').textContent = t('ev.new');
  $('#ev-save').textContent = t('ev.saveNew');
  $('#ev-cancel').hidden = true;
  setFormType('event');
}
function editEvent(id) {
  const e = state.events.find((x) => x.id === id);
  if (!e) return;
  cal.editing = id;
  $('#ev-title').value = e.title;
  $('#ev-text').value = e.text;
  $('#ev-date').value = e.date;
  $('#ev-error').hidden = true;
  $('#form-title').textContent = t('ev.edit');
  $('#ev-save').textContent = t('ev.saveEdit');
  $('#ev-cancel').hidden = false;
  setFormType(e.type);
  $('#ev-title').focus();
}

function refreshEventViews() {
  renderUpcoming();
  if ($('#cal-dialog').open) renderCalendar();
  if ($('#events-dialog').open) renderEventsDialog();
}

async function removeEvent(id) {
  const ev = state.events.find((x) => x.id === id);
  if (!ev) return;
  const msg = t(ev.type === 'birthday' ? 'ev.confirmDelBirthday' : 'ev.confirmDelEvent', { name: ev.title });
  if (!(await confirmDialog(msg))) return;
  state.events = state.events.filter((x) => x.id !== id);
  if (cal.editing === id) { cal.editing = null; resetEventForm(); }
  save();
  refreshEventViews();
}

/* --- Ventana "Listado de eventos" --- */
function openEventsDialog() {
  renderEventsDialog();
  const dlg = $('#events-dialog');
  if (!dlg.open) dlg.showModal();
}

function eventRow(ev, key, isPast) {
  const et = EVENT_TYPES[ev.type];
  const d = parseKey(key);
  const meta = ev.type === 'birthday' ? t('ev.metaBirthday', { when: whenLabel(key) }) : whenLabel(key);
  return h('li', { class: `ev-row ${et.cls}${isPast ? ' past' : ''}` },
    h('div', { class: 'ev-chip', 'aria-hidden': 'true' },
      h('span', { class: 'ev-chip-bar', text: MESES_CORTOS[d.getMonth()] }),
      h('b', { text: d.getDate() })),
    h('div', { class: 'ev-main' },
      h('strong', {}, h('span', { class: 'ico', 'aria-hidden': 'true', text: et.icon }), ' ', ev.title),
      h('span', { class: 'ev-meta', text: meta }),
      ev.text ? h('p', { text: ev.text }) : null),
    eventButtons(ev, () => {
      $('#events-dialog').close();
      openCalendar(key, ev.id);
    }));
}

function renderEventsDialog() {
  const today = todayKey();
  const up = upcomingEvents();
  const past = state.events
    .filter((e) => e.type !== 'birthday' && e.date < today)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const body = $('#events-body');
  if (!up.length && !past.length) {
    body.replaceChildren(h('p', { class: 'list-empty', text: t('events.empty') }));
    return;
  }
  const section = (title, rows) => (rows.length
    ? h('section', { class: 'ev-section' }, h('h3', { text: `${title} (${rows.length})` }), h('ul', { class: 'ev-rows' }, rows))
    : null);
  body.replaceChildren(...[
    section(t('events.upcoming'), up.map(({ ev, key }) => eventRow(ev, key, false))),
    section(t('events.past'), past.map((ev) => eventRow(ev, ev.date, true))),
  ].filter(Boolean));
}

function setupCalendar() {
  const dlg = $('#cal-dialog');
  $('#date-btn').addEventListener('click', () => openCalendar());
  $('#cal-close').addEventListener('click', () => dlg.close());
  enableBackdropClose(dlg);

  const shift = (delta) => {
    const d = new Date(cal.year, cal.month + delta, 1);
    cal.year = d.getFullYear(); cal.month = d.getMonth();
    renderCalendar();
  };
  $('#cal-prev').addEventListener('click', () => shift(-1));
  $('#cal-next').addEventListener('click', () => shift(1));
  $('#cal-today').addEventListener('click', () => selectDay(todayKey()));

  document.querySelectorAll('input[name="ev-type"]').forEach((r) => r.addEventListener('change', () => setFormType(formType())));
  $('#ev-date').addEventListener('change', (e) => { if (isValidDate(e.target.value)) selectDay(e.target.value, true); });

  $('#ev-cancel').addEventListener('click', () => { cal.editing = null; resetEventForm(); });
  $('#event-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = $('#ev-title').value.trim();
    const text = $('#ev-text').value.trim();
    const date = $('#ev-date').value;
    const type = formType();
    const err = $('#ev-error');
    if (!title) { $('#ev-title').focus(); return; }
    if (!isValidDate(date)) {
      err.textContent = t('ev.errDate');
      err.hidden = false;
      $('#ev-date').focus();
      return;
    }
    err.hidden = true;
    let ev = cal.editing ? state.events.find((x) => x.id === cal.editing) : null;
    if (ev) Object.assign(ev, { title, text, date, type });
    else { ev = { id: uid(), date, title, text, type, created: Date.now() }; state.events.push(ev); }
    cal.editing = null;
    save();
    /* Muestra el día donde se ve el evento: su fecha, o la próxima vez que cae el cumpleaños */
    const target = type === 'birthday' ? nextOccurrence(ev, todayKey()) : date;
    const d = parseKey(target);
    cal.year = d.getFullYear(); cal.month = d.getMonth(); cal.selected = target;
    resetEventForm(target);
    renderCalendar();
    renderUpcoming();
    if ($('#events-dialog').open) renderEventsDialog();
    $('#ev-title').focus();
  });

  /* Ventana de listado */
  const evDlg = $('#events-dialog');
  $('#events-close').addEventListener('click', () => evDlg.close());
  enableBackdropClose(evDlg);
  $('#events-add').addEventListener('click', () => {
    evDlg.close();
    openCalendar();
    $('#ev-title').focus();
  });

  /* Si la app queda abierta pasada la medianoche, actualiza la fecha */
  const checkDay = () => {
    if (todayKey() === lastToday) return;
    lastToday = todayKey();
    renderDateBtn();
    refreshEventViews();
  };
  setInterval(checkDay, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
}
