// ==UserScript==
// @name         NightCamp Helper - Phase 3D Navigation Engine
// @namespace    nightcamp-helper
// @version      0.3.6
// @description  ระบบนำทาง NPC ด้วย A* บน collision grid และควบคุมผ่าน WASD KeyboardEvent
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
  const ARRIVE_DISTANCE = 55;
  const PLAN_BATCH = 700;
  const MAX_EXPANSIONS = 30000;
  const WAYPOINT_REACHED = 8;
  const LOOKAHEAD_NODES = 18;
  const DIRECTION_SWITCH_DELAY_MS = 140;
  const DIRECTION_SAFETY_CELLS = 2.5;
  const TARGET_REPLAN_DISTANCE = 30;
  const STUCK_CHECK_MS = 1200;
  const STUCK_PROGRESS_DISTANCE = 10;
  const MAX_AVOID_CELLS = 60;
  const RETRY_PLAN_MS = 650;
  const providers = new Map();
  let candidates = [];
  let selectedKey = '';
  let active = false;
  let rafId = 0;
  let activeProvider = '';
  let activeTargetId = '';
  let lastReason = 'พร้อมทดสอบ';
  let lastVector = { x: 0, y: 0 };
  let pendingVector = null;
  let pendingVectorSince = 0;
  let lastMap = '';
  let currentPath = [];
  let pathIndex = 0;
  let planning = false;
  let planTimer = 0;
  let planToken = 0;
  let lastPlannedTarget = null;
  let lastPlanAt = 0;
  let planInfo = 'ยังไม่มีเส้นทาง';
  let progressAnchor = null;
  let progressSince = 0;
  let recoveryCount = 0;
  const avoidCells = new Set();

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
    'เดินไปยังเป้าหมาย');
  const stopBtn = $('button',
    'padding:9px;border:1px solid #9b4b4b;border-radius:7px;background:#542525;color:#fff;font:inherit;cursor:pointer;',
    'STOP');
  actions.append(startBtn, stopBtn);
  body.appendChild(actions);

  const note = $('div', 'color:#9eabc0;font-size:11px;',
    'เดินต่อเนื่องจนถึงระยะเป้าหมาย หรือหยุดเมื่อเป้าหมายหาย / เปลี่ยนแผนที่ / เกม pause; กด STOP เพื่อหยุดทันที');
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
    if (planTimer) clearTimeout(planTimer);
    planTimer = 0;
    planToken++;
    planning = false;
    currentPath = [];
    pathIndex = 0;
    lastPlannedTarget = null;
    progressAnchor = null;
    progressSince = 0;
    recoveryCount = 0;
    avoidCells.clear();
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
    pendingVector = null;
    pendingVectorSince = 0;
    lastReason = reason || 'หยุดแล้ว';
    renderInfo();
  }

  function heuristic(gx, gy, tx, ty) {
    const dx = gx - tx, dy = gy - ty;
    return Math.max(0, Math.hypot(dx, dy) * 10 - ARRIVE_DISTANCE);
  }

  function makeMinHeap() {
    const a = [];
    return {
      get size() { return a.length; },
      push(v) {
        let i = a.length;
        a.push(v);
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (a[p].f <= v.f) break;
          a[i] = a[p]; i = p;
        }
        a[i] = v;
      },
      pop() {
        if (!a.length) return null;
        const root = a[0], tail = a.pop();
        if (a.length) {
          let i = 0;
          while (true) {
            let c = i * 2 + 1;
            if (c >= a.length) break;
            if (c + 1 < a.length && a[c + 1].f < a[c].f) c++;
            if (a[c].f >= tail.f) break;
            a[i] = a[c]; i = c;
          }
          a[i] = tail;
        }
        return root;
      }
    };
  }

  function requestPathPlan(game, player, target) {
    const world = game && game.world;
    const cell = world && Number(world.CELL);
    const gw = world && Number(world.GW);
    const gh = world && Number(world.GH);
    const radius = Number(player && player.r);
    if (!world || typeof world.fits !== 'function' ||
        !(cell > 0) || !(gw > 0) || !(gh > 0) ||
        !Number.isFinite(radius) || radius <= 0) {
      return stop('หยุด: ไม่มี collision grid / fits() / player.r ที่ใช้วางเส้นทางได้');
    }

    releaseMovementKeys();
    lastVector = { x: 0, y: 0 };
    pendingVector = null;
    pendingVectorSince = 0;
    currentPath = [];
    pathIndex = 0;
    progressAnchor = null;
    progressSince = 0;
    planning = true;
    planInfo = 'กำลังคำนวณ A*...';
    const token = ++planToken;
    const startX = Math.floor(player.x / cell);
    const startY = Math.floor(player.y / cell);
    const goalX = target.x;
    const goalY = target.y;
    const startIndex = startY * gw + startX;
    const total = gw * gh;
    const gScore = new Float64Array(total);
    gScore.fill(Infinity);
    const parent = new Int32Array(total);
    parent.fill(-1);
    const closed = new Uint8Array(total);
    const walkCache = new Int8Array(total);
    const heap = makeMinHeap();
    const startG = startIndex;
    const startH = heuristic(startX, startY, goalX / cell, goalY / cell);
    gScore[startG] = 0;
    heap.push({ id: startG, x: startX, y: startY, f: startH, g: 0 });
    let expanded = 0;
    const dirs = [
      [-1, 0, 10], [1, 0, 10], [0, -1, 10], [0, 1, 10],
      [-1, -1, 14], [1, -1, 14], [-1, 1, 14], [1, 1, 14]
    ];

    function walkable(x, y) {
      if (x < 0 || y < 0 || x >= gw || y >= gh) return false;
      const id = y * gw + x;
      if (id === startG) return true;
      if (avoidCells.has(id)) return false;
      if (walkCache[id]) return walkCache[id] === 1;
      const cx = x * cell + cell / 2;
      const cy = y * cell + cell / 2;
      let ok = false;
      try { ok = !!world.fits(cx, cy, radius); } catch (_) {}
      walkCache[id] = ok ? 1 : -1;
      return ok;
    }

    function finish(pathIds) {
      if (token !== planToken || !active) return;
      const liveGame = gameNow();
      const liveProvider = providers.get(activeProvider);
      const liveTarget = liveProvider && liveProvider.resolve(activeTargetId);
      if (!liveGame || !liveGame.player || !liveTarget ||
          String(liveGame.mapId) !== target.mapId) {
        return stop('หยุด: เป้าหมายหรือแผนที่เปลี่ยนระหว่างคำนวณเส้นทาง');
      }
      if (Math.hypot(liveTarget.x - goalX, liveTarget.y - goalY) > TARGET_REPLAN_DISTANCE) {
        planning = false;
        return requestPathPlan(liveGame, liveGame.player, liveTarget);
      }
      currentPath = pathIds.map(id => ({
        x: (id % gw) * cell + cell / 2,
        y: (Math.floor(id / gw)) * cell + cell / 2
      }));
      pathIndex = currentPath.length > 1 ? 1 : 0;
      lastPlannedTarget = { x: goalX, y: goalY };
      lastPlanAt = performance.now();
      planning = false;
      planInfo = 'A* สำเร็จ · ' + currentPath.length + ' จุด';
      if (!currentPath.length) return stop('ไม่พบ waypoint ที่เดินได้');
      rafId = requestAnimationFrame(frame);
      renderInfo();
    }

    function batch() {
      planTimer = 0;
      if (token !== planToken || !active) return;
      let count = 0;
      while (heap.size && count < PLAN_BATCH && expanded < MAX_EXPANSIONS) {
        const cur = heap.pop();
        if (!cur || closed[cur.id]) continue;
        closed[cur.id] = 1;
        expanded++;
        count++;

        const worldX = cur.x * cell + cell / 2;
        const worldY = cur.y * cell + cell / 2;
        if (Math.hypot(worldX - goalX, worldY - goalY) <= ARRIVE_DISTANCE) {
          const ids = [];
          let id = cur.id;
          while (id !== -1 && ids.length <= total) {
            ids.push(id);
            id = parent[id];
          }
          ids.reverse();
          return finish(ids);
        }

        for (const [ox, oy, cost] of dirs) {
          const nx = cur.x + ox, ny = cur.y + oy;
          if (!walkable(nx, ny)) continue;
          if (ox && oy && (!walkable(cur.x + ox, cur.y) || !walkable(cur.x, cur.y + oy))) continue;
          const nid = ny * gw + nx;
          if (closed[nid]) continue;
          const ng = cur.g + cost;
          if (ng >= gScore[nid]) continue;
          gScore[nid] = ng;
          parent[nid] = cur.id;
          heap.push({
            id: nid, x: nx, y: ny,
            g: ng,
            f: ng + heuristic(nx, ny, goalX / cell, goalY / cell)
          });
        }
      }
      if (heap.size && expanded < MAX_EXPANSIONS) {
        planInfo = 'กำลังหาเส้นทาง · ตรวจ ' + expanded + ' ช่อง';
        renderInfo();
        planTimer = setTimeout(batch, 0);
      } else {
        // คง planning=true ระหว่างรอ retry เพื่อไม่ให้ animation frame เปิด A* ซ้อนกัน
        planning = true;
        // ถ้าเป็นการแก้ทาง ให้คลายข้อห้ามเก่าทีละช่องแล้วลอง A* ใหม่
        // หากยังไม่พบทาง ก็ยังคงบอทไว้และ retry แทนการหยุดเดินถาวร
        if (active) {
          if (avoidCells.size) {
            const oldest = avoidCells.values().next().value;
            avoidCells.delete(oldest);
          }
          planInfo = 'ยังไม่พบทาง · ปรับข้อห้ามแล้วลองใหม่ (' + expanded + ' ช่อง)';
          renderInfo();
          planTimer = setTimeout(() => {
            planTimer = 0;
            if (!active) return;
            const retryGame = gameNow();
            const retryProvider = providers.get(activeProvider);
            const retryTarget = retryProvider && retryProvider.resolve(activeTargetId);
            if (!retryGame || !retryGame.player || !retryTarget || retryGame.paused ||
                String(retryGame.mapId) !== retryTarget.mapId) {
              stop('หยุดอัตโนมัติ: สถานะเกมหรือเป้าหมายไม่ปลอดภัยระหว่างแก้เส้นทาง');
              return;
            }
            requestPathPlan(retryGame, retryGame.player, retryTarget);
          }, RETRY_PLAN_MS);
        }
      }
    }

    renderInfo();
    planTimer = setTimeout(batch, 0);
  }

  function segmentClear(world, x1, y1, x2, y2, radius, cell) {
    const distance = Math.hypot(x2 - x1, y2 - y1);
    const step = Math.max(1, cell * 0.5);
    const samples = Math.max(1, Math.ceil(distance / step));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      try {
        if (!world.fits(x, y, radius)) return false;
      } catch (_) { return false; }
    }
    return true;
  }

  function stableDirection(world, player, desiredX, desiredY, cell, radius) {
    const desired = { x: desiredX, y: desiredY };
    if (!world || typeof world.fits !== 'function' || !(cell > 0) || !Number.isFinite(radius)) {
      pendingVector = null;
      pendingVectorSince = 0;
      return desired;
    }
    if (!desired.x && !desired.y) {
      pendingVector = null;
      pendingVectorSince = 0;
      return desired;
    }

    const current = lastVector;
    if (!current.x && !current.y) return desired;
    if (current.x === desired.x && current.y === desired.y) {
      pendingVector = null;
      pendingVectorSince = 0;
      return current;
    }

    // เปลี่ยนทิศทันทีเมื่อทิศเดิมหันสวนทาง หรือมีสิ่งกีดขวางอยู่ข้างหน้า
    const dot = current.x * desired.x + current.y * desired.y;
    const length = Math.hypot(current.x, current.y) || 1;
    const safeDistance = cell * DIRECTION_SAFETY_CELLS;
    const safeX = player.x + (current.x / length) * safeDistance;
    const safeY = player.y + (current.y / length) * safeDistance;
    const oldDirectionClear = dot > 0 &&
      segmentClear(world, player.x, player.y, safeX, safeY, radius, cell);

    if (!oldDirectionClear) {
      pendingVector = null;
      pendingVectorSince = 0;
      return desired;
    }

    const now = performance.now();
    if (!pendingVector || pendingVector.x !== desired.x || pendingVector.y !== desired.y) {
      pendingVector = desired;
      pendingVectorSince = now;
      return current;
    }

    if (now - pendingVectorSince < DIRECTION_SWITCH_DELAY_MS) return current;

    pendingVector = null;
    pendingVectorSince = 0;
    return desired;
  }

  function frame() {
    if (!active) return;
    const game = gameNow();
    const player = game && game.player;
    const input = game && game.input;
    if (!game || !player || !input || game.paused) return stop('หยุดอัตโนมัติ: เกมหยุด / ไม่มี player / input');

    const provider = providers.get(activeProvider);
    const target = provider && provider.resolve(activeTargetId);
    if (!target) return stop('หยุดอัตโนมัติ: หาเป้าหมายไม่พบ');
    if (String(game.mapId) !== target.mapId) return stop('หยุดอัตโนมัติ: เปลี่ยนแผนที่');

    const distance = Math.hypot(target.x - player.x, target.y - player.y);
    if (!Number.isFinite(distance)) return stop('หยุดอัตโนมัติ: พิกัดไม่ถูกต้อง');
    if (distance <= ARRIVE_DISTANCE) return stop('ถึงระยะเป้าหมายแล้ว');
    if (planning) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    if (!currentPath.length) {
      requestPathPlan(game, player, target);
      return;
    }
    if (lastPlannedTarget &&
        Math.hypot(target.x - lastPlannedTarget.x, target.y - lastPlannedTarget.y) > TARGET_REPLAN_DISTANCE) {
      requestPathPlan(game, player, target);
      return;
    }

    let waypoint = currentPath[pathIndex];
    while (waypoint && Math.hypot(waypoint.x - player.x, waypoint.y - player.y) <= WAYPOINT_REACHED) {
      pathIndex++;
      waypoint = currentPath[pathIndex];
    }
    if (!waypoint) {
      requestPathPlan(game, player, target);
      return;
    }

    // เลือก waypoint ที่ไกลที่สุดในระยะ lookahead ซึ่งลากเส้นตรงไปถึงได้โดย fits() ตลอดแนว
    const world = game.world;
    const cell = Number(world && world.CELL);
    const radius = Number(player.r);
    if (world && typeof world.fits === 'function' && cell > 0 && Number.isFinite(radius)) {
      const maxIndex = Math.min(currentPath.length - 1, pathIndex + LOOKAHEAD_NODES);
      for (let i = maxIndex; i > pathIndex; i--) {
        const candidate = currentPath[i];
        if (segmentClear(world, player.x, player.y, candidate.x, candidate.y, radius, cell)) {
          waypoint = candidate;
          pathIndex = i;
          break;
        }
      }
    }

    const desiredX = Math.sign(waypoint.x - player.x);
    const desiredY = Math.sign(waypoint.y - player.y);
    const direction = stableDirection(world, player, desiredX, desiredY, cell, radius);
    const mx = direction.x;
    const my = direction.y;
    setMovementVector(mx, my);
    lastVector = { x: mx, y: my };

    // ตรวจการคืบหน้าจากตำแหน่งจริง ไม่อิงจำนวนเฟรม เพราะช่วงเวลา RAF อาจไม่สม่ำเสมอ
    const now = performance.now();
    if (mx || my) {
      if (!progressAnchor) {
        progressAnchor = { x: player.x, y: player.y };
        progressSince = now;
      } else {
        const progress = Math.hypot(player.x - progressAnchor.x, player.y - progressAnchor.y);
        if (progress >= STUCK_PROGRESS_DISTANCE) {
          // มีความคืบหน้าแล้ว ล้างประวัติทางตันเพื่อไม่กีดกันเส้นทางที่กลับมาใช้ได้
          progressAnchor = { x: player.x, y: player.y };
          progressSince = now;
          recoveryCount = 0;
          avoidCells.clear();
        } else if (now - progressSince >= STUCK_CHECK_MS) {
          const blockedX = Math.floor(waypoint.x / cell);
          const blockedY = Math.floor(waypoint.y / cell);
          if (blockedX >= 0 && blockedY >= 0 && blockedX < Number(world.GW) && blockedY < Number(world.GH)) {
            avoidCells.add(blockedY * Number(world.GW) + blockedX);
          }
          while (avoidCells.size > MAX_AVOID_CELLS) {
            avoidCells.delete(avoidCells.values().next().value);
          }
          recoveryCount++;
          planInfo = 'ติดสิ่งกีดขวาง · กำลังเปลี่ยนเส้นทางอัตโนมัติ ครั้งที่ ' + recoveryCount;
          releaseMovementKeys();
          lastVector = { x: 0, y: 0 };
          pendingVector = null;
          pendingVectorSince = 0;
          progressAnchor = null;
          progressSince = 0;
          renderInfo();
          requestPathPlan(game, player, target);
          return;
        }
      }
    } else {
      progressAnchor = null;
      progressSince = 0;
    }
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
    lastReason = 'กำลังคำนวณเส้นทาง A*';
    requestPathPlan(game, game.player, target);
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
      'สถานะ: ' + (active ? (planning ? 'กำลังวางเส้นทาง' : 'กำลังเดิน') : 'หยุด'),
      'ผลล่าสุด: ' + lastReason,
      'Path: ' + planInfo,
      'Auto recovery: ' + recoveryCount + ' · จุดหลีกเลี่ยง ' + avoidCells.size,
      'Waypoint: ' + (currentPath.length ? Math.min(pathIndex + 1, currentPath.length) + '/' + currentPath.length : '—'),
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
  console.info('[NightCamp Helper] Phase 3D Navigation Engine v0.3.6 loaded. Automatic stuck recovery and route replanning enabled; STOP remains available.');
})();