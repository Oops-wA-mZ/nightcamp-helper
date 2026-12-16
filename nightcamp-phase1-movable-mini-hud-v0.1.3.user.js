// ==UserScript==
// @name         NightCamp Helper - Phase 1 (Read-only HUD)
// @namespace    nightcamp-helper
// @version      0.1.3
// @description  แผงลอยอ่านค่าอย่างเดียว: HP/SP/ยา/กระเป๋า/พิกัด/ออนไลน์ + ตรวจว่าเกมยังเดินตอนแท็บถูกซ่อน (ไม่ควบคุมเกม ไม่ยิง event ใดๆ)
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // HUD ทั้งหมดทำงานเฉพาะเอกสารหลัก ไม่สร้างซ้ำใน iframe
  if (window.self !== window.top) return;

  // ป้องกันการเริ่มซ้ำใน frame เดียวกัน
  const BOOT_KEY = '__ncHelperP1BootState';
  if (window[BOOT_KEY] || document.getElementById('nc-helper-p1')) return;
  window[BOOT_KEY] = 'waiting';

  function waitForGameReady() {
    let stableReadyCount = 0;
    const REQUIRED_STABLE_CHECKS = 3;
    const CHECK_INTERVAL_MS = 500;

    function check() {
      if (document.getElementById('nc-helper-p1')) {
        window[BOOT_KEY] = 'started';
        return;
      }

      const g = window.__nc && window.__nc.game;
      const p = g && g.player;
      const canvas = document.querySelector('canvas#view');
      const online = window.__ncOnline;
      const socket = online && online.O && online.O.socket;
      const rect = canvas && canvas.getBoundingClientRect();

      const ready = !!(
        document.body && g && p &&
        g.mapId !== undefined &&
        Number.isFinite(p.x) && Number.isFinite(p.y) &&
        canvas && canvas.isConnected &&
        canvas.width > 0 && canvas.height > 0 &&
        rect && rect.width > 0 && rect.height > 0 &&
        online && online.ready === true &&
        online.O && online.O.status === 'online' &&
        socket && socket.open === true
      );

      stableReadyCount = ready ? stableReadyCount + 1 : 0;
      if (stableReadyCount >= REQUIRED_STABLE_CHECKS) {
        initializeHelper();
        return;
      }
      window.setTimeout(check, CHECK_INTERVAL_MS);
    }
    check();
  }

  function initializeHelper() {
    if (document.getElementById('nc-helper-p1')) return;

    // ป้องกัน HUD ซ้ำระหว่าง same-origin frames
    let root = window;
    try {
      root = window.top;
      void root.document;
    } catch (e) {
      root = window;
    }
    const OWNER_KEY = '__ncHelperP1Owner';
    if (root[OWNER_KEY] && root[OWNER_KEY] !== window) {
      window[BOOT_KEY] = 'duplicate-frame';
      return;
    }
    root[OWNER_KEY] = window;

  const STORE_KEY = 'ncHelper.p1';
  const LOG_MAX = 40;
  const FROZEN_MS = 3000;

  // ---------- state ----------
  const ui = { collapsed: false, left: null, top: 12, markers: false };
  try { Object.assign(ui, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ignore */ }
  const saveUi = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(ui)); } catch (e) { /* ignore */ } };

  const logLines = [];
  const stamp = () => new Date().toLocaleTimeString('en-GB');
  function pushLog(msg) {
    logLines.push(stamp() + '  ' + msg);
    if (logLines.length > LOG_MAX) logLines.shift();
    renderLog();
  }

  // ---------- helpers ----------
  const getG = () => (window.__nc && window.__nc.game) || null;
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : (d === undefined ? 0 : d));
  const fmt = (v) => Math.round(num(v)).toLocaleString('en-US');
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  function el(tag, style, text) {
    const e = document.createElement(tag);
    if (style) e.style.cssText = style;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // ---------- panel ----------
  const panel = el('div',
    'position:fixed;z-index:2147483647;width:285px;font:12px/1.45 system-ui,"Segoe UI",Tahoma,sans-serif;' +
    'color:#e8e8ee;background:rgba(18,18,24,.93);border:1px solid #3a3a4a;border-radius:10px;' +
    'box-shadow:0 6px 24px rgba(0,0,0,.45);user-select:none;overflow:hidden;transition:width .15s,border-radius .15s;');
  panel.id = 'nc-helper-p1';

  const header = el('div',
    'display:flex;align-items:center;justify-content:space-between;padding:6px 10px;cursor:move;' +
    'background:#26263a;border-radius:10px 10px 0 0;font-weight:600;');
  const headerTitle = el('span', 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', 'NC Helper · ระยะ 1 (อ่านอย่างเดียว)');
  header.appendChild(headerTitle);
  const toggleBtn = el('button',
    'background:none;border:0;color:#e8e8ee;font-size:16px;cursor:pointer;padding:0 4px;flex:0 0 auto;', '−');
  header.appendChild(toggleBtn);
  panel.appendChild(header);

  const body = el('div', 'padding:8px 10px;');
  panel.appendChild(body);

  const rows = {};
  function addRow(key, label) {
    const r = el('div', 'display:flex;justify-content:space-between;gap:8px;padding:1px 0;');
    r.appendChild(el('span', 'color:#9aa0b4;white-space:nowrap;', label));
    const val = el('span', 'text-align:right;word-break:break-word;', '-');
    r.appendChild(val);
    body.appendChild(r);
    rows[key] = val;
  }
  function addBar(key, label, color) {
    const wrap = el('div', 'margin:3px 0;');
    const top = el('div', 'display:flex;justify-content:space-between;');
    top.appendChild(el('span', 'color:#9aa0b4;', label));
    const txt = el('span', '', '-');
    top.appendChild(txt);
    const track = el('div', 'height:8px;background:#2b2b3a;border-radius:4px;overflow:hidden;margin-top:2px;');
    const fill = el('div', 'height:100%;width:0%;background:' + color + ';transition:width .2s;');
    track.appendChild(fill);
    wrap.appendChild(top);
    wrap.appendChild(track);
    body.appendChild(wrap);
    rows[key] = { txt, fill };
  }

  addRow('conn', 'การเชื่อมต่อ');
  addRow('map', 'แมพ');
  addRow('pos', 'พิกัด');
  addRow('state', 'สถานะตัวละคร');
  addBar('hp', 'HP', '#e5484d');
  addBar('sp', 'SP', '#3b82f6');
  addRow('potHp', 'ยาแดง เล็ก/กลาง/ใหญ่');
  addRow('potSp', 'ยาฟ้า เล็ก/กลาง/ใหญ่');
  addRow('coins', 'เหรียญ');
  addRow('bag', 'กระเป๋า');
  addRow('shop', 'ลุงโกโก้');
  addRow('warp', 'วาร์ปใกล้สุด');
  addRow('loop', 'ลูปเกม');
  addRow('tab', 'แท็บ');

  const ctrl = el('div', 'margin-top:6px;display:flex;flex-direction:column;gap:5px;');
  const mkLabel = el('label', 'display:flex;gap:6px;align-items:center;cursor:pointer;');
  const mkBox = el('input');
  mkBox.type = 'checkbox';
  mkBox.checked = !!ui.markers;
  mkLabel.appendChild(mkBox);
  mkLabel.appendChild(el('span', '', 'แสดงจุดตรวจตำแหน่งบนจอ (ตัวเรา/ลุงโกโก้/วาร์ป)'));
  const actionRow = el('div','display:flex;gap:6px;');
  const startBtn = el('button','flex:1;background:#238636;border:0;color:#fff;border-radius:6px;padding:6px 8px;cursor:pointer;','▶ เริ่ม');
  const stopBtn = el('button','flex:1;background:#b42318;border:0;color:#fff;border-radius:6px;padding:6px 8px;cursor:pointer;','■ หยุด');
  const copyBtn = el('button',
    'background:#2f6fed;border:0;color:#fff;border-radius:6px;padding:6px 8px;cursor:pointer;',
    'คัดลอก');
  const statusLine = el('div','font-weight:600;color:#ffb454;','สถานะ: หยุดอยู่');
  const logBox = el('div',
    'max-height:90px;overflow:auto;background:#101018;border-radius:6px;padding:4px 6px;font:11px/1.4 Consolas,monospace;color:#b8bccb;user-select:text;');
  actionRow.appendChild(startBtn); actionRow.appendChild(stopBtn);
  ctrl.appendChild(statusLine); ctrl.appendChild(actionRow);
  ctrl.appendChild(copyBtn); ctrl.appendChild(mkLabel); ctrl.appendChild(logBox);
  body.appendChild(ctrl);

  function renderLog() {
    logBox.textContent = logLines.slice(-8).join('\n') || '(ยังไม่มีเหตุการณ์)';
    logBox.scrollTop = logBox.scrollHeight;
  }

  function applyPos() {
    const w = panel.offsetWidth || 285;
    if (ui.left === null) ui.left = Math.max(8, window.innerWidth - w - 12);
    ui.left = Math.min(Math.max(0, ui.left), Math.max(0, window.innerWidth - 60));
    ui.top = Math.min(Math.max(0, ui.top), Math.max(0, window.innerHeight - 30));
    panel.style.left = ui.left + 'px';
    panel.style.top = ui.top + 'px';
    body.style.display = ui.collapsed ? 'none' : 'block';
    toggleBtn.textContent = ui.collapsed ? '+' : '–';
  }

  toggleBtn.addEventListener('click', () => { ui.collapsed = !ui.collapsed; applyPos(); saveUi(); });
  mkBox.addEventListener('change', () => { ui.markers = mkBox.checked; saveUi(); if (!ui.markers) hideMarkers(); });

  // drag
  (function () {
    let sx, sy, ox, oy, dragging = false, moved = false;
    header.style.touchAction = 'none';
    header.addEventListener('pointerdown', (e) => {
      if (!ui.collapsed && e.target === toggleBtn) return;
      dragging = true; moved = false; sx = e.clientX; sy = e.clientY; ox = ui.left; oy = ui.top;
      try { header.setPointerCapture(e.pointerId); } catch (_) {}
    });
    header.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      ui.left = ox + dx;
      ui.top = oy + dy;
      applyPos();
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      if (moved) { suppressToggleClick = true; saveUi(); }
    };
    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);
  })();

  // ---------- on-screen markers (ตรวจสูตรแปลงพิกัดโลก -> หน้าจอ) ----------
  const markerLayer = el('div', 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483646;pointer-events:none;');
  document.documentElement.appendChild(markerLayer);
  const markers = {};
  function marker(key, color, text) {
    if (markers[key]) return markers[key];
    const d = el('div', 'position:fixed;pointer-events:none;transform:translate(-50%,-50%);');
    d.appendChild(el('div', 'width:26px;height:26px;border:2px solid ' + color + ';border-radius:50%;box-sizing:border-box;'));
    d.appendChild(el('div',
      'position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;background:' + color + ';border-radius:50%;'));
    d.appendChild(el('div',
      'position:absolute;left:30px;top:-2px;white-space:nowrap;font:11px system-ui;color:' + color + ';text-shadow:0 0 3px #000,0 0 3px #000;', text));
    markerLayer.appendChild(d);
    markers[key] = d;
    return d;
  }
  function hideMarkers() { Object.keys(markers).forEach((k) => { markers[k].style.display = 'none'; }); }
  function placeMarker(key, color, text, g, canvas, wx, wy) {
    const d = marker(key, color, text);
    const r = canvas.getBoundingClientRect();
    const sx = r.left + (wx - g.cam.x) * g.scale;
    const sy = r.top + (wy - g.cam.y) * g.scale;
    const inside = sx >= -30 && sy >= -30 && sx <= window.innerWidth + 30 && sy <= window.innerHeight + 30;
    d.style.display = inside ? 'block' : 'none';
    d.style.left = sx + 'px';
    d.style.top = sy + 'px';
  }

  // ---------- diagnostics (whitelist เท่านั้น ห้ามใส่โทเค็น/ข้อมูลผู้เล่นอื่น) ----------
  function bagInfo(p) {
    const bag = Array.isArray(p && p.bag) ? p.bag : [];
    const grades = {};
    let locked = 0;
    bag.forEach((i) => { if (i && i.rl) locked++; const k = 'g' + (i && i.g); grades[k] = (grades[k] || 0) + 1; });
    return { len: bag.length, rlTrue: locked, grades };
  }
  function diag() {
    const g = getG();
    const c = document.querySelector('canvas#view');
    const r = c && c.getBoundingClientRect();
    const p = g && g.player;
    const on = window.__ncOnline;
    const O = on && on.O;
    return {
      origin: location.origin,
      ua: navigator.userAgent,
      hidden: document.hidden,
      visibility: document.visibilityState,
      window: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio },
      canvas: c ? { w: c.width, h: c.height, cssW: r.width, cssH: r.height, left: r.left, top: r.top } : null,
      game: g ? {
        mapId: g.mapId, zoneName: g.zoneName, scale: g.scale, vw: g.vw, vh: g.vh, dpr: g.dpr,
        cam: g.cam ? { x: g.cam.x, y: g.cam.y } : null, frameRate: g.frameRate, time: g.time, paused: g.paused,
      } : null,
      player: p ? {
        x: p.x, y: p.y, moving: p.moving, dead: p.dead, hp: p.hp, maxHp: p.maxHp, sp: p.sp, maxSp: p.maxSp,
        potions: p.potions, potionsM: p.potionsM, potionsL: p.potionsL,
        spPotions: p.spPotions, spPotionsM: p.spPotionsM, spPotionsL: p.spPotionsL,
        coins: p.coins, bag: bagInfo(p), bagExtra: typeof p.bagExtra === 'object' ? '[object]' : p.bagExtra,
        combat: p.combat, lastFight: p.lastFight,
      } : null,
      online: { ready: !!(on && on.ready), status: O && O.status, socketOpen: !!(O && O.socket && O.socket.open) },
      log: logLines.slice(),
    };
  }
  let running = false;
  let monitorTimer = null;
  function setRunning(on) {
    running = !!on;
    if (monitorTimer) { clearInterval(monitorTimer); monitorTimer = null; }
    if (running) {
      lastTick = Date.now();
      lastAdvance = Date.now();
      monitorTimer = setInterval(() => {
        try { tick(); }
        catch (e) { rows.conn.textContent = 'error: ' + e.message; }
      }, 250);
      statusLine.textContent = 'สถานะ: กำลังทำงาน';
      statusLine.style.color = '#7ee787';
      pushLog('ผู้ใช้กดเริ่มตรวจสอบ');
    } else {
      statusLine.textContent = 'สถานะ: หยุดอยู่';
      statusLine.style.color = '#ffb454';
      pushLog('ผู้ใช้กดหยุดตรวจสอบ');
    }
  }
  startBtn.addEventListener('click', () => { if (!running) setRunning(true); });
  stopBtn.addEventListener('click', () => { if (running) setRunning(false); });
  copyBtn.addEventListener('click', async () => {
    const text = JSON.stringify(diag(), null, 2);
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; }
    catch (e) {
      const t = document.createElement('textarea');
      t.value = text; document.body.appendChild(t); t.select();
      try { copied = document.execCommand('copy'); } catch (e2) { copied = false; }
      t.remove();
    }
    copyBtn.textContent = copied ? 'คัดลอกแล้ว ✓' : 'คัดลอกไม่สำเร็จ';
    setTimeout(() => { copyBtn.textContent = 'คัดลอก'; }, 1800);
  });

  // ---------- liveness tracking ----------
  let lastSig = '';
  let lastAdvance = Date.now();
  let wasFrozen = false;
  let lastTick = Date.now();
  let prevConn = '';

  document.addEventListener('visibilitychange', () => pushLog('แท็บ ' + (document.hidden ? 'ถูกซ่อน/ย่อ' : 'กลับมาเห็น')));
  window.addEventListener('online', () => pushLog('เบราว์เซอร์: กลับมาออนไลน์'));
  window.addEventListener('offline', () => pushLog('เบราว์เซอร์: หลุดอินเทอร์เน็ต'));

  function setBar(bar, cur, max) {
    const pct = max > 0 ? Math.max(0, Math.min(100, (cur / max) * 100)) : 0;
    bar.fill.style.width = pct + '%';
    bar.txt.textContent = fmt(cur) + ' / ' + fmt(max) + '  (' + pct.toFixed(0) + '%)';
  }

  function tick() {
    const now = Date.now();
    const gap = now - lastTick;
    lastTick = now;
    if (gap > 2500) pushLog('ตัวจับเวลาของสคริปต์ช้า (ห่าง ' + (gap / 1000).toFixed(1) + 's) hidden=' + document.hidden);

    rows.tab.textContent = document.hidden ? 'ถูกซ่อน/ย่อ' : 'มองเห็นอยู่';
    rows.tab.style.color = document.hidden ? '#ffb454' : '#7ee787';

    const g = getG();
    if (!g || !g.player) {
      rows.conn.textContent = 'รอเกมโหลด...';
      return;
    }
    const p = g.player;
    const w = g.world || {};

    // connection
    const on = window.__ncOnline;
    const O = on && on.O;
    const ready = !!(on && on.ready);
    const status = O && O.status;
    const sockOpen = !!(O && O.socket && O.socket.open);
    const okConn = ready && status === 'online' && sockOpen;
    const connTxt = okConn ? 'ออนไลน์' : 'ผิดปกติ (ready=' + ready + ', status=' + status + ', socket=' + sockOpen + ')';
    rows.conn.textContent = connTxt;
    rows.conn.style.color = okConn ? '#7ee787' : '#ff7b72';
    if (connTxt !== prevConn) { if (prevConn) pushLog('การเชื่อมต่อ: ' + connTxt); prevConn = connTxt; }

    // basic
    rows.map.textContent = (g.mapId || '?') + (g.zoneName ? ' · ' + g.zoneName : '');
    rows.pos.textContent = fmt(p.x) + ', ' + fmt(p.y);
    rows.state.textContent = (p.dead ? 'ตาย' : 'มีชีวิต') + ' · ' + (p.moving ? 'กำลังเดิน' : 'ยืนนิ่ง') + (g.paused ? ' · เกมพัก' : '');
    rows.state.style.color = p.dead ? '#ff7b72' : '#e8e8ee';
    setBar(rows.hp, num(p.hp), num(p.maxHp));
    setBar(rows.sp, num(p.sp), num(p.maxSp));
    rows.potHp.textContent = fmt(p.potions) + ' / ' + fmt(p.potionsM) + ' / ' + fmt(p.potionsL);
    rows.potSp.textContent = fmt(p.spPotions) + ' / ' + fmt(p.spPotionsM) + ' / ' + fmt(p.spPotionsL);
    rows.coins.textContent = fmt(p.coins);
    const b = bagInfo(p);
    rows.bag.textContent = b.len + ' ชิ้น (rl=true ' + b.rlTrue + ' · อื่นๆ ' + (b.len - b.rlTrue) + ')';

    // shop / warps
    if (w.shop && typeof w.shop.x === 'number') {
      const d = dist(p.x, p.y, w.shop.x, w.shop.y);
      rows.shop.textContent = 'ห่าง ' + fmt(d) + ' px · near=' + w.shop.near;
    } else rows.shop.textContent = '- (ไม่อยู่แมพนี้)';
    let bestWarp = null;
    if (Array.isArray(w.warps)) {
      w.warps.forEach((wp) => {
        const d = dist(p.x, p.y, wp.x, wp.y);
        if (!bestWarp || d < bestWarp.d) bestWarp = { d, wp };
      });
    }
    rows.warp.textContent = bestWarp ? bestWarp.wp.id + ' → ' + bestWarp.wp.to + ' (' + fmt(bestWarp.d) + ' px)' : '-';

    // game loop liveness
    const sig = [g.time, g.dtLast, p.x, p.y].join('|');
    if (sig !== lastSig) {
      if (wasFrozen) {
        pushLog('เกมกลับมาเดิน หลังนิ่งไป ' + ((now - lastAdvance) / 1000).toFixed(1) + 's (hidden=' + document.hidden + ')');
        wasFrozen = false;
      }
      lastSig = sig;
      lastAdvance = now;
    }
    const frozenFor = now - lastAdvance;
    if (frozenFor > FROZEN_MS && !wasFrozen) {
      wasFrozen = true;
      pushLog('เกมหยุดนิ่ง > 3s (hidden=' + document.hidden + ')');
    }
    if (frozenFor > FROZEN_MS) {
      rows.loop.textContent = 'หยุดนิ่ง ' + (frozenFor / 1000).toFixed(0) + 's';
      rows.loop.style.color = '#ff7b72';
    } else {
      rows.loop.textContent = 'เดินปกติ' + (typeof g.frameRate === 'number' ? ' · ' + g.frameRate.toFixed(0) + ' fps' : '');
      rows.loop.style.color = '#7ee787';
    }

    // markers
    if (ui.markers) {
      const canvas = document.querySelector('canvas#view');
      if (canvas && g.cam && typeof g.scale === 'number') {
        placeMarker('me', '#00e5ff', 'ตัวเรา', g, canvas, p.x, p.y);
        if (w.shop && typeof w.shop.x === 'number') placeMarker('shop', '#ffd166', 'ลุงโกโก้', g, canvas, w.shop.x, w.shop.y);
        if (bestWarp) placeMarker('warp', '#c77dff', 'วาร์ป ' + bestWarp.wp.id, g, canvas, bestWarp.wp.x, bestWarp.wp.y);
      }
    }
  }

  document.body.appendChild(panel);
  applyPos();
  renderLog();
  window.addEventListener('resize', applyPos);
  pushLog('HUD พร้อมใช้งาน (เริ่มตรวจสอบเมื่อกดปุ่มเริ่ม)');
  }

  waitForGameReady();
})();