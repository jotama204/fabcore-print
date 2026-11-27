/*
 * Fabcore · lógica compartida por las dos páginas
 *
 *   index.html       (data-page="disponibilidad")  ¿cuál está libre / cuál termina primero?
 *   inspeccion.html  (data-page="inspeccion")      todas las impresoras con todos sus datos
 *
 * - Consulta la API cada 10 s (solo con la pestaña visible), con reintentos
 *   progresivos y un tiempo de espera largo en la primera carga, porque el
 *   servidor puede estar "dormido".
 * - Solo avisa de retraso cuando el dato supera el ciclo normal con margen.
 * - Guarda la última respuesta válida para mostrar algo de inmediato al abrir.
 * - Todo texto que viene de la API se inserta con textContent, nunca como HTML.
 * - Actualiza el DOM por clave (id) en lugar de redibujar todo.
 */
(function () {
  'use strict';

  const D = window.FabcoreData;
  const B = window.FabcoreBrand;

  const CONFIG = {
    apiUrl: 'https://fabcoreprint.onrender.com/api/printers',
    // Repositorio en GitHub: el pie enlaza ahí a DIFERENCIAS.md. Vacío = enlace relativo.
    repoUrl: 'https://github.com/jotama204/fabcore-print',
    pollMs: 10000,
    maxBackoffMs: 60000,
    firstTimeoutMs: 75000, // el servidor puede tardar ~1 min en despertar
    timeoutMs: 20000,
    slowHintMs: 6000,
    staleMs: 90000,
    cacheMaxAgeMs: 24 * 60 * 60 * 1000,
    barWindowMin: 60, // la barra del ranking cubre la última hora
    soonMin: 10,      // "a punto de terminar"
  };
  // Hasta aquí un dato se considera al día: dos ciclos de consulta + margen.
  // Mostrar "hace 7 s" no aporta nada si se consulta cada 10 s.
  const LAG_MS = CONFIG.pollMs * 2 + 5000;

  const PAGE = document.body.dataset.page === 'inspeccion' ? 'inspeccion' : 'disponibilidad';
  const KEYS = { theme: 'fabcore:theme', filters: 'fabcore:filters', cache: 'fabcore:last', insp: 'fabcore:inspeccion' };
  const DEMO = new URLSearchParams(location.search).has('demo');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const $ = (id) => document.getElementById(id);

  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* sin espacio o bloqueado */ } },
    raw(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    setRaw(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* idem */ } },
    remove(key) { try { localStorage.removeItem(key); } catch (e) { /* idem */ } },
  };

  // ------------------------------------------------------------------ íconos

  const ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    layers: '<path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="m2 16 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.01"/>',
    question: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.4 2.6c-.6.3-1 .8-1 1.5v.4M12 17v.01"/>',
    offline: '<path d="M3 3l18 18"/><path d="M8.5 16.4a5 5 0 0 1 7 0"/><path d="M5 12.9a10 10 0 0 1 4.3-2.6"/><path d="M15.3 10.5A10 10 0 0 1 19 12.9"/><path d="M12 20h.01"/>',
    wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.3 5.3l-5.9 5.9a1.4 1.4 0 0 0 2 2l5.9-5.9a4 4 0 0 0 5.3-5.3l-2.4 2.4-2-.6-.6-2z"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    flame: '<path d="M12 3c1 3 4.5 4.5 4.5 9a4.5 4.5 0 0 1-9 0c0-1.8.8-3 1.7-3.9.3 1.4 1 2.2 2.1 2.2 0-2.7-.5-4.8.7-7.3z"/>',
    thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
    auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
  };
  const svgTpl = document.createElement('template');
  function icon(name) {
    // Solo cadenas constantes de ICONS: nunca datos de la API.
    svgTpl.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.question}</svg>`;
    return svgTpl.content.firstElementChild;
  }

  // ------------------------------------------------------------ DOM helpers

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false || kid === '') continue;
      el.append(kid instanceof Node ? kid : String(kid)); // texto → nodo de texto (seguro)
    }
    return el;
  }
  function setText(el, text) {
    const t = text == null ? '' : String(text);
    if (el.textContent !== t) el.textContent = t;
  }
  const ST_CLASSES = Object.keys(D.STATES).map((k) => 'st-' + k);
  function setStateClass(el, key) {
    if (el.classList.contains('st-' + key)) return;
    el.classList.remove(...ST_CLASSES);
    el.classList.add('st-' + key);
  }
  function badge(p) {
    return h('span', { class: 'badge' }, icon(p.icon), p.label);
  }
  function setBadge(holder, p) {
    const sig = p.state + '|' + p.label;
    if (holder.dataset.sig === sig) return;
    holder.dataset.sig = sig;
    holder.replaceChildren(badge(p));
  }
  function barEl(fill, cls) {
    const bar = h('span', { class: 'bar' + (cls ? ' ' + cls : '') }, h('span', { class: 'bar-fill' }));
    setBar(bar, fill);
    return bar;
  }
  function setBar(bar, fill) {
    bar.classList.toggle('is-unknown', fill == null);
    const w = fill == null ? '0%' : (fill * 100).toFixed(1) + '%';
    const f = bar.firstElementChild;
    if (f.style.width !== w) f.style.width = w;
  }
  function signalEl(dbm) {
    const q = D.wifiQuality(dbm);
    const bars = h('span', { class: 'signal', 'aria-hidden': 'true' });
    for (let i = 1; i <= 4; i++) bars.append(h('i', { class: q && i <= q.level ? 'on' : null }));
    return bars;
  }
  const muted = (t) => h('span', { class: 'muted', text: t });
  const ARROW = { up: '↑', down: '↓', flat: '' };
  const TREND = { up: 'subiendo', down: 'bajando', flat: 'estable' };
  const tempText = (t) => (t == null ? '—' : `${Math.round(t)} °C`);

  /**
   * Reconciliación por clave: reutiliza los elementos existentes (no se pierde
   * el hover ni el foco), los reordena y opcionalmente anima los cambios.
   */
  function reconcile(container, items, create, update, animate) {
    const before = new Map();
    const current = new Map();
    for (const el of container.children) {
      current.set(el.dataset.key, el);
      if (animate) before.set(el.dataset.key, el.getBoundingClientRect().top);
    }
    const keep = new Set();
    items.forEach((item, i) => {
      let el = current.get(item.id);
      if (!el) {
        el = create(item);
        el.dataset.key = item.id;
      }
      update(el, item, i);
      keep.add(item.id);
      const at = container.children[i];
      if (at !== el) container.insertBefore(el, at || null);
    });
    for (const [k, el] of current) if (!keep.has(k)) el.remove();

    if (animate && before.size && !reducedMotion.matches) {
      for (const el of container.children) {
        const top = before.get(el.dataset.key);
        if (top == null || !el.animate) continue;
        const dy = top - el.getBoundingClientRect().top;
        if (Math.abs(dy) > 2) {
          el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
        }
      }
    }
  }

  // ------------------------------------------------------------------ estado

  function sanitizeFilters(f) {
    const o = f && typeof f === 'object' ? f : {};
    return {
      sede: typeof o.sede === 'string' ? o.sede : 'all',
      modelo: typeof o.modelo === 'string' ? o.modelo : 'all',
    };
  }
  function sanitizeInsp(v) {
    const o = v && typeof v === 'object' ? v : {};
    return {
      estado: ['all', 'free', 'printing', 'other', 'offline'].includes(o.estado) ? o.estado : 'all',
      view: o.view === 'table' ? 'table' : 'cards',
      sortKey: typeof o.sortKey === 'string' ? o.sortKey : 'place',
      sortDir: o.sortDir === -1 ? -1 : 1,
    };
  }

  const state = {
    printers: [],
    byId: new Map(),
    warnings: [],
    source: 'none', // 'none' | 'cache' | 'live' | 'demo'
    dataAt: 0,
    inFlight: false,
    slow: false,
    failures: 0,
    lastError: '',
    nextAt: 0,
    timer: 0,
    filters: sanitizeFilters(store.get(KEYS.filters, null)),
    insp: sanitizeInsp(store.get(KEYS.insp, null)),
    openId: null,
    nickShown: false,
    lastFreeCount: null,
    lastConnKind: '',
  };

  // -------------------------------------------------------------------- tema

  const THEMES = ['auto', 'light', 'dark'];
  const THEME_NAMES = { auto: 'automático (según el sistema)', light: 'claro', dark: 'oscuro' };
  function currentTheme() {
    const t = store.raw(KEYS.theme);
    return THEMES.includes(t) ? t : 'auto';
  }
  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    const btn = $('themeBtn');
    btn.replaceChildren(icon(t === 'light' ? 'sun' : t === 'dark' ? 'moon' : 'auto'));
    btn.setAttribute('aria-label', `Tema ${THEME_NAMES[t]}. Cambiar tema`);
    btn.title = `Tema: ${THEME_NAMES[t]}`;
  }
  function initTheme() {
    applyTheme(currentTheme());
    $('themeBtn').addEventListener('click', () => {
      const next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
      if (next === 'auto') store.remove(KEYS.theme);
      else store.setRaw(KEYS.theme, next);
      applyTheme(next);
      toast(`Tema ${THEME_NAMES[next]}`);
    });
  }

  // ------------------------------------------------------------ avisos (UI)

  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
  }
  function announce(msg) {
    const a = $('announcer');
    a.textContent = '';
    setTimeout(() => { a.textContent = msg; }, 60);
  }
  const logged = new Set();
  function logWarnings(list) {
    for (const w of list) {
      if (logged.has(w)) continue;
      logged.add(w);
      console.warn('[fabcore] ' + w);
    }
  }

  // ------------------------------------------------------------------- datos

  function ingest(result, source, at) {
    // La tendencia de temperatura se calcula contra la muestra anterior solo si es reciente.
    const prev = state.dataAt && at - state.dataAt < 5 * 60 * 1000 ? state.byId : new Map();
    for (const p of result.printers) {
      const old = prev.get(p.id);
      p.trend = { nozzle: D.trend(old && old.nozzle, p.nozzle), bed: D.trend(old && old.bed, p.bed) };
    }
    state.printers = result.printers;
    state.byId = new Map(result.printers.map((p) => [p.id, p]));
    state.warnings = result.warnings;
    state.source = source;
    state.dataAt = at;
    logWarnings(result.warnings);
    render();
  }

  function makeError(msg, kind) {
    const e = new Error(msg);
    e.kind = kind || 'server';
    return e;
  }
  function describeError(err) {
    if (err && err.name === 'AbortError') return 'el servidor tardó demasiado en responder';
    if (navigator.onLine === false) return 'no hay conexión a internet';
    if (err && err.kind) return err.message;
    if (err instanceof TypeError) return 'no se pudo conectar con el servidor';
    return (err && err.message) || 'error desconocido';
  }

  async function refresh() {
    if (DEMO) { loadDemo(); return; }
    if (state.inFlight) return;
    clearTimeout(state.timer);
    state.inFlight = true;
    state.slow = false;
    const ctrl = new AbortController();
    const limit = state.source === 'live' ? CONFIG.timeoutMs : CONFIG.firstTimeoutMs;
    const killer = setTimeout(() => ctrl.abort(), limit);
    const slowTimer = setTimeout(() => { state.slow = true; updateStatusUI(); }, CONFIG.slowHintMs);
    updateStatusUI();
    try {
      const res = await fetch(CONFIG.apiUrl, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw makeError(`el servidor respondió con el código ${res.status}`);
      const text = await res.text();
      let payload;
      try { payload = JSON.parse(text); } catch (e) { throw makeError('la respuesta no es JSON válido', 'format'); }
      const result = D.normalizeList(payload); // lanza si el formato es irreconocible
      const now = Date.now();
      state.failures = 0;
      state.lastError = '';
      ingest(result, 'live', now);
      store.set(KEYS.cache, { at: now, payload });
    } catch (err) {
      state.failures += 1;
      state.lastError = describeError(err);
      console.warn('[fabcore] No se pudo actualizar:', err);
    } finally {
      clearTimeout(killer);
      clearTimeout(slowTimer);
      state.inFlight = false;
      state.slow = false;
      schedule();
      updateStatusUI();
    }
  }

  function retryDelay() {
    return state.failures ? Math.min(CONFIG.pollMs * 2 ** state.failures, CONFIG.maxBackoffMs) : CONFIG.pollMs;
  }
  function schedule() {
    clearTimeout(state.timer);
    if (document.hidden) { state.nextAt = 0; return; } // pestaña oculta: no consultar
    const d = retryDelay();
    state.nextAt = Date.now() + d;
    state.timer = setTimeout(refresh, d);
  }
  function retryNow() {
    clearTimeout(state.timer);
    refresh();
  }

  function loadCache() {
    if (DEMO) return;
    const c = store.get(KEYS.cache, null);
    if (!c || typeof c.at !== 'number' || !c.payload || Date.now() - c.at > CONFIG.cacheMaxAgeMs) return;
    try { ingest(D.normalizeList(c.payload), 'cache', c.at); } catch (e) { /* caché corrupta: se ignora */ }
  }

  function loadDemo() {
    const go = () => {
      ingest(D.normalizeList(window.FABCORE_DEMO(Date.now())), 'demo', Date.now());
      schedule();
      updateStatusUI();
    };
    if (window.FABCORE_DEMO) { go(); return; }
    const s = document.createElement('script');
    s.src = 'assets/js/demo-data.js';
    s.onload = go;
    s.onerror = () => { state.failures += 1; state.lastError = 'no se pudo cargar demo-data.js'; updateStatusUI(); };
    document.head.append(s);
  }

  // --------------------------------------------------------------- formatos

  const dur = D.formatDuration;
  function etaDate(minutes) { return new Date(state.dataAt + minutes * 60000); }
  function clockAt(minutes) { return D.formatClock(etaDate(minutes)); }

  // ------------------------------------------------------------------ render

  function matches(p, f) {
    return (f.sede === 'all' || p.location === f.sede) && (f.modelo === 'all' || p.modelKey === f.modelo);
  }

  function render() {
    const ready = state.source !== 'none';
    $('loading').hidden = ready;
    $('content').hidden = !ready;
    if (!ready) return;
    const models = renderFilters();
    if (PAGE === 'inspeccion') renderInspection();
    else renderAvailability(models);
    renderDiagnostics();
    if (state.openId) renderDialog();
  }

  // --- filtros (ambas páginas)

  function renderFilters() {
    const all = state.printers;
    const sedes = [...new Set(all.map((p) => p.location))].sort(D.compareLocations);
    const models = new Map();
    all.forEach((p) => { if (!models.has(p.modelKey)) models.set(p.modelKey, p.model); });
    const modelKeys = [...models.keys()].sort((a, b) => D.compareModels(models.get(a), models.get(b)));

    // Un filtro guardado que ya no existe en los datos vuelve a "todas".
    if (all.length) {
      if (state.filters.sede !== 'all' && !sedes.includes(state.filters.sede)) state.filters.sede = 'all';
      if (state.filters.modelo !== 'all' && !models.has(state.filters.modelo)) state.filters.modelo = 'all';
    }
    const f = state.filters;
    const count = (sede, modelo) => all.filter((p) => matches(p, { sede, modelo })).length;
    const setFilter = (key) => (v) => {
      state.filters[key] = v;
      store.set(KEYS.filters, state.filters);
      render();
    };
    chipGroup($('fSede'), setFilter('sede'), [{ v: 'all', label: 'Todas' }].concat(sedes.map((s) => ({ v: s, label: s })))
      .map((c) => Object.assign(c, { n: count(c.v, f.modelo), on: f.sede === c.v })));
    chipGroup($('fModelo'), setFilter('modelo'), [{ v: 'all', label: 'Todos' }].concat(modelKeys.map((m) => ({ v: m, label: models.get(m) })))
      .map((c) => Object.assign(c, { n: count(f.sede, c.v), on: f.modelo === c.v })));
    $('fModeloWrap').hidden = modelKeys.length < 2;
    $('filters').hidden = sedes.length < 2 && modelKeys.length < 2;
    return models;
  }

  function chipGroup(container, onPick, chips) {
    const sig = JSON.stringify(chips);
    if (container.dataset.sig === sig) return;
    container.dataset.sig = sig;
    const focused = container.contains(document.activeElement) ? document.activeElement.dataset.v : null;
    container.replaceChildren(...chips.map((c) => h('button', {
      type: 'button',
      class: 'chip' + (c.st ? ` st-${c.st}` : ''),
      'aria-pressed': String(c.on),
      'aria-label': `${c.label}: ${c.n} ${c.n === 1 ? 'impresora' : 'impresoras'}`,
      'data-v': c.v,
      onclick: () => onPick(c.v),
    }, c.icon ? icon(c.icon) : null, c.label, h('span', { class: 'chip-n', 'aria-hidden': 'true', text: String(c.n) }))));
    if (focused != null) {
      const b = [...container.children].find((el) => el.dataset.v === focused);
      if (b) b.focus();
    }
  }

  // =================================================== página: disponibilidad

  function renderAvailability(models) {
    const list = state.printers.filter((p) => matches(p, state.filters));
    const g = { free: [], printing: [], other: [], offline: [] };
    for (const p of list) (g[p.group] || g.other).push(p);
    g.free.sort(D.compareByPlace);
    g.printing.sort(D.compareRanking);
    g.other.sort(D.compareByPlace);
    g.offline.sort(D.compareByPlace);

    const none = list.length === 0;
    const emptyAll = $('emptyAll');
    emptyAll.hidden = !none;
    setText(emptyAll, state.printers.length ? 'No hay impresoras que coincidan con estos filtros.' : 'La API no devolvió ninguna impresora.');
    $('secFree').hidden = none;
    $('secPrinting').hidden = none;

    renderHero(list, g, models);
    renderFree(g.free, g.printing);
    renderRanking(g.printing);
    renderOther(g.other);
    renderOffline(g.offline);

    const free = g.free.filter((p) => p.state === 'free').length;
    if (state.source === 'live' && state.lastFreeCount != null && free !== state.lastFreeCount) {
      announce(free === 1 ? 'Ahora hay 1 impresora libre.' : `Ahora hay ${free} impresoras libres.`);
    }
    if (state.source === 'live') state.lastFreeCount = free;
  }

  // --- resumen

  function renderHero(list, g, models) {
    const free = g.free.filter((p) => p.state === 'free').length;
    const internal = g.free.length - free;
    setText($('heroNum'), String(free));
    setText($('heroLabel'), free === 1 ? 'impresora libre' : 'impresoras libres');

    const scope = [];
    if (state.filters.sede !== 'all') scope.push(state.filters.sede);
    if (state.filters.modelo !== 'all') scope.push(models.get(state.filters.modelo) || state.filters.modelo);
    let scopeText = `de ${list.length} ${list.length === 1 ? 'impresora' : 'impresoras'} · ${scope.length ? scope.join(' · ') : 'todas las sedes'}`;
    if (internal) scopeText += ` · +${internal} de uso restringido`;
    setText($('heroScope'), scopeText);

    const stats = [
      { st: 'printing', ic: 'layers', n: g.printing.length, label: 'imprimiendo', href: '#secPrinting', always: true },
      { st: 'paused', ic: 'alert', n: g.other.length, label: g.other.length === 1 ? 'con otro estado' : 'con otros estados', href: '#secOther' },
      { st: 'offline', ic: 'offline', n: g.offline.length, label: 'fuera de servicio', href: '#secOffline' },
    ].filter((s) => s.always || s.n > 0);
    const statsSig = JSON.stringify(stats);
    const ul = $('stats');
    if (ul.dataset.sig !== statsSig) {
      ul.dataset.sig = statsSig;
      ul.replaceChildren(...stats.map((s) => h('li', null,
        h('a', { class: `stat st-${s.st}`, href: s.href }, icon(s.ic), h('b', { text: String(s.n) }), s.label))));
    }

    // Próxima en liberarse (+ las dos siguientes)
    const timed = g.printing.filter((p) => p.remaining != null);
    const next = timed[0];
    const box = $('heroNext');
    const sig = JSON.stringify([next && [next.id, next.name, next.remaining, next.location, state.dataAt],
      timed.slice(1, 3).map((p) => [p.id, p.remaining]), g.printing.length, free]);
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const hadFocus = box.contains(document.activeElement);
    const kids = [];
    if (next) {
      kids.push(h('p', { class: 'eyebrow', text: 'Próxima en liberarse' }));
      kids.push(h('button', { type: 'button', class: 'next-name', onclick: () => openDetail(next.id) }, next.name));
      kids.push(h('p', { class: 'next-when' }, 'en ', h('b', { text: dur(next.remaining) }),
        ` · lista ≈ ${clockAt(next.remaining)} · ${next.location}`));
      kids.push(h('div', { class: 'next-bar' }, barEl(D.lastHourFill(next.remaining, CONFIG.barWindowMin), 'bar-lg')));
      const after = timed.slice(1, 3);
      if (after.length) {
        kids.push(h('p', { class: 'next-when muted' }, 'Después: ' + after.map((p) => `${p.name} (${dur(p.remaining)})`).join(' · ')));
      }
    } else if (g.printing.length) {
      kids.push(h('p', { class: 'eyebrow', text: 'Próxima en liberarse' }));
      kids.push(h('p', { class: 'next-empty', text: 'Hay impresoras en uso, pero la API no informa cuánto les falta.' }));
    } else {
      kids.push(h('p', { class: 'eyebrow', text: 'En impresión' }));
      kids.push(h('p', { class: 'next-empty', text: 'Ninguna impresora está imprimiendo ahora.' }));
    }
    box.replaceChildren(...kids);
    if (hadFocus) { const b = box.querySelector('button'); if (b) b.focus(); }
  }

  // --- libres y otros estados (tarjetas)

  function cardNote(p) {
    switch (p.state) {
      case 'free': return p.cooling ? `Terminó hace poco · boquilla a ${Math.round(p.nozzle)} °C` : 'Disponible ahora';
      case 'internal': return p.cooling ? 'Solo docentes e investigadores · terminó hace poco' : 'Solo docentes e investigadores';
      case 'paused': return p.file ? `En pausa · ${p.file}` : 'Trabajo en pausa';
      case 'error': return p.file ? `Trabajo: ${p.file}` : 'Avisa al personal del laboratorio';
      case 'unknown': return p.statusText ? 'Suele aparecer unos segundos al iniciar un trabajo' : 'La API no envió su estado';
      case 'other': return p.statusText ? `Estado reportado: «${p.statusText}»` : 'Sin estado';
      case 'printing': return p.file;
      default: return '';
    }
  }
  function createCard() {
    const btn = h('button', { type: 'button', class: 'card' },
      h('span', { class: 'card-top' }, h('span', { class: 'card-badge' }), h('span', { class: 'card-place' })),
      h('span', { class: 'card-name' }),
      h('span', { class: 'card-meta' }),
      h('span', { class: 'card-note' }));
    btn.addEventListener('click', () => openDetail(btn.dataset.key));
    return btn;
  }
  function updateCard(el, p) {
    const q = (s) => el.querySelector(s);
    const note = cardNote(p);
    setStateClass(el, p.state);
    setBadge(q('.card-badge'), p);
    setText(q('.card-place'), p.location);
    setText(q('.card-name'), p.name);
    setText(q('.card-meta'), p.model);
    setText(q('.card-note'), note);
    el.setAttribute('aria-label', `${p.name}, ${p.location}. ${p.label}. ${note}. Ver detalles`);
  }

  function renderFree(items, printing) {
    setText($('cFree'), String(items.length));
    reconcile($('freeList'), items, createCard, updateCard, false);
    const empty = $('freeEmpty');
    empty.hidden = items.length > 0;
    if (!items.length) {
      const next = printing.find((p) => p.remaining != null);
      setText(empty, next
        ? `Ninguna libre en este momento. La próxima debería liberarse en ${dur(next.remaining)} (${next.name}).`
        : 'Ninguna libre en este momento.');
    }
  }

  function renderOther(items) {
    $('secOther').hidden = items.length === 0;
    setText($('cOther'), String(items.length));
    reconcile($('otherList'), items, createCard, updateCard, false);
  }

  // --- fuera de servicio (compactas)

  function createMini() {
    const btn = h('button', { type: 'button', class: 'mini' },
      h('span', { class: 'mini-ic' }), h('span', { class: 'mini-name' }), h('span', { class: 'mini-meta' }));
    btn.addEventListener('click', () => openDetail(btn.dataset.key));
    return btn;
  }
  function updateMini(el, p) {
    const q = (s) => el.querySelector(s);
    setStateClass(el, p.state);
    const ic = q('.mini-ic');
    if (ic.dataset.icon !== p.icon) { ic.dataset.icon = p.icon; ic.replaceChildren(icon(p.icon)); }
    setText(q('.mini-name'), p.name);
    setText(q('.mini-meta'), `${p.label} · ${p.location} · ${p.model}`);
    el.setAttribute('aria-label', `${p.name}, ${p.location}. ${p.label}. Ver detalles`);
  }
  function renderOffline(items) {
    $('secOffline').hidden = items.length === 0;
    setText($('cOffline'), String(items.length));
    reconcile($('offlineList'), items, createMini, updateMini, false);
  }

  // --- ranking

  function createRow() {
    const li = h('li', { class: 'rank-item' });
    const btn = h('button', { type: 'button', class: 'row' },
      h('span', { class: 'row-pos' }),
      h('span', { class: 'row-name' }),
      h('span', { class: 'row-meta' }),
      h('span', { class: 'row-bar' }, barEl(null)),
      h('span', { class: 'row-sub' },
        h('span', { class: 'row-stats' }),
        h('span', { class: 'row-file' }, icon('file'), h('span'))),
      h('span', { class: 'row-rem' }),
      h('span', { class: 'row-eta' }));
    btn.addEventListener('click', () => openDetail(li.dataset.key));
    li.append(btn);
    return li;
  }
  function updateRow(li, p, i) {
    const q = (s) => li.querySelector(s);
    const rem = p.remaining;
    li.classList.toggle('is-soon', rem != null && rem <= CONFIG.soonMin);
    setText(q('.row-pos'), String(i + 1));
    setText(q('.row-name'), p.name);
    setText(q('.row-meta'), `${p.location} · ${p.model}`);
    setBar(q('.bar'), D.lastHourFill(rem, CONFIG.barWindowMin));

    const stats = q('.row-stats');
    const total = p.totalEst != null ? `total ≈ ${dur(p.totalEst)}` : '';
    const sig = `${p.preparing}|${p.progress}|${total}`;
    if (stats.dataset.sig !== sig) {
      stats.dataset.sig = sig;
      const parts = [];
      if (p.preparing) parts.push(h('span', { class: 'tag-prep' }, icon('flame'), 'Preparando'));
      else if (p.progress != null) parts.push(`${p.progress} % del trabajo`);
      if (total) parts.push(parts.length ? ` · ${total}` : total);
      stats.replaceChildren(...parts);
    }
    const file = q('.row-file');
    file.hidden = !p.file;
    setText(file.lastElementChild, p.file);
    file.title = p.file;

    setText(q('.row-rem'), rem != null ? dur(rem) : '—');
    setText(q('.row-eta'), rem != null ? `lista ≈ ${clockAt(rem)}` : 'sin estimación');
    const what = p.preparing ? 'Preparando' : `Imprimiendo${p.progress != null ? `, ${p.progress} %` : ''}`;
    const when = rem != null ? `Faltan ${dur(rem)}, lista aproximadamente a las ${clockAt(rem)}` : 'Sin estimación de tiempo';
    q('.row').setAttribute('aria-label', `${i + 1}. ${p.name}, ${p.location}. ${what}. ${when}. Ver detalles`);
  }
  function renderRanking(items) {
    setText($('cPrinting'), String(items.length));
    $('printingEmpty').hidden = items.length > 0;
    const scale = document.querySelector('.rank-scale');
    if (scale) scale.hidden = items.length === 0;
    reconcile($('rankList'), items, createRow, updateRow, true);
  }

  // ======================================================= página: inspección

  const GROUP_ORDER = { free: 0, printing: 1, other: 2, offline: 3 };
  const STATE_TABS = [
    { v: 'all', label: 'Todas' },
    { v: 'free', label: 'Libres', st: 'free', icon: 'check' },
    { v: 'printing', label: 'Imprimiendo', st: 'printing', icon: 'layers' },
    { v: 'other', label: 'Pausadas u otros', st: 'paused', icon: 'alert' },
    { v: 'offline', label: 'Fuera de servicio', st: 'offline', icon: 'offline' },
  ];

  function saveInsp() { store.set(KEYS.insp, state.insp); }

  function renderInspection() {
    const base = state.printers.filter((p) => matches(p, state.filters));
    const counts = { all: base.length, free: 0, printing: 0, other: 0, offline: 0 };
    base.forEach((p) => { counts[p.group] = (counts[p.group] || 0) + 1; });
    chipGroup($('fEstado'), (v) => { state.insp.estado = v; saveInsp(); render(); },
      STATE_TABS.map((t) => Object.assign({}, t, { n: counts[t.v] || 0, on: state.insp.estado === t.v })));

    const list = base.filter((p) => state.insp.estado === 'all' || p.group === state.insp.estado);
    const empty = $('emptyAll');
    empty.hidden = list.length > 0;
    setText(empty, state.printers.length ? 'No hay impresoras que coincidan con estos filtros.' : 'La API no devolvió ninguna impresora.');

    const table = state.insp.view === 'table';
    $('vCards').setAttribute('aria-pressed', String(!table));
    $('vTable').setAttribute('aria-pressed', String(table));
    $('inspCards').hidden = table || !list.length;
    $('inspTableWrap').hidden = !table || !list.length;
    if (table) renderInspTable(list);
    else renderInspCards(list);
  }

  // --- tarjetas agrupadas por sede (como la página original, con todos los datos)

  function renderInspCards(list) {
    const bySede = new Map();
    list.forEach((p) => {
      if (!bySede.has(p.location)) bySede.set(p.location, []);
      bySede.get(p.location).push(p);
    });
    const groups = [...bySede.keys()].sort(D.compareLocations)
      .map((loc) => ({ id: 'sede:' + loc, loc, printers: bySede.get(loc).sort(D.compareByPlace) }));
    reconcile($('inspCards'), groups, createSedeSection, updateSedeSection, false);
  }
  function createSedeSection() {
    return h('section', { class: 'section sede' },
      h('div', { class: 'section-head' }, h('h2', null, h('span', { class: 'sede-name' }), h('span', { class: 'count' }))),
      h('div', { class: 'grid grid-insp' }));
  }
  function updateSedeSection(sec, g) {
    setText(sec.querySelector('.sede-name'), g.loc);
    setText(sec.querySelector('.count'), String(g.printers.length));
    reconcile(sec.querySelector('.grid'), g.printers, createInspCard, updateInspCard, false);
  }

  function createInspCard() {
    const btn = h('button', { type: 'button', class: 'icard' },
      h('span', { class: 'icard-top' }, h('span', { class: 'card-badge' }), h('span', { class: 'icard-wifi' })),
      h('span', { class: 'icard-title' }, h('span', { class: 'icard-name' }), h('span', { class: 'icard-model' })),
      h('span', { class: 'icard-prog' }, barEl(null, 'bar-job'), h('span', { class: 'icard-prog-text' })),
      h('span', { class: 'icard-temps' },
        h('span', { class: 'icard-temp' }, icon('thermo'), h('span', { class: 'tn' })),
        h('span', { class: 'icard-temp' }, h('span', { class: 'tb' }))),
      h('span', { class: 'icard-file' }, icon('file'), h('span')),
      h('span', { class: 'icard-note' }));
    btn.addEventListener('click', () => openDetail(btn.dataset.key));
    return btn;
  }
  function inspNote(p) {
    if (p.staleTelemetry) return 'Datos de su última conexión';
    if (p.preparing) return 'Preparando: calentando o calibrando';
    if (p.group === 'free' && p.cooling) return 'Terminó hace poco: enfriándose';
    if (p.state === 'internal') return 'Solo docentes e investigadores';
    if (p.state === 'unknown') return p.statusText ? 'Estado transitorio (suele aparecer al iniciar un trabajo)' : 'La API no envió su estado';
    if (p.state === 'other') return `Estado no reconocido: «${p.statusText}»`;
    return '';
  }
  function updateInspCard(el, p) {
    const q = (s) => el.querySelector(s);
    setStateClass(el, p.state);
    el.classList.toggle('is-off', p.group === 'offline');
    setBadge(q('.card-badge'), p);

    const wifi = q('.icard-wifi');
    const wsig = String(p.wifiDbm);
    if (wifi.dataset.sig !== wsig) {
      wifi.dataset.sig = wsig;
      wifi.replaceChildren(signalEl(p.wifiDbm), p.wifiDbm != null ? `${p.wifiDbm} dBm` : 'sin señal');
    }
    setText(q('.icard-name'), p.name);
    setText(q('.icard-model'), p.model);

    const showProg = p.group === 'printing' || p.state === 'paused' || p.state === 'error';
    const prog = q('.icard-prog');
    prog.hidden = !showProg;
    if (showProg) {
      setBar(q('.bar'), p.progress == null ? null : p.progress / 100);
      const parts = [];
      if (p.preparing) parts.push('Preparando');
      else if (p.progress != null) parts.push(`${p.progress} %`);
      if (p.remaining != null) parts.push(`faltan ${dur(p.remaining)}`);
      if (p.remaining != null && p.group === 'printing') parts.push(`lista ≈ ${clockAt(p.remaining)}`);
      setText(q('.icard-prog-text'), parts.join(' · ') || 'Sin datos de progreso');
    }
    const tn = p.nozzle == null ? 'Boquilla —' : `Boquilla ${tempText(p.nozzle)} ${ARROW[p.trend && p.trend.nozzle] || ''}`.trim();
    const tb = p.bed == null ? 'Cama —' : `Cama ${tempText(p.bed)} ${ARROW[p.trend && p.trend.bed] || ''}`.trim();
    setText(q('.tn'), tn);
    setText(q('.tb'), tb);
    const file = q('.icard-file');
    file.hidden = !p.file;
    setText(file.lastElementChild, p.file);
    file.title = p.file;
    const note = inspNote(p);
    const noteEl = q('.icard-note');
    noteEl.hidden = !note;
    setText(noteEl, note);
    el.setAttribute('aria-label', `${p.name}, ${p.location}. ${p.label}. ${tn}. ${tb}. Ver detalles`);
  }

  // --- tabla ordenable

  const COLS = [
    { key: 'name', label: 'Impresora' },
    { key: 'location', label: 'Sede' },
    { key: 'state', label: 'Estado' },
    { key: 'progress', label: 'Progreso', num: true },
    { key: 'remaining', label: 'Restante', num: true },
    { key: 'eta', label: 'Fin estimado', num: true },
    { key: 'nozzle', label: 'Boquilla', num: true },
    { key: 'bed', label: 'Cama', num: true },
    { key: 'wifi', label: 'WiFi', num: true },
    { key: 'file', label: 'Archivo' },
  ];
  // El orden usa el mismo valor que muestra la celda (las libres traen remaining 0, pero se ven como «—»).
  const hasProgress = (p) => p.group === 'printing' || p.state === 'paused' || p.state === 'error';
  const isTimed = (p) => p.group === 'printing' || p.state === 'paused';
  const NUM_GET = {
    progress: (p) => (hasProgress(p) ? p.progress : null),
    remaining: (p) => (isTimed(p) ? p.remaining : null),
    eta: (p) => (p.group === 'printing' ? p.remaining : null), // en pausa el reloj no corre
    nozzle: (p) => p.nozzle,
    bed: (p) => p.bed,
    wifi: (p) => p.wifiDbm,
  };
  function comparator(key, dir) {
    const place = D.compareByPlace;
    if (NUM_GET[key]) {
      const get = NUM_GET[key];
      return (a, b) => {
        const x = get(a);
        const y = get(b);
        if (x == null || y == null) return (x == null) - (y == null) || place(a, b); // sin dato, siempre al final
        return (x - y) * dir || place(a, b);
      };
    }
    const text = {
      name: (a, b) => D.natural(a.name, b.name),
      location: (a, b) => D.compareLocations(a.location, b.location),
      state: (a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group] || D.natural(a.label, b.label),
      file: (a, b) => (!a.file) - (!b.file) || D.natural(a.file, b.file),
    }[key];
    if (!text) return place;
    return (a, b) => text(a, b) * dir || place(a, b);
  }

  function initTableHead() {
    const tr = $('inspHead');
    if (!tr) return;
    tr.replaceChildren(...COLS.map((c) => h('th', { scope: 'col', class: c.num ? 'num' : null, 'data-key': c.key },
      h('button', {
        type: 'button',
        class: 'th-sort',
        onclick: () => {
          if (state.insp.sortKey === c.key) state.insp.sortDir = -state.insp.sortDir;
          else { state.insp.sortKey = c.key; state.insp.sortDir = 1; }
          saveInsp();
          render();
        },
      }, c.label, h('span', { class: 'th-arrow', 'aria-hidden': 'true' })))));
  }
  function updateTableHead() {
    for (const th of $('inspHead').children) {
      const on = th.dataset.key === state.insp.sortKey;
      if (on) th.setAttribute('aria-sort', state.insp.sortDir > 0 ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
      setText(th.querySelector('.th-arrow'), on ? (state.insp.sortDir > 0 ? '▲' : '▼') : '');
    }
  }

  function createTr() {
    const tr = h('tr', { class: 'trow' },
      h('td', null, h('button', { type: 'button', class: 'tname' }), h('span', { class: 'tmodel' })),
      h('td', { class: 'tsede' }),
      h('td', null, h('span', { class: 'card-badge' })),
      h('td', { class: 'num' }, h('span', { class: 'tprog' }, barEl(null, 'bar-job bar-mini'), h('span'))),
      h('td', { class: 'num trem' }),
      h('td', { class: 'num teta' }),
      h('td', { class: 'num tnoz' }),
      h('td', { class: 'num tbed' }),
      h('td', { class: 'num twifi' }),
      h('td', { class: 'tfile' }));
    tr.addEventListener('click', () => openDetail(tr.dataset.key));
    return tr;
  }
  function updateTr(tr, p) {
    const c = tr.children;
    setStateClass(tr, p.state);
    tr.classList.toggle('is-off', p.group === 'offline');
    const name = c[0].firstElementChild;
    setText(name, p.name);
    name.setAttribute('aria-label', `${p.name}: ver detalles`);
    setText(c[0].lastElementChild, p.model);
    setText(c[1], p.location);
    setBadge(c[2].firstElementChild, p);
    const prog = c[3].firstElementChild;
    const hasProg = p.progress != null && hasProgress(p);
    prog.hidden = !hasProg;
    if (hasProg) {
      setBar(prog.firstElementChild, p.progress / 100);
      setText(prog.lastElementChild, p.preparing ? 'Prep.' : `${p.progress} %`);
    }
    const timed = p.remaining != null && isTimed(p);
    setText(c[4], timed ? dur(p.remaining) : '—');
    setText(c[5], timed && p.group === 'printing' ? clockAt(p.remaining) : '—');
    setText(c[6], p.nozzle == null ? '—' : `${tempText(p.nozzle)} ${ARROW[p.trend && p.trend.nozzle] || ''}`.trim());
    setText(c[7], p.bed == null ? '—' : `${tempText(p.bed)} ${ARROW[p.trend && p.trend.bed] || ''}`.trim());
    const wsig = String(p.wifiDbm);
    if (c[8].dataset.sig !== wsig) {
      c[8].dataset.sig = wsig;
      c[8].replaceChildren(...(p.wifiDbm == null ? ['—'] : [signalEl(p.wifiDbm), ` ${p.wifiDbm}`]));
    }
    setText(c[9], p.file || '—');
    c[9].title = p.file;
  }

  function renderInspTable(list) {
    updateTableHead();
    const sorted = list.slice().sort(comparator(state.insp.sortKey, state.insp.sortDir));
    reconcile($('inspBody'), sorted, createTr, updateTr, false);
  }

  function initInspection() {
    initTableHead();
    const setView = (v) => { state.insp.view = v; saveInsp(); render(); };
    $('vCards').prepend(icon('grid'));
    $('vTable').prepend(icon('table'));
    $('vCards').addEventListener('click', () => setView('cards'));
    $('vTable').addEventListener('click', () => setView('table'));
  }

  // --- diagnóstico

  function renderDiagnostics() {
    const w = state.warnings;
    const diag = $('diag');
    diag.hidden = w.length === 0;
    const sig = JSON.stringify(w);
    if (diag.dataset.sig === sig) return;
    diag.dataset.sig = sig;
    setText($('diagSummary'), `Avisos de datos (${w.length}): la API envió valores que esta página no esperaba`);
    $('diagList').replaceChildren(...w.map((t) => h('li', { text: t })));
  }

  // ----------------------------------------------------------- conexión (UI)

  function dataAge() { return state.dataAt ? Date.now() - state.dataAt : Infinity; }
  function retryText() {
    if (!state.nextAt) return 'Sin conexión';
    const s = Math.max(0, Math.ceil((state.nextAt - Date.now()) / 1000));
    return `Sin conexión · reintento en ${s} s`;
  }

  function connInfo() {
    if (DEMO) return { kind: 'demo', text: 'Demostración' };
    const failing = state.failures > 0 && !state.inFlight;
    if (state.source === 'none' || state.source === 'cache') {
      if (failing) return { kind: 'error', text: retryText() };
      return { kind: state.source === 'cache' ? 'cache' : state.slow ? 'waking' : 'connecting', text: state.slow ? 'Despertando servidor…' : 'Conectando…' };
    }
    const age = dataAge();
    if (age <= LAG_MS) return { kind: 'live', text: 'En vivo' }; // un fallo aislado no se muestra
    if (failing) return { kind: 'error', text: retryText() };
    if (state.inFlight) return { kind: 'stale', text: 'Actualizando…' };
    return { kind: 'stale', text: `Con retraso · ${D.formatAgo(age)}` };
  }

  let bannerParts = null;
  function renderBanner() {
    const b = $('banner');
    if (!bannerParts) {
      bannerParts = { ic: h('span'), text: h('span', { class: 'banner-text' }), btn: h('button', { type: 'button', class: 'btn' }) };
      bannerParts.btn.addEventListener('click', () => {
        if (DEMO) location.href = location.pathname;
        else retryNow();
      });
      b.append(bannerParts.ic, bannerParts.text, bannerParts.btn);
    }
    const age = dataAge();
    const ago = state.dataAt ? D.formatAgo(age) : '';
    let kind = '';
    let msg = '';
    let action = '';
    if (DEMO) {
      kind = 'demo';
      msg = 'Modo demostración: datos ficticios que incluyen todos los estados que la página sabe manejar, y algunos que no reconoce.';
      action = 'Ver datos reales';
    } else if (state.failures && state.source === 'none') {
      kind = 'error';
      msg = `No se pudieron cargar las impresoras: ${state.lastError}.`;
      action = 'Reintentar';
    } else if (state.failures && age > LAG_MS) {
      kind = 'error';
      msg = `No se pudo actualizar: ${state.lastError}. Se muestran los datos de ${ago}.`;
      action = 'Reintentar';
    } else if (state.source === 'cache' && age > 60000) {
      kind = 'cache';
      msg = `Mostrando los últimos datos guardados (${ago}) mientras se conecta con el servidor.`;
    } else if (state.source === 'live' && age > CONFIG.staleMs && !state.inFlight) {
      kind = 'stale';
      msg = `Los datos no se actualizan desde ${ago}.`;
      action = 'Actualizar';
    }
    b.hidden = !kind;
    if (!kind) return;
    if (b.dataset.kind !== kind) {
      b.dataset.kind = kind;
      bannerParts.ic.replaceChildren(icon(kind === 'demo' ? 'info' : kind === 'error' ? 'alert' : 'clock'));
    }
    setText(bannerParts.text, msg);
    bannerParts.btn.hidden = !action || (state.inFlight && !DEMO);
    setText(bannerParts.btn, action);
  }

  function renderLoadingMsg() {
    if (state.source !== 'none') return;
    let msg = 'Cargando impresoras…';
    if (state.slow) msg = 'El servidor está tardando en responder. Si estaba inactivo, puede demorar hasta un minuto en despertar…';
    if (state.failures && !state.inFlight) msg = 'No se pudo cargar. Se volverá a intentar automáticamente.';
    setText($('loadingMsg'), msg);
  }

  function updateStatusUI() {
    const c = connInfo();
    const conn = $('conn');
    if (conn.dataset.kind !== c.kind) conn.dataset.kind = c.kind;
    setText(conn.querySelector('.conn-text'), c.text);
    conn.title = c.text;
    if (c.kind !== state.lastConnKind) {
      if (c.kind === 'error') announce('Se perdió la conexión con el servidor de impresoras.');
      else if (state.lastConnKind === 'error' && c.kind === 'live') announce('Conexión recuperada.');
      state.lastConnKind = c.kind;
    }
    renderBanner();
    renderLoadingMsg();
  }

  // ----------------------------------------------------------------- detalle

  function kvGroup(title, rows) {
    const dl = h('dl', { class: 'kv' });
    rows.filter(Boolean).forEach(([k, v]) => dl.append(h('dt', { text: k }), h('dd', null, v)));
    return h('section', { class: 'd-group' }, h('h3', { text: title }), dl);
  }
  function tempValue(t, tr) {
    if (t == null) return muted('Sin datos');
    return [tempText(t), tr ? muted(`· ${TREND[tr]}`) : null];
  }
  function wifiValue(dbm) {
    const q = D.wifiQuality(dbm);
    if (!q) return muted('Sin datos');
    return [signalEl(dbm), `${dbm} dBm`, muted(`· ${q.label}`)];
  }
  function note(iconName, text) {
    return h('p', { class: 'note' }, icon(iconName), h('span', { text }));
  }

  function detailNotes(p) {
    const n = [];
    if (p.staleTelemetry) n.push(note('info', 'La API la reporta desconectada, pero envía temperaturas, señal o archivo: probablemente son datos de su última conexión.'));
    if (p.state === 'unknown') {
      n.push(note('info', p.statusText
        ? `La API reporta «${p.statusText}». En las pruebas este estado apareció durante unos segundos justo al iniciar un trabajo nuevo.`
        : 'La API no envió el estado de esta impresora.'));
    }
    if (p.state === 'other') n.push(note('info', `Esta página no reconoce el estado «${p.statusText}», así que lo muestra tal cual.`));
    if (p.group === 'free' && p.cooling) n.push(note('flame', 'Terminó hace poco: la boquilla todavía se está enfriando. Puede que la pieza siga en la cama.'));
    if (p.state === 'internal') n.push(note('lock', 'Reservada para docentes e investigadores.'));
    if (p.state === 'paused') n.push(note('pause', 'El trabajo está en pausa; el tiempo restante no avanza mientras siga así.'));
    if (p.state === 'error') n.push(note('alert', 'La impresora reporta un error. Avisa al personal de Fabcore.'));
    if (p.preparing) n.push(note('flame', 'Preparando: la impresora está calentando o calibrando antes de empezar a imprimir.'));
    return n;
  }

  function progressBlock(p) {
    const rem = p.remaining;
    return h('div', { class: 'd-progress' },
      h('div', { class: 'd-progress-top' },
        h('span', { class: 'd-big', text: rem == null ? 'Sin estimación' : rem < 1 ? 'Por terminar' : `Faltan ${dur(rem)}` }),
        rem != null ? h('span', { class: 'd-eta', text: `lista ≈ ${clockAt(rem)}` }) : null),
      barEl(D.lastHourFill(rem, CONFIG.barWindowMin), 'bar-lg'),
      h('div', { class: 'd-progress-foot' },
        h('span', { text: 'Barra: última hora' }),
        h('span', { text: p.preparing ? 'Preparando' : p.progress != null ? `${p.progress} % del trabajo` : '' })));
  }

  function jobRows(p) {
    const fileVal = p.file || muted('Sin archivo');
    if (p.state === 'printing') {
      return [
        ['Archivo', fileVal],
        ['Progreso del trabajo', p.preparing ? 'Preparando (calentando o calibrando)' : p.progress != null ? `${p.progress} %` : muted('Sin datos')],
        ['Tiempo restante', p.remaining != null ? dur(p.remaining) : muted('Sin datos')],
        ['Fin estimado', p.remaining != null ? clockAt(p.remaining) : muted('Sin datos')],
        ['Duración total', p.totalEst != null ? [`≈ ${dur(p.totalEst)}`, muted('· estimada')] : muted('Sin datos')],
        ['Inicio', p.elapsedEst != null ? [`≈ ${D.formatClock(new Date(state.dataAt - p.elapsedEst * 60000))}`, muted('· estimado')] : muted('Sin datos')],
      ];
    }
    const rows = [[p.group === 'offline' ? 'Último archivo conocido' : p.group === 'free' ? 'Último trabajo' : 'Archivo', fileVal]];
    if (p.state === 'paused' || p.state === 'error') {
      if (p.progress != null) rows.push(['Progreso del trabajo', `${p.progress} %`]);
      if (p.remaining != null) rows.push(['Tiempo restante', dur(p.remaining)]);
    }
    return rows;
  }

  function deviceRows(p) {
    return [
      ['Modelo', p.model],
      ['Sede', p.location],
      ['Señal WiFi', wifiValue(p.wifiDbm)],
      ['Estado reportado', p.statusText ? h('code', { text: p.statusText }) : muted('Vacío')],
      ['Identificador', p.raw && p.raw.id != null ? h('code', { text: String(p.raw.id) }) : muted('Sin datos')],
    ];
  }

  function renderDialog() {
    const dlg = $('detail');
    const p = state.byId.get(state.openId);
    if (!p) {
      $('dBadge').replaceChildren();
      setText($('dTitle'), 'Impresora no disponible');
      setText($('dSub'), 'Ya no aparece en los datos de la API.');
      $('dBody').replaceChildren();
      return;
    }
    const scroll = dlg.scrollTop;
    setStateClass(dlg, p.state);
    setBadge($('dBadge'), p);
    setText($('dTitle'), state.nickShown && p.nickname ? p.nickname : p.name);
    setText($('dSub'), `${p.model} · ${p.location}`);
    $('dBody').replaceChildren(...[
      p.state === 'printing' ? progressBlock(p) : null,
      ...detailNotes(p),
      kvGroup(p.state === 'printing' ? 'Trabajo actual' : 'Trabajo', jobRows(p)),
      kvGroup('Temperaturas', [['Boquilla', tempValue(p.nozzle, p.trend && p.trend.nozzle)], ['Cama', tempValue(p.bed, p.trend && p.trend.bed)]]),
      kvGroup('Equipo y conexión', deviceRows(p)),
    ].filter(Boolean));
    dlg.scrollTop = scroll;
  }

  function openDetail(id) {
    if (!state.byId.has(id)) return;
    if (state.openId !== id) state.nickShown = false;
    state.openId = id;
    renderDialog();
    const dlg = $('detail');
    if (!dlg.open) {
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
    }
  }

  function initDialog() {
    const dlg = $('detail');
    $('dClose').append(icon('close'));
    $('dClose').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // clic en el fondo
    dlg.addEventListener('close', () => {
      state.openId = null;
      state.nickShown = false;
    });
    // Sin pistas visuales a propósito: un clic en el nombre muestra el apodo interno.
    $('dTitle').addEventListener('click', () => {
      const p = state.byId.get(state.openId);
      if (!p || !p.nickname) return;
      state.nickShown = !state.nickShown;
      setText($('dTitle'), state.nickShown ? p.nickname : p.name);
    });
  }

  // -------------------------------------------------------------------- init

  function initLinks() {
    const diff = $('diffLink');
    if (diff && CONFIG.repoUrl) diff.href = CONFIG.repoUrl.replace(/\/$/, '') + '/blob/main/DIFERENCIAS.md';
    const demo = $('demoLink');
    if (demo && DEMO) {
      demo.href = location.pathname;
      demo.textContent = 'Volver a los datos reales';
    }
    // Mantener ?demo al saltar entre páginas.
    if (DEMO) document.querySelectorAll('[data-keep-demo]').forEach((a) => { a.href += '?demo'; });
  }

  function onVisibility() {
    if (document.hidden) {
      clearTimeout(state.timer);
      state.nextAt = 0;
    } else if (!state.inFlight) {
      if (Date.now() - state.dataAt > CONFIG.pollMs) retryNow();
      else schedule();
    }
  }

  function init() {
    $('brand').replaceChildren(B.lockup('Impresoras 3D'));
    initTheme();
    initDialog();
    initLinks();
    if (PAGE === 'inspeccion') initInspection();
    loadCache();
    updateStatusUI();
    refresh();
    setInterval(updateStatusUI, 1000);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', () => { if (!state.inFlight) retryNow(); });
  }

  init();
})();
