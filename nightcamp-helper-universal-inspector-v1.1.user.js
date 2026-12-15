// ==UserScript==
// @name         NightCamp Universal Inspector 1.1
// @namespace    https://github.com/Oops-wA-mZ/nightcamp-helper
// @version      1.1.0
// @description  Deep manual gameplay recorder: trusted inputs, state timelines, world entities, UI, network metadata and optional bounded binary frames. HUD only after stable map readiness.
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  const KEY='__NC_UNIVERSAL_INSPECTOR_V11__', HUD='__nc_universal_inspector_v11_hud';
  if(window[KEY]?.installed)return;
  const S=window[KEY]={installed:true,ready:false,running:false,finished:false,events:[],restorers:[],sockets:new WeakSet(),status:'กำลังรอเข้าแมพ',rawBinary:false,maxEvents:12000,maxBytes:18*1024*1024,bytes:0,reportText:'',startedAt:null,stoppedAt:null};
  const iso=()=>new Date().toISOString();
  const redactText=(s,max=12000)=>String(s??'').replace(/("(?:authorization|cookie|set-cookie|token|access_token|refresh_token|password|passwd|secret|session|api[_-]?key)"\\s*:\\s*)"(?:\\\\.|[^"])*"/gi,'$1"[REDACTED]"').replace(/((?:access_token|refresh_token|token|password|passwd|secret|session|api[_-]?key)=)[^&\\s]+/gi,'$1[REDACTED]').slice(0,max);
  const cleanUrl=v=>{try{const u=new URL(v,location.href);u.username='';u.password='';u.search=u.search?'?[query-redacted]':'';u.hash='';return u.href}catch(_){return String(v??'').slice(0,500)}};
  function add(type,data){
    if(!S.running||S.events.length>=S.maxEvents)return;
    let item;try{item=JSON.parse(JSON.stringify(data,(k,v)=>/authorization|cookie|token|password|passwd|secret|session|api[_-]?key/i.test(k)?'[REDACTED]':(typeof v==='string'?redactText(v,12000):v)))}catch(e){item={serializationError:String(e)}}
    const size=(()=>{try{return JSON.stringify(item).length*2+100}catch(_){return 200}})();
    if(S.bytes+size>S.maxBytes){if(!S.limitNoted){S.limitNoted=true;S.events.push({n:S.events.length+1,t:iso(),type:'capture-limit',data:{limit:true}})}return}
    S.bytes+=size;S.events.push({n:S.events.length+1,t:iso(),type,data:item});
    updateHud();
  }
  function readyCheck(){
    try{
      const g=window.__nc?.game,p=g?.player,w=g?.world,c=g?.cam,cv=document.querySelector('#view');
      if(!g||!p||!w||!c||!g.input||g.mapId==null||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
      if(!(w.GW>0&&w.GH>0&&w.CELL>0)||typeof w.fits!=='function'||!Number.isFinite(c.x)||!Number.isFinite(c.y)||!(g.scale>0))return false;
      if(!cv?.isConnected||cv.width<=0||cv.height<=0)return false;
      const r=cv.getBoundingClientRect();return r.width>100&&r.height>100&&getComputedStyle(cv).visibility!=='hidden';
    }catch(_){return false}
  }
  function safeRead(o,k){try{return o?.[k]}catch(_){return undefined}}
  function compact(v,depth=0,seen=new WeakSet()){
    if(v==null||typeof v==='string'||typeof v==='number'||typeof v==='boolean')return typeof v==='string'?redactText(v,1000):v;
    if(typeof v==='function')return '[Function]';
    if(typeof v!=='object')return String(v);
    if(v instanceof Element)return {node:v.tagName,id:v.id||null,classes:String(v.className||'').slice(0,160)};
    if(seen.has(v))return '[Circular]';if(depth>3)return '[DepthLimit]';seen.add(v);
    if(ArrayBuffer.isView(v))return {type:v.constructor.name,byteLength:v.byteLength,preview:Array.from(new Uint8Array(v.buffer,v.byteOffset,Math.min(v.byteLength,24)))};
    if(v instanceof ArrayBuffer)return {type:'ArrayBuffer',byteLength:v.byteLength,preview:Array.from(new Uint8Array(v,0,Math.min(v.byteLength,24)))};
    if(Array.isArray(v))return v.slice(0,40).map(x=>compact(x,depth+1,seen));
    const out={};for(const k of Object.keys(v).slice(0,65)){if(/authorization|cookie|token|password|passwd|secret|session|api[_-]?key/i.test(k)){out[k]='[REDACTED]';continue}out[k]=compact(safeRead(v,k),depth+1,seen)}return out;
  }
  function snapshot(){
    const g=window.__nc?.game,p=g?.player,w=g?.world,c=g?.cam,cv=document.querySelector('#view');
    let canvas=null;if(cv){const r=cv.getBoundingClientRect();canvas={width:cv.width,height:cv.height,rect:{left:r.left,top:r.top,width:r.width,height:r.height}}}
    return {mapId:g?.mapId??null,player:compact(p),camera:compact(c),scale:g?.scale??null,worldMeta:w?{GW:w.GW,GH:w.GH,CELL:w.CELL,width:w.width,height:w.height,topKeys:Object.keys(w).slice(0,100)}:null,input:compact(g?.input),gameKeys:g?Object.keys(g).slice(0,100):[],canvas,document:{visibilityState:document.visibilityState,hasFocus:document.hasFocus(),url:cleanUrl(location.href)}};
  }
  function scanWorld(){
    const root=window.__nc?.game?.world;if(!root)return [];
    const out=[],seen=new WeakSet(),stack=[{v:root,path:'world',d:0}];let visited=0;
    while(stack.length&&out.length<1800&&visited<9000){
      const {v,path,d}=stack.pop();visited++;if(!v||typeof v!=='object'||seen.has(v)||d>5)continue;seen.add(v);
      if(Array.isArray(v)){for(let i=0;i<Math.min(v.length,150);i++)if(v[i]&&typeof v[i]==='object')stack.push({v:v[i],path:path+'['+i+']',d:d+1});continue}
      const x=Number(safeRead(v,'x')),y=Number(safeRead(v,'y'));
      const keys=Object.keys(v);
      if(Number.isFinite(x)&&Number.isFinite(y)){
        const item={path,name:safeRead(v,'name')??safeRead(v,'label')??safeRead(v,'title')??null,kind:safeRead(v,'kind')??safeRead(v,'type')??safeRead(v,'role')??null,x,y,id:safeRead(v,'id')??safeRead(v,'uid')??null};
        for(const k of ['hp','maxHp','health','level','r','radius','amount','count','itemId','owner','dead','active','target','state'])if(keys.includes(k))item[k]=compact(safeRead(v,k),1);
        out.push(item);
      }
      for(const k of keys.slice(0,100)){const child=safeRead(v,k);if(child&&typeof child==='object')stack.push({v:child,path:path+'.'+k,d:d+1})}
    }
    return {visited,entities:out};
  }
  function uiSnapshot(){
    const visible=el=>{try{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'}catch(_){return false}};
    return {title:document.title,text:redactText(Array.from(document.querySelectorAll('[role=dialog],[role=menu],button,[class*=shop i],[class*=modal i],[class*=inventory i]')).filter(visible).slice(0,100).map(e=>(e.innerText||e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,300)).filter(Boolean).join('\n'),8000),
      controls:Array.from(document.querySelectorAll('button,[role=button],[role=dialog],input,select')).filter(visible).slice(0,120).map(e=>({tag:e.tagName,role:e.getAttribute('role'),text:redactText((e.innerText||e.getAttribute('aria-label')||'').trim(),180),disabled:!!e.disabled,checked:!!e.checked,type:e.type||null}))};
  }
  function pathOf(el){const a=[];let n=el;while(n&&n.nodeType===1&&a.length<6){a.push(n.tagName.toLowerCase()+(n.id?'#'+n.id:'')+(typeof n.className==='string'&&n.className.trim()?'.'+n.className.trim().split(/\\s+/).slice(0,2).join('.'):''));n=n.parentElement}return a.join(' > ')}
  function inputInfo(ev){
    const t=ev.target,cv=t?.closest?.('#view')||document.querySelector('#view'),r=cv?.getBoundingClientRect();
    const d={type:ev.type,event:/key/.test(ev.type)?'keyboard':'pointer',key:ev.key,code:ev.code,repeat:ev.repeat,button:ev.button,buttons:ev.buttons,pointerType:ev.pointerType,pointerId:ev.pointerId,clientX:ev.clientX,clientY:ev.clientY,detail:ev.detail,target:pathOf(t),targetText:redactText((t?.innerText||t?.getAttribute?.('aria-label')||'').trim(),180),trusted:ev.isTrusted};
    if(r&&Number.isFinite(ev.clientX)){d.canvas={x:ev.clientX-r.left,y:ev.clientY-r.top,width:r.width,height:r.height};const g=window.__nc?.game,c=g?.cam,s=g?.scale;if(c&&s>0)d.worldGuess={x:d.canvas.x/s+c.x,y:d.canvas.y/s+c.y}}
    return d;
  }
  function patch(obj,key,factory){try{const orig=obj[key];if(typeof orig!=='function')return;const wrapped=factory(orig);obj[key]=wrapped;S.restorers.push(()=>{try{if(obj[key]===wrapped)obj[key]=orig}catch(_){}})}catch(_){}}
  function bytesInfo(data){
    if(data instanceof ArrayBuffer)return {kind:'ArrayBuffer',size:data.byteLength,bytes:new Uint8Array(data)};
    if(ArrayBuffer.isView(data))return {kind:data.constructor.name,size:data.byteLength,bytes:new Uint8Array(data.buffer,data.byteOffset,data.byteLength)};
    return null;
  }
  async function payloadInfo(data){
    try{
      if(typeof data==='string')return {kind:'text',length:data.length,text:redactText(data,16000)};
      let b=bytesInfo(data);
      if(!b&&typeof Blob!=='undefined'&&data instanceof Blob)b={kind:'Blob',size:data.size,bytes:new Uint8Array(await data.slice(0,65536).arrayBuffer())};
      if(b){const preview=Array.from(b.bytes.slice(0,96));const result={kind:b.kind,size:b.size,previewHex:preview.map(x=>x.toString(16).padStart(2,'0')).join(' '),truncated:b.size>65536};
        if(S.rawBinary&&b.size<=65536){let bin='';for(let i=0;i<b.bytes.length;i+=0x8000)bin+=String.fromCharCode(...b.bytes.subarray(i,i+0x8000));result.base64=btoa(bin)}
        return result}
      return {kind:typeof data,summary:redactText(String(data),1000)};
    }catch(e){return {error:String(e)}}
  }
  function attachSocket(ws,source){
    if(!ws||S.sockets.has(ws))return;S.sockets.add(ws);
    try{const listener=async ev=>{const meta={source,url:cleanUrl(ws.url),readyState:ws.readyState,origin:ev.origin||null,data:await payloadInfo(ev.data)};add('ws-receive',meta)};
      ws.addEventListener('message',listener);S.restorers.push(()=>{try{ws.removeEventListener('message',listener)}catch(_){}})}catch(_){}
  }
  function discoverSockets(){
    const root=window.__nc?.game;if(!root)return;const seen=new WeakSet(),stack=[root];let n=0;
    while(stack.length&&n++<5000){const v=stack.pop();if(!v||typeof v!=='object'||seen.has(v))continue;seen.add(v);try{if(typeof WebSocket!=='undefined'&&v instanceof WebSocket)attachSocket(v,'object-graph')}catch(_){}
      if(Array.isArray(v)){for(const x of v.slice(0,80))if(x&&typeof x==='object')stack.push(x);continue}
      for(const k of Object.keys(v).slice(0,80)){const x=safeRead(v,k);if(x&&typeof x==='object')stack.push(x)}
    }
  }
  function start(){
    if(S.running)return;S.events=[];S.bytes=0;S.limitNoted=false;S.finished=false;S.reportText='';S.startedAt=iso();S.stoppedAt=null;S.running=true;S.status='กำลังบันทึก';S.restorers=[];
    add('session-start',{version:'1.1.0',url:cleanUrl(location.href),snapshot:snapshot(),world:scanWorld(),ui:uiSnapshot(),rawBinary:S.rawBinary});
    if(typeof WebSocket!=='undefined'){
      patch(WebSocket.prototype,'send',orig=>function(data){const meta={url:cleanUrl(this.url),readyState:this.readyState,bufferedAmount:this.bufferedAmount};add('ws-send',meta);payloadInfo(data).then(payload=>add('ws-send-payload',{...meta,data:payload}));return orig.apply(this,arguments)});
      const Original=window.WebSocket;try{const Wrapped=new Proxy(Original,{construct(target,args,newTarget){const ws=Reflect.construct(target,args,newTarget);attachSocket(ws,'new-socket');return ws}});window.WebSocket=Wrapped;S.restorers.push(()=>{try{if(window.WebSocket===Wrapped)window.WebSocket=Original}catch(_){}})}catch(_){}
      discoverSockets();
    }
    if(typeof window.fetch==='function')patch(window,'fetch',orig=>function(input,init){
      const url=typeof input==='string'?input:input?.url,method=init?.method||input?.method||'GET';add('fetch-request',{url:cleanUrl(url),method,body:typeof init?.body==='string'?redactText(init.body,5000):init?.body?Object.prototype.toString.call(init.body):null});
      return orig.apply(this,arguments).then(res=>{const m={url:cleanUrl(res.url||url),status:res.status,type:res.type,contentType:res.headers?.get('content-type')};add('fetch-response',m);if(/json|text|javascript|xml|form-urlencoded/i.test(m.contentType||''))res.clone().text().then(t=>add('fetch-response-body',{...m,text:redactText(t,12000)})).catch(()=>{});return res},e=>{add('fetch-error',{url:cleanUrl(url),error:String(e)});throw e})
    });
    if(window.XMLHttpRequest){
      patch(XMLHttpRequest.prototype,'open',orig=>function(method,url){this.__ncV11={method,url:cleanUrl(url)};return orig.apply(this,arguments)});
      patch(XMLHttpRequest.prototype,'send',orig=>function(body){const m=this.__ncV11||{};add('xhr-request',{...m,body:typeof body==='string'?redactText(body,5000):body?Object.prototype.toString.call(body):null});this.addEventListener('loadend',()=>{let response=null;try{if(this.responseType===''||this.responseType==='text')response=redactText(this.responseText,12000);else response={type:this.responseType,summary:compact(this.response)}}catch(_){}add('xhr-response',{...m,status:this.status,responseType:this.responseType,response})},{once:true});return orig.apply(this,arguments)});
    }
    const onInput=ev=>{if(!ev.isTrusted)return;const t=ev.target,tag=t?.tagName?.toLowerCase();if(tag==='input'||tag==='textarea'||t?.isContentEditable)return;add('trusted-input',inputInfo(ev))};
    for(const type of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','contextmenu','wheel','keydown','keyup','touchstart','touchend']){window.addEventListener(type,onInput,true);S.restorers.push(()=>window.removeEventListener(type,onInput,true))}
    const onFocus=()=>add('page-focus',{focused:document.hasFocus(),visibility:document.visibilityState});window.addEventListener('focus',onFocus);window.addEventListener('blur',onFocus);document.addEventListener('visibilitychange',onFocus);S.restorers.push(()=>{window.removeEventListener('focus',onFocus);window.removeEventListener('blur',onFocus);document.removeEventListener('visibilitychange',onFocus)});
    S.stateTimer=setInterval(()=>{add('state-tick',{snapshot:snapshot(),ui:uiSnapshot()});discoverSockets()},1000);
    S.worldTimer=setInterval(()=>add('world-tick',scanWorld()),2000);
    S.perfTimer=setInterval(()=>{try{add('resource-tick',performance.getEntriesByType('resource').slice(-120).map(e=>({name:cleanUrl(e.name),initiatorType:e.initiatorType,duration:e.duration,transferSize:e.transferSize,decodedBodySize:e.decodedBodySize}))) }catch(_){}},8000);
    try{S.mutationObserver=new MutationObserver(records=>{if(!S.running)return;const changes=records.slice(0,40).map(r=>({type:r.type,target:pathOf(r.target),added:r.addedNodes?.length||0,removed:r.removedNodes?.length||0,attribute:r.attributeName||null}));if(changes.length)add('ui-mutation',changes)});S.mutationObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','aria-expanded','aria-hidden']})}catch(_){}
    updateHud();
  }
  function makeReport(){return {tool:'NightCamp Universal Inspector',version:'1.1.0',startedAt:S.startedAt,stoppedAt:S.stoppedAt,page:{url:cleanUrl(location.href),title:document.title},settings:{rawBinary:S.rawBinary,maxEvents:S.maxEvents,maxBytes:S.maxBytes,capturedBytes:S.bytes},finalSnapshot:snapshot(),finalWorld:scanWorld(),finalUI:uiSnapshot(),eventCount:S.events.length,events:S.events}}
  function stop(){
    if(!S.running)return;add('session-stop',{snapshot:snapshot(),world:scanWorld(),ui:uiSnapshot()});S.running=false;S.finished=true;S.stoppedAt=iso();S.status='หยุดแล้ว — พร้อมคัดลอก/ดาวน์โหลด';
    for(const k of ['stateTimer','worldTimer','perfTimer'])clearInterval(S[k]);try{S.mutationObserver?.disconnect()}catch(_){}
    for(const fn of S.restorers.splice(0).reverse())try{fn()}catch(_){}
    S.reportText=JSON.stringify(makeReport(),null,2);updateHud();
  }
  async function copy(){if(!S.finished||!S.reportText){S.status='กรุณาหยุดก่อน';updateHud();return}try{await navigator.clipboard.writeText(S.reportText);S.status='คัดลอกผลแล้ว'}catch(_){S.status='คัดลอกไม่ได้ — ใช้ดาวน์โหลด JSON'}updateHud()}
  function download(){if(!S.finished||!S.reportText){S.status='กรุณาหยุดก่อน';updateHud();return}const u=URL.createObjectURL(new Blob([S.reportText],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='nightcamp-inspector-v1.1-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);S.status='ดาวน์โหลดแล้ว';updateHud()}
  function updateHud(){const e=document.getElementById(HUD);if(!e)return;e.querySelector('[data-status]').textContent=S.status;e.querySelector('[data-count]').textContent=S.running?S.events.length+' events • '+(S.bytes/1024/1024).toFixed(1)+' MB':S.finished?S.events.length+' events • จบแล้ว':'ยังไม่ได้เริ่ม';e.querySelector('[data-start]').disabled=S.running;e.querySelector('[data-stop]').disabled=!S.running;e.querySelector('[data-copy]').disabled=!S.finished;e.querySelector('[data-down]').disabled=!S.finished;e.querySelector('[data-binary]').textContent='Binary: '+(S.rawBinary?'ON':'OFF')}
  function createHud(){if(document.getElementById(HUD))return;const e=document.createElement('div');e.id=HUD;e.style.cssText='position:fixed;z-index:2147483647;right:16px;bottom:16px;width:320px;background:#17212b;color:#fff;border:1px solid #526575;border-radius:12px;padding:12px;font:13px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px #0008';e.innerHTML='<div style="font-weight:700;font-size:14px;margin-bottom:8px">NightCamp Inspector 1.1</div><div data-status style="color:#b9d7ef;margin-bottom:6px"></div><div data-count style="font-size:11px;color:#b7c2cc;margin-bottom:10px"></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><button data-start>▶ เริ่มบันทึก</button><button data-stop>■ หยุด</button><button data-copy disabled>Copy ผล</button><button data-down disabled>ดาวน์โหลด JSON</button><button data-binary style="grid-column:1/3">Binary: OFF</button></div><div style="font-size:10px;color:#aab7c2;margin-top:8px">บันทึกเมื่อกดเริ่มเท่านั้น • หยุดได้ทุกเมื่อ • ข้อมูล Binary อาจมีข้อมูลเซสชัน จึงปิดไว้เป็นค่าเริ่มต้น</div>';for(const b of e.querySelectorAll('button'))b.style.cssText='padding:8px 5px;border:0;border-radius:7px;background:#34495a;color:white;font-weight:600;cursor:pointer';e.querySelector('[data-start]').onclick=start;e.querySelector('[data-stop]').onclick=stop;e.querySelector('[data-copy]').onclick=copy;e.querySelector('[data-down]').onclick=download;e.querySelector('[data-binary]').onclick=()=>{S.rawBinary=!S.rawBinary;updateHud()};document.body.appendChild(e);updateHud()}
  let stable=0;const gate=setInterval(()=>{if(readyCheck())stable++;else stable=0;if(stable>=3){clearInterval(gate);S.ready=true;S.status='พร้อม — เข้าแมพแล้ว กดเริ่มเมื่อพร้อม';createHud()}},800);
})();