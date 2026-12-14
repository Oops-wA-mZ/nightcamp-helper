// ==UserScript==
// @name         NightCamp Helper - Phase 3 Navigation Probe (Read Only)
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  สำรวจโครงสร้าง map/world/input/collision เพื่อเตรียมระบบ A* โดยไม่ควบคุมเกม
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  // Run manually in DevTools Console. This probe does not click, move, send keys,
  // call game methods, invoke getters, or modify game state.
  const MAX_DEPTH = 3;
  const MAX_KEYS = 100;
  const MAX_ARRAY_ITEMS = 12;
  const MAX_STRING = 180;
  const SECRET = /(token|password|passwd|cookie|authorization|secret|credential|session.?id)/i;
  const seen = new WeakSet();

  function own(obj, key) {
    if ((typeof obj !== 'object' && typeof obj !== 'function') || obj === null) return null;
    try {
      const d = Object.getOwnPropertyDescriptor(obj, key);
      if (!d) return null;
      return Object.prototype.hasOwnProperty.call(d, 'value')
        ? { value: d.value }
        : { accessor: true };
    } catch (e) { return { error: String(e) }; }
  }

  function safe(value, depth, keyName) {
    if (SECRET.test(String(keyName || ''))) return '[REDACTED]';
    if (value === null || value === undefined) return value;
    const type = typeof value;
    if (type === 'string') return value.length > MAX_STRING ? value.slice(0, MAX_STRING) + '…' : value;
    if (type === 'number' || type === 'boolean') return value;
    if (type === 'bigint' || type === 'symbol') return String(value);
    if (type === 'function') return '[Function ' + (value.name || 'anonymous') + ']';
    if (type !== 'object') return String(value);
    try {
      if (typeof Node !== 'undefined' && value instanceof Node) {
        return '[DOM ' + value.nodeName + (value.id ? '#' + value.id : '') + ']';
      }
    } catch (_) {}
    if (seen.has(value)) return '[Circular]';
    if (depth >= MAX_DEPTH) {
      let tag = 'Object';
      try { tag = Object.prototype.toString.call(value); } catch (_) {}
      return '[DepthLimit ' + tag + ']';
    }
    seen.add(value);
    if (Array.isArray(value)) {
      const out = [];
      const n = Math.min(value.length, MAX_ARRAY_ITEMS);
      for (let i = 0; i < n; i++) {
        const d = own(value, String(i));
        out.push(!d ? '[Empty]' : d.accessor ? '[Accessor]' :
          Object.prototype.hasOwnProperty.call(d, 'error') ? d.error : safe(d.value, depth + 1, String(i)));
      }
      if (value.length > n) out.push('… ' + (value.length - n) + ' more; length=' + value.length);
      return out;
    }
    const out = {};
    let keys = [];
    try { keys = Reflect.ownKeys(value); } catch (e) { return '[Uninspectable ' + String(e) + ']'; }
    for (const key of keys.slice(0, MAX_KEYS)) {
      const name = typeof key === 'symbol' ? key.toString() : String(key);
      if (SECRET.test(name)) { out[name] = '[REDACTED]'; continue; }
      const d = own(value, key);
      if (!d) continue;
      out[name] = d.accessor ? '[Getter/Setter not executed]' :
        Object.prototype.hasOwnProperty.call(d, 'error') ? d.error : safe(d.value, depth + 1, name);
    }
    if (keys.length > MAX_KEYS) out['…keys'] = keys.length - MAX_KEYS;
    return out;
  }

  function globalValue(name) {
    const d = own(window, name);
    return !d ? { present: false } : d.accessor
      ? { present: true, value: '[Global accessor not executed]' }
      : { present: true, value: d.value };
  }

  const ncEntry = globalValue('__nc');
  const nc = ncEntry.present && ncEntry.value && typeof ncEntry.value === 'object' ? ncEntry.value : null;
  const gameEntry = nc ? own(nc, 'game') : null;
  const game = gameEntry && !gameEntry.accessor ? gameEntry.value : null;

  const candidateNames = [
    'mapId','map','world','input','player','entities','entityMap','objects',
    'tiles','tilemap','grid','collision','collisions','obstacles','blocked',
    'path','navigation','nav','camera','viewport','renderer','scene','physics',
    'bounds','width','height','tileSize','cellSize','scale','offset','origin'
  ];
  const selected = {};
  for (const name of candidateNames) {
    const d = game ? own(game, name) : null;
    if (d) selected[name] = d.accessor ? '[Getter/Setter not executed]' :
      Object.prototype.hasOwnProperty.call(d, 'error') ? d.error : safe(d.value, 0, name);
  }

  let canvas = null;
  try {
    const c = document.querySelector('canvas#view');
    if (c) {
      const r = c.getBoundingClientRect();
      canvas = {
        connected: c.isConnected, pixelWidth: c.width, pixelHeight: c.height,
        cssLeft: Math.round(r.left), cssTop: Math.round(r.top),
        cssWidth: Math.round(r.width), cssHeight: Math.round(r.height)
      };
    } else canvas = { found: false };
  } catch (e) { canvas = { error: String(e) }; }

  const onlineEntry = globalValue('__ncOnline');
  const online = onlineEntry.present && onlineEntry.value && typeof onlineEntry.value === 'object'
    ? onlineEntry.value : null;
  const onlineO = online ? own(online, 'O') : null;
  const socket = onlineO && !onlineO.accessor ? own(onlineO.value, 'socket') : null;

  const report = {
    probe: 'NightCamp Phase 3 Navigation Probe 0.1.0',
    capturedAt: new Date().toISOString(),
    page: { origin: location.origin, pathname: location.pathname, visibility: document.visibilityState },
    canvas,
    globals: {
      __ncPresent: ncEntry.present,
      __ncKeys: nc ? safe(nc, 0, '__nc') : '[unavailable]',
      __ncOnlinePresent: onlineEntry.present,
      online: online ? {
        ready: safe((own(online, 'ready') || {}).value, 0, 'ready'),
        status: onlineO && !onlineO.accessor ? safe((own(onlineO.value, 'status') || {}).value, 0, 'status') : '[unavailable]',
        socketOpen: socket && !socket.accessor ? safe((own(socket.value, 'open') || {}).value, 0, 'open') : '[unavailable]'
      } : '[unavailable]'
    },
    game: game ? {
      keys: safe(game, 0, 'game'),
      selected: selected,
      player: (() => { const d = own(game, 'player'); return !d ? '[missing]' : d.accessor ? '[accessor]' : safe(d.value, 0, 'player'); })(),
      input: (() => { const d = own(game, 'input'); return !d ? '[missing]' : d.accessor ? '[accessor]' : safe(d.value, 0, 'input'); })(),
      world: (() => { const d = own(game, 'world'); return !d ? '[missing]' : d.accessor ? '[accessor]' : safe(d.value, 0, 'world'); })(),
      map: (() => { const d = own(game, 'map'); return !d ? '[missing]' : d.accessor ? '[accessor]' : safe(d.value, 0, 'map'); })()
    } : '[window.__nc.game unavailable]',
    controls: {
      autoButtonFound: !!document.querySelector('button[data-a="autoT"]'),
      canvasPointerEvents: 'Not inspected; no listeners or input actions are invoked.'
    }
  };

  const json = JSON.stringify(report, null, 2);
  console.log('NightCamp Phase 3 Navigation Probe report:', report);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(
        () => console.info('Probe JSON copied to clipboard. Paste it into tools/phase3-navigation-result.json on GitHub.'),
        () => console.info('Clipboard blocked; copy the report object from Console.')
      );
    } else {
      console.info('Clipboard API unavailable; copy the report object from Console.');
    }
  } catch (e) {
    console.info('Clipboard unavailable; copy the report object from Console.', String(e));
  }
  return report;
})();
