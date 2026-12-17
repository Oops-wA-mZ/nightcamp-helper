// ==UserScript==
// @name         NightCamp - Mouse Navigation Probe
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  Read-only probe for trusted mouse input and resulting player movement
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;
  if (window.__ncMouseProbe?.installed) return;

  const MAX = 500;
  const SAMPLE_MS = 50;
  const samples = [];
  const events = [];
  let timer = null;
  let startedAt = null;
  let stoppedAt = null;

  const state = () => {
    const game = window.__nc?.game ?? null;
    const player = game?.player ?? game?.world?.player ?? null;
    const input = game?.input ?? game?.world?.input ?? null;
    const pick = (o, keys) => {
      if (!o) return null;
      const out = {};
      for (const k of keys) {
        try {
          const v = o[k];
          if (['number','boolean','string'].includes(typeof v)) out[k] = v;
        } catch (_) {}
      }
      return out;
    };
    return {
      gameFound: !!game,
      mapId: game?.mapId ?? null,
      player: pick(player, ['x','y','vx','vy','moving','speed','dir','direction']),
      input: pick(input, ['mx','my','x','y','dx','dy','moving']),
      camera: pick(game?.camera ?? game?.world?.camera, ['x','y','scale'])
    };
  };

  const sample = () => {
    if (samples.length >= MAX) return stop('sample limit');
    samples.push({ t: Math.round(performance.now()), iso: new Date().toISOString(), ...state() });
  };

  const onPointer = e => {
    events.push({
      type: e.type, t: Math.round(performance.now()), iso: new Date().toISOString(),
      trusted: e.isTrusted, button: e.button, buttons: e.buttons,
      clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType,
      target: e.target?.tagName ?? null, targetId: e.target?.id ?? null,
      state: state()
    });
    if (events.length > 200) events.shift();
  };

  const host = document.createElement('div');
  host.id = 'nc-mouse-probe-panel';
  host.style.cssText = 'position:fixed;z-index:2147483647;right:14px;bottom:14px;background:#171d27;color:#eef3fa;border:1px solid #59677b;border-radius:9px;padding:10px;width:270px;font:12px/1.5 system-ui;box-shadow:0 5px 24px #0009';
  host.innerHTML = '<b>NC Mouse Probe · read-only</b><div id="nc-mp-status" style="margin:6px 0;color:#b8d2ff">พร้อม · กด Start แล้วคลิกขวาบนพื้นเกม</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button id="nc-mp-start">Start 10s</button><button id="nc-mp-stop">Stop</button><button id="nc-mp-copy">Copy JSON</button></div><div style="margin-top:6px;color:#aab6c8">บันทึกเฉพาะ event เมาส์และสถานะผู้เล่น ไม่ส่งคำสั่งเดิน</div>';
  (document.body || document.documentElement).appendChild(host);
  const $ = id => host.querySelector('#' + id);
  const status = s => { $('nc-mp-status').textContent = s; };

  function start() {
    stop('restarted', false);
    samples.length = 0; events.length = 0;
    startedAt = new Date().toISOString(); stoppedAt = null;
    events.push({ type:'probe-start', iso:startedAt });
    sample();
    timer = setInterval(sample, SAMPLE_MS);
    status('บันทึก 10 วินาที… คลิกขวาที่พื้นเกมหนึ่งครั้ง');
    setTimeout(() => { if (timer) stop('10 seconds complete'); }, 10000);
  }
  function stop(reason, update=true) {
    if (timer) clearInterval(timer);
    timer = null; stoppedAt = new Date().toISOString();
    if (update) status('หยุดแล้ว · ' + samples.length + ' samples · ' + events.length + ' events · ' + reason);
  }
  function payload() {
    return { tool:'NightCamp Mouse Navigation Probe', version:'0.1.0', startedAt, stoppedAt,
      sampleIntervalMs:SAMPLE_MS, page:location.href, events, samples };
  }
  async function copy() {
    const json = JSON.stringify(payload(), null, 2);
    try { await navigator.clipboard.writeText(json); status('คัดลอก JSON แล้ว · ' + samples.length + ' samples'); }
    catch (_) {
      const ta = document.createElement('textarea'); ta.value=json;
      ta.style.cssText='position:fixed;left:-9999px'; document.body.appendChild(ta); ta.select();
      const ok=document.execCommand('copy'); ta.remove();
      status(ok ? 'คัดลอก JSON แล้ว' : 'คัดลอกไม่ได้ · ใช้ __ncMouseProbe.exportText()');
    }
  }

  for (const type of ['pointerdown','pointerup','mousedown','mouseup','contextmenu','click']) {
    document.addEventListener(type, onPointer, true);
  }
  $('nc-mp-start').addEventListener('click', start);
  $('nc-mp-stop').addEventListener('click', () => stop('manual'));
  $('nc-mp-copy').addEventListener('click', copy);

  window.__ncMouseProbe = {
    installed:true, start, stop,
    exportText:() => JSON.stringify(payload(), null, 2),
    destroy:() => {
      stop('destroyed');
      for (const type of ['pointerdown','pointerup','mousedown','mouseup','contextmenu','click']) document.removeEventListener(type,onPointer,true);
      host.remove(); delete window.__ncMouseProbe;
    }
  };
  console.info('[NC Mouse Probe] Installed. Read-only; it does not move the player.');
})();