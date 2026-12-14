// ==UserScript==
// @name         NightCamp Helper - Phase 3D Navigation Engine
// @namespace    nightcamp-helper
// @version      0.2.0
// @description  ระบบนำทางกลางแบบทดลอง ส่ง WASD KeyboardEvent ให้ game held-set
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.self !== window.top) return;

  const ROOT_ID = 'nc-helper-p3d-navigation';
  const API_KEY = '__ncHelperNavigation';
  if (window[API_KEY] || document.getElementById(ROOT_ID)) return;

  const REFRESH_MS = 500;
  const MAX_DEPTH = 4;
  const MAX_OBJECTS = 700;
  const TEST_LIMIT_MS = 1200;
  const ARRIVE_DISTANCE = 55;
  const providers = new Map();
  let candidates = [];
  let selectedKey = '';
  let active = false;
  let startedAt = 0;
  let rafId = 0;
  let activeProvider = '';
  let activeTargetId = '';
  let lastReason = 'พร้อมทดสอบ';
  let lastVector = { x: 0, y: 0 };
  let lastMap = '';

  const $ = (tag, css, text) => {
    const node = document.createElement(tag);
    if (css) node.style.cssText = css;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const panel = $('section',
    'position:fixed;z-index:2147483646;right:12px;top:190px;width:min(350px,calc(100vw - 24px));' +
    'max-height:60vh;display:flex;flex-direction:column;background:#151821;color:#e8edf5;' +
    'border:1px solid #394253;border-radius:10px;box-shadow:0 10px 32px #0009;' +
    'font:12px/1.5 system-ui,Segoe UI,sans-serif;');
  panel.id = ROOT_ID;

  const head = $('div',
    'display:flex;align-items:center;gap:8px;padding:9px 10px;background:#222a38;border-radius:10px 10px 0 0;');
  const title = $('strong', 'flex:1', 'NightCamp · Navigation 3D');
  const closeBtn = $('button', '', 'ซ่อน');
  head.append(title, closeBtn);
  panel.appendChild(head);

  const body = $('div', 'padding:10px;overflow:auto;display:grid;gap:8px;');
  panel.appendChild(body);

  const status = $('div',
    'padding:8px;border:1px solid #394253;border-radius:7px;background:#1b2230;',
    'กำลังรอข้อมูลเกม...');
  body.appendChild(status);

  const targetLabel = $('label', 'display:grid;gap:4px;color:#aebbd0;');
  targetLabel.appendChild(document.createTextNode('เป้าหมายที่สแกนพบ'));
  const targetSelect = $('select',
    'width:100%;padding:8px;border-radius:6px;border:1px solid #46536a;background:#202a3a;color:#fff;font:inherit;');
  targetLabel.appendChild(targetSelect);
  body.appendChild(targetLabel);

  const info = $('pre',
    'white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:8px;border-radius:7px;' +
    'background:#10151e;color:#cbd5e1;font:11px/1.5 ui-monospace,Consolas,monospace;',
    'รอข้อมูล...');
  body.appendChild(info);

  const actions = $('div', 'display:grid;grid-template-columns:1fr 1fr;gap:7px;');
  const startBtn = $('button',
    'padding:9px;border:1px solid #397b58;border-radius:7px;background:#17452e;color:#fff;font:inherit;cursor:pointer;',
    'ทดสอบเดิน 1.2 วินาที');
  const stopBtn = $('button',
    'padding:9px;border:1px solid #9b4b4b;border-radius:7px;background:#542525;color:#fff;font:inherit;cursor:pointer;',
    'STOP');
  actions.append(startBtn, stopBtn);
  body.appendChild(actions);

  const note = $('div', 'color:#9eabc0;font-size:11px;',
    'โหมดทดลอง: ควบคุมผ่าน WASD KeyboardEvent ตามเป้าหมายสด ยังไม่มีระบบหลบสิ่งกีดขวาง / A*. กด STOP เพื่อปล่อยปุ่มทันที');
  body.appendChild(note);
  document.documentElement.appendChild(panel);

  function gameNow() {
    return window.__nc && window.__nc.game || null;
  }

  function scanNpcTargets() {
    const game = gameNow();
    const world = game && game.world;
    const player = game && game.player;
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
      const candidate = Number.isFinite(x) && Number.isFinite(y) &&
        (npcFlag || namedAlly || (pathHint && (typeof name === 'string' || kind === 'ally')));

      if (candidate) {
        found.push({
          key: path,
          name: typeof name === 'string' && name ? name : path.split('.').pop(),
          kind: kind == null ? '—' : String(kind),
          x, y, ref: obj,
          mapId: String(game.mapId == null ? 'unknown' : game.mapId),
          distance: player && Number.isFinite(player.x) && Number.isFinite(player.y)
            ? Math.hypot(x - player.x, y - player.y) : null
        });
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
        } else {
          walk(value, path + '.' + key, depth + 1);
        }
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
      targetSelect.appendChild(option);
    }
    if (candidates.some(item => item.key === old)) {
      targetSelect.value = old;
      selectedKey = old;
    } else if (candidates.length) {
      selectedKey = candidates[0].key;
      targetSelect.value = selectedKey;
    } else {
      selectedKey = '';
      const option = $('option', '', 'ยังไม่พบเป้าหมาย');
      option.value = '';
      targetSelect.appendChild(option);
    }
    renderInfo();
  }

  function resolveNpcTarget(id) {
    const item = candidates.find(x => x.key === id);
    if (!item || !item.ref) return null;
    const game = gameNow();
    if (!game || String(game.mapId) !== item.mapId) return null;
    const x = item.ref.x, y = item.ref.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { id, name: item.name, x, y, mapId: item.mapId };
  }

  // Navigation engine accepts provider-resolved targets. A later party phase can
  // register its own provider without changing the movement loop.
  providers.set('npc', {
    label: 'NPC / Ally ใน game.world',
    resolve: resolveNpcTarget
  });

  const movementKeys = new Set();

  function sendKey(code, down) {
    const key = code === 'KeyW' ? 'w' : code === 'KeyA' ? 'a' : code === 'KeyS' ? 's' : 'd';
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {
      key, code, bubbles: true, cancelable: true
    }));
  }

  function setMovementVector(mx, my) {
    const wanted = new Set();
    if (my < 0) wanted.add('KeyW');
    if (my > 0) wanted.add('KeyS');
    if (mx < 0) wanted.add('KeyA');
    if (mx > 0) wanted.add('KeyD');
    for (const code of movementKeys) {
      if (!wanted.has(code)) {
        sendKey(code, false);
        movementKeys.delete(code);
      }
    }
    for (const code of wanted) {
      if (!movementKeys.has(code)) {
        sendKey(code, true);
        movementKeys.add(code);
      }
    }
  }

  function releaseMovementKeys() {
    for (const code of Array.from(movementKeys)) {
      sendKey(code, false);
      movementKeys.delete(code);
    }
  }

  function stop(reason) {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    releaseMovementKeys();
    const game = gameNow();
    const input = game && game.input;
    if (input && typeof input === 'object') {
      try { input.mx = 0; input.my = 0; } catch (_) {}
    }
    active = false;
    activeProvider = '';
    activeTargetId = '';
    lastVector = { x: 0, y: 0 };
    lastReason = reason || 'หยุดแล้ว';
    renderInfo();
  }

  function frame() {
    if (!active) return;
    const game = gameNow();
    const player = game && game.player;
    const input = game && game.input;
    if (!game || !player || !input || game.paused) return stop('หยุดอัตโนมัติ: เกมหยุด / ไม่มี player / input');
    if (performance.now() - startedAt >= TEST_LIMIT_MS) return stop('ครบเวลาทดลอง 1.2 วินาทีแล้ว');

    const provider = providers.get(activeProvider);
    const target = provider && provider.resolve(activeTargetId);
    if (!target) return stop('หยุดอัตโนมัติ: หาเป้าหมายไม่พบ');
    if (String(game.mapId) !== target.mapId) return stop('หยุดอัตโนมัติ: เปลี่ยนแผนที่');

    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(distance)) return stop('หยุดอัตโนมัติ: พิกัดไม่ถูกต้อง');
    if (distance <= ARRIVE_DISTANCE) return stop('ถึงระยะเป้าหมายแล้ว');

    const mx = Math.sign(dx);
    const my = Math.sign(dy);
    setMovementVector(mx, my);
    lastVector = { x: mx, y: my };
    renderInfo();
    rafId = requestAnimationFrame(frame);
  }

  function start(providerId, targetId) {
    stop('เริ่มการทดสอบใหม่');
    const game = gameNow();
    if (!game || !game.player || !game.input || game.paused) {
      lastReason = 'เริ่มไม่ได้: เกมยังไม่พร้อมหรือกำลัง pause';
      renderInfo();
      return false;
    }
    const provider = providers.get(providerId);
    const target = provider && provider.resolve(targetId);
    if (!target) {
      lastReason = 'เริ่มไม่ได้: ไม่พบเป้าหมายที่เลือก';
      renderInfo();
      return false;
    }
    active = true;
    activeProvider = providerId;
    activeTargetId = targetId;
    startedAt = performance.now();
    lastReason = 'กำลังทดสอบเดินแบบเส้นตรง';
    rafId = requestAnimationFrame(frame);
    renderInfo();
    return true;
  }

  function renderInfo() {
    const game = gameNow();
    const player = game && game.player;
    const target = selectedKey ? resolveNpcTarget(selectedKey) : null;
    const input = game && game.input;
    const distance = player && target
      ? Math.hypot(target.x - player.x, target.y - player.y) : null;
    info.textContent = [
      'สถานะ: ' + (active ? 'กำลังทดสอบ' : 'หยุด'),
      'ผลล่าสุด: ' + lastReason,
      'Map: ' + (game ? String(game.mapId) : '—'),
      'Player: ' + (player ? Number(player.x).toFixed(1) + ', ' + Number(player.y).toFixed(1) : '—'),
      'Target: ' + (target ? target.name + ' (' + target.x.toFixed(1) + ', ' + target.y.toFixed(1) + ')' : '—'),
      'Distance: ' + (Number.isFinite(distance) ? distance.toFixed(1) : '—'),
      'input.mx/my: ' + (input ? Number(input.mx).toFixed(3) + ', ' + Number(input.my).toFixed(3) : '—'),
      'Vector sent: ' + lastVector.x.toFixed(3) + ', ' + lastVector.y.toFixed(3),
      'Targets scanned: ' + candidates.length
    ].join('\n');
    startBtn.disabled = active || !target;
    startBtn.style.opacity = startBtn.disabled ? '.5' : '1';
  }

  targetSelect.addEventListener('change', () => {
    selectedKey = targetSelect.value;
    renderInfo();
  });
  startBtn.addEventListener('click', () => {
    if (selectedKey) start('npc', selectedKey);
  });
  stopBtn.addEventListener('click', () => stop('หยุดด้วยปุ่ม STOP'));
  closeBtn.addEventListener('click', () => {
    if (active) stop('หยุดเมื่อซ่อนแผง');
    panel.style.display = 'none';
  });

  const api = {
    registerProvider(id, label, resolve) {
      if (typeof id !== 'string' || !id || typeof resolve !== 'function') return false;
      providers.set(id, { label: String(label || id), resolve });
      return true;
    },
    start,
    stop,
    status() {
      return { active, provider: activeProvider, targetId: activeTargetId, reason: lastReason, vector: { ...lastVector } };
    }
  };
  Object.defineProperty(window, API_KEY, { value: api, configurable: true });

  scanNpcTargets();
  setInterval(() => {
    if (panel.style.display !== 'none') scanNpcTargets();
  }, REFRESH_MS);
  setInterval(renderInfo, 250);
  console.info('[NightCamp Helper] Phase 3D Navigation Engine v0.2.0 loaded. Movement uses synthetic WASD key events; test is time-limited to 1.2s.');
})();