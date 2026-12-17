// ==UserScript==
// @name         NightCamp Mouse Navigation Controller v1.0
// @namespace    nightcamp-helper
// @version      1.0.0
// @description  Native mouse click-to-move controller with world-coordinate conversion, arrival/stuck detection and waypoint queue.
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.NCMouseNavigator?.version) return;

  const CFG = {
    arrivalRadius: 8,
    movementStartTimeoutMs: 2200,
    sampleIntervalMs: 150,
    stableSamples: 4,
    maxTimeoutMs: 45000,
    minTimeoutMs: 10000,
    assumedSpeed: 180
  };

  const state = {
    status: 'INITIALIZING',
    busy: false,
    cancelled: false,
    currentTarget: null,
    lastResult: null,
    queue: [],
    startedAt: null
  };

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const finite = v => Number.isFinite(Number(v));
  const readNum = v => finite(v) ? Number(v) : null;

  function getGame() {
    const candidates = [window.__nc?.game, window.game];
    try {
      for (const key of Object.getOwnPropertyNames(window)) {
        let value;
        try { value = window[key]; } catch (_) { continue; }
        if (value && typeof value === 'object' && value.player && value.cam && finite(value.scale)) candidates.push(value);
      }
    } catch (_) {}
    return candidates.find(g => g && g.player && g.cam && finite(g.scale)) || null;
  }

  function getCanvas() {
    return document.querySelector('canvas#view') ||
      [...document.querySelectorAll('canvas')].find(c => c.width > 0 && c.height > 0) || null;
  }

  function snapshot() {
    const game = getGame(), canvas = getCanvas();
    if (!game || !canvas) throw new Error('ไม่พบ game หรือ Canvas');
    const p = game.player || {}, cam = game.cam || {};
    const x = readNum(p.x), y = readNum(p.y);
    const cx = readNum(cam.x), cy = readNum(cam.y), scale = readNum(game.scale);
    const rect = canvas.getBoundingClientRect();
    if ([x,y,cx,cy,scale].some(v => v === null) || scale <= 0 || rect.width <= 0 || rect.height <= 0) {
      throw new Error('ข้อมูล player/camera/scale ยังไม่พร้อม');
    }
    return { game, canvas, x, y, camX:cx, camY:cy, scale, rect };
  }

  function dispatchRightClick(canvas, clientX, clientY) {
    const common = { bubbles:true, cancelable:true, view:window, clientX, clientY, button:2, buttons:2 };
    const log = [];
    const send = (type, Ctor, extra={}) => {
      let ev = null, accepted = false, error = null;
      try {
        ev = new Ctor(type, { ...common, ...extra });
        accepted = canvas.dispatchEvent(ev);
      } catch (e) { error = String(e); }
      log.push({ type, trusted:!!ev?.isTrusted, defaultPrevented:!!ev?.defaultPrevented, dispatchAccepted:accepted, error });
    };
    send('pointerdown', PointerEvent, { pointerId:1, pointerType:'mouse', isPrimary:true });
    send('mousedown', MouseEvent);
    send('pointerup', PointerEvent, { pointerId:1, pointerType:'mouse', isPrimary:true, buttons:0 });
    send('mouseup', MouseEvent, { buttons:0 });
    send('contextmenu', MouseEvent, { buttons:0 });
    return log;
  }

  function setStatus(message, status='RUNNING') {
    state.status = status;
    if (statusNode) statusNode.textContent = message;
  }

  let statusNode = null, xInput = null, yInput = null, moveButton = null, cancelButton = null;

  async function executeMove(target) {
    const s = snapshot();
    const start = { x:s.x, y:s.y };
    const distance = Math.hypot(target.x-start.x, target.y-start.y);
    if (distance <= CFG.arrivalRadius) {
      return { ok:true, outcome:'ALREADY_AT_TARGET', start, target, end:start, distanceToTarget:distance };
    }

    // Camera-following is accounted for by reading camera and scale immediately before the click.
    const sx = (target.x - s.camX) * s.scale;
    const sy = (target.y - s.camY) * s.scale;
    const clientX = s.rect.left + sx;
    const clientY = s.rect.top + sy;
    if (clientX < s.rect.left || clientX > s.rect.right || clientY < s.rect.top || clientY > s.rect.bottom) {
      throw new Error('เป้าหมายอยู่นอก Canvas ปัจจุบัน ต้องแบ่งเส้นทางเป็น waypoint ที่มองเห็นได้');
    }

    state.currentTarget = { x:target.x, y:target.y };
    const events = dispatchRightClick(s.canvas, clientX, clientY);
    const timeoutMs = Math.min(CFG.maxTimeoutMs,
      Math.max(CFG.minTimeoutMs, distance / CFG.assumedSpeed * 1000 + 6000));
    const began = performance.now();
    let moved = false, stable = 0, end = start, minDistance = distance;
    const samples = [];

    while (performance.now() - began < timeoutMs) {
      if (state.cancelled) {
        const now = snapshot();
        return { ok:false, outcome:'CANCELLED', start, target, end:{x:now.x,y:now.y}, events, samples };
      }
      await sleep(CFG.sampleIntervalMs);
      const now = snapshot();
      end = { x:now.x, y:now.y };
      const fromStart = Math.hypot(now.x-start.x, now.y-start.y);
      const toTarget = Math.hypot(now.x-target.x, now.y-target.y);
      const velocity = Math.hypot(readNum(now.game.player.vx ?? now.game.player.dx) || 0,
                                  readNum(now.game.player.vy ?? now.game.player.dy) || 0);
      if (fromStart > 2 || velocity > 5) moved = true;
      if (toTarget < minDistance) minDistance = toTarget;
      if (moved && velocity < 1.5 && toTarget <= CFG.arrivalRadius) stable++;
      else stable = 0;

      if (samples.length < 100) samples.push({
        t:Math.round(performance.now()-began),
        x:Number(now.x.toFixed(2)), y:Number(now.y.toFixed(2)),
        distanceToTarget:Number(toTarget.toFixed(2)),
        speed:Number(velocity.toFixed(2))
      });

      if (stable >= CFG.stableSamples) {
        return {
          ok:true, outcome:'ARRIVED', start, target, end,
          distanceMoved:Number(Math.hypot(end.x-start.x,end.y-start.y).toFixed(2)),
          distanceToTarget:Number(toTarget.toFixed(2)),
          elapsedMs:Math.round(performance.now()-began), events, samples
        };
      }

      const elapsed = performance.now()-began;
      if (!moved && elapsed >= CFG.movementStartTimeoutMs) {
        return { ok:false, outcome:'NO_MOVEMENT', start, target, end, distanceToTarget:Number(toTarget.toFixed(2)), elapsedMs:Math.round(elapsed), events, samples };
      }
      if (moved && velocity < 1.5 && elapsed > 1800 && toTarget > CFG.arrivalRadius) {
        return { ok:false, outcome:'POSSIBLE_BLOCKED_OR_STUCK', start, target, end, distanceToTarget:Number(toTarget.toFixed(2)), minDistance:Number(minDistance.toFixed(2)), elapsedMs:Math.round(elapsed), events, samples };
      }
    }

    return { ok:false, outcome:'TIMEOUT', start, target, end,
      distanceToTarget:Number(Math.hypot(end.x-target.x,end.y-target.y).toFixed(2)),
      elapsedMs:Math.round(performance.now()-began), events, samples };
  }

  async function processQueue() {
    if (state.busy) return;
    state.busy = true;
    state.cancelled = false;
    state.startedAt = new Date().toISOString();
    const results = [];
    try {
      while (state.queue.length && !state.cancelled) {
        const target = state.queue.shift();
        setStatus('กำลังเดินไป X '+target.x.toFixed(1)+' / Y '+target.y.toFixed(1));
        const result = await executeMove(target);
        results.push(result);
        state.lastResult = result;
        if (!result.ok) {
          state.queue.length = 0;
          setStatus('หยุด: '+result.outcome, 'ERROR');
          break;
        }
        await sleep(250);
      }
      if (state.cancelled) setStatus('ยกเลิกคำสั่งเดินแล้ว', 'CANCELLED');
      else if (!state.queue.length && results.every(r=>r.ok)) setStatus('ถึงเป้าหมายครบแล้ว', 'ARRIVED');
    } catch (e) {
      state.queue.length = 0;
      state.lastResult = { ok:false, outcome:'ERROR', error:String(e) };
      setStatus('ผิดพลาด: '+String(e), 'ERROR');
    } finally {
      state.busy = false;
      state.currentTarget = null;
      updateButtons();
    }
    const report = {
      tool:'NightCamp Mouse Navigation Controller',
      version:'1.0.0',
      startedAt:state.startedAt,
      finishedAt:new Date().toISOString(),
      results,
      finalState:{status:state.status,queueRemaining:state.queue.length}
    };
    state.lastRun = report;
    try { await copyText(JSON.stringify(report,null,2)); } catch (_) {}
    console.log('[NCMouseNavigator]', report);
    return report;
  }

  function normalizeTarget(x,y) {
    x = Number(x); y = Number(y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('พิกัด X/Y ต้องเป็นตัวเลข');
    return {x,y};
  }

  function moveTo(x,y) {
    const target = normalizeTarget(x,y);
    state.queue.push(target);
    if (!state.busy) return processQueue();
    return Promise.resolve({ ok:true, outcome:'QUEUED', target, queueLength:state.queue.length });
  }

  function queueTo(points) {
    if (!Array.isArray(points) || !points.length) throw new Error('ต้องส่ง waypoint เป็น array ที่ไม่ว่าง');
    const targets = points.map(p => normalizeTarget(p.x,p.y));
    state.queue.push(...targets);
    if (!state.busy) return processQueue();
    return Promise.resolve({ ok:true, outcome:'QUEUED', queueLength:state.queue.length });
  }

  function cancel() {
    state.cancelled = true;
    state.queue.length = 0;
    setStatus('กำลังยกเลิก…', 'CANCELLED');
    updateButtons();
  }

  function getState() {
    return {
      version:'1.0.0', status:state.status, busy:state.busy,
      currentTarget:state.currentTarget, queue:state.queue.slice(),
      lastResult:state.lastResult, lastRun:state.lastRun || null
    };
  }

  async function copyText(value) {
    const text = String(value);
    if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch (_) {}
    }
    const ta = document.createElement('textarea');
    ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    let ok=false; try { ok=document.execCommand('copy'); } catch (_) {}
    ta.remove(); return ok;
  }

  window.NCMouseNavigator = {
    version:'1.0.0',
    moveTo,
    queueTo,
    cancel,
    getState,
    copyLastRun:() => copyText(JSON.stringify(state.lastRun || getState(),null,2))
  };

  function updateButtons() {
    if (moveButton) moveButton.disabled = state.busy;
    if (cancelButton) cancelButton.disabled = !state.busy;
  }

  function mountPanel() {
    if (!document.body || document.getElementById('nc-mouse-controller-v1')) return;
    const panel = document.createElement('section');
    panel.id='nc-mouse-controller-v1';
    Object.assign(panel.style,{
      position:'fixed',right:'16px',bottom:'16px',zIndex:2147483646,
      width:'255px',padding:'12px',borderRadius:'10px',
      background:'#17212b',color:'#fff',border:'1px solid #607080',
      boxShadow:'0 4px 18px #0008',font:'13px Arial,sans-serif'
    });
    panel.innerHTML = `
      <div style="font-weight:bold;margin-bottom:8px">NightCamp Mouse Controller v1.0</div>
      <div style="display:flex;gap:6px;margin-bottom:7px">
        <label style="flex:1">World X<input id="nc-mnc-x" type="number" step="0.1" style="box-sizing:border-box;width:100%;padding:6px"></label>
        <label style="flex:1">World Y<input id="nc-mnc-y" type="number" step="0.1" style="box-sizing:border-box;width:100%;padding:6px"></label>
      </div>
      <div id="nc-mnc-status" style="margin:7px 0;line-height:1.4">กำลังตรวจสอบเกม…</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button id="nc-mnc-move" style="padding:7px">เดินไปพิกัด</button>
        <button id="nc-mnc-cancel" style="padding:7px">ยกเลิก</button>
        <button id="nc-mnc-copy" style="padding:7px">คัดลอกผล</button>
      </div>
      <div style="opacity:.7;font-size:11px;margin-top:7px">API: NCMouseNavigator.moveTo(x,y)</div>`;
    document.body.appendChild(panel);
    statusNode=panel.querySelector('#nc-mnc-status');
    xInput=panel.querySelector('#nc-mnc-x'); yInput=panel.querySelector('#nc-mnc-y');
    moveButton=panel.querySelector('#nc-mnc-move');
    cancelButton=panel.querySelector('#nc-mnc-cancel');
    moveButton.addEventListener('click',()=>{
      try { moveTo(xInput.value,yInput.value); } catch(e) { setStatus(String(e),'ERROR'); }
      updateButtons();
    });
    cancelButton.addEventListener('click',cancel);
    panel.querySelector('#nc-mnc-copy').addEventListener('click',()=>copyLastRun());
    updateButtons();
    const check=setInterval(()=>{
      try {
        const s=snapshot();
        if (!state.busy) setStatus('พร้อม — Player X '+s.x.toFixed(1)+' / Y '+s.y.toFixed(1),'READY');
      } catch (_) {
        if (!state.busy) setStatus('รอเกมและ Canvas พร้อม…','WAITING');
      }
    },1000);
    setTimeout(()=>clearInterval(check),24*60*60*1000);
  }

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',mountPanel,{once:true});
  else mountPanel();
})();
