/*
 * Fabcore · marca (logo «Capas»)
 * Logo © 2026 jotama204, CC BY 4.0 (ver marca/LICENSE.md). Código: MIT.
 *
 * Una F hecha con líneas de extrusión; el punto es la boquilla caliente.
 * La tinta usa `currentColor` y el acento la clase .fc-accent, así el mismo
 * dibujo sirve en tema claro y oscuro. Expone window.FabcoreBrand.
 */
(function (global) {
  'use strict';

  const MARK = [
    '<rect x="7" y="6.5" width="25" height="5" rx="2.5" fill="currentColor"/>',
    '<rect x="7" y="14" width="8" height="5" rx="2.5" fill="currentColor"/>',
    '<rect x="7" y="21.5" width="20" height="5" rx="2.5" fill="currentColor"/>',
    '<rect x="7" y="29" width="8" height="5" rx="2.5" fill="currentColor"/>',
    '<rect x="7" y="36.5" width="8" height="5" rx="2.5" fill="currentColor"/>',
    '<circle class="fc-accent" cx="37.5" cy="9" r="3"/>',
  ].join('');

  function lockup(tagline) {
    const tpl = document.createElement('template');
    tpl.innerHTML = `<svg class="lockup-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${MARK}</svg>`;
    const el = document.createElement('span');
    el.className = 'lockup';
    const wm = document.createElement('span');
    wm.className = 'wordmark';
    const a = document.createElement('span');
    a.className = 'wm-a';
    a.textContent = 'fab';
    const b = document.createElement('span');
    b.textContent = 'core';
    wm.append(a, b);
    el.append(tpl.content.firstElementChild, wm);
    if (tagline) {
      const t = document.createElement('span');
      t.className = 'brand-tag';
      t.textContent = tagline;
      el.append(t);
    }
    return el;
  }

  global.FabcoreBrand = { MARK, lockup };
})(window);
