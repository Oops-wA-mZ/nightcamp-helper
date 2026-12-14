// NightCamp Helper — Read-only State Probe
// Version: 1.0.0
// Run in DevTools Console while the game tab is open.
// This script does NOT click, move, send keys, use items, or modify game state.
// It reads own data properties only; accessor/getter properties are reported, not executed.

(() => {
  'use strict';

  const MAX_DEPTH = 2;
  const MAX_KEYS = 80;
  const MAX_ARRAY = 30;
  const MAX_STRING = 500;
  const SECRET_KEY = /(token|password|passwd|cookie|authorization|secret|credential|session.?id)/i;
  const seen = new WeakSet();

  function getOwnData(obj, key) {
    if ((typeof obj !== 'object' && typeof obj !== 'function') || obj === null) {
      return { found: false };
    }
    try {
      const d = Object.getOwnPropertyDescriptor(obj, key);
      if (!d) return { found: false };
      if (!Object.prototype.hasOwnProperty.call(d, 'value')) {
        return { found: true, accessor: true };
      }
      return { found: true, value: d.value };
    } catch (e) {
      return { found: true, error: String(e) };
    }
  }

  function describe(value, depth, keyName) {
    if (SECRET_KEY.test(String(keyName || ''))) return '[REDACTED]';
    if (value === null || value === undefined) return value;
    const type = typeof value;
    if (type === 'string') {
      return value.length > MAX_STRING ? value.slice(0, MAX_STRING) + '…[truncated]' : value;
    }
    if (type === 'number' || type === 'boolean') return value;
    if (type === 'bigint') return String(value) + 'n';
    if (type === 'symbol') return String(value);
    if (type === 'function') return '[Function' + (value.name ? ': ' + value.name : '') + ']';
    if (type !== 'object') return String(value);

    if (typeof Node !== 'undefined' && value instanceof Node) {
      return '[DOM ' + value.nodeName + (value.id ? '#' + value.id : '') + ']';
    }
    if (seen.has(value)) return '[Circular]';
    if (depth >= MAX_DEPTH) {
      let tag = 'Object';
      try { tag = Object.prototype.toString.call(value); } catch (_) {}
      return '[' + tag + ']';
    }

    seen.add(value);
    if (Array.isArray(value)) {
      const out = [];
      const count = Math.min(value.length, MAX_ARRAY);
      for (let i = 0; i < count; i++) {
        const d = getOwnData(value, String(i));
        out.push(d.found && !d.accessor ? describe(d.value, depth + 1, String(i)) :
          d.accessor ? '[Getter/Setter]' : '[Empty]');
      }
      if (value.length > count) out.push('… ' + (value.length - count) + ' more');
      return out;
    }

    const out = {};
    let keys;
    try { keys = Reflect.ownKeys(value); } catch (e) { return '[Uninspectable: ' + String(e) + ']'; }
    for (const key of keys.slice(0, MAX_KEYS)) {
      const name = typeof key === 'symbol' ? key.toString() : key;
      if (SECRET_KEY.test(String(name))) {
        out[name] = '[REDACTED]';
        continue;
      }
      const d = getOwnData(value, key);
      if (!d.found) continue;
      out[name] = d.accessor ? '[Getter/Setter not executed]' :
        d.error ? '[Error: ' + d.error + ']' : describe(d.value, depth + 1, name);
    }
    if (keys.length > MAX_KEYS) out['…'] = (keys.length - MAX_KEYS) + ' more keys';
    return out;
  }

  function readGlobal(name) {
    const d = getOwnData(window, name);
    if (!d.found) return { present: false };
    if (d.accessor) return { present: true, value: '[Global accessor not executed]' };
    return { present: true, value: d.value };
  }

  function pick(obj, names) {
    const out = {};
    for (const name of names) {
      const d = getOwnData(obj, name);
      out[name] = !d.found ? '[not an own property]' :
        d.accessor ? '[Getter/Setter not executed]' :
        d.error ? '[Error: ' + d.error + ']' : describe(d.value, 0, name);
    }
    return out;
  }

  const ncGlobal = readGlobal('__nc');
  const nc = ncGlobal.present && ncGlobal.value && typeof ncGlobal.value === 'object'
    ? ncGlobal.value : null;

  const gameEntry = nc ? getOwnData(nc, 'game') : { found: false };
  const game = gameEntry.found && !gameEntry.accessor ? gameEntry.value : null;

  const playerEntry = game ? getOwnData(game, 'player') : { found: false };
  const player = playerEntry.found && !playerEntry.accessor ? playerEntry.value : null;

  const inputEntry = game ? getOwnData(game, 'input') : { found: false };
  const input = inputEntry.found && !inputEntry.accessor ? inputEntry.value : null;

  const worldEntry = game ? getOwnData(game, 'world') : { found: false };
  const world = worldEntry.found && !worldEntry.accessor ? worldEntry.value : null;

  const onlineGlobal = readGlobal('__ncOnline');
  const online = onlineGlobal.present && onlineGlobal.value && typeof onlineGlobal.value === 'object'
    ? onlineGlobal.value : null;
  const onlineOEntry = online ? getOwnData(online, 'O') : { found: false };
  const onlineO = onlineOEntry.found && !onlineOEntry.accessor ? onlineOEntry.value : null;
  const socketEntry = onlineO ? getOwnData(onlineO, 'socket') : { found: false };
  const socket = socketEntry.found && !socketEntry.accessor ? socketEntry.value : null;

  let canvas = null;
  try {
    const el = document.querySelector('canvas#view');
    if (el) {
      const rect = el.getBoundingClientRect();
      canvas = {
        found: true,
        connected: el.isConnected,
        width: el.width,
        height: el.height,
        renderedWidth: Math.round(rect.width),
        renderedHeight: Math.round(rect.height)
      };
    } else {
      canvas = { found: false };
    }
  } catch (e) {
    canvas = { error: String(e) };
  }

  const report = {
    probe: 'NightCamp Read-only State Probe 1.0.0',
    capturedAt: new Date().toISOString(),
    page: {
      origin: location.origin,
      pathname: location.pathname,
      title: document.title,
      visibilityState: document.visibilityState,
      hasFocus: document.hasFocus()
    },
    canvas,
    globals: {
      __nc: { present: ncGlobal.present },
      __ncOnline: { present: onlineGlobal.present }
    },
    game: game ? {
      ownKeys: pick(game, ['mapId', 'player', 'input', 'world', 'entities', 'map', 'state']),
      player: player ? describe(player, 0, 'player') :
        playerEntry.accessor ? '[player getter not executed]' : '[player not found as own data property]',
      input: input ? describe(input, 0, 'input') :
        inputEntry.accessor ? '[input getter not executed]' : '[input not found as own data property]',
      world: world ? describe(world, 0, 'world') :
        worldEntry.accessor ? '[world getter not executed]' : '[world not found as own data property]',
      selectedFields: pick(game, ['mapId', 'status', 'state', 'ready', 'paused'])
    } : '[window.__nc.game unavailable or not an own data property]',
    ncTopLevel: nc ? describe(nc, 0, '__nc') : '[window.__nc unavailable]',
    online: online ? {
      ready: pick(online, ['ready', 'status', 'connected']),
      O: onlineO ? {
        status: pick(onlineO, ['status', 'ready', 'connected']),
        socket: socket ? pick(socket, ['open', 'readyState', 'connected']) :
          '[socket unavailable or accessor]'
      } : '[__ncOnline.O unavailable]'
    } : '[window.__ncOnline unavailable]'
  };

  const reportText = JSON.stringify(report, null, 2);

  console.log('NightCamp Read-only State Probe — report below');
  console.log(report);
  console.log('JSON report is also being copied to Clipboard...');

  // Copy automatically; use a temporary textarea as a fallback when Clipboard API is blocked.
  (async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(reportText);
        console.info('✅ Probe report copied to Clipboard. Paste it into probe-result.txt on GitHub.');
        return;
      }
      throw new Error('Clipboard API unavailable');
    } catch (clipboardError) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = reportText;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('execCommand copy returned false');
        console.info('✅ Probe report copied using fallback. Paste it into probe-result.txt on GitHub.');
      } catch (fallbackError) {
        console.warn('⚠️ Automatic copy was blocked. Use the report object above, right-click it and choose Copy object.');
        console.warn('Clipboard error:', String(clipboardError), 'Fallback error:', String(fallbackError));
      }
    }
  })();

  return report;
})();
