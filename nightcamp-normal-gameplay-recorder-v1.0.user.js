// ==UserScript==
// @name         NightCamp Normal Gameplay Recorder
// @namespace    https://github.com/Oops-wA-mZ/nightcamp-helper
// @version      1.0.0
// @description  Passive recorder for normal gameplay: user input, visible DOM changes, navigation and resource metadata.
// @match        *://*/*
// @run-at       document-start
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_setClipboard
// @grant        GM_download
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  // Passive capture only: no game commands, network monkey-patching, credential
  // inspection, or protection bypass. Canvas/WebGL state and WS payloads are
  // not universally visible to a userscript; use DevTools for authorized review.

  const VERSION = '1.0.0';
  const STORE_KEY = 'nc_normal_recorder_v1_events';
  const META_KEY = 'nc_normal_recorder_v1_meta';
  const MAX_EVENTS_IN_MEMORY = 12000;
  const SAVE_EVERY = 40;
  const MAX_TEXT = 180;
  const MAX_URL = 220;

  let events = [];
  let running = false;
  let startedAt = null;
  let eventCount = 0;
  let lastSnapshot = '';
  let observer = null;
  let perfObserver = null;
  let panel = null;
  let statusEl = null;
  let countEl = null;
  let bufferSinceSave = 0;
  let snapshotTimer = null;
  let lastPointerAt = 0;
  let lastMoveAt = 0;
  let lastMutationAt = 0;

  const now = () => new Date().toISOString();
  const safeText = (value, max = MAX_TEXT) =>
    String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

  function safeUrl(raw) {
    try {
      const u = new URL(raw, location.href);
      return `${u.origin}${u.pathname}`.slice(0, MAX_URL);
    } catch (_) {
      return safeText(raw, MAX_URL);
    }
  }

  function emit(type, detail = {}) {
    if (!running) return;
    const item = {
      n: ++eventCount,
      t: now(),
      elapsed_ms: startedAt ? Date.now() - startedAt : 0,
      type,
      detail
    };
    events.push(item);
    if (events.length > MAX_EVENTS_IN_MEMORY) events.shift();
    bufferSinceSave++;
    if (countEl) countEl.textContent = String(eventCount);
    if (bufferSinceSave >= SAVE_EVERY) persist();
  }

  async function persist() {
    bufferSinceSave = 0;
    try {
      const pending = events.splice(0);
      const old = await GM_getValue(STORE_KEY, []);
      const merged = Array.isArray(old) ? old.concat(pending) : pending;
      await GM_setValue(STORE_KEY, merged.slice(-50000));
      await GM_setValue(META_KEY, {
        version: VERSION, startedAt, updatedAt: now(),
        totalEvents: eventCount, page: safeUrl(location.href)
      });
    } catch (e) {
      console.warn('[NightCamp Recorder] Save failed:', e);
    }
  }

  async function getAllEvents() {
    let saved = [];
    try {
      const v = await GM_getValue(STORE_KEY, []);
      if (Array.isArray(v)) saved = v;
    } catch (_) {}
    return saved.concat(events);
  }

  function snapshotVisibleState(reason) {
    if (!running || !document.documentElement) return;
    const snap = {
      title: safeText(document.title, 120),
      url: safeUrl(location.href),
      visibility: document.visibilityState,
      body_text_sample: safeText(document.body?.innerText || '', 1200)
    };
    const fingerprint = JSON.stringify(snap);
    if (fingerprint !== lastSnapshot) {
      lastSnapshot = fingerprint;
      emit('VISIBLE_PAGE_SNAPSHOT', { reason, ...snap });
    }
  }

  function installInputCapture() {
    document.addEventListener('click', e => {
      const t = e.target;
      const el = t instanceof Element
        ? t.closest('button,a,[role="button"],input,select,textarea,[onclick]') || t
        : null;
      emit('USER_CLICK', {
        tag: el?.tagName || t?.nodeName || 'unknown',
        id: safeText(el?.id, 80),
        class: safeText(typeof el?.className === 'string' ? el.className : '', 100),
        text: safeText(el?.getAttribute?.('aria-label') || el?.innerText || el?.textContent, 100),
        x: Math.round(e.clientX), y: Math.round(e.clientY), button: e.button
      });
    }, true);

    document.addEventListener('keydown', e => {
      const target = e.target;
      const editable = target instanceof Element &&
        target.matches('input,textarea,[contenteditable="true"]');
      emit('USER_KEY', {
        key: ['Enter','Escape','Tab',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key) ? e.key : 'OTHER',
        code: safeText(e.code, 24), repeat: !!e.repeat, editable: !!editable
      });
    }, true);

    document.addEventListener('pointerdown', e => {
      const t = Date.now();
      if (t - lastPointerAt < 120) return;
      lastPointerAt = t;
      emit('POINTER_DOWN', {
        pointerType: e.pointerType, button: e.button,
        x: Math.round(e.clientX), y: Math.round(e.clientY)
      });
    }, true);

    document.addEventListener('pointermove', e => {
      const t = Date.now();
      if (t - lastMoveAt < 1000) return;
      lastMoveAt = t;
      emit('POINTER_ACTIVITY', {
        pointerType: e.pointerType, x: Math.round(e.clientX), y: Math.round(e.clientY)
      });
    }, { capture: true, passive: true });

    document.addEventListener('visibilitychange', () =>
      emit('PAGE_VISIBILITY', { state: document.visibilityState }), true);
    window.addEventListener('focus', () => emit('WINDOW_FOCUS'), true);
    window.addEventListener('blur', () => emit('WINDOW_BLUR'), true);
    window.addEventListener('beforeunload', () => {
      emit('PAGE_UNLOAD', { url: safeUrl(location.href) });
      persist();
    }, true);
  }

  function installMutationCapture() {
    if (!document.documentElement || !('MutationObserver' in window)) return;
    observer = new MutationObserver(records => {
      const t = Date.now();
      if (t - lastMutationAt < 250) return;
      lastMutationAt = t;
      let added = 0, removed = 0, textChanges = 0;
      const samples = [];
      for (const r of records.slice(0, 30)) {
        added += r.addedNodes?.length || 0;
        removed += r.removedNodes?.length || 0;
        if (r.type === 'characterData') textChanges++;
        if (r.target instanceof Element && samples.length < 5) {
          samples.push({
            tag: r.target.tagName, id: safeText(r.target.id, 50),
            role: safeText(r.target.getAttribute('role'), 30),
            text: safeText(r.target.textContent, 70)
          });
        }
      }
      emit('DOM_MUTATION_BATCH', {
        records: records.length, addedNodes: added, removedNodes: removed,
        textChanges, samples
      });
    });
    observer.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true, attributes: false
    });
  }

  function installPerformanceCapture() {
    if (!('PerformanceObserver' in window)) return;
    try {
      perfObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.entryType !== 'resource') continue;
          emit('RESOURCE_TIMING', {
            url: safeUrl(entry.name),
            initiator: safeText(entry.initiatorType, 30),
            duration_ms: Math.round(entry.duration * 10) / 10,
            transfer_size: Number.isFinite(entry.transferSize) ? entry.transferSize : null
          });
        }
      });
      perfObserver.observe({ type: 'resource', buffered: true });
    } catch (_) {
      emit('CAPABILITY_NOTE', { feature: 'PerformanceObserver', available: false });
    }
  }

  function start() {
    if (running) return;
    running = true;
    startedAt = Date.now();
    eventCount = 0;
    events = [];
    lastSnapshot = '';
    emit('RECORDER_STARTED', {
      version: VERSION, url: safeUrl(location.href),
      title: safeText(document.title, 120),
      note: 'Passive capture; no game commands are sent.'
    });
    installInputCapture();
    installMutationCapture();
    installPerformanceCapture();
    snapshotVisibleState('start');
    snapshotTimer = setInterval(() => snapshotVisibleState('interval'), 3000);
    updateUI();
  }

  async function stop() {
    if (!running) return;
    emit('RECORDER_STOPPED', { totalEvents: eventCount });
    running = false;
    clearInterval(snapshotTimer);
    snapshotTimer = null;
    observer?.disconnect();
    observer = null;
    perfObserver?.disconnect();
    perfObserver = null;
    await persist();
    updateUI();
    await exportData(true);
  }

  async function exportData(copy = false) {
    const all = await getAllEvents();
    const meta = await GM_getValue(META_KEY, {});
    const payload = {
      recorder: 'NightCamp Normal Gameplay Recorder',
      version: VERSION,
      exportedAt: now(),
      metadata: meta,
      limitations: [
        'Cannot infer in-game actions from canvas pixels or hidden game state.',
        'Resource Timing records metadata only; it does not expose HTTP bodies or WebSocket frames.',
        'For authorized WebSocket inspection, use the browser DevTools Network panel.',
        'DOM text samples may omit game state rendered inside Canvas/WebGL.'
      ],
      events: all
    };
    const json = JSON.stringify(payload, null, 2);
    if (copy) {
      try {
        if (typeof GM_setClipboard === 'function') GM_setClipboard(json, 'text');
        else await navigator.clipboard.writeText(json);
        setStatus('บันทึกแล้ว / คัดลอก JSON แล้ว');
      } catch (_) {
        setStatus('บันทึกแล้ว แต่คัดลอกไม่สำเร็จ — ใช้ Export JSON');
      }
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nightcamp-normal-recording-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function clearData() {
    if (!confirm('ลบข้อมูล Recorder ที่บันทึกไว้ทั้งหมดหรือไม่?')) return;
    events = [];
    eventCount = 0;
    await GM_deleteValue(STORE_KEY);
    await GM_deleteValue(META_KEY);
    updateUI();
    setStatus('ลบข้อมูลแล้ว');
  }

  function setStatus(s) {
    if (statusEl) statusEl.textContent = s;
  }

  function updateUI() {
    if (statusEl) statusEl.textContent = running ? 'กำลังบันทึก' : 'หยุดบันทึก';
    if (countEl) countEl.textContent = String(eventCount);
    const startBtn = panel?.querySelector('[data-action="start"]');
    const stopBtn = panel?.querySelector('[data-action="stop"]');
    if (startBtn) startBtn.disabled = running;
    if (stopBtn) stopBtn.disabled = !running;
  }

  function createUI() {
    if (panel || !document.documentElement) return;
    const style = document.createElement('style');
    style.textContent = `
      #nc-normal-recorder{position:fixed;z-index:2147483647;right:14px;bottom:14px;width:250px;
        background:#151922;color:#f4f6fb;border:1px solid #485166;border-radius:12px;
        box-shadow:0 8px 28px #0008;font:13px/1.4 system-ui,sans-serif;padding:12px}
      #nc-normal-recorder *{box-sizing:border-box}
      #nc-normal-recorder header{display:flex;justify-content:space-between;align-items:center;
        font-weight:700;margin-bottom:8px}
      #nc-normal-recorder button{border:0;border-radius:7px;padding:8px 9px;cursor:pointer;
        background:#2b3548;color:#fff;font-weight:600}
      #nc-normal-recorder button:disabled{opacity:.4;cursor:not-allowed}
      #nc-normal-recorder .nc-row{display:flex;gap:6px;margin-top:7px}
      #nc-normal-recorder .nc-row button{flex:1}
      #nc-normal-recorder [data-action="start"]{background:#16794b}
      #nc-normal-recorder [data-action="stop"]{background:#a33a42}
      #nc-normal-recorder small{display:block;color:#b9c2d3;margin-top:7px}
      #nc-normal-recorder .nc-status{color:#a8e7bd;font-weight:700}
      #nc-normal-recorder .nc-count{font-variant-numeric:tabular-nums}
    `;
    document.documentElement.appendChild(style);
    panel = document.createElement('section');
    panel.id = 'nc-normal-recorder';
    panel.innerHTML = `
      <header><span>NightCamp Recorder</span><button data-action="hide" title="ซ่อน">—</button></header>
      <div>สถานะ: <span class="nc-status" data-role="status">หยุดบันทึก</span></div>
      <div>เหตุการณ์ในรอบนี้: <b class="nc-count" data-role="count">0</b></div>
      <div class="nc-row">
        <button data-action="start">เริ่ม</button>
        <button data-action="stop" disabled>หยุด + Export</button>
      </div>
      <div class="nc-row">
        <button data-action="export">Export JSON</button>
        <button data-action="clear">ล้างข้อมูล</button>
      </div>
      <small>เก็บ Input / DOM / Resource metadata เท่านั้น ไม่ส่งคำสั่งเกม</small>
    `;
    document.documentElement.appendChild(panel);
    statusEl = panel.querySelector('[data-role="status"]');
    countEl = panel.querySelector('[data-role="count"]');
    panel.addEventListener('click', async e => {
      const action = e.target?.getAttribute?.('data-action');
      if (action === 'start') start();
      if (action === 'stop') await stop();
      if (action === 'export') await exportData(false);
      if (action === 'clear') await clearData();
      if (action === 'hide') panel.style.display = 'none';
    });
    updateUI();
  }

  function boot() {
    createUI();
    if (!panel) {
      const timer = setInterval(() => {
        if (document.documentElement) {
          clearInterval(timer);
          createUI();
        }
      }, 100);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
