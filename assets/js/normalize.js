/*
 * Fabcore · normalización de datos de /api/printers
 *
 * La API no tiene documentación oficial. Todo lo que este archivo asume se
 * dedujo observando respuestas reales (ver DIFERENCIAS.md). La regla es:
 * nunca romperse. Cada registro se convierte en un objeto predecible y lo que
 * no se reconoce se anota como aviso en lugar de descartarse en silencio.
 *
 * Sin dependencias. Expone window.FabcoreData.
 */
(function (global) {
  'use strict';

  // Campos que la API envía hoy. Cualquier otro se reporta como "campo nuevo".
  const KNOWN_FIELDS = new Set([
    'id', 'name', 'public_name', 'type', 'location', 'status',
    'progress', 'remaining', 'file', 'nozzle_temp', 'bed_temp', 'wifi',
  ]);

  // Estados internos de la página. `group` decide en qué sección aparece.
  const STATES = {
    free:        { group: 'free',     label: 'Libre',            icon: 'check' },
    internal:    { group: 'free',     label: 'Uso restringido',  icon: 'lock' },
    printing:    { group: 'printing', label: 'Imprimiendo',      icon: 'layers' },
    paused:      { group: 'other',    label: 'Pausada',          icon: 'pause' },
    error:       { group: 'other',    label: 'Error',            icon: 'alert' },
    unknown:     { group: 'other',    label: 'Sin estado claro', icon: 'question' },
    other:       { group: 'other',    label: 'Otro estado',      icon: 'question' },
    offline:     { group: 'offline',  label: 'Desconectada',     icon: 'offline' },
    maintenance: { group: 'offline',  label: 'Mantenimiento',    icon: 'wrench' },
  };

  // Palabras que puede traer `status` → estado interno.
  // Incluye los valores vistos en la API (en español) y, por si el backend
  // empieza a reenviar los estados crudos de Bambu Lab/Prusa, sus equivalentes.
  const ALIASES = {
    LIBRE: 'free', DISPONIBLE: 'free', IDLE: 'free', READY: 'free',
    FINISH: 'free', FINISHED: 'free', FINALIZADA: 'free', FINALIZADO: 'free',
    TERMINADA: 'free', TERMINADO: 'free', COMPLETADA: 'free', COMPLETADO: 'free',

    USO_INTERNO: 'internal', USO_RESTRINGIDO: 'internal', RESERVADA: 'internal',
    RESERVADO: 'internal', RESTRINGIDA: 'internal', RESTRINGIDO: 'internal',

    IMPRIMIENDO: 'printing', PRINTING: 'printing', RUNNING: 'printing', BUSY: 'printing',
    PREPARE: 'printing', PREPARANDO: 'printing', CALENTANDO: 'printing', SLICING: 'printing',

    PAUSADA: 'paused', PAUSADO: 'paused', EN_PAUSA: 'paused', PAUSE: 'paused', PAUSED: 'paused',

    ERROR: 'error', FAILED: 'error', FALLO: 'error', FALLIDA: 'error', FALLIDO: 'error',

    DESCONECTADA: 'offline', DESCONECTADO: 'offline', OFFLINE: 'offline', SIN_CONEXION: 'offline',

    MANTENIMIENTO: 'maintenance', EN_MANTENIMIENTO: 'maintenance', MAINTENANCE: 'maintenance',
    FUERA_DE_SERVICIO: 'maintenance',

    // Visto en la API: aparece unos segundos al iniciar un trabajo nuevo.
    DESCONOCIDO: 'unknown', UNKNOWN: 'unknown',
  };
  const ALIAS_KEYS = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  const PREPARING_TOKENS = new Set(['PREPARE', 'PREPARANDO', 'CALENTANDO', 'SLICING']);
  const FINISHED_TOKENS = new Set([
    'FINISH', 'FINISHED', 'FINALIZADA', 'FINALIZADO', 'TERMINADA', 'TERMINADO', 'COMPLETADA', 'COMPLETADO',
  ]);

  // Orden preferido. Lo que no esté aquí no se pierde: va al final, alfabético.
  const LOCATION_ORDER = ['Fabcore 3', 'Fabcore 1', 'Ingeniería'];
  const MODEL_ORDER = ['A1', 'A1 MINI', 'H2D', 'H2S', 'P1S', 'P1P', 'X1C', 'X1E', 'MK4', 'MK3'];

  // ---------------------------------------------------------------- utilidades

  function stripAccents(s) {
    return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function cleanStr(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return '';
  }

  function toNum(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string') {
      const m = v.trim().replace(',', '.').match(/^-?\d+(\.\d+)?/);
      return m ? Number(m[0]) : null;
    }
    return null;
  }

  function clamp(n, lo, hi) {
    return n == null ? null : Math.min(hi, Math.max(lo, n));
  }

  function temperature(v) {
    const n = toNum(v);
    return n == null || n < -40 || n > 600 ? null : n;
  }

  // "-60dBm" → -60. "0", 0, valores positivos o texto raro → null (sin dato).
  function parseWifi(v) {
    const n = toNum(v);
    return n == null || n >= 0 || n < -120 ? null : n;
  }

  function inferModel(publicName) {
    const m = String(publicName || '').match(/^(.+?)\s*-\s*\d+\s*$/);
    return m ? m[1].trim() : '';
  }

  function prettyLabel(text) {
    const t = String(text || '').replace(/[_]+/g, ' ').replace(/\s*\d+([.,]\d+)?\s*%/, '').trim().toLowerCase();
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Sin estado';
  }

  const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  const natural = (a, b) => collator.compare(String(a), String(b));
  const sameText = (a, b) => collator.compare(String(a), String(b)) === 0;

  // ------------------------------------------------------------------ estado

  /**
   * Interpreta el texto de `status`. Hoy llega como "IMPRIMIENDO 54%",
   * "LIBRE", "DESCONECTADA", "DESCONOCIDO"... pero se aceptan variantes con
   * espacios, guiones, tildes, minúsculas o palabras extra.
   */
  function parseStatus(value) {
    const text = cleanStr(value);
    const pct = text.match(/(-?\d+(?:[.,]\d+)?)\s*%/);
    const percent = pct ? Number(pct[1].replace(',', '.')) : null;
    const token = stripAccents(text).toUpperCase()
      .replace(/-?\d+(?:[.,]\d+)?\s*%/g, ' ')
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    let key = ALIASES[token] || null;
    let matched = key ? token : '';
    if (!key && token) {
      // "USO_INTERNO_DOCENTES" → USO_INTERNO, "IMPRIMIENDO_CAPA_3" → IMPRIMIENDO
      const hit = ALIAS_KEYS.find((a) => token.startsWith(a + '_'));
      if (hit) { key = ALIASES[hit]; matched = hit; }
    }
    return {
      text,
      token,
      matched,
      percent: Number.isFinite(percent) ? percent : null,
      key: key || (text ? 'other' : 'unknown'),
      recognized: Boolean(key),
    };
  }

  // ------------------------------------------------------------- impresoras

  function normalizePrinter(input, index) {
    const r = input && typeof input === 'object' ? input : {};
    const st = parseStatus(r.status);
    const def = STATES[st.key];

    const publicName = cleanStr(r.public_name);
    const nickname = cleanStr(r.name);
    const id = cleanStr(r.id) || publicName || nickname || `sin-id-${index + 1}`;
    const model = cleanStr(r.type) || inferModel(publicName);

    let progress = clamp(toNum(r.progress), 0, 100);
    if (progress == null && st.percent != null) progress = clamp(st.percent, 0, 100);
    if (progress != null) progress = Math.round(progress);

    let remaining = toNum(r.remaining);
    remaining = remaining == null || remaining < 0 ? null : Math.round(remaining);

    const p = {
      id,
      name: publicName || nickname || id,
      nickname: nickname && nickname !== publicName ? nickname : '',
      model: model || 'Modelo sin datos',
      modelKey: (model || '?').toUpperCase(),
      location: cleanStr(r.location) || 'Sin sede',
      state: st.key,
      group: def.group,
      label: st.key === 'other' ? prettyLabel(st.text) : def.label,
      icon: def.icon,
      statusText: st.text,
      recognized: st.recognized,
      progress,
      remaining,
      file: cleanStr(r.file),
      nozzle: temperature(r.nozzle_temp),
      bed: temperature(r.bed_temp),
      wifiDbm: parseWifi(r.wifi),
      raw: r,
      // derivados (se completan abajo)
      preparing: false,
      finished: false,
      cooling: false,
      staleTelemetry: false,
      totalEst: null,
      elapsedEst: null,
    };

    if (p.state === 'printing') {
      // Con 0 % la impresora todavía calienta o calibra (observado en la API).
      p.preparing = PREPARING_TOKENS.has(st.matched) || p.progress === 0;
      if (p.remaining != null && p.progress != null && p.progress < 100) {
        // Estimación: si va en p % y faltan r min, el total ≈ r / (1 − p/100).
        p.totalEst = p.progress > 0 ? Math.round(p.remaining / (1 - p.progress / 100)) : p.remaining;
        p.elapsedEst = Math.max(0, p.totalEst - p.remaining);
      }
    }
    if (p.group === 'free') {
      // Incluye USO_INTERNO: observado en la H2D justo al terminar (100 %, boquilla enfriándose).
      p.finished = FINISHED_TOKENS.has(st.matched) || p.progress === 100;
      p.cooling = p.nozzle != null && p.nozzle >= 45;
    }
    if (p.group === 'offline') {
      // Observado: impresoras "DESCONECTADA" que siguen trayendo temperaturas,
      // señal y archivo. Probablemente son los datos de su última conexión.
      p.staleTelemetry = p.nozzle != null || p.bed != null || p.wifiDbm != null || Boolean(p.file);
    }
    return p;
  }

  /** Acepta un arreglo (formato actual) o formatos razonables alternativos. */
  function extractList(payload) {
    if (Array.isArray(payload)) return payload;
    if (payload && typeof payload === 'object') {
      for (const k of ['printers', 'impresoras', 'data', 'items', 'results']) {
        if (Array.isArray(payload[k])) return payload[k];
      }
      const values = Object.values(payload);
      if (values.length && values.every((v) => v && typeof v === 'object' && !Array.isArray(v))) {
        return Object.entries(payload).map(([id, v]) => Object.assign({ id }, v));
      }
    }
    const err = new Error('La API devolvió un formato inesperado');
    err.kind = 'format';
    throw err;
  }

  function normalizeList(payload) {
    const list = extractList(payload);
    const warnings = [];
    const printers = [];
    const ids = new Map();
    const newFields = new Set();

    list.forEach((item, i) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        warnings.push(`Se ignoró el elemento ${i + 1}: no es un objeto`);
        return;
      }
      Object.keys(item).forEach((k) => { if (!KNOWN_FIELDS.has(k)) newFields.add(k); });

      const p = normalizePrinter(item, i);
      if (!p.recognized && p.statusText) warnings.push(`Estado no reconocido «${p.statusText}» en ${p.name}`);
      if (!p.statusText) warnings.push(`${p.name} llegó sin estado`);
      if (!cleanStr(item.public_name)) warnings.push(`${p.name} llegó sin nombre público`);
      if (!cleanStr(item.location)) warnings.push(`${p.name} llegó sin sede`);

      const seen = ids.get(p.id) || 0;
      ids.set(p.id, seen + 1);
      if (seen) {
        warnings.push(`ID repetido «${p.id}»`);
        p.id = `${p.id}~${seen + 1}`;
      }
      printers.push(p);
    });
    if (newFields.size) warnings.push(`Campos nuevos en la API: ${[...newFields].join(', ')}`);
    return { printers, warnings };
  }

  // ----------------------------------------------------------------- orden

  function locationRank(loc) {
    const i = LOCATION_ORDER.findIndex((l) => sameText(l, loc));
    return i < 0 ? LOCATION_ORDER.length : i;
  }
  function compareLocations(a, b) {
    return locationRank(a) - locationRank(b) || natural(a, b);
  }
  function modelRank(model) {
    const i = MODEL_ORDER.indexOf(String(model || '').toUpperCase());
    return i < 0 ? MODEL_ORDER.length : i;
  }
  function compareModels(a, b) {
    return modelRank(a) - modelRank(b) || natural(a, b);
  }
  /** Sede → modelo → nombre (como la página original). */
  function compareByPlace(a, b) {
    return compareLocations(a.location, b.location) || compareModels(a.model, b.model) || natural(a.name, b.name);
  }
  /** Ranking absoluto: la que termina antes va primero; sin estimación, al final. */
  function compareRanking(a, b) {
    const ra = a.remaining == null ? Infinity : a.remaining;
    const rb = b.remaining == null ? Infinity : b.remaining;
    if (ra !== rb) return ra - rb;
    const pa = a.progress == null ? -1 : a.progress;
    const pb = b.progress == null ? -1 : b.progress;
    return pb - pa || compareByPlace(a, b);
  }

  // ------------------------------------------------------- barra y formatos

  /**
   * Barra de "última hora": vacía si faltan 60 min o más; se llena a medida
   * que se acerca el final. Así todas las barras comparten la misma escala.
   */
  function lastHourFill(remaining, windowMin) {
    if (remaining == null) return null;
    const w = windowMin || 60;
    return Math.max(0, Math.min(1, 1 - remaining / w));
  }

  function formatDuration(min) {
    if (min == null || !Number.isFinite(min)) return '—';
    const m = Math.max(0, Math.round(min));
    if (m < 1) return 'menos de 1 min';
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${r} min` : `${h} h`;
  }

  const clockFmt = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit' });
  const dayFmt = new Intl.DateTimeFormat('es-PE', { weekday: 'long' });
  function formatClock(date, now) {
    const ref = now || new Date();
    const time = clockFmt.format(date);
    const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOf(date) - startOf(ref)) / 86400000);
    if (days === 0) return time;
    if (days === 1) return `mañana ${time}`;
    if (days > 1 && days < 7) return `${dayFmt.format(date)} ${time}`;
    return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
  }

  function formatAgo(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 5) return 'ahora';
    if (s < 60) return `hace ${s} s`;
    const m = Math.round(s / 60);
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 48) return `hace ${h} h`;
    return `hace ${Math.round(h / 24)} días`;
  }

  function wifiQuality(dbm) {
    if (dbm == null) return null;
    if (dbm >= -55) return { level: 4, label: 'Excelente' };
    if (dbm >= -65) return { level: 3, label: 'Buena' };
    if (dbm >= -72) return { level: 2, label: 'Regular' };
    return { level: 1, label: 'Débil' };
  }

  function trend(prev, curr) {
    if (prev == null || curr == null) return null;
    const d = curr - prev;
    if (d > 1.5) return 'up';
    if (d < -1.5) return 'down';
    return 'flat';
  }

  global.FabcoreData = {
    STATES,
    LOCATION_ORDER,
    natural,
    parseStatus,
    normalizePrinter,
    normalizeList,
    compareLocations,
    compareModels,
    compareByPlace,
    compareRanking,
    lastHourFill,
    formatDuration,
    formatClock,
    formatAgo,
    wifiQuality,
    trend,
    _internals: { toNum, parseWifi, inferModel, prettyLabel, extractList },
  };
})(typeof window !== 'undefined' ? window : globalThis);
