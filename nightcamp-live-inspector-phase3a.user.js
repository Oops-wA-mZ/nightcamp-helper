// ==UserScript==
// @name         NightCamp Live Inspector - Phase 3A
// @namespace    nightcamp-helper
// @version      0.6.0
// @description  Live DOM inspector overlay for NightCamp (separate from Phase 2)
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  const ROOT_ID = 'nc-live-inspector';
  const KEY = '__ncLiveInspectorBoot';

  // HUD ทั้งหมดทำงานเฉพาะเอกสารหลัก ไม่สร้างซ้ำใน iframe
  if (window.self !== window.top) return;
  if (window[KEY] || document.getElementById(ROOT_ID)) return;
  window[KEY] = true;

  // รอจนเข้าแมพและการเชื่อมต่อเกมพร้อมต่อเนื่อง ก่อนสร้าง Inspector
  function waitForGameReady() {
    let stableReadyCount = 0;
    const REQUIRED_STABLE_CHECKS = 3;
    const CHECK_INTERVAL_MS = 500;

    function check() {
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
        initializeInspector();
        return;
      }
      window.setTimeout(check, CHECK_INTERVAL_MS);
    }
    check();
  }

  function initializeInspector() {
  const state = { enabled: true, pinned: false, target: null, tab: 'html', canvasRecords: [], clickRecords: [] };
  let targetObserver = null;
  let refreshQueued = false;
  const $ = (tag, cls, txt) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined) node.textContent = txt;
    return node;
  };

  const style = document.createElement('style');
  style.textContent = `
    #${ROOT_ID}{position:fixed;z-index:2147483646;top:12px;left:12px;right:auto;width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:#151821;color:#e8edf5;border:1px solid #394253;border-radius:10px;box-shadow:0 12px 38px #0009;font:12px/1.45 system-ui,Segoe UI,sans-serif;user-select:text}
    #${ROOT_ID} *{box-sizing:border-box}
    #${ROOT_ID} .ni-head{display:flex;align-items:center;gap:8px;padding:9px 10px;background:#222a38;border-radius:10px 10px 0 0;cursor:move;user-select:none}
    #${ROOT_ID} .ni-title{font-weight:700;flex:1}
    #${ROOT_ID} button{border:1px solid #46536a;background:#293448;color:#f3f6fb;border-radius:6px;padding:5px 8px;cursor:pointer;font:inherit}
    #${ROOT_ID} button:hover{background:#35445d}
    #${ROOT_ID} button.ni-active{background:#176b45;border-color:#2b9a68}
    #${ROOT_ID} .ni-toolbar,#${ROOT_ID} .ni-tabs{display:flex;gap:6px;flex-wrap:wrap;padding:8px 10px;border-bottom:1px solid #30394a}
    #${ROOT_ID} .ni-status{color:#9eabc0;padding:0 10px 7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #${ROOT_ID} .ni-body{padding:9px 10px;overflow:auto;min-height:120px}
    #${ROOT_ID} .ni-label{color:#9eabc0;font-size:10px;text-transform:uppercase;letter-spacing:.06em;margin:2px 0 5px}
    #${ROOT_ID} .ni-value{background:#0d1119;border:1px solid #30394a;border-radius:6px;padding:7px;margin-bottom:9px;overflow-wrap:anywhere}
    #${ROOT_ID} pre{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;background:#0b0f16;border:1px solid #30394a;border-radius:6px;padding:9px;margin:0;max-height:43vh;overflow:auto;color:#d8e2f2;font:11px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;user-select:text}
    #${ROOT_ID} .ni-actions{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
    #${ROOT_ID} .ni-muted{color:#9eabc0}
    #${ROOT_ID} .ni-grid{display:grid;grid-template-columns:100px 1fr;gap:5px 8px}
    #${ROOT_ID} .ni-close{padding:2px 7px}
    #ni-live-highlight{position:fixed;z-index:2147483645;pointer-events:none;border:2px solid #38d996;background:transparent;box-shadow:none;border-radius:2px}
  `;
  document.documentElement.appendChild(style);

  const panel = $('section');
  panel.id = ROOT_ID;
  panel.style.left = '12px';
  panel.style.top = '12px';
  const head = $('div', 'ni-head');
  const title = $('span', 'ni-title', 'NightCamp · Live Inspector');
  const mode = $('button', '', 'Hover: ON');
  mode.className = 'ni-active';
  const pin = $('button', '', 'Pin');
  const minimize = $('button', 'ni-close', '–');
  head.append(title, mode, pin, minimize);
  panel.appendChild(head);

  const toolbar = $('div', 'ni-toolbar');
  const copyHtml = $('button', '', 'Copy HTML');
  const copySelector = $('button', '', 'Copy Selector');
  const copyCss = $('button', '', 'Copy CSS');
  const copyClickData = $('button', '', 'Copy Click Data');
  toolbar.append(copyHtml, copySelector, copyCss, copyClickData);
  panel.appendChild(toolbar);

  const tabs = $('div', 'ni-tabs');
  const tabButtons = {};
  ['html', 'css', 'events', 'parent', 'click', 'canvas', 'game'].forEach(name => {
    const b = $('button', '', name.toUpperCase());
    b.addEventListener('click', () => { state.tab = name; render(); });
    tabs.appendChild(b);
    tabButtons[name] = b;
  });
  panel.appendChild(tabs);
  const status = $('div', 'ni-status', 'ชี้เมาส์บนองค์ประกอบในเกมเพื่อดูข้อมูล');
  panel.appendChild(status);
  const body = $('div', 'ni-body');
  panel.appendChild(body);
  document.documentElement.appendChild(panel);

  const highlight = $('div');
  highlight.id = 'ni-live-highlight';
  highlight.style.display = 'none';
  document.documentElement.appendChild(highlight);

  function safeSelector(el) {
    if (!(el instanceof Element)) return '';
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && parts.length < 6) {
      let part = cur.localName;
      if (cur.id) {
        part += '#' + CSS.escape(cur.id);
        parts.unshift(part);
        break;
      }
      const classes = Array.from(cur.classList || []).slice(0, 3);
      if (classes.length) part += '.' + classes.map(CSS.escape).join('.');
      const parent = cur.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(x => x.localName === cur.localName);
        if (siblings.length > 1) part += ':nth-of-type(' + (siblings.indexOf(cur) + 1) + ')';
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(' > ');
  }

  function sanitizedHTML(el) {
    const clone = el.cloneNode(true);
    clone.querySelectorAll('script,style,iframe,object,embed').forEach(n => n.remove());
    const all = [clone, ...clone.querySelectorAll('*')];
    all.forEach(node => {
      Array.from(node.attributes || []).forEach(attr => {
        if (/token|cookie|authorization|password|passwd|secret|session/i.test(attr.name)) {
          node.setAttribute(attr.name, '[REDACTED]');
        }
        if (/^on/i.test(attr.name)) node.removeAttribute(attr.name);
      });
      if (node instanceof HTMLInputElement) {
        node.removeAttribute('value');
        if (node.type === 'password') node.setAttribute('type', 'password');
      }
      if (node instanceof HTMLTextAreaElement) node.textContent = '[TEXTAREA CONTENT REDACTED]';
      if (node instanceof HTMLSelectElement) node.removeAttribute('value');
    });
    let html = clone.outerHTML || '';
    if (html.length > 24000) html = html.slice(0, 24000) + '\n<!-- truncated at 24,000 characters -->';
    return html;
  }

  function getTargetAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el || panel.contains(el) || el === highlight || el.closest('#' + ROOT_ID)) return null;
    return el;
  }

  function isInspectorNode(node) {
    return node === panel || node === highlight ||
      (node instanceof Node && (panel.contains(node) || highlight.contains(node)));
  }

  function watchTarget(el) {
    if (targetObserver) targetObserver.disconnect();
    targetObserver = null;
    if (!(el instanceof Element) || el === document.body || el === document.documentElement ||
        el.contains(panel) || el.contains(highlight)) return;

    targetObserver = new MutationObserver(records => {
      // Ignore mutations made by the Inspector itself, especially when a broad
      // game container is selected. This prevents the Preview from observing itself.
      const relevant = records.some(record => {
        if (isInspectorNode(record.target)) return false;
        const changedNodes = [...record.addedNodes, ...record.removedNodes];
        if (changedNodes.length && changedNodes.every(isInspectorNode)) return false;
        return true;
      });
      if (!relevant || refreshQueued) return;
      refreshQueued = true;
      requestAnimationFrame(() => {
        refreshQueued = false;
        if (!state.target || !state.target.isConnected) return;
        updateHighlight();
        render();
      });
    });

    targetObserver.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true
    });
  }

  function selectTarget(el, pinned) {
    if (!(el instanceof Element)) return;
    state.target = el;
    if (pinned !== undefined) state.pinned = pinned;
    watchTarget(el);
    updateHighlight();
    render();
  }

  function isHighlightable(el, r) {
    if (!(el instanceof Element) || !r || !r.width || !r.height) return false;
    if (/^(html|body|canvas)$/i.test(el.tagName)) return false;
    const vw = Math.max(document.documentElement.clientWidth, window.innerWidth || 0);
    const vh = Math.max(document.documentElement.clientHeight, window.innerHeight || 0);
    const viewportArea = Math.max(1, vw * vh);
    const areaRatio = (r.width * r.height) / viewportArea;
    // Keep inspecting large containers possible, but never paint them over the game.
    return areaRatio <= 0.22 && r.width <= vw * 0.85 && r.height <= vh * 0.85;
  }

  function updateHighlight() {
    const el = state.target;
    if (!el || !el.isConnected) { highlight.style.display = 'none'; return; }
    const r = el.getBoundingClientRect();
    if (!isHighlightable(el, r)) { highlight.style.display = 'none'; return; }
    Object.assign(highlight.style, {
      display: 'block', left: r.left + 'px', top: r.top + 'px',
      width: r.width + 'px', height: r.height + 'px'
    });
  }

  function computedCSS(el) {
    const cs = getComputedStyle(el);
    const keys = ['display','position','visibility','opacity','width','height','margin','padding','color','backgroundColor','fontSize','fontFamily','border','zIndex','pointerEvents'];
    return keys.map(k => k + ': ' + cs[k]).join('\n');
  }

  function eventInfo(el) {
    const rows = [];
    for (const attr of Array.from(el.attributes || [])) {
      if (/^on/i.test(attr.name)) rows.push(attr.name + ' = ' + attr.value.slice(0, 300));
    }
    ['onclick','onchange','oninput','onpointerdown','onkeydown'].forEach(k => {
      try { if (typeof el[k] === 'function') rows.push(k + ': property handler present'); } catch (_) {}
    });
    return rows.length
      ? rows.join('\n')
      : 'ไม่พบ inline event handler ที่อ่านได้\n\nหมายเหตุ: JavaScript ในหน้าเว็บไม่สามารถอ่าน Event Listener ทั้งหมดที่ติดตั้งด้วย addEventListener ได้โดยตรง; DevTools มีความสามารถเฉพาะของตัวเอง';
  }

  function parentInfo(el) {
    const p = el.parentElement;
    const children = Array.from(el.children || []).slice(0, 40);
    return [
      'PARENT',
      p ? p.outerHTML.slice(0, 8000) : '(none)',
      '',
      'CHILDREN (' + (el.children ? el.children.length : 0) + ')',
      ...children.map((c, i) => i + ': ' + safeSelector(c) + '  ' + (c.textContent || '').trim().slice(0, 100))
    ].join('\n');
  }

  function currentText() {
    if (state.tab === 'game') return gameInfo();
    if (!state.target || !state.target.isConnected) return '';
    if (state.tab === 'html') return sanitizedHTML(state.target);
    if (state.tab === 'css') return computedCSS(state.target);
    if (state.tab === 'events') return eventInfo(state.target);
    if (state.tab === 'canvas') return canvasInfo();
    if (state.tab === 'click') return clickInfo();
    return parentInfo(state.target);
  }

  function clickInfo() {
    return state.clickRecords.length
      ? state.clickRecords.slice().reverse().map((r, i) => [
          '#' + (state.clickRecords.length - i),
          'time: ' + r.time,
          'event: ' + r.event + ' · pointer: ' + r.pointerType + ' · button: ' + r.button,
          'tag: ' + r.tag,
          'selector: ' + r.selector,
          'screen X/Y: ' + r.screenX + ', ' + r.screenY,
          'element rect: left ' + r.left + ', top ' + r.top + ', width ' + r.width + ', height ' + r.height,
          'text: ' + r.text,
          'image src: ' + r.src,
          'image alt: ' + r.alt,
          'parent: ' + r.parent
        ].join('\\n')).join('\\n\\n--------------------\\n\\n')
      : 'ยังไม่มีข้อมูลคลิก DOM\\n\\nคลิกไอคอนยาแดงหรือยาฟ้า แล้วข้อมูล TAG, Selector, พิกัดหน้าจอ, ขนาดและ Parent จะแสดงที่นี่';
  }

  function canvasInfo() {
    return state.canvasRecords.length
      ? state.canvasRecords.slice().reverse().map((r, i) => [
          '#' + (state.canvasRecords.length - i),
          'time: ' + r.time,
          'event: ' + r.event + ' · pointer: ' + r.pointerType + ' · button: ' + r.button,
          'target: ' + r.target,
          'canvas: ' + r.selector,
          'screen: ' + r.screenX + ', ' + r.screenY,
          'canvas px: ' + r.canvasX + ', ' + r.canvasY,
          'size: ' + r.canvasWidth + ' × ' + r.canvasHeight,
          'pixel diff (80×80): ' + (r.diff === null ? 'pending / unavailable' : r.diff + ' changed pixels'),
          'readback: ' + r.note
        ].join('\\n')).join('\\n\\n--------------------\\n\\n')
      : 'ยังไม่มีข้อมูลคลิก Canvas\\n\\nเลือกแท็บนี้แล้วคลิกบริเวณขวดยาแดงหรือขวดยาฟ้าในเกม ระบบจะบันทึกพิกัดและเปรียบเทียบพิกเซลบริเวณที่คลิกก่อน/หลัง โดยไม่ขัดขวางคลิกของเกม';
  }

  function gameInfo() {
    const root = window.__nc && window.__nc.game;
    if (!root) return 'ไม่พบ window.__nc.game';

    const lines = [];
    const describe = (value) => {
      if (value === null) return 'null';
      if (Array.isArray(value)) return 'Array(' + value.length + ')';
      if (typeof value === 'object') return value.constructor && value.constructor.name || 'Object';
      return typeof value + ': ' + String(value).slice(0, 100);
    };
    const keysOf = (obj) => {
      try { return Object.keys(obj || {}).slice(0, 100); }
      catch (_) { return []; }
    };
    const player = root.player;
    lines.push('GAME ROOT');
    lines.push('mapId: ' + String(root.mapId));
    lines.push('keys: ' + keysOf(root).join(', '));
    lines.push('');
    lines.push('PLAYER');
    lines.push('type: ' + describe(player));
    lines.push('keys: ' + keysOf(player).join(', '));
    if (player) {
      for (const k of keysOf(player)) {
        if (/^(x|y|id|name|map|mapId|direction|dir|target|moving|position)$/i.test(k)) {
          try { lines.push(k + ': ' + describe(player[k]) + ' = ' + String(player[k]).slice(0, 160)); }
          catch (_) { lines.push(k + ': [unreadable]'); }
        }
      }
    }

    lines.push('');
    lines.push('NPC / ENTITY CANDIDATES (bounded scan)');
    const seen = new WeakSet();
    let visited = 0;
    const hits = [];
    function walk(obj, path, depth) {
      if (!obj || typeof obj !== 'object' || depth > 4 || visited > 350 || seen.has(obj)) return;
      seen.add(obj);
      visited++;
      const keys = keysOf(obj);
      const pathMatch = /npc|character|entity|entities|mob|monster|actor|town|shop|merchant|object|unit/i.test(path);
      const keyMatch = keys.some(k => /npc|character|entity|entities|mob|monster|actor|town|shop|merchant|object|unit/i.test(k));
      if ((pathMatch || keyMatch) && hits.length < 80) {
        const coords = [];
        for (const k of keys) {
          if (/^(x|y|id|name|type|kind|mapId|map|tileX|tileY|worldX|worldY)$/i.test(k)) {
            try {
              const v = obj[k];
              if (v === null || ['string','number','boolean'].includes(typeof v)) coords.push(k + '=' + String(v));
              else if (v && typeof v === 'object') coords.push(k + '={' + keysOf(v).slice(0, 12).join(',') + '}');
            } catch (_) {}
          }
        }
        hits.push(path + ' [' + describe(obj) + '] keys={' + keys.slice(0, 35).join(', ') + '}' +
          (coords.length ? ' values: ' + coords.join(' | ') : ''));
      }
      if (depth === 4) return;
      for (const k of keys) {
        if (/token|cookie|auth|password|secret|session|socket|canvas|context/i.test(k)) continue;
        let v;
        try { v = obj[k]; } catch (_) { continue; }
        if (v && typeof v === 'object') {
          if (Array.isArray(v)) {
            if (v.length && v.length <= 200) {
              for (let i = 0; i < Math.min(v.length, 12); i++) walk(v[i], path + '.' + k + '[' + i + ']', depth + 1);
            }
          } else {
            walk(v, path + '.' + k, depth + 1);
          }
        }
        if (visited > 350 || hits.length >= 80) break;
      }
    }
    walk(root, 'game', 0);
    lines.push('visited objects: ' + visited);
    lines.push(hits.length ? hits.join('\\n') : 'ยังไม่พบ key หรือ path ที่สื่อถึง NPC/entity ในระดับที่ตรวจ');
    lines.push('');
    lines.push('หมายเหตุ: เป็นการอ่านชื่อ property แบบจำกัดขอบเขต ไม่แก้ไขข้อมูลเกม');
    return lines.join('\\n');
  }

  function canvasPoint(canvas, x, y) {
    const r = canvas.getBoundingClientRect();
    return {
      canvasX: Math.round((x - r.left) * canvas.width / Math.max(1, r.width)),
      canvasY: Math.round((y - r.top) * canvas.height / Math.max(1, r.height))
    };
  }

  function sampleCanvas(canvas, x, y) {
    try {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return { data: null, note: '2D context unavailable' };
      const sx = Math.max(0, Math.min(canvas.width - 80, x - 40));
      const sy = Math.max(0, Math.min(canvas.height - 80, y - 40));
      return { data: ctx.getImageData(sx, sy, Math.min(80, canvas.width), Math.min(80, canvas.height)).data, note: 'readable' };
    } catch (err) {
      return { data: null, note: 'pixel read blocked: ' + (err && err.name ? err.name : 'error') };
    }
  }

  // Record every pointerdown, not only click events. Some game controls consume
  // pointer events without producing a bubbling/click event.
  document.addEventListener('pointerdown', e => {
    if (panel.contains(e.target)) return;
    const target = e.target instanceof Element ? e.target : null;
    const canvas = target && (target instanceof HTMLCanvasElement ? target : target.closest('canvas'));
    if (!canvas && target) {
      const r = target.getBoundingClientRect();
      const img = target instanceof HTMLImageElement ? target : target.querySelector('img');
      const parent = target.parentElement;
      state.clickRecords.push({
        time: new Date().toLocaleTimeString(),
        event: 'pointerdown',
        pointerType: e.pointerType || 'unknown',
        button: e.button,
        tag: target.tagName.toLowerCase(),
        selector: safeSelector(target),
        screenX: Math.round(e.clientX),
        screenY: Math.round(e.clientY),
        left: Math.round(r.left),
        top: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
        text: (target.innerText || target.textContent || '').trim().slice(0, 100) || '—',
        src: img ? (img.getAttribute('src') || '—') : '—',
        alt: img ? (img.getAttribute('alt') || '—') : '—',
        parent: parent ? safeSelector(parent) : '—'
      });
      if (state.clickRecords.length > 20) state.clickRecords.shift();
      state.tab = 'click';
      selectTarget(target, true);
      pin.textContent = 'Unpin';
    }
    if (canvas) {
      // คลิกบนเกม Canvas ให้เลือก Canvas และเปิดแท็บบันทึกพิกัดทันที
      state.tab = 'canvas';
      selectTarget(canvas, true);
      pin.textContent = 'Unpin';
    }
    const point = canvas ? canvasPoint(canvas, e.clientX, e.clientY) : null;
    const before = canvas ? sampleCanvas(canvas, point.canvasX, point.canvasY) : { data: null, note: 'event target is not inside a canvas' };
    const record = {
      time: new Date().toLocaleTimeString(),
      event: 'pointerdown',
      pointerType: e.pointerType || 'unknown',
      button: e.button,
      target: target ? safeSelector(target) : String(e.target),
      selector: canvas ? safeSelector(canvas) : 'NO CANVAS',
      screenX: Math.round(e.clientX), screenY: Math.round(e.clientY),
      canvasX: point ? point.canvasX : null, canvasY: point ? point.canvasY : null,
      canvasWidth: canvas ? canvas.width : null, canvasHeight: canvas ? canvas.height : null,
      diff: null, note: before.note
    };
    state.canvasRecords.push(record);
    if (state.canvasRecords.length > 20) state.canvasRecords.shift();
    if (state.tab === 'canvas') render();

    if (canvas) {
      setTimeout(() => {
        const after = sampleCanvas(canvas, point.canvasX, point.canvasY);
        if (before.data && after.data && before.data.length === after.data.length) {
          let diff = 0;
          for (let i = 0; i < before.data.length; i += 4) {
            if (before.data[i] !== after.data[i] ||
                before.data[i + 1] !== after.data[i + 1] ||
                before.data[i + 2] !== after.data[i + 2] ||
                before.data[i + 3] !== after.data[i + 3]) diff++;
          }
          record.diff = diff;
        }
        record.note = after.note;
        if (state.tab === 'canvas') render();
      }, 150);
    }
  }, true);

  function render() {
    const el = state.target;
    Object.entries(tabButtons).forEach(([name, b]) => b.classList.toggle('ni-active', name === state.tab));
    copyClickData.textContent = state.tab === 'game' ? 'Copy Game Data' : state.tab === 'canvas' ? 'Copy Canvas Data' : 'Copy Click Data';
    body.replaceChildren();
    if (state.tab === 'game') {
      status.textContent = 'GAME DATA · อ่านข้อมูลเกมแบบไม่แก้ไข';
      body.appendChild($('div', 'ni-label', 'GAME PREVIEW'));
      const gamePre = $('pre');
      gamePre.textContent = gameInfo();
      body.appendChild(gamePre);
      return;
    }
    if (!el || !el.isConnected) {
      status.textContent = 'ยังไม่ได้เลือกองค์ประกอบ';
      body.appendChild($('div', 'ni-muted', 'ชี้เมาส์บนหน้าเกม หรือคลิก Pin เพื่อค้างองค์ประกอบที่เลือก'));
      return;
    }
    const rect = el.getBoundingClientRect();
    const canHighlight = isHighlightable(el, rect);
    status.textContent = (state.pinned ? 'PINNED · ' : 'LIVE · ') + safeSelector(el) + (canHighlight ? '' : ' · LARGE ELEMENT: highlight suppressed') + (state.tab === 'canvas' ? ' · Canvas click log' : '');
    const info = $('div', 'ni-value');
    const grid = $('div', 'ni-grid');
    const pairs = [
      ['TAG', el.tagName.toLowerCase()],
      ['ID', el.id || '—'],
      ['CLASS', typeof el.className === 'string' ? el.className : '—'],
      ['TEXT', (el.innerText || el.textContent || '').trim().slice(0, 180) || '—'],
      ['RECT', [Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)].join(', ')],
      ['CHILDREN', String(el.children ? el.children.length : 0)]
    ];
    pairs.forEach(([k,v]) => { grid.append($('span','ni-muted',k), $('span','',v)); });
    info.appendChild(grid);
    body.appendChild(info);
    const label = $('div','ni-label',state.tab.toUpperCase() + ' PREVIEW');
    body.appendChild(label);
    const pre = $('pre');
    pre.textContent = currentText();
    body.appendChild(pre);
  }

  async function copyText(text) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'คัดลอกแล้ว';
    } catch (_) {
      const ta = $('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); status.textContent = 'คัดลอกแล้ว'; }
      catch (e) { status.textContent = 'คัดลอกไม่สำเร็จ กรุณาเลือกข้อความใน Preview'; }
      ta.remove();
    }
  }

  copyHtml.addEventListener('click', () => state.target && copyText(sanitizedHTML(state.target)));
  copySelector.addEventListener('click', () => state.target && copyText(safeSelector(state.target)));
  copyCss.addEventListener('click', () => state.target && copyText(computedCSS(state.target)));
  copyClickData.addEventListener('click', () => copyText(state.tab === 'game' ? gameInfo() : state.tab === 'canvas' ? canvasInfo() : clickInfo()));
  mode.addEventListener('click', () => {
    state.enabled = !state.enabled;
    mode.textContent = 'Hover: ' + (state.enabled ? 'ON' : 'OFF');
    mode.classList.toggle('ni-active', state.enabled);
    if (!state.enabled) highlight.style.display = 'none';
    else if (state.target) updateHighlight();
  });
  pin.addEventListener('click', () => {
    if (!state.target) return;
    state.pinned = !state.pinned;
    pin.textContent = state.pinned ? 'Unpin' : 'Pin';
    render();
  });
  minimize.addEventListener('click', () => {
    const hidden = body.style.display === 'none';
    body.style.display = hidden ? '' : 'none';
    tabs.style.display = hidden ? '' : 'none';
    toolbar.style.display = hidden ? '' : 'none';
    status.style.display = hidden ? '' : 'none';
    minimize.textContent = hidden ? '–' : '+';
  });

  document.addEventListener('pointermove', e => {
    if (!state.enabled || state.pinned) return;
    const el = getTargetAt(e.clientX, e.clientY);
    if (el && el !== state.target) selectTarget(el, false);
  }, true);

  document.addEventListener('click', e => {
    if (!state.enabled || panel.contains(e.target)) return;
    const el = getTargetAt(e.clientX, e.clientY);
    if (el) {
      selectTarget(el, true);
      pin.textContent = 'Unpin';
    }
  }, true);

  window.addEventListener('scroll', updateHighlight, true);
  window.addEventListener('resize', () => {
    const r = panel.getBoundingClientRect();
    panel.style.left = Math.max(0, Math.min(r.left, Math.max(0, innerWidth - panel.offsetWidth))) + 'px';
    panel.style.top = Math.max(0, Math.min(r.top, Math.max(0, innerHeight - Math.min(40, panel.offsetHeight)))) + 'px';
    panel.style.right = 'auto';
    updateHighlight();
  });
  const drag = { active: false, x: 0, y: 0, left: 0, top: 0 };
  head.addEventListener('pointerdown', e => {
    if (e.target === mode || e.target === pin || e.target === minimize) return;
    drag.active = true;
    const r = panel.getBoundingClientRect();
    drag.x = e.clientX; drag.y = e.clientY; drag.left = r.left; drag.top = r.top;
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener('pointermove', e => {
    if (!drag.active) return;
    panel.style.left = Math.max(0, Math.min(Math.max(0, innerWidth - panel.offsetWidth), drag.left + e.clientX - drag.x)) + 'px';
    panel.style.top = Math.max(0, Math.min(Math.max(0, innerHeight - Math.min(40, panel.offsetHeight)), drag.top + e.clientY - drag.y)) + 'px';
    panel.style.right = 'auto';
  });
  head.addEventListener('pointerup', () => { drag.active = false; });
  head.addEventListener('pointercancel', () => { drag.active = false; });

  render();
  console.info('[NightCamp Inspector] Phase 3A v0.6.0 loaded after map readiness. GAME tab reports bounded read-only game diagnostics.');
  }

  waitForGameReady();
})();