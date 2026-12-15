// ==UserScript==
// @name         NightCamp Helper - Phase 3D Mouse Navigation Test
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  ทดลองนำทาง NPC ด้วย click-to-move จากพิกัดกล้องจริง (แยกจาก WASD engine)
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.self !== window.top) return;

  const ROOT_ID = 'nc-helper-p3d-mouse-test';
  const API_KEY = '__ncHelperMouseNavigation';
  if (window[API_KEY] || document.getElementById(ROOT_ID)) return;

  const REFRESH_MS = 500;
  const MAX_DEPTH = 4;
  const MAX_OBJECTS = 700;
  const ARRIVE_DISTANCE = 55;
  const STUCK_CHECK_MS = 1800;
  const STUCK_PROGRESS_DISTANCE = 8;

  let candidates = [];
  let selectedKey = '';
  let active = false;
  let rafId = 0;
  let lastReason = 'พร้อมทดสอบ';
  let lastClickAt = 0;
  let progressAnchor = null;
  let progressSince = 0;
  let clickCount = 0;

  const $ = (tag, css, text) => {
    const el = document.createElement(tag);
    if (css) el.style.cssText = css;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const panel = $('section',
    'position:fixed;z-index:2147483646;right:12px;top:190px;width:min(350px,calc(100vw - 24px));' +
    'max-height:60vh;display:flex;flex-direction:column;background:#151821;color:#e8edf5;' +
    'border:1px solid #397b58;border-radius:10px;box-shadow:0 10px 32px #0009;' +
    'font:12px/1.5 system-ui,Segoe UI,sans-serif;');
  panel.id = ROOT_ID;

  const head = $('div',
    'display:flex;align-items:center;gap:8px;padding:9px 10px;background:#20382d;border-radius:10px 10px 0 0;');
  const title = $('strong', 'flex:1', 'NightCamp · Mouse Navigation TEST');
  const closeBtn = $('button', '', 'ซ่อน');
  head.append(title, closeBtn);
  panel.append(head);

  const body = $('div', 'padding:10px;overflow:auto;display:grid;gap:8px;');
  panel.append(body);
  const status = $('div',
    'padding:8px;border:1px solid #394253;border-radius:7px;background:#1b2230;',
    'กำลังรอข้อมูลเกม...');
  body.append(status);

  const targetLabel = $('label', 'display:grid;gap:4px;color:#aebbd0;');
  targetLabel.append(document.createTextNode('NPC ที่สแกนพบ'));
  const targetSelect = $('select',
    'width:100%;padding:8px;border-radius:6px;border:1px solid #46536a;background:#202a3a;color:#fff;font:inherit;');
  targetLabel.append(targetSelect);
  body.append(targetLabel);

  const info = $('pre',
    'white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:8px;border-radius:7px;' +
    'background:#10151e;color:#cbd5e1;font:11px/1.5 ui-monospace,Consolas,monospace;',
    'รอข้อมูล...');
  body.append(info);

  const actions = $('div', 'display:grid;grid-template-columns:1fr 1fr;gap:7px;');
  const startBtn = $('button',
    'padding:9px;border:1px solid #397b58;border-radius:7px;background:#17452e;color:#fff;font:inherit;cursor:pointer;',
    'เดินด้วยเมาส์');
  const stopBtn = $('button',
    'padding:9px;border:1px solid #9b4b4b;border-radius:7px;background:#542525;color:#fff;font:inherit;cursor:pointer;',
    'STOP');
  actions.append(startBtn, stopBtn);
  body.append(actions);
  body.append($('div', 'color:#9eabc0;font-size:11px;',
    'รุ่นทดลองแยกจาก WASD v0.3.6 · ส่งคลิกไปยังพิกัด NPC ที่คำนวณจาก game.cam และ game.scale · กด STOP เพื่อหยุดทันที'));
  document.documentElement.append(panel);

  function gameNow() {
    return window.__nc && window.__nc.game || null;
  }

  function scanTargets() {
    const game = gameNow();
    const world = game && game.world;
    if (!world || typeof world !== 'object') {
      candidates = [];
      renderTargets();
      return;
    }
    const seen = new WeakSet();
    const found = [];
    let visited = 0;

    function walk(obj, path, depth) {
      if (!obj || typeof obj !== 'object' || seen.has(obj) ||
          depth > MAX_DEPTH || visited >= MAX_OBJECTS) return;
      seen.add(obj);
      visited++;
      let keys;
      try { keys = Object.keys(obj); } catch (_) { return; }

      let x, y, name, kind, npcFlag;
      try {
        x = obj.x; y = obj.y; name = obj.name; kind = obj.kind;
        npcFlag = !!(obj.npc || obj.forgeNpc || obj.cookNpc);
      } catch (_) {}

      const pathHint = /(^|\.)(shop|forge|cook|merchant|blacksmith|alchemist|teleport|npc)(\.|$)/i.test(path);
      const namedAlly = kind === 'ally' && typeof name === 'string' && name.length > 0;
      if (Number.isFinite(x) && Number.isFinite(y) &&
          (npcFlag || namedAlly || (pathHint && (typeof name === 'string' || kind === 'ally')))) {
        found.push({ key: path, name: typeof name === 'string' && name ? name : path.split('.').pop(), ref: obj });
      }

      if (depth >= MAX_DEPTH) return;
      for (const key of keys) {
        if (/token|cookie|auth|password|secret|session|socket|canvas|context|mapArt/i.test(key)) continue;
        let value;
        try { value = obj[key]; } catch (_) { continue; }
        if (!value || typeof value !== 'object') continue;
        if (Array.isArray(value)) {
          for (let i = 0, limit = Math.min(value.length, 80); i < limit && visited < MAX_OBJECTS; i++) {
            walk(value[i], path + '.' + key + '[' + i + ']', depth + 1);
          }
        } else walk(value, path + '.' + key, depth + 1);
        if (visited >= MAX_OBJECTS) break;
      }
    }

    walk(world, 'game.world', 0);
    const unique = new Map();
    for (const item of found) unique.set(item.key, item);
    candidates = Array.from(unique.values()).sort((a, b) => a.key.localeCompare(b.key));
    renderTargets();
  }

  function renderTargets() {
    const old = selectedKey;
    targetSelect.replaceChildren();
    for (const item of candidates) {
      const option = $('option', '', item.name + ' · ' + item.key);
      option.value = item.key;
      targetSelect.append(option);
    }
    if (candidates.some(x => x.key === old)) {
      selectedKey = old;
      targetSelect.value = old;
    } else if (candidates.length) {
      selectedKey = candidates[0].key;
      targetSelect.value = selectedKey;
    } else {
      selectedKey = '';
      const option = $('option', '', 'ยังไม่พบ NPC');
      option.value = '';
      targetSelect.append(option);
    }
    renderInfo();
  }

  function resolveTarget() {
    const item = candidates.find(x => x.key === selectedKey);
    const game = gameNow();
    if (!item || !item.ref || !game) return null;
    const x = item.ref.x, y = item.ref.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { id: item.key, name: item.name, x, y, mapId: String(game.mapId) };
  }

  function clickWorldPoint(worldX, worldY) {
    const game = gameNow();
    const canvas = document.querySelector('#view');
    const cam = game && game.cam;
    const scale = Number(game && game.scale);
    if (!canvas || !cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.y) ||
        !(scale > 0) || !canvas.width || !canvas.height) {
      lastReason = 'ส่งคลิกไม่ได้: ไม่พบ canvas / camera / scale';
      return false;
    }

    // พิกัดโลก -> backing pixels -> CSS client coordinates
    const px = (worldX - cam.x) * scale;
    const py = (worldY - cam.y) * scale;
    const rect = canvas.getBoundingClientRect();
    const clientX = rect.left + px * (rect.width / canvas.width);
    const clientY = rect.top + py * (rect.height / canvas.height);

    if (px < 0 || py < 0 || px > canvas.width || py > canvas.height ||
        clientX < rect.left || clientY < rect.top ||
        clientX > rect.right || clientY > rect.bottom) {
      lastReason = 'เป้าหมายอยู่นอกจอ · รอกล้องหรือคำนวณใหม่';
      return false;
    }

    const common = {
      bubbles: true, cancelable: true, clientX, clientY,
      button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse',
      isPrimary: true
    };
    try {
      canvas.dispatchEvent(new PointerEvent('pointerdown', common));
      canvas.dispatchEvent(new MouseEvent('mousedown', common));
      canvas.dispatchEvent(new PointerEvent('pointerup', { ...common, buttons: 0 }));
      canvas.dispatchEvent(new MouseEvent('mouseup', { ...common, buttons: 0 }));
      canvas.dispatchEvent(new MouseEvent('click', { ...common, buttons: 0 }));
    } catch (err) {
      lastReason = 'ส่งคลิกไม่สำเร็จ: ' + String(err);
      return false;
    }

    clickCount++;
    lastClickAt = performance.now();
    lastReason = 'ส่งคลิกไปยัง ' + Math.round(px) + ', ' + Math.round(py) + ' (synthetic event)';
    return true;
  }

  function stop(reason) {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    progressAnchor = null;
    progressSince = 0;
    lastReason = reason || 'หยุดแล้ว';
    renderInfo();
  }

  function frame() {
    if (!active) return;
    const game = gameNow();
    const player = game && game.player;
    const target = resolveTarget();
    if (!game || !player || !game.input || game.paused) return stop('หยุดอัตโนมัติ: เกม pause หรือข้อมูลเกมไม่พร้อม');
    if (!target) return stop('หยุดอัตโนมัติ: ไม่พบ NPC เป้าหมาย');
    if (String(game.mapId) !== target.mapId) return stop('หยุดอัตโนมัติ: เปลี่ยนแผนที่');

    const distance = Math.hypot(target.x - player.x, target.y - player.y);
    if (!Number.isFinite(distance)) return stop('หยุดอัตโนมัติ: พิกัดไม่ถูกต้อง');
    if (distance <= ARRIVE_DISTANCE) return stop('ถึงระยะ NPC แล้ว');

    const now = performance.now();
    if (!progressAnchor) {
      progressAnchor = { x: player.x, y: player.y };
      progressSince = now;
    } else {
      const progress = Math.hypot(player.x - progressAnchor.x, player.y - progressAnchor.y);
      if (progress >= STUCK_PROGRESS_DISTANCE) {
        progressAnchor = { x: player.x, y: player.y };
        progressSince = now;
      } else if (now - progressSince >= STUCK_CHECK_MS && now - lastClickAt >= STUCK_CHECK_MS) {
        // ถ้าไม่คืบหน้า ให้คำนวณตำแหน่งเป้าหมายจากกล้องปัจจุบันแล้วคลิกใหม่
        clickWorldPoint(target.x, target.y);
        progressAnchor = { x: player.x, y: player.y };
        progressSince = now;
      }
    }
    renderInfo();
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    stop('เริ่มการทดสอบใหม่');
    const game = gameNow();
    const target = resolveTarget();
    if (!game || !game.player || !game.input || game.paused || !target) {
      lastReason = 'เริ่มไม่ได้: เกมไม่พร้อมหรือไม่พบ NPC';
      renderInfo();
      return false;
    }
    active = true;
    clickCount = 0;
    lastClickAt = 0;
    progressAnchor = { x: game.player.x, y: game.player.y };
    progressSince = performance.now();
    if (!clickWorldPoint(target.x, target.y)) {
      active = false;
      renderInfo();
      return false;
    }
    rafId = requestAnimationFrame(frame);
    renderInfo();
    return true;
  }

  function renderInfo() {
    const game = gameNow();
    const player = game && game.player;
    const target = resolveTarget();
    const distance = player && target ? Math.hypot(target.x - player.x, target.y - player.y) : null;
    info.textContent = [
      'สถานะ: ' + (active ? 'กำลังเดินด้วย Mouse' : 'หยุด'),
      'ผลล่าสุด: ' + lastReason,
      'Player: ' + (player ? Number(player.x).toFixed(1) + ', ' + Number(player.y).toFixed(1) : '—'),
      'Target: ' + (target ? target.name + ' (' + target.x.toFixed(1) + ', ' + target.y.toFixed(1) + ')' : '—'),
      'Distance: ' + (Number.isFinite(distance) ? distance.toFixed(1) : '—'),
      'จำนวนคลิก: ' + clickCount,
      'Camera: ' + (game && game.cam ? Number(game.cam.x).toFixed(1) + ', ' + Number(game.cam.y).toFixed(1) : '—'),
      'Scale: ' + (game && Number.isFinite(game.scale) ? game.scale : '—'),
      'Targets scanned: ' + candidates.length
    ].join('\n');
    startBtn.disabled = active || !target;
    startBtn.style.opacity = startBtn.disabled ? '.5' : '1';
  }

  targetSelect.addEventListener('change', () => {
    selectedKey = targetSelect.value;
    renderInfo();
  });
  startBtn.addEventListener('click', start);
  stopBtn.addEventListener('click', () => stop('หยุดด้วยปุ่ม STOP'));
  closeBtn.addEventListener('click', () => {
    if (active) stop('หยุดเมื่อซ่อนแผง');
    panel.style.display = 'none';
  });

  const api = {
    start,
    stop,
    status() { return { active, targetId: selectedKey, reason: lastReason, clickCount }; }
  };
  Object.defineProperty(window, API_KEY, { value: api, configurable: true });

  scanTargets();
  setInterval(() => { if (panel.style.display !== 'none') scanTargets(); }, REFRESH_MS);
  setInterval(renderInfo, 250);
  console.info('[NightCamp Helper] Phase 3D Mouse Navigation TEST v0.1.0 loaded. This is an isolated experiment; WASD Phase 3D remains unchanged.');
})();
