/*
 * Fabcore · datos de demostración (?demo)
 *
 * Datos FICTICIOS con la misma forma que /api/printers. Cubren todos los
 * estados conocidos y varios casos límite para ver cómo responde la página:
 * estado no reconocido, sede nueva, campos nulos o faltantes, un nombre de
 * archivo con HTML (intento de XSS) y un elemento que no es un objeto.
 * El tiempo restante avanza 1 min cada 10 s para simular el ranking en vivo.
 */
(function (global) {
  'use strict';
  const start = Date.now();

  function printing(base, rem0, total, tick, now) {
    const remaining = Math.max(0, rem0 - tick);
    const progress = Math.max(1, Math.min(99, Math.round(100 * (1 - remaining / total))));
    return Object.assign({
      status: `IMPRIMIENDO ${progress}%`,
      progress,
      remaining,
      nozzle_temp: 219.5 + Math.sin(now / 7000),
      bed_temp: 65 + 0.3 * Math.cos(now / 9000),
      wifi: '-58dBm',
    }, base);
  }

  global.FABCORE_DEMO = function (now) {
    const tick = Math.floor((now - start) / 10000);
    return [
      // ---- Fabcore 3
      printing({ id: 'DEMO-A1-08', name: 'Vicuña', public_name: 'A1 - 08', type: 'A1', location: 'Fabcore 3', file: 'soporte_motor_v3' }, 600, 640, tick, now),
      printing({ id: 'DEMO-A1M-05', name: 'Colibrí', public_name: 'A1 MINI - 05', type: 'A1 mini', location: 'Fabcore 3', file: 'engranaje_helicoidal' }, 9, 180, tick, now),
      { id: 'DEMO-A1M-06', name: 'Picaflor', public_name: 'A1 MINI - 06', type: 'A1 mini', location: 'Fabcore 3', status: 'IMPRIMIENDO 0%', progress: 0, remaining: 126, file: 'carcasa_sensor', nozzle_temp: 152.4, bed_temp: 52.1, wifi: '-61dBm' },
      { id: 'DEMO-MK3-01', name: 'Cóndor', public_name: 'MK3 - 01', type: 'MK3', location: 'Fabcore 3', status: 'DESCONECTADA', progress: null, remaining: null, file: '', nozzle_temp: null, bed_temp: null, wifi: '0' },
      { id: 'DEMO-MK3-02', name: 'Puma', public_name: 'MK3 - 02', type: 'MK3', location: 'Fabcore 3', status: 'MANTENIMIENTO', progress: null, remaining: null, file: '', nozzle_temp: null, bed_temp: null, wifi: '0' },
      { id: 'DEMO-A1-07', name: 'Zorro andino', public_name: 'A1 - 07', type: 'A1', location: 'Fabcore 3', status: 'DESCONECTADA', progress: 0, remaining: 546, file: 'pieza_prueba.3mf', nozzle_temp: 31.8, bed_temp: 30.1, wifi: '-67dBm' },

      // ---- Fabcore 1
      printing({ id: 'DEMO-A1-05', name: 'Alpaca', public_name: 'A1 - 05', type: 'A1', location: 'Fabcore 1', file: 'tapa_deslizante' }, 3, 240, tick, now),
      { id: 'DEMO-A1M-02', name: 'Llama', public_name: 'A1 MINI - 02', type: 'A1 mini', location: 'Fabcore 1', status: 'LIBRE', progress: 100, remaining: 0, file: 'tapa_superior', nozzle_temp: 96.3, bed_temp: 50.2, wifi: '-53dBm' },
      { id: 'DEMO-A1-03', name: 'Oso de anteojos', public_name: 'A1 - 03', type: 'A1', location: 'Fabcore 1', status: 'PAUSADA', progress: 40, remaining: 95, file: 'brazo_robotico', nozzle_temp: 180.2, bed_temp: 64.8, wifi: '-55dBm' },
      { id: 'DEMO-A1-04', name: 'Gallito de las rocas', public_name: 'A1 - 04', type: 'A1', location: 'Fabcore 1', status: 'ERROR', progress: 12, remaining: 200, file: 'base_lampara', nozzle_temp: 35.0, bed_temp: 40.5, wifi: '-55dBm' },
      { id: 'DEMO-A1M-04', name: 'Pingüino', public_name: 'A1 MINI - 04', type: 'A1 mini', location: 'Fabcore 1', status: 'LIBRE', progress: 100, remaining: 0, file: '', nozzle_temp: 26.4, bed_temp: 24.9, wifi: '-52dBm' },
      { id: 'DEMO-A1M-03', name: 'Tortuga', public_name: 'A1 MINI - 03', type: 'A1 mini', location: 'Fabcore 1', status: 'DESCONOCIDO', progress: 100, remaining: 0, file: 'llavero_logo', nozzle_temp: 53.4, bed_temp: 46.1, wifi: '-53dBm' },
      printing({ id: 'DEMO-H2D', name: 'Delfín rosado', public_name: 'H2D', type: 'H2D', location: 'Fabcore 1', file: 'maqueta_terreno.stl' }, 32, 230, tick, now),
      { id: 'DEMO-H2S', name: 'Jaguar', public_name: 'H2S', type: 'H2S', location: 'Fabcore 1', status: 'USO_INTERNO', progress: 100, remaining: 0, file: 'prototipo_carcasa', nozzle_temp: 62.0, bed_temp: 50.0, wifi: '-75dBm' },
      printing({ id: 'DEMO-A1-01', name: 'Mono choro', public_name: 'A1 - 01', type: 'A1', location: 'Fabcore 1', file: '<img src=x onerror="alert(\'XSS\')"> prueba_seguridad.3mf' }, 282, 370, tick, now),
      printing({ id: 'DEMO-A1-02', name: 'Taruca', public_name: 'A1 - 02', type: 'A1', location: 'Fabcore 1', file: 'piedras_jardin' }, 55, 200, tick, now),

      // ---- Casos que la API real todavía no envía
      { id: 'DEMO-A1-09', name: 'Suri', public_name: 'A1 - 09', type: 'A1', location: 'Ingeniería', status: 'EN COLA', progress: null, remaining: null, file: 'turno_siguiente', nozzle_temp: 25, bed_temp: 25, wifi: '-60dBm', queue_position: 2 },
      { id: 'DEMO-P1S-01', name: 'Flamenco', public_name: 'P1S - 01', type: 'P1S', location: 'Fabcore 2', status: 'IMPRIMIENDO', progress: null, remaining: null, file: 'pieza_sin_estimacion', nozzle_temp: '220.1', bed_temp: '60', wifi: -64 },
      { id: 'DEMO-X1C-01', name: 'Perezoso', type: 'X1C', location: 'Fabcore 2', status: null },
      null,
    ];
  };
})(window);
