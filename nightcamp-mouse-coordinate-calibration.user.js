// ==UserScript==
// @name         NightCamp - Mouse Coordinate Calibration
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  Read-only calibration of trusted right-click screen/world coordinates and player response
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;
  if (window.__ncMouseCalibration?.installed) return;

  const DURATION_MS = 12000;
  const SAMPLE_MS = 100;
  const samples = [];
  const events = [];
  let timer = null;
  let timeout = null;
  let startedAt = null;
  let stoppedAt = null;
  let startPlayer = null;

  const finite = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
  const safe = (fn) => { try { return fn(); } catch (_) { return null; } };
  const scalarObject = (obj, keys) => {
    if (!obj) return null;
    const out = {};
    for (const key of keys) {
      const value = safe(() => obj[key]);
      if (value === null || ['number','boolean','string'].includes(typeof value)) out[key] = typeof value === 'number' ? finite(value) : value;
      else out[key] = '[non-scalar]';
    }
    return out;
  };
  const findCanvas = () => document.querySelector('canvas#view') || document.querySelector('canvas');
  const getGame = () => window.__nc?.game ?? null;

  function snapshot(reason) {
    const game = getGame();
    const player = game?.player ?? null;
    const mouse = game?.mouse ?? null;
    const cam = game?.cam ?? null;
    const canvas = findCanvas();
    const rect = canvas ? safe(() => canvas.getBoundingClientRect()) : null;
    return {
      at: new Date().toISOString(),
      elapsedMs: startedAt ? Math.round(performance.now() - startedPerf) : null,
      reason,
      gameFound: !!game,
      mapId: game?.mapId ?? null,
      player: scalarObject(player, ['x','y','vx','vy','moving','aim']),
      input: scalarObject(game?.input, ['mx','my']),
      target: scalarObject(game, ['target','targetT']),
      mouse: scalarObject(mouse, ['sx','sy','cssX','cssY','wx','wy','down','active']),
      camera: scalarObject(cam, ['x','y']),
      scale: finite(game?.scale),
      viewport: { vw: finite(game?.vw), vh: finite(game?.vh), dpr: finite(game?.dpr) },
      canvas: canvas && rect ? {
        id: canvas.id || null,
        clientWidth: finite(canvas.clientWidth),
        clientHeight: finite(canvas.clientHeight),
        width: finite(canvas.width),
        height: finite(canvas.height),
        rect: { left: finite(rect.left), top: finite(rect.top), width: finite(rect.width), height: finite(rect.height) }
      } : null
    };
  }

  let startedPerf = 0;
  function recordSample() {
    if (samples.length >= 140) return stop('sample limit');
    samples.push(snapshot('sample'));
  }
  function onPointer(e) {
    if (!startedAt || !timer || e.type !== 'pointerup' || e.button !== 2) return;
    const before = snapshot('trusted-right-pointerup');
    const canvas = findCanvas();
    const rect = canvas ? safe(() => canvas.getBoundingClientRect()) : null;
    const scale = finite(getGame()?.scale);
    const cam = getGame()?.cam;
    const cssX = rect ? e.clientX - rect.left : null;
    const cssY = rect ? e.clientY - rect.top : null;
    const predictedWorld = scale && cam && cssX !== null && cssY !== null ? {
      x: finite(cam.x + cssX / scale),
      y: finite(cam.y + cssY / scale)
    } : null;
    events.push({
      type: e.type,
      at: new Date().toISOString(),
      trusted: e.isTrusted,
      button: e.button,
      buttons: e.buttons,
      clientX: finite(e.clientX),
      clientY: finite(e.clientY),
      targetTag: e.target?.tagName ?? null,
      targetId: e.target?.id ?? null,
      canvasCss: rect ? { x: finite(cssX), y: finite(cssY) } : null,
      projectedWorldFromCamAndScale: predictedWorld,
      state: before
    });
  }

  const panel = document.createElement('div');
  panel.id = 'nc-mouse-calibration-panel';
  panel.style.cssText = 'position:fixed;z-index:2147483647;right:14px;bottom:14px;width:292px;padding:11px;background:#17202b;color:#edf4ff;border:1px solid #62738a;border-radius:10px;font:12px/1.5 system-ui;box-shadow:0 5px 24px #0009';
  panel.innerHTML = '<b>NC Mouse Coordinate Calibration · read-only</b><div id="nc-mcc-status" style="margin:7px 0;color:#b9d4ff">พร้อม · Start แล้วคลิกขวาพื้นที่ว่าง 1 ครั้ง</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button id="nc-mcc-start">Start 12s</button><button id="nc-mcc-stop">Stop</button><button id="nc-mcc-copy">Copy JSON</button></div><div style="margin-top:7px;color:#aebdd0">ไม่สร้างคลิก ไม่สั่งเดิน ไม่แก้ game state · เก็บพิกัดเมาส์/กล้อง/ผู้เล่น</div>';
  (document.body || document.documentElement).appendChild(panel);
  const $ = id => panel.querySelector('#' + id);
  const status = value => { $('nc-mcc-status').textContent = value; };

  function stop(reason = 'manual') {
    if (timer) clearInterval(timer);
    if (timeout) clearTimeout(timeout);
    timer = null;
    timeout = null;
    stoppedAt = new Date().toISOString();
    status('หยุดแล้ว · ' + samples.length + ' samples · ' + events.length + ' right-clicks · ' + reason);
  }
  function start() {
    stop('restarted');
    samples.length = 0;
    events.length = 0;
    startedAt = new Date().toISOString();
    startedPerf = performance.now();
    startPlayer = snapshot('start').player;
    samples.push(snapshot('start'));
    timer = setInterval(recordSample, SAMPLE_MS);
    timeout = setTimeout(() => stop('12 seconds complete'), DURATION_MS);
    status('กำลังเก็บข้อมูล 12 วินาที · คลิกขวาพื้นเกม 1 ครั้ง แล้วปล่อยเมาส์');
  }
  function payload() {
    return {
      tool: 'NightCamp Mouse Coordinate Calibration',
      version: '0.1.0',
      page: location.href,
      startedAt,
      stoppedAt,
      durationMs: DURATION_MS,
      sampleIntervalMs: SAMPLE_MS,
      startPlayer,
      events,
      samples
    };
  }
  async function copy() {
    const json = JSON.stringify(payload(), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      status('คัดลอก JSON แล้ว · ' + samples.length + ' samples');
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = json;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      status(ok ? 'คัดลอก JSON แล้ว' : 'คัดลอกไม่ได้ · ใช้ __ncMouseCalibration.exportText()');
    }
  }
  document.addEventListener('pointerup', onPointer, true);
  $('nc-mcc-start').addEventListener('click', start);
  $('nc-mcc-stop').addEventListener('click', () => stop('manual'));
  $('nc-mcc-copy').addEventListener('click', copy);

  window.__ncMouseCalibration = {
    installed: true,
    start,
    stop,
    exportText: () => JSON.stringify(payload(), null, 2),
    destroy: () => {
      stop('destroyed');
      document.removeEventListener('pointerup', onPointer, true);
      panel.remove();
      delete window.__ncMouseCalibration;
    }
  };
  console.info('[NC Mouse Coordinate Calibration] Installed. Read-only; no movement commands are issued.');
})();