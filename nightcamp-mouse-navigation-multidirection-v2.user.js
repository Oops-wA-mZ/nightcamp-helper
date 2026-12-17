// ==UserScript==
// @name         NightCamp Mouse Navigation Multi-Direction Test v2.0
// @namespace    nightcamp-helper
// @version      2.0.0
// @description  Tests native mouse click-to-move in LEFT, UP and DOWN directions; diagnostic only.
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__NC_MOUSE_MULTI_V2__) return;
  window.__NC_MOUSE_MULTI_V2__ = true;

  const RESULT_FILE = 'mouse-navigation-multidirection-v2-result.txt';
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const num = v => Number.isFinite(Number(v)) ? Number(v) : null;

  function getGame() {
    const candidates = [window.__nc?.game, window.game];
    try {
      for (const key of Object.getOwnPropertyNames(window)) {
        let value;
        try { value = window[key]; } catch (_) { continue; }
        if (value && typeof value === 'object' && value.player && value.cam && Number.isFinite(Number(value.scale))) candidates.push(value);
      }
    } catch (_) {}
    return candidates.find(g => g && g.player && g.cam && Number.isFinite(Number(g.scale))) || null;
  }

  function getCanvas() {
    return document.querySelector('canvas#view') ||
      [...document.querySelectorAll('canvas')].find(c => c.width > 0 && c.height > 0) || null;
  }

  function readPlayer(game) {
    const p = game?.player || {};
    return {
      x: num(p.x), y: num(p.y),
      vx: num(p.vx ?? p.dx), vy: num(p.vy ?? p.dy)
    };
  }

  function ready() {
    const game = getGame(), canvas = getCanvas();
    if (!game || !canvas) return null;
    const p = readPlayer(game), cam = game.cam || {};
    if (p.x === null || p.y === null || !canvas.getBoundingClientRect().width) return null;
    if (!Number.isFinite(Number(cam.x)) || !Number.isFinite(Number(cam.y)) || !Number.isFinite(Number(game.scale))) return null;
    return { game, canvas };
  }

  const panel = document.createElement('div');
  Object.assign(panel.style, {
    position:'fixed', right:'16px', bottom:'16px', zIndex:2147483647,
    background:'#17212b', color:'#fff', padding:'12px', border:'1px solid #607080',
    borderRadius:'10px', font:'13px Arial,sans-serif', boxShadow:'0 4px 18px #0008',
    width:'240px'
  });
  panel.innerHTML = '<b>Mouse Navigation Test v2.0</b><div id="nc-multi-status" style="margin:8px 0">รอเข้าแผนที่เกม…</div><button id="nc-multi-run" style="padding:7px 10px">เริ่มทดสอบ 3 ทิศทาง</button> <button id="nc-multi-copy" style="padding:7px 10px">COPY RESULT</button>';
  document.body.appendChild(panel);
  const status = panel.querySelector('#nc-multi-status');
  const runBtn = panel.querySelector('#nc-multi-run');
  const copyBtn = panel.querySelector('#nc-multi-copy');
  let latest = null, busy = false;

  function copyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove();
    if (!ok && navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    return Promise.resolve();
  }

  function dispatchRightClick(canvas, clientX, clientY) {
    const common = { bubbles:true, cancelable:true, view:window, clientX, clientY, button:2, buttons:2 };
    const events = [];
    const send = (type, Ctor, extra={}) => {
      let ev, accepted = false, error = null;
      try {
        ev = new Ctor(type, { ...common, ...extra });
        accepted = canvas.dispatchEvent(ev);
      } catch (e) { error = String(e); }
      events.push({ type, dispatchAccepted:accepted, defaultPrevented:!!ev?.defaultPrevented, trusted:!!ev?.isTrusted, error });
    };
    send('pointerdown', PointerEvent, { pointerId:1, pointerType:'mouse', isPrimary:true });
    send('mousedown', MouseEvent);
    send('pointerup', PointerEvent, { pointerId:1, pointerType:'mouse', isPrimary:true, buttons:0 });
    send('mouseup', MouseEvent, { buttons:0 });
    send('contextmenu', MouseEvent, { buttons:0 });
    return events;
  }

  async function runDirection(label, dx, dy) {
    const found = ready();
    if (!found) return { direction:label, outcome:'SKIPPED_NOT_READY' };
    const { game, canvas } = found;
    const rect = canvas.getBoundingClientRect();
    const start = readPlayer(game);
    const scale = Number(game.scale), cam = game.cam;
    const target = { x:start.x + dx, y:start.y + dy };
    const sx = (target.x - Number(cam.x)) * scale;
    const sy = (target.y - Number(cam.y)) * scale;
    const clientX = rect.left + sx, clientY = rect.top + sy;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return { direction:label, outcome:'SKIPPED_TARGET_OUTSIDE_CANVAS', start, target, clientX, clientY, rect:{left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom}, scale };
    }
    const events = dispatchRightClick(canvas, clientX, clientY);
    const samples = [];
    let moved = false, still = 0, end = start;
    const startedAt = performance.now();
    while (performance.now() - startedAt < 8000) {
      await sleep(150);
      const current = readPlayer(game);
      end = current;
      const distance = Math.hypot(current.x - start.x, current.y - start.y);
      if (distance > 2) { moved = true; still = 0; } else if (moved) still++;
      samples.push({ t:Math.round(performance.now()-startedAt), ...current, distanceFromStart:Number(distance.toFixed(2)) });
      if (moved && still >= 5) break;
    }
    const distanceMoved = Math.hypot(end.x-start.x, end.y-start.y);
    const distanceToTarget = Math.hypot(target.x-end.x, target.y-end.y);
    return {
      direction:label, outcome:moved?'MOVEMENT_DETECTED':'NO_MOVEMENT',
      start, target, end, distanceMoved:Number(distanceMoved.toFixed(2)),
      distanceToTarget:Number(distanceToTarget.toFixed(2)),
      scale, cameraAtClick:{x:Number(cam.x),y:Number(cam.y)},
      canvasPoint:{clientX:Number(clientX.toFixed(2)),clientY:Number(clientY.toFixed(2))},
      canvasRect:{left:rect.left,top:rect.top,width:rect.width,height:rect.height},
      events, samples
    };
  }

  async function runAll() {
    if (busy) return;
    busy = true; runBtn.disabled = true;
    const results = [];
    try {
      const directions = [['LEFT',-220,0],['UP',0,-220],['DOWN',0,220]];
      for (let i=0;i<directions.length;i++) {
        status.textContent = 'กำลังทดสอบ ' + directions[i][0] + ' ('+(i+1)+'/3)…';
        const result = await runDirection(...directions[i]);
        results.push(result);
        if (i < directions.length-1) await sleep(1200);
      }
      const passed = results.filter(r=>r.outcome==='MOVEMENT_DETECTED').length;
      latest = {
        tool:'NightCamp Mouse Navigation Multi-Direction Test',
        version:'2.0.0',
        timestamp:new Date().toISOString(),
        note:'Synthetic DOM pointer/mouse events; trusted=false is expected. Movement is determined from player world coordinates.',
        summary:{passed,failed:results.filter(r=>r.outcome==='NO_MOVEMENT').length,skipped:results.filter(r=>r.outcome.startsWith('SKIPPED')).length},
        results
      };
      const output = JSON.stringify(latest,null,2);
      await copyText(output);
      status.textContent = 'เสร็จแล้ว: ผ่าน '+passed+'/3 — ผลถูกคัดลอกแล้ว';
      console.log('[NightCamp Mouse Multi v2]', latest);
    } catch (e) {
      status.textContent = 'เกิดข้อผิดพลาด: '+String(e);
      console.error(e);
    } finally { busy = false; runBtn.disabled = false; }
  }

  runBtn.addEventListener('click', runAll);
  copyBtn.addEventListener('click', async () => {
    if (!latest) { status.textContent='ยังไม่มีผลทดสอบ'; return; }
    await copyText(JSON.stringify(latest,null,2));
    status.textContent='คัดลอกผลแล้ว';
  });

  const readyCheck = setInterval(() => {
    if (ready()) { status.textContent='พร้อมทดสอบ — อยู่ในแผนที่แล้ว'; clearInterval(readyCheck); }
  }, 1000);
  setTimeout(() => clearInterval(readyCheck), 120000);
})();
