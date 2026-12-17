// ==UserScript==
// @name         NightCamp Helper Lite
// @namespace    https://github.com/Oops-wA-mZ/nightcamp-helper
// @version      0.1.0
// @description  Lightweight core: game state, single HUD, NPC discovery, native mouse navigation and compact recorder.
// @match        https://play.nightcamp.app/*
// @match        https://*.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  if (window.top !== window.self) return;
  if (window.NightCampHelper?.version === '0.1.0') return;

  const CFG = Object.freeze({
    sampleMs: 150, arrivalRadius: 24, stableSamples: 3, stallSamples: 6,
    movementStartTimeoutMs: 2500, minTimeoutMs: 8000, maxTimeoutMs: 60000,
    assumedSpeed: 280, timeoutMarginMs: 5000, maxNpcDepth: 4,
    maxNpcObjects: 700, recorderMax: 1200, recorderIntervalMs: 500
  });
  const state = {
    enabled: false, busy: false, cancelled: false, target: null,
    queue: [], lastMove: null, lastError: '', lastTick: 0
  };
  const recorder = { active: false, startedAt: null, samples: [], events: [], timer: 0 };
  const $ = (s, root=document) => root.querySelector(s);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const num = v => Number.isFinite(Number(v)) ? Number(v) : null;
  const game = () => window.__nc?.game || window.NC?.game || window.game || null;
  const player = () => game()?.player || null;
  const canvas = () => $('canvas#view') || [...document.querySelectorAll('canvas')].find(c => c.width && c.height) || null;

  function readGame() {
    const g = game(), p = g?.player || {};
    const ready = !!(g && p && Number(p.lv) > 0);
    const load = p.load || {};
    const weightKnown = Number.isFinite(load.w) && Number.isFinite(load.cap) && load.cap > 0;
    const durability = Number.isFinite(p.dur?.weapon) ? p.dur.weapon : null;
    return {
      ready, mapId: g?.mapId ?? null, x: num(p.x), y: num(p.y),
      hp: num(p.hp), hpMax: num(p.hpMax), sp: num(p.sp), spMax: num(p.spMax),
      level: num(p.lv), moving: !!p.moving, dead: !!p.dead,
      redPotions: (p.potions || 0) + (p.potionsM || 0) + (p.potionsL || 0),
      bluePotions: (p.spPotions || 0) + (p.spPotionsM || 0) + (p.spPotionsL || 0),
      weightPct: weightKnown ? Math.round(load.w / load.cap * 100) : null,
      durability, cameraX: num(g?.cam?.x), cameraY: num(g?.cam?.y), scale: num(g?.scale),
      auto: readAutoState()
    };
  }

  function autoButton() {
    return $('[data-a="autoT"]') || $('#af-onoff') || $('#mb-auto');
  }
  function readAutoState() {
    const b = autoButton();
    if (!b) return null;
    const aria = b.getAttribute('aria-pressed');
    if (aria === 'true' || aria === 'false') return aria === 'true';
    const label = b.querySelector('[data-f="afon"]');
    const visible = label && !label.hidden && getComputedStyle(label).display !== 'none' &&
      getComputedStyle(label).visibility !== 'hidden';
    const text = visible ? label.textContent.trim().toUpperCase() : '';
    if (text === 'ON' || b.classList.contains('on')) return true;
    if (text === 'OFF' || b.classList.contains('off')) return false;
    return b.matches('[data-a="autoT"]') ? false : null;
  }
  async function setAuto(enabled) {
    let b = autoButton();
    if (!b) throw new Error('ไม่พบปุ่ม AUTO ของเกม');
    const current = readAutoState();
    if (current === enabled) return true;
    if (current === null) throw new Error('อ่านสถานะ AUTO ไม่ได้ จึงไม่สั่งสลับ');
    b.click();
    for (let i=0; i<20; i++) {
      await sleep(150); b = autoButton();
      if (b && readAutoState() === enabled) return true;
    }
    throw new Error('เกมไม่ยืนยันการเปลี่ยนสถานะ AUTO');
  }

  function scanNpcs() {
    const g = game(), world = g?.world, p = g?.player;
    if (!world || typeof world !== 'object') return [];
    const seen = new WeakSet(), found = [];
    let visited = 0;
    function walk(obj, path, depth) {
      if (!obj || typeof obj !== 'object' || seen.has(obj) || depth > CFG.maxNpcDepth || visited >= CFG.maxNpcObjects) return;
      seen.add(obj); visited++;
      let keys = [];
      try { keys = Object.keys(obj); } catch (_) { return; }
      let x, y, name, kind, flag;
      try { x=obj.x; y=obj.y; name=obj.name; kind=obj.kind; flag=!!(obj.npc||obj.forgeNpc||obj.cookNpc); } catch (_) {}
      const hint = /(^|\.)(shop|forge|cook|merchant|blacksmith|alchemist|teleport|npc)(\.|$)/i.test(path);
      const candidate = Number.isFinite(x) && Number.isFinite(y) &&
        (flag || (kind === 'ally' && typeof name === 'string') ||
        (hint && (typeof name === 'string' || kind === 'ally')));
      if (candidate) found.push({
        key:path, name:typeof name === 'string' && name ? name : path.split('.').pop(),
        kind:kind == null ? '' : String(kind), x, y,
        distance:Number.isFinite(p?.x) && Number.isFinite(p?.y) ? Math.hypot(x-p.x,y-p.y) : null
      });
      if (depth >= CFG.maxNpcDepth) return;
      for (const key of keys) {
        if (/token|cookie|auth|password|secret|session|socket|canvas|context|mapArt/i.test(key)) continue;
        let v; try { v=obj[key]; } catch (_) { continue; }
        if (!v || typeof v !== 'object') continue;
        if (Array.isArray(v)) {
          for (let i=0, n=Math.min(v.length,80); i<n && visited<CFG.maxNpcObjects; i++) walk(v[i],path+'.'+key+'['+i+']',depth+1);
        } else walk(v,path+'.'+key,depth+1);
      }
    }
    walk(world,'game.world',0);
    const unique = new Map(found.map(v=>[v.key,v]));
    return [...unique.values()].sort((a,b)=>(a.distance??Infinity)-(b.distance??Infinity));
  }

  function movementSnapshot() {
    const g=game(), p=g?.player, c=canvas(), cam=g?.cam;
    if (!g || !p || !c) throw new Error('ไม่พบ game/player/Canvas');
    const x=num(p.x), y=num(p.y), cx=num(cam?.x), cy=num(cam?.y), scale=num(g.scale);
    const rect=c.getBoundingClientRect();
    if ([x,y,cx,cy,scale].some(v=>v===null) || scale<=0 || rect.width<=0 || rect.height<=0) {
      throw new Error('ข้อมูลพิกัด กล้อง หรือ scale ยังไม่พร้อม');
    }
    return {g,p,c,x,y,cx,cy,scale,rect};
  }
  function dispatchRightClick(c,x,y) {
    const common={bubbles:true,cancelable:true,view:window,clientX:x,clientY:y,button:2,buttons:2};
    const events=[];
    const send=(type,Ctor,extra={})=>{
      let ev=null,accepted=false,error=null;
      try { ev=new Ctor(type,{...common,...extra}); accepted=c.dispatchEvent(ev); }
      catch(e){error=String(e);}
      events.push({type,trusted:!!ev?.isTrusted,defaultPrevented:!!ev?.defaultPrevented,accepted,error});
    };
    send('pointerdown',PointerEvent,{pointerId:1,pointerType:'mouse',isPrimary:true});
    send('mousedown',MouseEvent);
    send('pointerup',PointerEvent,{pointerId:1,pointerType:'mouse',isPrimary:true,buttons:0});
    send('mouseup',MouseEvent,{buttons:0});
    send('contextmenu',MouseEvent,{buttons:0});
    return events;
  }
  async function executeMove(target) {
    const s=movementSnapshot(), start={x:s.x,y:s.y};
    const distance=Math.hypot(target.x-start.x,target.y-start.y);
    if(distance<=CFG.arrivalRadius) return {ok:true,outcome:'ALREADY_AT_TARGET',start,target,end:start,distanceToTarget:distance};
    const sx=(target.x-s.cx)*s.scale, sy=(target.y-s.cy)*s.scale;
    const clientX=s.rect.left+sx, clientY=s.rect.top+sy;
    if(clientX<s.rect.left||clientX>s.rect.right||clientY<s.rect.top||clientY>s.rect.bottom) {
      throw new Error('เป้าหมายอยู่นอก Canvas ที่มองเห็น ต้องแบ่งเป็น waypoint');
    }
    state.target=target;
    const events=dispatchRightClick(s.c,clientX,clientY);
    const timeout=Math.min(CFG.maxTimeoutMs,Math.max(CFG.minTimeoutMs,distance/CFG.assumedSpeed*1000+CFG.timeoutMarginMs));
    const began=performance.now();
    let moved=false,stationary=0,lastMoveAt=began,last={x:s.x,y:s.y},end=start,minDistance=distance;
    const samples=[],progress=[];
    while(performance.now()-began<timeout) {
      if(state.cancelled) return {ok:false,outcome:'CANCELLED',start,target,end:{x:player()?.x,y:player()?.y},events,samples};
      await sleep(CFG.sampleMs);
      const now=movementSnapshot(), t=performance.now()-began;
      end={x:now.x,y:now.y};
      const step=Math.hypot(now.x-last.x,now.y-last.y);
      const gap=Math.hypot(now.x-target.x,now.y-target.y);
      if(step>0.8){moved=true;stationary=0;lastMoveAt=performance.now();} else stationary++;
      minDistance=Math.min(minDistance,gap);
      progress.push(end); if(progress.length>CFG.stallSamples+1) progress.shift();
      const progressDist=progress.length>1?Math.hypot(progress.at(-1).x-progress[0].x,progress.at(-1).y-progress[0].y):0;
      if(samples.length<500) samples.push({t:Math.round(t),x:+now.x.toFixed(2),y:+now.y.toFixed(2),gap:+gap.toFixed(2),step:+step.toFixed(2)});
      if(moved&&gap<=CFG.arrivalRadius&&stationary>=CFG.stableSamples) {
        return {ok:true,outcome:'ARRIVED',start,target,end,distanceMoved:+Math.hypot(end.x-start.x,end.y-start.y).toFixed(2),distanceToTarget:+gap.toFixed(2),minDistance:+minDistance.toFixed(2),elapsedMs:Math.round(t),events,samples};
      }
      if(!moved&&t>=CFG.movementStartTimeoutMs) return {ok:false,outcome:'NO_MOVEMENT',start,target,end,elapsedMs:Math.round(t),events,samples};
      if(moved&&stationary>=CFG.stallSamples&&gap>CFG.arrivalRadius&&progressDist<2.5&&performance.now()-lastMoveAt>=CFG.stallSamples*CFG.sampleMs) {
        return {ok:false,outcome:'BLOCKED',start,target,end,distanceToTarget:+gap.toFixed(2),minDistance:+minDistance.toFixed(2),elapsedMs:Math.round(t),events,samples};
      }
      last={x:now.x,y:now.y};
    }
    return {ok:false,outcome:'TIMEOUT',start,target,end,distanceToTarget:+Math.hypot(end.x-target.x,end.y-target.y).toFixed(2),minDistance:+minDistance.toFixed(2),events,samples};
  }
  async function moveTo(x,y) {
    if(!Number.isFinite(Number(x))||!Number.isFinite(Number(y))) throw new Error('พิกัด X/Y ไม่ถูกต้อง');
    state.queue.push({x:Number(x),y:Number(y)});
    if(state.busy) return {ok:true,outcome:'QUEUED',queueLength:state.queue.length};
    state.busy=true; state.cancelled=false;
    const results=[];
    try {
      while(state.queue.length&&!state.cancelled) {
        const target=state.queue.shift();
        const result=await executeMove(target); results.push(result); state.lastMove=result;
        if(!result.ok){state.queue.length=0;break;}
        await sleep(250);
      }
    } finally { state.busy=false; state.target=null; render(); }
    return results.length===1?results[0]:results;
  }
  function cancelMove(){state.cancelled=true;state.queue.length=0;}

  function usePotion(key) {
    if (key !== '1' && key !== '2') throw new Error('ปุ่มยาไม่ถูกต้อง');
    const code = key === '1' ? 49 : 50;
    const event = {key:key,code:key === '1' ? 'Digit1' : 'Digit2',keyCode:code,which:code,bubbles:true,cancelable:true};
    document.dispatchEvent(new KeyboardEvent('keydown',event));
    document.dispatchEvent(new KeyboardEvent('keyup',event));
    return true;
  }

  function recordEvent(e) {
    if(!recorder.active) return;
    recorder.events.push({t:Date.now(),type:e.type,button:e.button??null,buttons:e.buttons??null,
      key:e.type.startsWith('key')?e.code:null,trusted:!!e.isTrusted});
    if(recorder.events.length>CFG.recorderMax) recorder.events.shift();
  }
  function recordSample() {
    if(!recorder.active) return;
    const d=readGame();
    recorder.samples.push({t:Date.now(),mapId:d.mapId,x:d.x,y:d.y,hp:d.hp,sp:d.sp,
      moving:d.moving,dead:d.dead,red:d.redPotions,blue:d.bluePotions,weightPct:d.weightPct,
      durability:d.durability,auto:d.auto});
    if(recorder.samples.length>CFG.recorderMax) recorder.samples.shift();
  }
  function startRecorder() {
    if(recorder.active) return;
    recorder.active=true; recorder.startedAt=new Date().toISOString();
    recorder.samples=[]; recorder.events=[];
    recorder.timer=setInterval(recordSample,CFG.recorderIntervalMs);
    recordSample();
  }
  function stopRecorder() {
    recorder.active=false; clearInterval(recorder.timer); recorder.timer=0;
    return {tool:'NightCamp Helper Lite Recorder',startedAt:recorder.startedAt,finishedAt:new Date().toISOString(),
      samples:recorder.samples,events:recorder.events};
  }
  async function copy(value) {
    const text=typeof value==='string'?value:JSON.stringify(value,null,2);
    try { await navigator.clipboard.writeText(text); return true; }
    catch (_) {
      const ta=document.createElement('textarea'); ta.value=text; ta.style.cssText='position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select(); const ok=document.execCommand('copy'); ta.remove(); return ok;
    }
  }

  let panel=null, statusNode=null, npcSelect=null;
  function button(label,id){return '<button id="'+id+'" style="padding:6px 8px;border:1px solid #526176;border-radius:6px;background:#293548;color:#fff;cursor:pointer">'+label+'</button>';}
  function mount() {
    if(panel?.isConnected) return;
    panel=document.createElement('section'); panel.id='nc-helper-lite';
    panel.style.cssText='position:fixed;left:14px;top:85px;z-index:2147483647;width:260px;max-width:92vw;padding:10px;background:#151b25eF;color:#edf2f7;border:1px solid #526176;border-radius:10px;font:12px/1.5 system-ui,sans-serif;box-shadow:0 5px 20px #0008';
    panel.innerHTML='<header id="nchl-head" style="font-weight:700;color:#90cdf4;cursor:move;margin-bottom:7px">⛺ NightCamp Helper Lite 0.1.0</header>'+
      '<div id="nchl-info">รอเกมพร้อม...</div><div id="nchl-status" style="color:#fbd38d;margin:6px 0">พร้อม</div>'+
      '<div style="display:flex;gap:5px;flex-wrap:wrap">'+button('Start','nchl-start')+button('Stop','nchl-stop')+button('Scan NPC','nchl-scan')+button('Copy log','nchl-copy')+'</div>'+
      '<div style="display:flex;gap:5px;margin-top:6px">'+button('ยาแดง (1)','nchl-red')+button('ยาฟ้า (2)','nchl-blue')+'</div>'+
      '<div style="display:flex;gap:5px;margin-top:6px"><select id="nchl-npcs" style="min-width:0;flex:1;background:#263244;color:#fff;padding:5px;border-radius:5px"></select>'+button('เดินไป','nchl-goto')+'</div>'+
      '<div style="display:flex;gap:5px;margin-top:6px">'+button('Record','nchl-record')+button('Stop Rec + Copy','nchl-recstop')+'</div>';
    document.body.appendChild(panel);
    statusNode=$('#nchl-status',panel); npcSelect=$('#nchl-npcs',panel);
    $('#nchl-start',panel).onclick=async()=>{try{if(!readGame().ready)throw new Error('เกม/ตัวละครยังไม่พร้อม');await setAuto(true);state.enabled=true;startRecorder();status('เริ่มทำงานและเปิด AUTO แล้ว');}catch(e){state.enabled=false;status(e.message);}};
    $('#nchl-stop',panel).onclick=async()=>{state.enabled=false;cancelMove();const report=recorder.active?stopRecorder():null;try{await setAuto(false);if(report)await copy(report);status('หยุด Helper ปิด AUTO และคัดลอกบันทึกแล้ว');}catch(e){if(report)await copy(report);status('หยุด Helper แล้ว แต่ปิด AUTO ไม่สำเร็จ: '+e.message);}};
    $('#nchl-scan',panel).onclick=renderNpcs;
    $('#nchl-red',panel).onclick=()=>{try{usePotion('1');status('ส่งคำสั่งยาแดง (ปุ่ม 1)');}catch(e){status(e.message);}};
    $('#nchl-blue',panel).onclick=()=>{try{usePotion('2');status('ส่งคำสั่งยาฟ้า (ปุ่ม 2)');}catch(e){status(e.message);}};
    $('#nchl-goto',panel).onclick=async()=>{const item=scanNpcs().find(n=>n.key===npcSelect.value);if(!item)return status('ไม่พบ NPC ที่เลือก');try{const r=await moveTo(item.x,item.y);status('ผลเดิน: '+r.outcome);}catch(e){status(e.message);}};
    $('#nchl-copy',panel).onclick=()=>copy({state:readGame(),navigation:state,recorder:{samples:recorder.samples.length,events:recorder.events.length}});
    $('#nchl-record',panel).onclick=()=>{startRecorder();status('เริ่มบันทึกข้อมูล');};
    $('#nchl-recstop',panel).onclick=async()=>{const report=stopRecorder();await copy(report);status('หยุดบันทึกและคัดลอกผลแล้ว');};
    const head=$('#nchl-head',panel); let drag=null;
    head.addEventListener('pointerdown',e=>{drag={x:e.clientX-panel.offsetLeft,y:e.clientY-panel.offsetTop};head.setPointerCapture(e.pointerId);});
    head.addEventListener('pointermove',e=>{if(!drag)return;panel.style.left=Math.max(0,e.clientX-drag.x)+'px';panel.style.top=Math.max(0,e.clientY-drag.y)+'px';});
    head.addEventListener('pointerup',()=>drag=null);
    render();
  }
  function status(message){if(statusNode)statusNode.textContent=message;}
  function renderNpcs() {
    const list=scanNpcs(); if(!npcSelect)return;
    npcSelect.replaceChildren();
    for(const n of list){const o=document.createElement('option');o.value=n.key;o.textContent=n.name+' · '+Math.round(n.distance??0)+'u';npcSelect.appendChild(o);}
    status('พบ NPC/เป้าหมาย '+list.length+' รายการ');
    return list;
  }
  function render() {
    if(!panel?.isConnected)return;
    const d=readGame();
    $('#nchl-info',panel).textContent=d.ready?
      'Map: '+(d.mapId??'-')+' | Lv '+(d.level??'-')+'\nHP '+(d.hp??'?')+'/'+(d.hpMax??'?')+' · SP '+(d.sp??'?')+'/'+(d.spMax??'?')+
      '\nยา '+d.redPotions+'/'+d.bluePotions+' · น้ำหนัก '+(d.weightPct===null?'?':d.weightPct+'%')+
      ' · Dur '+(d.durability===null?'?':d.durability+'%')+'\nตำแหน่ง '+d.x+','+d.y+' · AUTO '+(d.auto===null?'?':d.auto?'ON':'OFF'):
      'รอข้อมูลตัวละครในเกมพร้อม...';
    if(state.busy)status('กำลังเดินไป '+state.target?.x+','+state.target?.y);
  }
  function tick(){state.lastTick=Date.now();render();}
  const tickTimer=setInterval(tick,750);
  ['pointerdown','pointerup','mousedown','mouseup','contextmenu','keydown','keyup'].forEach(type=>window.addEventListener(type,recordEvent,true));
  mount();
  const api={
    version:'0.1.0',readGame,scanNpcs,moveTo,cancelMove,setAuto,usePotion,startRecorder,stopRecorder,
    getState:()=>({enabled:state.enabled,busy:state.busy,target:state.target,queue:state.queue.slice(),lastMove:state.lastMove}),
    copy:()=>copy({game:readGame(),npcs:scanNpcs(),state:state,recorder:{active:recorder.active,samples:recorder.samples.length,events:recorder.events.length}})
  };
  window.NightCampHelper=api;
  window.NCMouseNavigator={version:'lite-0.1.0',moveTo,queueTo:points=>Promise.all(points.map(p=>moveTo(p.x,p.y))),cancel:cancelMove,getState:api.getState};
  window.addEventListener('beforeunload',()=>{clearInterval(tickTimer);clearInterval(recorder.timer);},{once:true});
})();