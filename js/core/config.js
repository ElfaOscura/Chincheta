'use strict';

/* ============================================================
   CONFIGURACIÓN
   Para renombrar el proyecto cambia estas constantes, el "name"
   de manifest.json y el <title> de index.html.
   (Si cambias STORAGE_KEY o DB_NAME, los datos ya guardados
   dejarán de verse: haz antes un respaldo y cárgalo después.)
   ============================================================ */
const APP_NAME = 'Chincheta';
const EXPORT_SLUG = 'chincheta';
const STORAGE_KEY = 'chincheta:datos:v1';
const DB_NAME = 'chincheta-imagenes';
const DB_STORE = 'imagenes';

const TYPES = {
  /* `label` es una propiedad que se traduce al idioma activo (ver i18n.js) */
  tasks: { get label() { return t('type.tasks'); }, cls: 'rosa' },
  note: { get label() { return t('type.note'); }, cls: 'amarillo' },
  links: { get label() { return t('type.links'); }, cls: 'azul' },
  image: { get label() { return t('type.image'); }, cls: 'foto' },
  draw: { get label() { return t('type.draw'); }, cls: 'menta' },
  alert: { get label() { return t('type.alert'); }, cls: 'naranja' },
};

/* Tipos de evento del calendario.
   - event: se muestra el día indicado y termina al pasar la fecha.
   - birthday: atemporal, se repite todos los años. */
const EVENT_TYPES = {
  event: { get label() { return t('ev.type.event'); }, icon: '🔔', cls: 't-event' },
  birthday: { get label() { return t('ev.type.birthday'); }, icon: '🎂', cls: 't-birthday' },
};

/* Tamaño de las notas en el tablero (en rem, así escalan con la interfaz) */
const NOTE_W = 11.5;
const PHOTO_W = 12.75;
const MIN_W = 7;
const MAX_W = 24;
/* Versión del formato de posiciones: 2 = fracción del tablero (0 a 1). La 1 eran píxeles. */
const LAYOUT_VERSION = 2;

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_CORTOS_LUN = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
