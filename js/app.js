'use strict';

/* ============================================================
   Instalación como app (PWA) y arranque
   ============================================================ */
function setupInstall() {
  let deferred = null;
  const btn = $('#install-btn');
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; toast(t('app.installed', { app: APP_NAME })); });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('No se pudo registrar el service worker', err));
  }
}

function renderAll() {
  renderDateBtn();
  renderUpcoming();
  renderBoard();
  renderDock();
}

/** Al cambiar de idioma: vuelve a dibujar todo lo que tiene texto generado por código. */
function onLangChange() {
  renderAll();
  if (typeof refreshFoldLabel === 'function') refreshFoldLabel();
  if (typeof refreshAlertsLang === 'function') refreshAlertsLang();
  if ($('#cal-dialog').open) renderCalendar();
  if ($('#events-dialog').open) renderEventsDialog();
  if (typeof refreshNotesList === 'function') refreshNotesList();
  if (!cal.editing) resetEventLabels();
}
/** Textos del formulario de eventos que cambian según si se crea o se edita. */
function resetEventLabels() {
  $('#form-title').textContent = t('ev.new');
  $('#ev-save').textContent = t('ev.saveNew');
  setFormType(formType());
}

async function init() {
  document.title = APP_NAME;
  initI18n();
  I18N.onChange.push(onLangChange);
  load();
  await loadImageURLs();
  setupBoard();
  setupCalendar();
  setupBackup();
  setupInstall();
  const openImageDialog = setupImageDialog();
  enableBackdropClose($('#item-dialog'));
  enableBackdropClose($('#confirm-dialog'));

  document.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.add === 'image') openImageDialog();
      else addItem(btn.dataset.add);
    });
  });

  $('#item-dialog').addEventListener('paste', (e) => current?.onPaste?.(e));
  setupSearch();
  setupDock();
  setupNotes();
  renderAll();
  refreshFoldLabel(); // el texto de la flechita depende del idioma
  setupAlerts();
  setupSync();
  navigator.storage?.persist?.().catch(() => {}); // pide que el navegador no borre los datos solo
}

init();