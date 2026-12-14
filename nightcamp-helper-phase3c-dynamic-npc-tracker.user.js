// ==UserScript==
// @name         NightCamp Helper - Phase 3C Dynamic NPC Tracker
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  ค้นหาและติดตามตำแหน่ง NPC จาก game.world แบบไดนามิก โดยไม่ฝังพิกัด
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.self !== window.top) return;

  const ROOT_ID = 'nc-helper-p3c-npc';
  const BOOT_KEY = '__ncHelperP3CNpcBoot';
  if (window[BOOT_KEY] || document.getElementById(ROOT_ID)) return;
  window[BOOT_KEY] = true;

  const REFRESH_MS = 500;
  const MAX_DEPTH = 4;
  const MAX_OBJECTS = 700;
  const previous = new Map();
  let latest = [];
  let paused = false;
  let lastMap = '';

  const el = (tag, css, text) => {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  const panel = el('section',
    'position:fixed;z-index:2147483646;right:12px;top:300px;width:min(360px,calc(100vw - 24px));' +
    'max-height:55vh;display:flex;flex-direction:column;background:#151821;color:#e8edf5;' +
    'border:1px solid #394253;border-radius:10px;box-shadow:0 10px 32px #0009;' +
    'font:12px/1.45 system-ui,Segoe UI,sans-serif;');
  panel.id = ROOT_ID;
  const head = el('div',
    'display:flex;align-items:center;gap:6px;padding:9px;background:#222a38;border-radius:10px 10px 0 0;');
  const title = el('strong', 'flex:1', 'NightCamp · NPC Tracker');
  const pauseBtn = el('button', '', 'Pause');
  const copyBtn = el('button', '', 'Copy');
  const refreshBtn = el('button', '', 'Refresh');
  [pauseBtn, copyBtn, refreshBtn].forEach(b => {
    b.style.cssText = 'border:1px solid #46536a;background:#293448;color:#f3f6fb;border-radius:6px;padding:4px 7px;cursor:pointer;font:inherit;';
  });
  head.append(title, pauseBtn, copyBtn, refreshBtn);
  panel.appendChild(head);
  const status = el('div',
    'padding:7px 10px;color:#9eabc0;border-bottom:1px solid #30394a;',
    'กำลังรอข้อมูลเกม...');
  panel.appendChild(status);
  const body = el('div', 'padding:8px 10px;overflow:auto;');
  panel.appendChild(body);
  document.documentElement.appendChild(panel);

  function roleFor(path, obj) {
    const s = (path + ' ' + String(obj.name || '') + ' ' + Object.keys(obj).join(' ')).toLowerCase();
    if (/forge|blacksmith|smith|ช่าง|ตีเหล็ก/.test(s)) return 'ช่าง / Forge';
    if (/cook|alchemist|alchemy|คราฟ|ปรุง|หม้อ/.test(s)) return 'คราฟต์ / Cook';
    if (/shop|merchant|store|ร้าน|ขาย/.test(s)) return 'ร้านค้า / Shop';
    if (/teleport|portal|warp|วาร์ป/.test(s)) return 'วาร์ป / Teleport';
    return 'NPC / Ally';
  }

  function scan() {
    const game = window.__nc && window.__nc.game;
    const world = game && game.world;
    const player = game && game.player;
    if (!world || typeof world !== 'object') {
      latest = [];
      status.textContent = 'ยังไม่พบ game.world · รอเกมพร้อม';
      render();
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
          role: roleFor(path, obj),
          kind: kind == null ? '—' : String(kind),
          x, y,
          dead: !!obj.dead,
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
          const limit = Math.min(value.length, 80);
          for (let i = 0; i < limit && visited < MAX_OBJECTS; i++) {
            walk(value[i], path + '.' + key + '[' + i + ']', depth + 1);
          }
        } else {
          walk(value, path + '.' + key, depth + 1);
        }
        if (visited >= MAX_OBJECTS) break;
      }
    }

    walk(world, 'game.world', 0);

    // De-duplicate by object path while keeping the latest live coordinates.
    const unique = new Map();
    for (const item of found) unique.set(item.key, item);
    latest = Array.from(unique.values()).sort((a, b) => a.key.localeCompare(b.key));

    const mapId = String(game.mapId == null ? 'unknown' : game.mapId);
    if (mapId !== lastMap) {
      previous.clear();
      lastMap = mapId;
    }
    for (const item of latest) {
      const old = previous.get(item.key);
      item.moved = !!old && (old.x !== item.x || old.y !== item.y);
      previous.set(item.key, { x: item.x, y: item.y });
    }
    status.textContent = 'Map: ' + mapId + ' · พบ ' + latest.length +
      ' NPC candidate · scan ' + visited + ' objects · อัปเดตทุก ' + REFRESH_MS + ' ms';
    render();
  }

  function render() {
    body.replaceChildren();
    if (!latest.length) {
      body.appendChild(el('div', 'color:#aebbd0;padding:8px 2px;',
        'ยังไม่พบ NPC ที่มีพิกัดและตัวบ่งชี้ NPC/Ally ในขอบเขตสแกน'));
      return;
    }
    for (const npc of latest) {
      const card = el('div',
        'padding:8px;margin-bottom:7px;background:#0d1119;border:1px solid #30394a;border-radius:7px;');
      const top = el('div', 'display:flex;gap:6px;align-items:center;');
      top.appendChild(el('strong', 'flex:1', npc.name));
      if (npc.moved) top.appendChild(el('span', 'color:#ffd166;font-size:10px;', 'MOVED'));
      if (npc.dead) top.appendChild(el('span', 'color:#ff8b8b;font-size:10px;', 'DEAD'));
      card.appendChild(top);
      card.appendChild(el('div', 'color:#9eabc0;margin-top:3px;', npc.role + ' · ' + npc.kind));
      card.appendChild(el('div', 'margin-top:4px;font-family:ui-monospace,monospace;',
        'X ' + npc.x.toFixed(1) + ' · Y ' + npc.y.toFixed(1) +
        (npc.distance == null ? '' : ' · ระยะ ' + npc.distance.toFixed(1))));
      card.appendChild(el('div', 'color:#77869d;font-size:10px;margin-top:3px;overflow-wrap:anywhere;',
        npc.key));
      body.appendChild(card);
    }
  }

  function exportText() {
    const game = window.__nc && window.__nc.game;
    return [
      'NIGHTCAMP DYNAMIC NPC TRACKER',
      'mapId: ' + (game ? game.mapId : 'unknown'),
      'player: ' + (game && game.player ? 'x=' + game.player.x + ', y=' + game.player.y : 'unavailable'),
      'found: ' + latest.length,
      '',
      ...latest.map(n => [
        'name: ' + n.name,
        'role: ' + n.role,
        'path: ' + n.key,
        'kind: ' + n.kind,
        'x: ' + n.x,
        'y: ' + n.y,
        'distance: ' + (n.distance == null ? 'unknown' : n.distance.toFixed(2)),
        'moved: ' + !!n.moved,
        'dead: ' + !!n.dead
      ].join('\n'))
    ].join('\n\n');
  }

  async function copyData() {
    const value = exportText();
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = 'คัดลอกข้อมูล NPC แล้ว';
    } catch (_) {
      const area = el('textarea', 'position:fixed;left:-9999px;top:0;');
      area.value = value;
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        status.textContent = 'คัดลอกข้อมูล NPC แล้ว';
      } catch (e) {
        status.textContent = 'คัดลอกไม่สำเร็จ · เลือกข้อความจาก Preview ไม่ได้';
      }
      area.remove();
    }
  }

  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
    if (!paused) scan();
    else status.textContent = 'หยุดติดตามชั่วคราว';
  });
  refreshBtn.addEventListener('click', scan);
  copyBtn.addEventListener('click', copyData);

  // Poll live references; coordinates are never cached as navigation targets.
  scan();
  window.setInterval(() => { if (!paused) scan(); }, REFRESH_MS);
  console.info('[NightCamp Helper] Phase 3C Dynamic NPC Tracker loaded. Read-only; no movement or game actions.');
})();