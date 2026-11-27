# 🔌 API de Chincheta (v1)

Permite que **otro proyecto alojado en el mismo origen** (`elfaoscura.github.io/...`) lea y cree notas, listas de tareas, enlaces, alertas y eventos de Chincheta.

No hay servidor: la API es un archivo JavaScript que trabaja sobre los mismos datos del navegador (`localStorage`, clave `chincheta:datos:v1`). Por eso **solo funciona entre páginas del mismo origen y del mismo navegador**.

## Cómo usarla

En el otro proyecto:

```html
<script src="/Chincheta/js/api/chincheta-api.js"></script>
<script>
  ChinchetaAPI.addNote({ title: 'Comprar pan', body: '2 barras' });
</script>
```

> Si Chincheta está abierta en otra pestaña, se actualiza sola al instante.
> Las alertas **solo suenan cuando Chincheta está abierta** (es la que las vigila), también las creadas desde la API.

## Lectura

| Función | Devuelve |
| :--- | :--- |
| `getAll()` | `{ items, events }` |
| `getItems(type?)` | Lista de elementos. `type`: `note`, `tasks`, `links`, `image`, `draw`, `alert` |
| `getItem(id)` | Un elemento o `null` |
| `getAlerts()` | Atajo de `getItems('alert')` |
| `getEvents({ from?, to? })` | Eventos entre dos fechas `AAAA-MM-DD`. Los cumpleaños (`type: 'birthday'`) se guardan con su fecha original y se repiten cada año |

## Escritura

| Función | Descripción |
| :--- | :--- |
| `addNote({ title, body, imageUrl? })` | Nota amarilla |
| `addTasks({ title, tasks })` | Lista rosa. `tasks`: `['texto', { text, done }]` |
| `addLinks({ title, links })` | Lista azul. `links`: `['https://…', { url, label }]` (solo http/https) |
| `addTask(listId, text)` / `setTaskDone(listId, taskId, done)` | Añadir o marcar una tarea |
| `addAlert({ title, body?, time, repeat, date?, days? })` | Alerta naranja. `time`: `'HH:MM'` (24 h). `repeat`: `'once'` (requiere `date: 'AAAA-MM-DD'`, futura), `'daily'` o `'days'` (requiere `days: [0..6]`, 0 = domingo) |
| `updateItem(id, patch)` | Cambia `title`, `imageUrl` y, según el tipo, `body`, `tasks`, `links` o los campos de la alerta (`time`, `repeat`, `date`, `days`, `enabled`) |
| `removeItem(id)` | Borra una nota, lista o alerta |
| `addEvent({ date, title, text?, type? })` | `type`: `'event'` (por defecto) o `'birthday'` |
| `updateEvent(id, patch)` / `removeEvent(id)` | Editar o borrar un evento |
| `onChange(callback)` | Avisa cuando otra pestaña cambia los datos. Devuelve una función para dejar de escuchar |

Los datos se validan y se recortan igual que en Chincheta. Si algo es inválido, la función lanza un `Error` con un mensaje claro.

## Límites

* **Imágenes y dibujos** viven en IndexedDB: se pueden leer en `getItems()` pero no crear, modificar ni borrar desde la API.
* **Privacidad:** cualquier página o script de `elfaoscura.github.io` puede leer *todos* los datos de Chincheta. Solo carga allí código tuyo.
* Si Chincheta guardó datos con un formato antiguo, ábrela una vez antes de usar la API (te lo dirá con un error).
* Los datos son por navegador y dispositivo; no hay sincronización entre equipos.
* El formato es la v1. Usa solo estas funciones (no leas `localStorage` directamente) para que futuras versiones de Chincheta no rompan tu proyecto.
