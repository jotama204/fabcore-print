# Diferencias frente a la página original

**Para:** el equipo que mantiene `fabcoreprint.onrender.com`.

**Autor:** [jotama204](https://github.com/jotama204). Código bajo licencia MIT; identidad visual bajo CC BY 4.0.

**Qué es esto:** una propuesta independiente y no oficial de la página de estado de impresoras de Fabcore. Usa **la misma API** (`GET /api/printers`) sin cambiar nada en el servidor, así que puede adoptarse entera, por partes o solo como referencia para corregir la página actual.

Revisión de la página original y de la API: 27 de noviembre de 2026.

---

## Resumen

1. **Hay una vulnerabilidad XSS en la página original.** El nombre del archivo de impresión se inserta como HTML. Cualquier persona que mande a imprimir un archivo con un nombre malicioso puede ejecutar código en el navegador de todos los visitantes. Se corrige en pocas líneas (ver [Corrección mínima](#corrección-mínima-para-la-página-original)).
2. **Se pierden impresoras sin aviso.** Las sedes que no están en una lista fija (`Fabcore 3`, `Fabcore 1`, `Ingeniería`) no se muestran, y el estado `USO_INTERNO` desaparece al usar cualquier filtro.
3. **No avisa si falla la conexión.** Si la API no responde, la página queda en blanco o sigue mostrando datos viejos como si fueran actuales.
4. **Encontrar la impresora que se libera primero obliga a revisarlas todas.** Esta versión las ordena por tiempo restante y usa una barra con escala común de una hora.
5. **Varios datos que ya entrega la API no se muestran:** temperaturas, señal WiFi e identificador. Ahora aparecen en un panel de detalle por impresora y en una página de **inspección** para docentes y personal.

---

## Diferencias detalladas

### Seguridad

| Original | Esta versión | Por qué importa |
|---|---|---|
| `file`, `public_name`, `location` y `status` se insertan con `innerHTML` | Todo dato de la API se inserta con `textContent`. Nunca se interpreta como HTML | Un archivo llamado `<img src=x onerror=...>` ejecuta código en cada visitante. La demo (`?demo`) incluye ese caso y se ve como texto plano |

### Robustez ante datos inesperados

La API no tiene documentación, así que esta versión asume que puede llegar cualquier cosa.

| Original | Esta versión |
|---|---|
| Sedes fuera de `locationOrder` se descartan en silencio | Se respeta el mismo orden preferido y las sedes nuevas se agregan al final |
| `p.status.split(...)` y `p.public_name.toUpperCase()` lanzan error si llegan `null`: no se dibuja nada | Cada campo se normaliza por separado; un registro incompleto no rompe los demás |
| Solo reconoce la primera palabra exacta del estado (`"USO INTERNO"` con espacio se leería como `"USO"`) | Se aceptan mayúsculas, minúsculas, tildes, espacios o guiones bajos, y palabras extra (`"ERROR: filamento"`) |
| Un estado nuevo aparece como etiqueta gris sin color y se oculta al filtrar | Un estado desconocido se muestra tal cual, en una sección propia, y se registra como aviso |
| — | Si el backend llegara a reenviar los estados crudos de Bambu (`RUNNING`, `PAUSE`, `FINISH`, `FAILED`, `PREPARE`…), también se entienden |
| — | Acepta números enviados como texto, valores fuera de rango (progreso > 100, tiempos negativos), IDs repetidos y elementos que no son objetos |
| — | Si la respuesta viene envuelta (`{"printers": [...]}`) o como objeto indexado por id, también funciona |
| — | Al pie de la página aparece «Avisos de datos» cuando la API envía algo no reconocido: estados nuevos, campos nuevos, registros sin sede… |

### Conexión y carga

| Original | Esta versión |
|---|---|
| Si la consulta falla, solo hay un `console.error`. El usuario no se entera | Un indicador «En vivo». Si el dato supera dos ciclos de consulta más un margen (25 s), pasa a «Con retraso» o «Sin conexión · reintento en N s», con un aviso visible y botón «Reintentar». Un fallo aislado no alarma. Los reintentos son progresivos (10 → 20 → 40 → 60 s) |
| Primera carga: página en blanco hasta que responde el servidor (en Render puede tardar ~1 min si estaba dormido) | Esqueleto de carga, aviso de que el servidor puede estar despertando, espera de hasta 75 s y, mientras tanto, los últimos datos guardados en el navegador con su antigüedad indicada |
| Consulta cada 10 s aunque la pestaña esté oculta | Se pausa con la pestaña oculta y se actualiza al volver |
| Cada 10 s se borra y redibuja todo el DOM: se corta el efecto de hover y se pierde el foco del teclado | Se actualiza solo lo que cambió, por impresora. El ranking anima los cambios de posición |

### Experiencia de uso

| Original | Esta versión |
|---|---|
| Una sola vista | Dos vistas. **Disponibilidad**, para quien busca impresora. **Inspección**, para docentes y personal: todas las impresoras por sede, como la original, con progreso, temperaturas, señal y archivo a la vista, en tarjetas o en una tabla ordenable por cualquier columna |
| Tarjetas agrupadas por sede: para saber cuál termina primero hay que revisarlas todas | **Ranking absoluto** de las que están imprimiendo: arriba la que termina antes, sin importar la sede |
| Barra de progreso relativa (% del trabajo). Un 90 % de un trabajo de 10 h y un 90 % de uno de 20 min se ven igual | **Barra de la última hora**, con la misma escala para todas: vacía si faltan 60 min o más, llena al terminar, con marcas cada 15 min. El % y la duración total estimada se muestran como texto |
| «Disponible en 2h 15m» | Tiempo restante y **hora estimada**: «lista ≈ 4:05 p. m.», o «mañana 1:10 a. m.» si pasa la medianoche |
| Leyenda y pestañas repiten los mismos conteos | Resumen arriba: «N libres», «próxima en liberarse» y las dos siguientes |
| Las libres se mezclan con las ocupadas | Sección propia **Libres ahora**, que incluye las de uso restringido con su candado |
| Filtro solo por estado | Filtros por **sede** y por **modelo**, con conteos. Se recuerdan entre visitas |
| `IMPRIMIENDO 0%` se ve como una barra vacía | Se muestra como **Preparando** (calentando o calibrando): así se vio en la API durante varios minutos antes de empezar |
| `LIBRE` justo después de terminar se ve igual que una libre fría | «Terminó hace poco · boquilla a 96 °C»: puede que la pieza siga en la cama |
| Desconectadas tachadas al 50 % de opacidad | Sección compacta **Fuera de servicio** al final |
| No se ven temperaturas, señal WiFi ni identificador | **Panel de detalle** por impresora: trabajo, progreso, inicio y fin estimados, temperaturas con tendencia (subiendo/bajando), señal WiFi con calidad, estado tal como lo envía la API e identificador |
| Solo tema oscuro | Tema **automático según el sistema**, con botón para elegir claro u oscuro (se guarda en el navegador) |
| Sin favicon (404), sin descripción ni vista previa al compartir | Favicon que se adapta al tema, meta descripción y etiquetas Open Graph |
| Sin logo | Logo propio propuesto («Capas»: una F hecha de capas de extrusión). La exploración completa, con las otras propuestas, la paleta y los archivos SVG, está en `marca/` |

### Accesibilidad

| Original | Esta versión |
|---|---|
| Pestañas hechas con `<span onclick>`: no se pueden usar con teclado | Botones reales con `aria-pressed` |
| El estado se distingue solo por el color del borde | Cada estado lleva ícono y texto. La paleta se validó para que los colores se distingan entre sí en tema claro y oscuro |
| — | Tarjetas y filas son botones con descripción completa para lectores de pantalla («1. A1 - 03, Fabcore 1. Imprimiendo, 85 %. Faltan 33 min…») |
| — | Avisos hablados cuando cambia el número de impresoras libres o se pierde la conexión |
| — | Se respetan `prefers-reduced-motion` y el modo de alto contraste |

---

## Lo que se observó de la API

No hay documentación, así que esto se dedujo observando respuestas reales. Sirve para documentarla o para detectar si algo no es intencional.

- **Endpoint único:** `GET /api/printers`. Responde con `access-control-allow-origin: *`. No existen `/api`, `/health`, `/favicon.ico` ni `/robots.txt`.
- **Formato:** arreglo plano. Siempre los mismos 12 campos: `id`, `name`, `public_name`, `type`, `location`, `status`, `progress`, `remaining` (minutos), `file`, `nozzle_temp`, `bed_temp`, `wifi`.
- **`status` mezcla dos datos** (`"IMPRIMIENDO 54%"`): el estado y el porcentaje, que además ya viene en `progress`.
- **Estados vistos:** `LIBRE`, `IMPRIMIENDO n%`, `DESCONECTADA`, `USO_INTERNO` y `DESCONOCIDO`. El JS original también espera `PAUSADA`, `ERROR` y `MANTENIMIENTO`, que no aparecieron.
- **`DESCONOCIDO` es transitorio:** apareció unos 30 s cuando una impresora recibió un trabajo nuevo. En ese momento ya traía el nombre del archivo nuevo, pero todavía `progress: 100`. Luego pasó a `IMPRIMIENDO 0%` durante varios minutos (calentando y calibrando) y recién después empezó a avanzar.
- **`USO_INTERNO` apareció en la H2D justo al terminar un trabajo** (`progress: 100`, `remaining: 0`, boquilla enfriándose). La página original lo muestra como «USO RESTRINGIDO · solo docentes e investigadores».
- **Impresoras `DESCONECTADA` que siguen enviando datos:** la A1 - 07 figuraba desconectada con señal WiFi, temperaturas, archivo y tiempo restante. Parecen datos de su última conexión.
- **Las dos Prusa MK3** tienen todo en `null` y `wifi: "0"`. Probablemente no están integradas al sistema.
- **`name`** trae apodos internos que la página original no muestra. En esta versión siguen ocultos salvo un pequeño *easter egg*.

## Sugerencias para el backend (opcionales)

Ninguna es necesaria para esta versión; facilitarían cualquier página que use la API.

- Separar `status` en un código estable (`"printing"`, `"idle"`…) y dejar el porcentaje solo en `progress`.
- Agregar `updated_at` o `last_seen` por impresora, para distinguir datos en vivo de datos viejos (caso A1 - 07).
- Exponer la duración total o la hora de inicio del trabajo. Hoy el total se estima como `remaining / (1 − progress/100)`.
- Documentar la lista de estados posibles y qué significa `DESCONOCIDO`.
- Agregar un endpoint liviano de salud (`/api/health`).
- Revisar si conviene publicar los nombres de archivo tal cual: muchos incluyen códigos de alumno y a veces nombres completos.

## Cómo adoptarla

Son archivos estáticos, sin dependencias ni compilación:

- **Reemplazar la página actual:** copiar `index.html`, `inspeccion.html`, `favicon.svg` y `assets/` al servidor y cambiar `CONFIG.apiUrl` en `assets/js/app.js` por la ruta relativa `/api/printers`.
- **Mantenerla aparte**, por ejemplo en GitHub Pages, como está ahora: funciona sin cambios gracias al CORS abierto.

## Corrección mínima para la página original

Si prefieren mantener su página y solo cerrar los problemas más graves:

```js
// 1) Escapar todo lo que viene de la API antes de meterlo en innerHTML
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// y usar ${esc(fileName)}, ${esc(p.public_name)}, ${esc(location)}, ${esc(p.status)}

// 2) No romperse con campos nulos
const baseStatus = String(p.status ?? '').split(' ')[0].toUpperCase();
const name = String(p.public_name ?? p.name ?? p.id ?? '');

// 3) No perder sedes nuevas
const locations = [...new Set([...locationOrder, ...globalPrinters.map((p) => p.location)])];
locations.forEach((location) => { /* ...igual que antes... */ });

// 4) Avisar si falla la consulta
} catch (err) {
  console.error('Error cargando impresoras:', err);
  document.getElementById('printerGrid').insertAdjacentHTML('afterbegin',
    '<p style="color:#ef4444">No se pudo actualizar. Reintentando…</p>');
}
```
