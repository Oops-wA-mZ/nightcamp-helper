// ==UserScript==
// @name         NightCamp Helper - Phase 3B Auto Buy Potions
// @namespace    nightcamp-helper
// @version      0.1.0
// @description  ซื้อยาแดง/ยาฟ้าให้ครบจำนวนเป้าหมาย โดยใช้ UI ร้านค้าของเกม
// @match        https://play.nightcamp.app/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.self !== window.top) return;
  const ROOT_ID = 'nc-helper-p3b';
  const BOOT_KEY = '__ncHelperP3BBoot';
  if (window[BOOT_KEY] || document.getElementById(ROOT_ID)) return;
  window[BOOT_KEY] = true;

  const STORE_KEY = 'ncHelper.p3b.targets';
  const defaults = { red: 100, blue: 50 };
  let targets = { ...defaults };
  try { targets = { ...targets, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') }; } catch (_) {}
  const log = (s) => { status.textContent = s; };
  const el = (tag, css, txt) => {
    const n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (txt !== undefined) n.textContent = txt;
    return n;
  };

  const panel = el('section',
    'position:fixed;z-index:2147483647;right:12px;top:12px;width:270px;padding:10px;' +
    'background:#171b25;color:#eef2f8;border:1px solid #46536a;border-radius:10px;' +
    'box-shadow:0 8px 28px #0009;font:12px/1.45 system-ui,Segoe UI,sans-serif;');
  panel.id = ROOT_ID;
  const heading = el('div', 'font-weight:700;margin-bottom:8px;', 'NC Helper · Phase 3B ซื้อยา');
  panel.appendChild(heading);
  const makeInput = (label, key) => {
    const row = el('label', 'display:flex;justify-content:space-between;align-items:center;margin:6px 0;');
    row.appendChild(el('span', '', label));
    const input = el('input', 'width:76px;padding:4px;background:#0d1119;color:#fff;border:1px solid #46536a;border-radius:5px;');
    input.type = 'number'; input.min = '0'; input.max = '999'; input.step = '1';
    input.value = String(Math.max(0, Math.min(999, Math.floor(Number(targets[key]) || 0))));
    input.addEventListener('change', () => {
      targets[key] = Math.max(0, Math.min(999, Math.floor(Number(input.value) || 0)));
      input.value = String(targets[key]);
      try { localStorage.setItem(STORE_KEY, JSON.stringify(targets)); } catch (_) {}
    });
    row.appendChild(input); panel.appendChild(row);
    return input;
  };
  const redInput = makeInput('ยาแดงเป้าหมาย', 'red');
  const blueInput = makeInput('ยาฟ้าเป้าหมาย', 'blue');
  const run = el('button',
    'width:100%;margin-top:7px;padding:7px;border:0;border-radius:6px;background:#238636;color:#fff;font-weight:700;cursor:pointer;',
    'ซื้อยาให้ครบเป้าหมาย');
  panel.appendChild(run);
  const status = el('div', 'margin-top:8px;color:#b9c6d8;min-height:34px;', 'ตั้งจำนวนเป้าหมาย แล้วกดปุ่มเพื่อเริ่ม');
  panel.appendChild(status);
  document.documentElement.appendChild(panel);

  const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  const getPlayer = () => window.__nc && window.__nc.game && window.__nc.game.player;
  const isOnline = () => {
    const on = window.__ncOnline, O = on && on.O;
    return !!(on && on.ready === true && O && O.status === 'online' && O.socket && O.socket.open === true);
  };
  const itemCard = (src, label) => {
    const cards = Array.from(document.querySelectorAll('#sq .it'));
    // Prefer the exact small-potion image; use the visible item name as a safe fallback.
    const byImage = cards.find(card => Array.from(card.querySelectorAll('img')).some(img => {
      const raw = img.getAttribute('src') || '';
      const clean = raw.split('?')[0].split('#')[0];
      return clean === src || clean.endsWith('/' + src);
    }));
    if (byImage) return byImage;
    return cards.find(card => {
      const name = card.querySelector('.m')?.textContent || '';
      return name.trim().split(/\\s+/)[0] === label;
    }) || null;
  };
  const cartCount = (card) => {
    const b = card && card.querySelector('button.ghost.bt');
    if (!b) return null;
    if (!b.classList.contains('in')) return 0;
    const m = (b.textContent || '').match(/(\d+)/);
    return m ? Number(m[1]) : null;
  };
  const clickKeyB = () => {
    const init = { key: 'b', code: 'KeyB', keyCode: 66, which: 66, bubbles: true, cancelable: true };
    document.dispatchEvent(new KeyboardEvent('keydown', init));
    document.dispatchEvent(new KeyboardEvent('keyup', init));
  };
  const waitForCards = async () => {
    for (let i = 0; i < 40; i++) {
      const r = itemCard('assets/ic_potion.png', 'ยาแดงเล็ก');
      const b = itemCard('assets/ic_sppotion.png', 'ยาฟ้าเล็ก');
      if (r && b) return { red: r, blue: b };
      await wait(200);
    }
    return null;
  };
  const addToCart = async (kind, quantity) => {
    const findCard = () => kind === 'red'
      ? itemCard('assets/ic_potion.png', 'ยาแดงเล็ก')
      : itemCard('assets/ic_sppotion.png', 'ยาฟ้าเล็ก');
    let card = findCard();
    let current = cartCount(card);
    if (current === null) throw new Error('อ่านจำนวนในตะกร้าไม่ได้: ' + kind);
    if (current > quantity) throw new Error('ในตะกร้ามี ' + current + ' ชิ้น มากกว่าที่ต้องซื้อ ' + quantity + ' ชิ้น กรุณาจัดการตะกร้าก่อน');
    for (let i = current; i < quantity; i++) {
      card = findCard();
      const liveButton = card && card.querySelector('button.ghost.bt');
      if (!liveButton) throw new Error('ไม่พบปุ่มใส่ตะกร้าของ ' + (kind === 'red' ? 'ยาแดงเล็ก' : 'ยาฟ้าเล็ก'));
      liveButton.click();
      // Wait for the game's own cart counter to confirm this click before continuing.
      let confirmed = false;
      for (let attempt = 0; attempt < 20; attempt++) {
        await wait(50);
        card = findCard();
        const observed = cartCount(card);
        if (observed === i + 1) { confirmed = true; break; }
        if (observed !== null && observed > i + 1) {
          throw new Error('จำนวนในตะกร้าเพิ่มเกินที่คาดไว้: ' + observed);
        }
      }
      if (!confirmed) throw new Error('เกมไม่ยืนยันการเพิ่ม ' + (kind === 'red' ? 'ยาแดงเล็ก' : 'ยาฟ้าเล็ก') + ' ครั้งที่ ' + (i + 1));
    }
    card = findCard();
    current = cartCount(card);
    if (current !== quantity) throw new Error('จำนวนในตะกร้าไม่ตรง (ต้องการ ' + quantity + ', พบ ' + current + ')');
  };

  let busy = false;
  run.addEventListener('click', async () => {
    if (busy) return;
    busy = true; run.disabled = true; run.style.opacity = '.6';
    try {
      targets.red = Math.max(0, Math.min(999, Math.floor(Number(redInput.value) || 0)));
      targets.blue = Math.max(0, Math.min(999, Math.floor(Number(blueInput.value) || 0)));
      try { localStorage.setItem(STORE_KEY, JSON.stringify(targets)); } catch (_) {}
      if (!isOnline() || !getPlayer()) throw new Error('เกมยังไม่ออนไลน์หรือข้อมูลผู้เล่นไม่พร้อม');
      const p = getPlayer();
      const redOwned = Math.max(0, Number(p.potions) || 0);
      const blueOwned = Math.max(0, Number(p.spPotions) || 0);
      const needRed = Math.max(0, targets.red - redOwned);
      const needBlue = Math.max(0, targets.blue - blueOwned);
      log('มีอยู่: แดง ' + redOwned + ' / ฟ้า ' + blueOwned + ' · ต้องซื้อ: แดง ' + needRed + ' / ฟ้า ' + needBlue);
      if (!needRed && !needBlue) { log('มียาครบตามเป้าหมายแล้ว ไม่ต้องซื้อ'); return; }

      let cards = await waitForCards();
      if (!cards) {
        log('กำลังเปิดร้าน...');
        clickKeyB();
        cards = await waitForCards();
      }
      if (!cards) throw new Error('ไม่พบรายการยาในร้าน กรุณาเปิดร้านลุงโกโก้และลองอีกครั้ง');

      // ป้องกันการซื้อเกินจากตะกร้าเก่าหรือรายการอื่นที่ค้างอยู่
      const allCartButtons = Array.from(document.querySelectorAll('#sq button.ghost.bt.in'));
      const otherCart = allCartButtons.some(b => !b.closest('.it') ||
        ![cards.red, cards.blue].includes(b.closest('.it')));
      if (otherCart) throw new Error('พบสินค้าอื่นค้างในตะกร้า กรุณาเคลียร์ตะกร้าก่อน');

      if (needRed) await addToCart('red', needRed);
      if (needBlue) await addToCart('blue', needBlue);

      const redNow = cartCount(itemCard('assets/ic_potion.png', 'ยาแดงเล็ก'));
      const blueNow = cartCount(itemCard('assets/ic_sppotion.png', 'ยาฟ้าเล็ก'));
      if (redNow !== needRed || blueNow !== needBlue) {
        throw new Error('ตรวจจำนวนในตะกร้าไม่ผ่าน จึงไม่กดยืนยันซื้อ');
      }
      const confirm = Array.from(document.querySelectorAll('#sq button.ghost.bt.pr'))
        .find(b => (b.textContent || '').trim() === 'ยืนยันซื้อ');
      if (!confirm) throw new Error('จำนวนถูกเตรียมแล้ว แต่ไม่พบปุ่มยืนยันซื้อ');
      log('จำนวนตรงแล้ว: แดง ' + needRed + ' / ฟ้า ' + needBlue + ' · กำลังยืนยันซื้อ');
      confirm.click();
      log('ส่งคำสั่งยืนยันซื้อแล้ว · เกมจะจัดการรายการตามระบบร้าน');
    } catch (e) {
      log('หยุดเพื่อความปลอดภัย: ' + (e && e.message ? e.message : String(e)));
    } finally {
      busy = false; run.disabled = false; run.style.opacity = '1';
    }
  });

  // Wait until the game is ready before allowing the purchase control.
  const readiness = setInterval(() => {
    if (isOnline() && getPlayer()) {
      clearInterval(readiness);
      run.disabled = false;
    }
  }, 500);
  run.disabled = true;
  log('รอเข้าแมพและเชื่อมต่อเกม...');
})();
