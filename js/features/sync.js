'use strict';

/* ============================================================
   Sincronización con otras pestañas / proyectos del mismo origen
   (por ejemplo, otro proyecto que usa js/api/chincheta-api.js).
   Cuando alguien más cambia los datos guardados, esta pestaña los
   recarga y se redibuja. Así no pisa esos cambios al guardar.
   ============================================================ */
function onExternalChange() {
  /* Lo que se está editando ahora mismo se conserva tal cual: se guarda al instante con cada tecla */
  const editing = [current?.it, dockCtx?.it].filter(Boolean);
  const dockHadFocus = !!dockEl()?.contains(document.activeElement);
  load();
  for (const mine of editing) {
    const i = state.items.findIndex((x) => x.id === mine.id);
    if (i >= 0) state.items[i] = mine;
  }
  renderDateBtn();
  renderUpcoming();
  renderBoard();
  if (!dockHadFocus) renderDock();
  if (typeof updateBell === 'function') updateBell();
  if ($('#alerts-dialog').open && typeof renderAlertList === 'function') renderAlertList();
  if ($('#events-dialog').open) renderEventsDialog();
  if ($('#cal-dialog').open) renderCalendar();
  if (typeof refreshNotesList === 'function') refreshNotesList();
}

function setupSync() {
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) onExternalChange();
  });
}
