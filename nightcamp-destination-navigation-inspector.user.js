// ==UserScript==
// @name         NightCamp Destination & Navigation Inspector
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  Read-only probe for destination, target, path, navigation and camera state after one real right-click.
// @match        https://play.nightcamp.app/*
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__NC_DEST_PROBE__?.installed) {
    console.warn('[NC Destination Probe] Already installed.');
    return;
  }

  const TAG = '[NC Destination Probe]';
  const KEY_RE = /(dest|target|goal|aim|path|route|waypoint|nav|move|mouse|pointer|click|world|camera|viewport|screen|coord|position|\bx\b|\by\b)/i;
  const MAX_DEPTH = 3;
  const MAX_KEYS = 100;
  const MAX_ARRAY = 12;
  const startedAt = () => new Date().toISOString();

  const getGame = () => window.__nc?.game || window.__nc || null;
  const safeGet = (obj, key) => {
    try {
      const d = Object.getOwnPropertyDescriptor(obj, key);
      if (!d || !('value' in d)) return '[accessor]';
      return d.value;
    } catch (_) { return '[unreadable]'; }
  };
  const isObj = v => v !== null && typeof v === 'object';
  const scalar = v => v === null || ['string','number','boolean'].includes(typeof v) ? v : undefined;

  function inspect(root, label) {
    const seen = new WeakSet();
    const hits = [];
    const structure = [];
    let visited = 0;

    function walk(obj, path, depth) {
      if (!isObj(obj) || seen.has(obj) || depth > MAX_DEPTH || visited >= 500) return;
      seen.add(obj);
      let keys;
      try { keys = Object.keys(obj).slice(0, MAX_KEYS); } catch (_) { return; }
      structure.push({ path, keys: keys.slice(0, 70) });
      visited++;

      for (const key of keys) {
        const value = safeGet(obj, key);
        const p = path + '.' + key;
        if (KEY_RE.test(key)) {
          const s = scalar(value);
          if (s !== undefined) hits.push({ path: p, value: s });
          else if (Array.isArray(value)) {
            hits.push({ path: p, type: 'array', length: value.length, sample: value.slice(0, MAX_ARRAY).map(x => scalar(x) ?? (isObj(x) ? '[object]' : String(x))) });
          } else if (isObj(value)) {
            let childKeys = [];
            try { childKeys = Object.keys(value).slice(0, 35); } catch (_) {}
            hits.push({ path: p, type: 'object', keys: childKeys });
          } else if (typeof value === 'function') hits.push({ path: p, type: 'function' });
        }
        if (isObj(value)) {
          if (Array.isArray(value)) {
            value.slice(0, MAX_ARRAY).forEach((item, i) => {
              if (isObj(item)) walk(item, p + '[' + i + ']', depth + 1);
            });
          } else {
            walk(value, p, depth + 1);
          }
        }
      }
    }

    walk(root, label, 0);
    return { hits: hits.slice(0, 500), structure: structure.slice(0, 100), visitedObjects: visited };
  }

  function snapshot(reason, deep = true) {
    const game = getGame();
    if (!game) return { at: startedAt(), reason, gameFound: false };
    const roots = {
      game,
      player: safeGet(game, 'player'),
      input: safeGet(game, 'input'),
      world: safeGet(game, 'world'),
      camera: safeGet(game, 'camera'),
      renderer: safeGet(game, 'renderer'),
      scene: safeGet(game, 'scene')
    };
    const summary = {};
    for (const [name, obj] of Object.entries(roots)) {
      if (!isObj(obj)) {
        summary[name] = scalar(obj) ?? (obj == null ? obj : typeof obj);
        continue;
      }
      const fields = {};
      for (const k of ['x','y','vx','vy','moving','mx','my','mapId','id','width','height','scale','zoom','offsetX','offsetY','cameraX','cameraY']) {
        const v = safeGet(obj, k);
        const s = scalar(v);
        if (s !== undefined) fields[k] = s;
      }
      summary[name] = fields;
    }
    return {
      at: startedAt(),
      reason,
      gameFound: true,
      mapId: safeGet(game, 'mapId') ?? safeGet(safeGet(game, 'world') || {}, 'mapId') ?? null,
      summary,
      inspection: deep ? inspect(game, 'game') : undefined
    };
  }

  const state = {
    installed: true,
    running: false,
    startedAt: null,
    stoppedAt: null,
    events: [],
    samples: [],
    beforeClick: null,
    afterClick: null,
    timer: null,
    panel: null
  };
  window.__NC_DEST_PROBE__ = state;

  function logEvent(e) {
    if (!state.running || state.events.length >= 80) return;
    if (e.type === 'pointerdown' || e.type === 'pointerup' || e.type === 'contextmenu') {
      state.events.push({
        type: e.type, at: startedAt(), trusted: e.isTrusted,
        button: e.button, buttons: e.buttons,
        clientX: e.clientX, clientY: e.clientY,
        pointerType: e.pointerType || null,
        target: e.target?.tagName || null, targetId: e.target?.id || null,
        state: snapshot('event:' + e.type)
      });
      if (e.type === 'pointerdown' && e.button === 2 && e.isTrusted) {
        state.afterClick = snapshot('right-click-down');
      }
      if (e.type === 'pointerup' && e.button === 2 && e.isTrusted) {
        state.afterClick = snapshot('right-click-up');
      }
    }
  }
  ['pointerdown','pointerup','contextmenu'].forEach(type =>
    window.addEventListener(type, logEvent, true)
  );

  function downloadCopy() {
    const payload = {
      tool: 'NightCamp Destination & Navigation Inspector',
      version: '0.1.0',
      page: location.href,
      startedAt: state.startedAt,
      stoppedAt: state.stoppedAt,
      beforeClick: state.beforeClick,
      afterClick: state.afterClick,
      events: state.events,
      samples: state.samples
    };
    const json = JSON.stringify(payload, null, 2);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).then(
        () => setStatus('หยุดแล้ว • คัดลอก JSON แล้ว'),
        () => fallbackCopy(json)
      );
    } else fallbackCopy(json);
    console.log(TAG, payload);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); setStatus('หยุดแล้ว • คัดลอก JSON แล้ว'); }
    catch (_) { setStatus('หยุดแล้ว • คัดลอกไม่สำเร็จ กด Copy JSON'); }
    ta.remove();
  }
  function setStatus(s) {
    const el = state.panel?.querySelector('#nc-dp-status');
    if (el) el.textContent = s;
  }
  function start() {
    if (state.running) return;
    state.running = true;
    state.startedAt = startedAt();
    state.stoppedAt = null;
    state.events = [];
    state.samples = [];
    state.afterClick = null;
    state.beforeClick = snapshot('before-click');
    setStatus('กำลังเก็บข้อมูล 10 วินาที • คลิกขวาพื้นที่พื้น 1 ครั้ง แล้วปล่อยเมาส์');
    const start = performance.now();
    state.timer = setInterval(() => {
      if (!state.running) return;
      state.samples.push({ elapsedMs: Math.round(performance.now() - start), ...snapshot('sample', false) });
      if (performance.now() - start >= 10000) stop();
    }, 100);
  }
  function stop() {
    if (!state.running) return;
    state.running = false;
    clearInterval(state.timer);
    state.timer = null;
    state.stoppedAt = startedAt();
    setStatus('กำลังคัดลอกผล…');
    downloadCopy();
  }

  const panel = document.createElement('div');
  panel.id = 'nc-destination-probe';
  panel.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:310px;background:#101820;color:#fff;border:1px solid #5b7185;border-radius:10px;padding:12px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 4px 22px #0008';
  panel.innerHTML = '<div style="font-weight:700;margin-bottom:8px">NC Destination Probe 0.1.0</div><div id="nc-dp-status" style="margin-bottom:10px;color:#cbd5e1">พร้อมตรวจสอบ • ไม่แก้ไขสถานะเกม</div><div style="display:flex;gap:6px"><button id="nc-dp-start" style="flex:1;padding:8px;border:0;border-radius:6px;background:#16834a;color:white">Start 10s</button><button id="nc-dp-stop" style="padding:8px;border:0;border-radius:6px;background:#a33;color:white">Stop</button><button id="nc-dp-copy" style="padding:8px;border:0;border-radius:6px;background:#345;color:white">Copy JSON</button></div><div style="margin-top:8px;color:#94a3b8;font-size:11px">Start → คลิกขวาพื้น 1 ครั้ง → ไม่แตะเมาส์ 10 วินาที</div>';
  document.body.appendChild(panel);
  state.panel = panel;
  panel.querySelector('#nc-dp-start').addEventListener('click', start);
  panel.querySelector('#nc-dp-stop').addEventListener('click', stop);
  panel.querySelector('#nc-dp-copy').addEventListener('click', () => {
    if (!state.stoppedAt) { setStatus('ยังไม่มีผล • กด Start ก่อน'); return; }
    downloadCopy();
  });

  console.info(TAG, 'Installed. Read-only; press Start 10s, right-click ground once, then leave mouse untouched.');
})();