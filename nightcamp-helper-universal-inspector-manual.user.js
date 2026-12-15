// ==UserScript==
// @name         NightCamp Universal Inspector (Manual)
// @namespace    https://github.com/Oops-wA-mZ/nightcamp-helper
// @version      1.0.0
// @description  Manual start/stop/copy inspector for NightCamp. HUD appears only after map readiness.
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  const KEY = '__NC_UNIVERSAL_INSPECTOR_MANUAL__';
  const HUD_ID = '__nc_universal_inspector_manual_hud';
  if (window[KEY]?.installed) return;

  const state = {
    installed: true, ready: false, running: false, finished: false,
    startedAt: null, stoppedAt: null, events: [], sockets: new WeakSet(),
    restorers: [], timer: null, reportText: '', maxEvents: 5000,
    status: 'กำลังรอเข้าแมพ'
  };
  window[KEY] = state;

  const now = () => new Date().toISOString();
  const safeString = (v, max = 12000) => {
    try {
      if (typeof v === 'string') return v.replace(/(\"(?:authorization|cookie|token|access_token|refresh_token|password|passwd|secret|session)\"\\s*:\\s*)\"(?:\\\\.|[^\"])*\"/gi, '$1\"[REDACTED]\"').replace(/((?:access_token|refresh_token|token|password|passwd|secret|session)=)[^&\\s]+/gi, '$1[REDACTED]').slice(0, max);
      if (v instanceof ArrayBuffer) return '[ArrayBuffer ' + v.byteLength + ' bytes]';
      if (ArrayBuffer.isView(v)) return '[' + v.constructor.name + ' ' + v.byteLength + ' bytes]';
      if (typeof Blob !== 'undefined' && v instanceof Blob) return '[Blob ' + v.size + ' bytes ' + v.type + ']';
      return JSON.stringify(v, (k, x) => /authorization|cookie|token|password|passwd|secret|session/i.test(k) ? '[REDACTED]' : x);
    } catch (_) { return String(v).slice(0, max); }
  };
  const cleanUrl = (value) => {
    try {
      const u = new URL(value, location.href);
      u.search = u.search ? '?[query-redacted]' : '';
      u.hash = '';
      return u.href;
    } catch (_) { return String(value || '').slice(0, 500); }
  };
  function add(type, data) {
    if (!state.running || state.events.length >= state.maxEvents) return;
    state.events.push({ n: state.events.length + 1, t: now(), type, data });
    updateHud();
  }
  function gameReady() {
    try {
      const g = window.__nc?.game, p = g?.player, w = g?.world, c = g?.cam, cv = document.querySelector('#view');
      if (!g || !p || !w || !c || !g.input || g.mapId == null) return false;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
      if (!(w.GW > 0 && w.GH > 0 && w.CELL > 0) || typeof w.fits !== 'function') return false;
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !(g.scale > 0)) return false;
      if (!cv || !cv.isConnected) return false;
      const r = cv.getBoundingClientRect();
      return cv.width > 0 && cv.height > 0 && r.width > 100 && r.height > 100;
    } catch (_) { return false; }
  }
  function snapshot() {
    try {
      const g = window.__nc?.game, p = g?.player, w = g?.world, c = g?.cam;
      return {
        mapId: g?.mapId ?? null,
        player: p ? { x:p.x, y:p.y, r:p.r, hp:p.hp, sp:p.sp, potions:p.potions, spPotions:p.spPotions } : null,
        camera: c ? { x:c.x, y:c.y } : null, scale:g?.scale ?? null,
        world: w ? { GW:w.GW, GH:w.GH, CELL:w.CELL, width:w.width, height:w.height } : null,
        input: g?.input ? { mx:g.input.mx, my:g.input.my } : null,
        canvas: (() => { const cv=document.querySelector('#view'); if(!cv)return null; const r=cv.getBoundingClientRect(); return {width:cv.width,height:cv.height,rect:{left:r.left,top:r.top,width:r.width,height:r.height}}; })()
      };
    } catch (e) { return { error:String(e) }; }
  }
  function scanWorld() {
    const g = window.__nc?.game, root = g?.world;
    if (!root) return [];
    const out = [], seen = new WeakSet(), stack = [{v:root,path:'world',d:0}];
    while (stack.length && out.length < 700) {
      const {v,path,d} = stack.pop();
      if (!v || typeof v !== 'object' || seen.has(v) || d > 4) continue;
      seen.add(v);
      if (Array.isArray(v)) {
        for(let i=0;i<Math.min(v.length,100);i++) if(v[i] && typeof v[i]==='object') stack.push({v:v[i],path:path+'['+i+']',d:d+1});
        continue;
      }
      const x = Number(v.x), y = Number(v.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        out.push({path,name:v.name ?? v.label ?? v.title ?? null,kind:v.kind ?? v.type ?? v.role ?? null,x,y,id:v.id ?? v.uid ?? null,hp:v.hp ?? null});
      }
      for (const k of Object.keys(v).slice(0,80)) {
        let child; try { child=v[k]; } catch (_) { continue; }
        if (child && typeof child === 'object') stack.push({v:child,path:path+'.'+k,d:d+1});
      }
    }
    return out;
  }
  function patch(obj, key, replacementFactory) {
    try {
      const original = obj[key];
      if (typeof original !== 'function') return;
      const replacement = replacementFactory(original);
      obj[key] = replacement;
      state.restorers.push(() => { try { if(obj[key] === replacement) obj[key] = original; } catch (_) {} });
    } catch (_) {}
  }
  function attachSocket(ws, source) {
    if (!ws || state.sockets.has(ws)) return;
    state.sockets.add(ws);
    try {
      const listener = ev => add('ws-receive', { source, url:cleanUrl(ws.url), data:safeString(ev.data) });
      ws.addEventListener('message', listener);
      state.restorers.push(() => { try { ws.removeEventListener('message', listener); } catch (_) {} });
    } catch (_) {}
  }
  function discoverSockets() {
    const root = window.__nc?.game;
    if (!root) return;
    const seen = new WeakSet(), stack = [root];
    let count = 0;
    while(stack.length && count < 1500) {
      const v=stack.pop(); count++;
      if(!v || typeof v!=='object' || seen.has(v)) continue;
      seen.add(v);
      if(typeof WebSocket!=='undefined' && v instanceof WebSocket) attachSocket(v,'existing-socket-scan');
      if(Array.isArray(v)) { for(const x of v.slice(0,50)) if(x&&typeof x==='object') stack.push(x); continue; }
      for(const k of Object.keys(v).slice(0,60)) { let x; try{x=v[k]}catch(_){continue} if(x&&typeof x==='object')stack.push(x); }
    }
  }
  function startCapture() {
    if (state.running) return;
    state.events=[]; state.finished=false; state.reportText=''; state.startedAt=now(); state.stoppedAt=null; state.running=true;
    state.status='กำลังบันทึก';
    const initial = snapshot();
    add('session-start', { url:cleanUrl(location.href), userAgent:navigator.userAgent, snapshot:initial, world:scanWorld() });

    if (typeof WebSocket !== 'undefined') {
      patch(WebSocket.prototype,'send',original=>function(data) {
        add('ws-send',{url:cleanUrl(this.url),readyState:this.readyState,data:safeString(data)});
        return original.apply(this,arguments);
      });
      const OriginalWS = window.WebSocket;
      try {
        const WrappedWS = new Proxy(OriginalWS, {
          construct(target,args,newTarget) {
            const ws = Reflect.construct(target,args,newTarget);
            attachSocket(ws,'new-websocket');
            return ws;
          }
        });
        window.WebSocket=WrappedWS;
        state.restorers.push(()=>{try{if(window.WebSocket===WrappedWS)window.WebSocket=OriginalWS}catch(_){}});
      } catch (_) {}
      discoverSockets();
    }
    if (typeof window.fetch === 'function') {
      patch(window,'fetch',original=>function(input,init) {
        const url = typeof input==='string' ? input : input?.url;
        const method = init?.method || input?.method || 'GET';
        add('fetch-request',{url:cleanUrl(url),method});
        return original.apply(this,arguments).then(response=>{
          const meta={url:cleanUrl(response.url||url),status:response.status,type:response.type,contentType:response.headers?.get('content-type')};
          add('fetch-response',meta);
          try {
            const ct=meta.contentType||'';
            if(/json|text|javascript|xml|form-urlencoded/i.test(ct)) response.clone().text().then(t=>add('fetch-body',{url:meta.url,status:meta.status,text:t.slice(0,10000)})).catch(()=>{});
          } catch (_) {}
          return response;
        }).catch(err=>{add('fetch-error',{url:cleanUrl(url),error:String(err)});throw err;});
      });
    }
    if (window.XMLHttpRequest) {
      patch(XMLHttpRequest.prototype,'open',original=>function(method,url) {
        this.__ncInspect={method,url:cleanUrl(url)};
        return original.apply(this,arguments);
      });
      patch(XMLHttpRequest.prototype,'send',original=>function(body) {
        const meta=this.__ncInspect||{};
        add('xhr-request',{...meta,body:safeString(body,4000)});
        this.addEventListener('loadend',()=>{
          let response='';
          try { if(this.responseType===''||this.responseType==='text') response=String(this.responseText).slice(0,10000); } catch (_) {}
          add('xhr-response',{...meta,status:this.status,responseType:this.responseType,response});
        },{once:true});
        return original.apply(this,arguments);
      });
    }
    const onInput = ev => {
      if (!ev.isTrusted) return;
      const target=ev.target;
      const tag=target?.tagName?.toLowerCase();
      if (tag==='input'||tag==='textarea'||target?.isContentEditable) return;
      const cv=target?.closest?.('#view');
      if (!cv) return;
      add('trusted-game-input',{type:ev.type,event:ev.type==='keydown'||ev.type==='keyup'?'keyboard':'pointer',key:ev.key,code:ev.code,button:ev.button,buttons:ev.buttons,clientX:ev.clientX,clientY:ev.clientY,detail:ev.detail});
    };
    for(const type of ['pointerdown','pointerup','mousedown','mouseup','click','contextmenu','keydown','keyup']) {
      window.addEventListener(type,onInput,true);
      state.restorers.push(()=>window.removeEventListener(type,onInput,true));
    }
    const perf = () => {
      try {
        const entries=performance.getEntriesByType('resource').slice(-250);
        add('performance-resources',entries.map(e=>({name:cleanUrl(e.name),initiatorType:e.initiatorType,duration:e.duration,transferSize:e.transferSize})));
      } catch (_) {}
    };
    state.timer=setInterval(()=>{ add('game-snapshot',{snapshot:snapshot(),world:scanWorld()}); discoverSockets(); },1500);
    state.perfTimer=setInterval(perf,10000);
    updateHud();
  }
  function makeReport() {
    return {
      tool:'NightCamp Universal Inspector',version:'1.0.0',
      startedAt:state.startedAt,stoppedAt:state.stoppedAt,
      page:{url:cleanUrl(location.href),title:document.title,userAgent:navigator.userAgent},
      finalSnapshot:snapshot(),finalWorld:scanWorld(),
      eventCount:state.events.length,events:state.events
    };
  }
  function stopCapture() {
    if (!state.running) return;
    // Capture final state before disabling event collection.
    const finalState={snapshot:snapshot(),world:scanWorld()};
    add('session-stop',finalState);
    state.running=false; state.finished=true; state.stoppedAt=now(); state.status='หยุดแล้ว — พร้อมคัดลอกผล';
    clearInterval(state.timer); clearInterval(state.perfTimer);
    for(const restore of state.restorers.splice(0).reverse()) { try{restore()}catch(_){} }
    const report=makeReport();
    state.reportText=JSON.stringify(report,null,2);
    updateHud();
  }
  async function copyReport() {
    if (!state.finished || !state.reportText) { state.status='กรุณากดหยุดก่อน'; updateHud(); return; }
    try {
      await navigator.clipboard.writeText(state.reportText);
      state.status='คัดลอกผลแล้ว';
    } catch (e) {
      state.status='Clipboard ใช้ไม่ได้ — ใช้ปุ่มดาวน์โหลดแทน';
    }
    updateHud();
  }
  function downloadReport() {
    if(!state.finished || !state.reportText) { state.status='กรุณากดหยุดก่อน'; updateHud(); return; }
    const blob=new Blob([state.reportText],{type:'application/json'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url; a.download='nightcamp-inspector-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
    state.status='ดาวน์โหลดผลแล้ว'; updateHud();
  }
  function updateHud() {
    const el=document.getElementById(HUD_ID); if(!el)return;
    const status=el.querySelector('[data-status]'), count=el.querySelector('[data-count]');
    if(status)status.textContent=state.status;
    if(count)count.textContent=state.running ? state.events.length+' events' : (state.finished ? state.events.length+' events — จบแล้ว' : 'ยังไม่ได้เริ่ม');
    const start=el.querySelector('[data-start]'), stop=el.querySelector('[data-stop]'), copy=el.querySelector('[data-copy]'), down=el.querySelector('[data-download]');
    if(start)start.disabled=state.running;
    if(stop)stop.disabled=!state.running;
    if(copy)copy.disabled=!state.finished;
    if(down)down.disabled=!state.finished;
  }
  function createHud() {
    if(document.getElementById(HUD_ID))return;
    const el=document.createElement('div'); el.id=HUD_ID;
    el.style.cssText='position:fixed;z-index:2147483647;right:16px;bottom:16px;width:300px;background:#17212b;color:#fff;border:1px solid #526575;border-radius:12px;padding:12px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px #0008';
    el.innerHTML='<div style="font-weight:700;font-size:14px;margin-bottom:8px">NightCamp Universal Inspector</div><div data-status style="color:#b9d7ef;margin-bottom:6px">พร้อม</div><div data-count style="font-size:11px;color:#b7c2cc;margin-bottom:10px">ยังไม่ได้เริ่ม</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button data-start>▶ เริ่ม</button><button data-stop>■ หยุด</button><button data-copy disabled>Copy ผล</button><button data-download disabled>ดาวน์โหลด JSON</button></div><div style="font-size:10px;color:#aab7c2;margin-top:8px">เก็บข้อมูลเมื่อกดเริ่มเท่านั้น • ไม่มีเวลาจำกัด</div>';
    for(const b of el.querySelectorAll('button')) b.style.cssText='padding:8px 5px;border:0;border-radius:7px;background:#34495a;color:white;font-weight:600;cursor:pointer';
    el.querySelector('[data-start]').onclick=startCapture;
    el.querySelector('[data-stop]').onclick=stopCapture;
    el.querySelector('[data-copy]').onclick=copyReport;
    el.querySelector('[data-download]').onclick=downloadReport;
    document.body.appendChild(el); updateHud();
  }
  let stable=0;
  const gate=setInterval(()=>{
    if(gameReady()) stable++; else stable=0;
    if(stable>=3) {
      clearInterval(gate); state.ready=true; state.status='พร้อม — กดเริ่มเมื่อพร้อมทดสอบ'; createHud();
    }
  },800);
})();