# Fabcore · Impresoras 3D en tiempo real

Propuesta **no oficial** de rediseño de la página de estado de impresoras de Fabcore PUCP ([original](https://fabcoreprint.onrender.com/)). Usa la misma API pública, `https://fabcoreprint.onrender.com/api/printers`, sin cambios en el servidor.

**Sitio:** https://jotama204.github.io/fabcore-print/

- **Qué cambia frente a la página original:** [DIFERENCIAS.md](DIFERENCIAS.md)
- **Identidad visual propuesta** (logo, paleta, PDF y SVG): [marca/](marca/)

## Páginas

### Disponibilidad (`index.html`)

Para quien busca una impresora:
- **Libres ahora:** sección propia, incluidas las de uso restringido.
- **En impresión:** ranking absoluto por tiempo restante, para todas las sedes. La barra usa una escala fija de la última hora: vacía si faltan 60 min o más, llena al terminar. Cada fila muestra la hora estimada de fin.
- **Resumen arriba:** cuántas impresoras están libres y cuál se libera primero.

### Inspección (`inspeccion.html`)

Para docentes y personal:
- todas las impresoras agrupadas por sede, como la página original;
- progreso, tiempo restante, temperaturas con tendencia, señal WiFi y archivo a la vista;
- filtros por estado, sede y modelo;
- vista en **tarjetas** o en **tabla** ordenable por cualquier columna.

### En ambas

- **Detalle por impresora** con todos los datos de la API.
- **Tema** automático según el sistema, o el que elija el usuario (se guarda en `localStorage`).
- **Conexión:**
  - el indicador dice solo «En vivo»;
  - avisa de retraso o falta de conexión solo cuando el dato supera dos ciclos de consulta más un margen (25 s);
  - reintentos progresivos;
  - últimos datos guardados para el arranque en frío del servidor;
  - pausa con la pestaña oculta.
- **Datos inesperados:** estados, sedes y campos nuevos, valores nulos o fuera de rango. Lo que no reconoce lo muestra tal cual y lo lista en «Avisos de datos» al pie.

## Estructura

```
index.html              disponibilidad (ranking)
inspeccion.html         inspección (tarjetas por sede / tabla)
favicon.svg             logo «Capas», se adapta al tema
assets/
  css/styles.css        estilos y temas
  js/normalize.js       normalización de la API (sin DOM, con pruebas)
  js/app.js             consulta, render de ambas páginas, detalle, tema
  js/brand.js           logo «Capas» en SVG
  js/demo-data.js       datos ficticios para ?demo
  fonts/                Space Grotesk (OFL) para el logotipo
  og-image.png          vista previa al compartir el enlace
tests/normalize.html    pruebas de normalize.js (abrir en el navegador)
marca/                  identidad visual (independiente del sitio, no enlazada desde él)
  fabcore-identidad.pdf   hoja de identidad: propuestas, logo elegido y paleta
  propuestas-logo.html    fuente del PDF (Imprimir → Guardar como PDF)
  svg/                    logo «Capas» en color, una tinta y adaptable
DIFERENCIAS.md          nota para Fabcore
```

Son archivos estáticos, sin dependencias ni compilación.

## Probar en local

Abre `index.html` en el navegador: funciona incluso con `file://`, porque la API permite CORS desde cualquier origen.

| URL | Qué muestra |
|---|---|
| `index.html` / `inspeccion.html` | Datos reales |
| `…?demo` | Datos ficticios con todos los estados y casos límite, incluido un intento de XSS |
| `tests/normalize.html` | Pruebas de la capa de datos; la primera línea dice cuántas pasaron |

## Configuración

En `assets/js/app.js`, objeto `CONFIG`:

| Clave | Valor por defecto | Uso |
|---|---|---|
| `apiUrl` | `https://fabcoreprint.onrender.com/api/printers` | Fuente de datos. Usa `/api/printers` si se sirve desde el mismo servidor |
| `pollMs` | `10000` | Intervalo de actualización. El aviso de retraso aparece después de `2 × pollMs + 5 s` |
| `barWindowMin` | `60` | Ventana de la barra del ranking, en minutos |
| `soonMin` | `10` | Desde cuántos minutos se resalta una impresora «a punto de terminar» |
| `repoUrl` | este repositorio | Enlace a `DIFERENCIAS.md` en el pie |

Los estados reconocidos, sus sinónimos y el orden de sedes y modelos están al inicio de `assets/js/normalize.js`.

## Licencia

- **Código:** [MIT](LICENSE) © 2026 jotama204. Puedes usarlo y modificarlo libremente, siempre que conserves el aviso de copyright.
- **Identidad visual:** la carpeta `marca/` y el logo «Capas», que también aparece en `favicon.svg`, `assets/js/brand.js` y `assets/og-image.png`. Se publica bajo [CC BY 4.0](marca/LICENSE.md) © 2026 jotama204 y requiere dar crédito.
- **Tipografía:** [Space Grotesk](https://github.com/floriankarsten/space-grotesk), de sus autores, bajo SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).
- **API y datos:** pertenecen a Fabcore PUCP; este proyecto solo los consulta. «Fabcore» y «PUCP» son nombres de la Pontificia Universidad Católica del Perú. Es un proyecto independiente, sin afiliación oficial.
