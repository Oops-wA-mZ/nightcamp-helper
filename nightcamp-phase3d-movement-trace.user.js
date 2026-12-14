// ==UserScript==
// @name         NightCamp Phase 3D Movement Trace
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  Read-only continuous trace of keyboard input and player movement
// @match        *://*/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  'use strict';

  if (window.__ncMovementTrace?.installed) {
    console.warn('[NC Movement Trace] Already installed.');
    return;
  }

  const MAX_SAMPLES = 1800; // 90 seconds at 50ms
  const SAMPLE_MS = 50;
  const held = new Set();
  const events = [];
  const samples = [];
  let timer = null;
  let startedAt = null;
  let stoppedAt = null;

  const getState = () => {
    const game = window.__nc?.game ?? null;
    const world = game?.world ?? null;
    const player = world?.player ?? game?.player ?? null;
    const input = game?.input ?? world?.input ?? null;
    const point = (obj, keys) => {
      if (!obj) return null;
      const out = {};
      for (const key of keys) {
        const value = obj[key];
        if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') out[key] = value;
      }
      return out;
    };
    return {
      gameFound: !!game,
      worldFound: !!world,
      playerFound: !!player,
      inputFound: !!input,
      player: point(player, ['x','y','vx','vy','moving','speed','dir','direction','dead']),
      input: point(input, ['mx','my','x','y','dx','dy','moving']),
      playerKeys: player ? Object.keys(player).filter(k => /^(x|y|vx|vy|moving|speed|dir|direction|dead)$/i.test(k)) : [],
      inputKeys: input ? Object.keys(input).filter(k => /^(mx|my|x|y|dx|dy|moving)$/i.test(k)) : []
    };
  };

  const onKeyDown = (e) => {
    held.add(e.code || e.key);
    if (timer) events.push({ type:'keydown', t:performance.now(), iso:new Date().toISOString(), code:e.code, key:e.key, repeat:e.repeat, trusted:e.isTrusted });
  };
  const onKeyUp = (e) => {
    held.delete(e.code || e.key);
    if (timer) events.push({ type:'keyup', t:performance.now(), iso:new Date().toISOString(), code:e.code, key:e.key, repeat:e.repeat, trusted:e.isTrusted });
  };
  const onBlur = () => {
    if (timer) events.push({ type:'window-blur', t:performance.now(), iso:new Date().toISOString(), keysDown:[...held] });
    held.clear();
  };

  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlur, true);

  const host = document.createElement('div');
  host.id = 'nc-movement-trace-panel';
  host.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;';
  const shadow = host.attachShadow({ mode:'open' });
  shadow.innerHTML = `
    <style>
      .panel{font:12px/1.4 Arial,sans-serif;color:#f5f5f5;background:#20242b;border:1px solid #667080;border-radius:10px;padding:10px;width:270px;box-shadow:0 4px 20px #0008}
      .head{display:flex;justify-content:space-between;align-items:center;font-weight:700;margin-bottom:7px}
      .status{color:#b9d7ff;min-height:18px;margin:5px 0}
      .buttons{display:flex;gap:6px;flex-wrap:wrap}
      button{border:0;border-radius:6px;padding:7px 10px;cursor:pointer;font-weight:700}
      #start{background:#277a4b;color:white} #stop{background:#a63c3c;color:white}
      #copy{background:#e0b84f;color:#171717} #clear{background:#596273;color:white}
      .hint{color:#c5cbd4;margin-top:7px}
    </style>
    <div class="panel">
      <div class="head"><span>NightCamp · Movement Trace</span><span>0.1.0</span></div>
      <div class="status" id="status">พร้อมเก็บข้อมูล · ยังไม่เริ่ม</div>
      <div class="buttons">
        <button id="start">เริ่มเก็บ</button>
        <button id="stop">หยุด</button>
        <button id="copy">Copy JSON</button>
        <button id="clear">ล้างข้อมูล</button>
      </div>
      <div class="hint">กดเริ่ม → กด WASD ค้าง/สลับทิศ → หยุด → Copy JSON</div>
    </div>`;

  (document.body || document.documentElement).appendChild(host);
  const $ = (id) => shadow.getElementById(id);
  const status = (s) => { $('status').textContent = s; };

  const snapshot = () => {
    if (samples.length >= MAX_SAMPLES) {
      stop();
      status('ครบจำนวนตัวอย่างแล้ว · กด Copy JSON');
      return;
    }
    samples.push({
      t: Math.round(performance.now() * 10) / 10,
      iso: new Date().toISOString(),
      keysDown: [...held],
      ...getState()
    });
  };

  function start() {
    if (timer) return;
    events.length = 0;
    samples.length = 0;
    held.clear();
    startedAt = new Date().toISOString();
    stoppedAt = null;
    events.push({ type:'trace-start', t:performance.now(), iso:startedAt });
    snapshot();
    timer = window.setInterval(snapshot, SAMPLE_MS);
    status('กำลังเก็บข้อมูล… กด WASD ได้เลย');
  }

  function stop() {
    if (!timer) return;
    window.clearInterval(timer);
    timer = null;
    stoppedAt = new Date().toISOString();
    events.push({ type:'trace-stop', t:performance.now(), iso:stoppedAt });
    held.clear();
    status('หยุดแล้ว · ' + samples.length + ' samples / ' + events.length + ' events');
  }

  function payload() {
    return {
      tool:'NightCamp Phase 3D Movement Trace',
      version:'0.1.0',
      sampleIntervalMs:SAMPLE_MS,
      startedAt,
      stoppedAt,
      page:location.href,
      sampleCount:samples.length,
      eventCount:events.length,
      events,
      samples
    };
  }

  async function copyData() {
    const json = JSON.stringify(payload(), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      status('คัดลอกสำเร็จ · ' + samples.length + ' samples');
    } catch (err) {
      const area = document.createElement('textarea');
      area.value = json;
      area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(area);
      area.focus();
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      status(ok ? 'คัดลอกสำเร็จ (fallback) · ' + samples.length + ' samples' : 'คัดลอกไม่สำเร็จ · เปิด Console แล้วใช้ __ncMovementTrace.exportText()');
    }
  }

  $('start').addEventListener('click', start);
  $('stop').addEventListener('click', stop);
  $('copy').addEventListener('click', copyData);
  $('clear').addEventListener('click', () => {
    stop();
    events.length = 0;
    samples.length = 0;
    startedAt = null;
    stoppedAt = null;
    status('ล้างข้อมูลแล้ว');
  });

  window.__ncMovementTrace = {
    installed:true,
    start, stop,
    status:() => ({ running:!!timer, samples:samples.length, events:events.length }),
    exportText:() => JSON.stringify(payload(), null, 2),
    destroy:() => {
      stop();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur, true);
      host.remove();
      delete window.__ncMovementTrace;
    }
  };

  console.info('[NC Movement Trace] Installed. Use the panel to start, stop, and copy.');
})();