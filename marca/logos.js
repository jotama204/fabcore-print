/*
 * Fabcore · propuestas de logo
 *
 * Cuatro símbolos geométricos (SVG puro, sin fuentes) + su logotipo.
 * La tinta usa `currentColor` y el acento la clase .fc-accent, así el mismo
 * dibujo funciona en tema claro, oscuro, favicon y descarga.
 *
 * Expone window.FabcoreLogos.
 */
(function (global) {
  'use strict';

  const BRAND = {
    ink: '#0F1B2D',        // Tinta
    inkDark: '#EEF1F5',
    accent: '#E8501A',     // Filamento
    accentDark: '#FF6A33',
    paper: '#F4F5F7',      // Papel
    graphite: '#0B0F15',   // Grafito
  };

  let uid = 0;
  const nid = (p) => `${p}-${++uid}`;

  // --- Símbolos (viewBox 0 0 48 48) -----------------------------------------

  function markCapas() {
    // Una "F" hecha de capas de extrusión + la boquilla caliente.
    const bar = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="5" rx="2.5" fill="currentColor"/>`;
    return [
      bar(7, 6.5, 25),
      bar(7, 14, 8),
      bar(7, 21.5, 20),
      bar(7, 29, 8),
      bar(7, 36.5, 8),
      '<circle class="fc-accent" cx="37.5" cy="9" r="3"/>',
    ].join('');
  }

  function markNucleo() {
    // Cubo isométrico (contorno) con un núcleo sólido al centro.
    return [
      '<path d="M24 5 40.45 14.5V33.5L24 43 7.55 33.5V14.5Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>',
      '<path d="M7.55 14.5 15.77 19.25M40.45 14.5 32.23 19.25M24 43V33.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45"/>',
      '<path class="fc-accent" d="M24 14.5 32.23 19.25 24 24 15.77 19.25Z"/>',
      '<path class="fc-accent" fill-opacity=".78" d="M15.77 19.25 24 24V33.5L15.77 28.75Z"/>',
      '<path class="fc-accent" fill-opacity=".56" d="M24 24 32.23 19.25V28.75L24 33.5Z"/>',
    ].join('');
  }

  function markRelleno() {
    // Corte laminado: perímetro + relleno en rejilla + centro macizo.
    const clip = nid('fc-clip');
    const mask = nid('fc-mask');
    const lines = [];
    for (let k = -36; k <= 36; k += 6) lines.push(`M${k} 0 ${k + 48} 48`);
    for (let k = 12; k <= 84; k += 6) lines.push(`M${k} 0 ${k - 48} 48`);
    return [
      '<defs>',
      `<clipPath id="${clip}"><rect x="10.5" y="10.5" width="27" height="27" rx="6"/></clipPath>`,
      `<mask id="${mask}" maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><rect width="48" height="48" fill="#fff"/><circle cx="24" cy="24" r="9" fill="#000"/></mask>`,
      '</defs>',
      '<rect x="7.5" y="7.5" width="33" height="33" rx="9" fill="none" stroke="currentColor" stroke-width="3.5"/>',
      `<g clip-path="url(#${clip})" mask="url(#${mask})"><path d="${lines.join('')}" stroke="currentColor" stroke-width="1.6" opacity=".42"/></g>`,
      '<circle class="fc-accent" cx="24" cy="24" r="5.5"/>',
    ].join('');
  }

  function markCelda() {
    // Hexágono: tuerca de taller y celda de panal. El agujero es el "core".
    return [
      '<path fill="currentColor" fill-rule="evenodd" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="M42.5 24 33.25 40.02H14.75L5.5 24 14.75 7.98H33.25ZM32.5 24A8.5 8.5 0 1 0 15.5 24 8.5 8.5 0 1 0 32.5 24Z"/>',
      '<circle class="fc-accent" cx="24" cy="24" r="3.6"/>',
    ].join('');
  }

  const LOGOS = [
    {
      id: 'capas',
      name: 'Capas',
      mark: markCapas,
      idea: 'Una F hecha con líneas de extrusión, como se ve una pieza capa por capa. El punto naranja es la boquilla caliente: la capa que se está imprimiendo ahora.',
      words: [['wm-a', 'fab'], ['wm-b', 'core']],
    },
    {
      id: 'nucleo',
      name: 'Núcleo',
      mark: markNucleo,
      idea: 'Un cubo isométrico (el volumen que se fabrica) con un núcleo sólido al centro. «Fab» es la estructura; «core», lo que la sostiene. Sirve igual para aditiva, sustractiva o concreto.',
      words: [['wm-a', 'FAB'], ['wm-b', 'CORE']],
    },
    {
      id: 'relleno',
      name: 'Relleno',
      mark: markRelleno,
      idea: 'El corte de una pieza tal como lo ve el laminador: perímetro, relleno en rejilla y un centro macizo. En el logotipo «fab» va hueco (solo perímetro) y «core» va relleno.',
      words: [['wm-a', 'fab'], ['wm-b', 'core']],
    },
    {
      id: 'celda',
      name: 'Celda',
      mark: markCelda,
      idea: 'Un hexágono que es a la vez tuerca (taller, fabricación) y celda de panal, el relleno clásico de la impresión 3D. El agujero central es el «core» y reemplaza la «o» del logotipo.',
      words: [['wm-a', 'fabc'], ['wm-o', ''], ['wm-b', 're']],
    },
  ];
  const DEFAULT = 'capas';
  const byId = new Map(LOGOS.map((l) => [l.id, l]));

  // --- Salidas --------------------------------------------------------------

  function svgString(id, attrs) {
    const logo = byId.get(id) || byId.get(DEFAULT);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" ${attrs || ''}>${logo.mark()}</svg>`;
  }

  /** SVG independiente (favicon / descarga). variant: 'auto' | 'light' | 'dark'. */
  function standaloneSVG(id, variant) {
    const v = variant || 'auto';
    const light = `svg{color:${BRAND.ink}}.fc-accent{fill:${BRAND.accent}}`;
    const dark = `svg{color:${BRAND.inkDark}}.fc-accent{fill:${BRAND.accentDark}}`;
    const css = v === 'dark' ? dark
      : v === 'light' ? light
      : `${light}@media (prefers-color-scheme:dark){${dark}}`;
    const logo = byId.get(id) || byId.get(DEFAULT);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><title>Fabcore · ${logo.name}</title><style>${css}</style>${logo.mark()}</svg>`;
  }

  const tpl = typeof document !== 'undefined' ? document.createElement('template') : null;
  function fromHTML(html) {
    tpl.innerHTML = html;
    return tpl.content.firstElementChild;
  }

  function markElement(id, className) {
    return fromHTML(svgString(id, `class="${className || 'lockup-mark'}" aria-hidden="true" focusable="false"`));
  }

  function wordmarkElement(id) {
    const logo = byId.get(id) || byId.get(DEFAULT);
    const wm = document.createElement('span');
    wm.className = `wordmark wm-${logo.id}`;
    logo.words.forEach(([cls, text]) => {
      if (cls === 'wm-o') {
        wm.append(markElement(logo.id, 'wm-o'));
      } else {
        const s = document.createElement('span');
        s.className = cls;
        s.textContent = text;
        wm.append(s);
      }
    });
    return wm;
  }

  /** Símbolo + logotipo. La propuesta «celda» lleva el símbolo dentro de la palabra. */
  function lockup(id, opts) {
    const logo = byId.get(id) || byId.get(DEFAULT);
    const o = opts || {};
    const el = document.createElement('span');
    el.className = `lockup lockup-${logo.id}`;
    if (logo.id !== 'celda' || o.forceMark) el.append(markElement(logo.id));
    el.append(wordmarkElement(logo.id));
    if (o.tagline) {
      const t = document.createElement('span');
      t.className = 'brand-tag';
      t.textContent = o.tagline;
      el.append(t);
    }
    return el;
  }

  global.FabcoreLogos = {
    BRAND,
    DEFAULT,
    list: LOGOS.map(({ id, name, idea }) => ({ id, name, idea })),
    has: (id) => typeof id === 'string' && byId.has(id),
    svgString,
    standaloneSVG,
    markElement,
    wordmarkElement,
    lockup,
  };
})(typeof window !== 'undefined' ? window : globalThis);
