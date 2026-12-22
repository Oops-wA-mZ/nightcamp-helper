// ==UserScript==
// @name         Night Camp Smart Assistant
// @namespace    http://tampermonkey.net/
// @version      1.4.5
// @description  ผู้ช่วยฟาร์มต่อเนื่อง Night Camp + เช็กยา/น้ำหนัก + วิ่งหาลุงโกโก้ซื้อยา + แจ้งเตือน Telegram
// @author       Oops-wA-mZ
// @match        *://play.nightcamp.app/*
// @match        *://*.nightcamp.app/*
// @updateURL    https://raw.githubusercontent.com/Oops-wA-mZ/nightcamp-helper/work/v1.2.1-feature-parity/nightcamp-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/Oops-wA-mZ/nightcamp-helper/work/v1.2.1-feature-parity/nightcamp-helper.user.js
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      api.telegram.org
// @run-at       document-idle
// ==/UserScript==

(function() {
    'use strict';

    if (window.top !== window.self) return;

    const win = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    const readInt = (key, fallback, min, max) => {
        const raw = localStorage.getItem(key);
        const value = raw === null || raw.trim() === '' ? fallback : Number.parseInt(raw, 10);
        return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    };
    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
    const gmGet = (key, fallback = '') => {
        try { return typeof GM_getValue === 'function' ? GM_getValue(key, fallback) : fallback; }
        catch (_) { return fallback; }
    };
    const gmSet = (key, value) => {
        if (typeof GM_setValue !== 'function') throw new Error('Tampermonkey storage API unavailable');
        return GM_setValue(key, value);
    };

    const STATE = {
        enabled: false,
        targetMap: localStorage.getItem('nc_bot_map') || '',
        maxPlayers: readInt('nc_bot_maxp', 3, 2, 99),
        minPotRed: readInt('nc_bot_min_red', 10, 0, 9999),
        minPotBlue: readInt('nc_bot_min_blue', 10, 0, 9999),
        buyQtyRed: readInt('nc_bot_buy_red', 50, 0, 9999),
        buyQtyBlue: readInt('nc_bot_buy_blue', 30, 0, 9999),
        maxWeightPct: readInt('nc_bot_max_wt', 85, 10, 100),
        minDurPct: readInt('nc_bot_min_dur', 25, 1, 99),
        aspdTuneLevel: readInt('nc_helper_aspd_level', 1, 1, 10),
        aspdBoosterEnabled: localStorage.getItem('nc_helper_aspd_enabled') === '1',
        aspdHookInstalled: false,
        tgToken: gmGet('nc_tg_token', ''),
        tgChatId: gmGet('nc_tg_chatid', localStorage.getItem('nc_tg_chatid') || ''),
        lastHopTime: 0,
        lastDashTime: 0,
        busy: false,
        statusText: 'รอกดเริ่มทำงาน'
    };

    function ensureCollapseControls(ui) {
        if (!ui || !document.body) return;
        const header = ui.querySelector('#nch-drag-handle');
        if (!header) return;

        let collapse = ui.querySelector('#nch-collapse');
        if (!collapse) {
            collapse = document.createElement('button');
            collapse.id = 'nch-collapse';
            collapse.type = 'button';
            collapse.textContent = '—';
            collapse.title = 'ย่อ HUD เป็นปุ่มวงกลม';
            collapse.style.cssText = 'position:absolute;top:5px;right:42px;z-index:2;width:22px;height:22px;padding:0;border:1px solid rgba(160,174,192,.55);border-radius:50%;background:rgba(45,55,72,.9);color:#fff;cursor:pointer;font-weight:bold;line-height:18px;';
            // Keep the control outside the drag header so legacy HUD drag handlers cannot capture its pointer.
            ui.appendChild(collapse);
        }

        let mini = document.getElementById('nch-mini');
        if (!mini) {
            mini = document.createElement('button');
            mini.id = 'nch-mini';
            mini.type = 'button';
            mini.textContent = '⛺';
            mini.title = 'ขยาย Night Camp Helper';
            mini.setAttribute('aria-label', 'ขยาย Night Camp Helper');
            mini.style.cssText = 'display:none;position:fixed;z-index:2147483647;width:46px;height:46px;padding:0;border:1px solid rgba(99,179,237,.9);border-radius:50%;background:rgba(18,22,28,.82);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);box-shadow:0 4px 15px rgba(0,0,0,.35);color:#63b3ed;font-size:22px;cursor:pointer;align-items:center;justify-content:center;';
            document.body.appendChild(mini);
        }

        if (collapse.dataset.bound !== '1') {
            collapse.dataset.bound = '1';
            collapse.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                const rect = ui.getBoundingClientRect();
                mini.style.left = Math.max(0, Math.min(window.innerWidth - 50, rect.left)) + 'px';
                mini.style.top = Math.max(0, Math.min(window.innerHeight - 50, rect.top)) + 'px';
                ui.style.display = 'none';
                mini.style.display = 'flex';
                try { localStorage.setItem('nc_helper_ui_collapsed', '1'); } catch (_) {}
            });
        }
        if (mini.dataset.bound !== '1') {
            mini.dataset.bound = '1';
            mini.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                ui.style.display = 'block';
                mini.style.display = 'none';
                try { localStorage.setItem('nc_helper_ui_collapsed', '0'); } catch (_) {}
            });
        }

        let collapsed = false;
        try { collapsed = localStorage.getItem('nc_helper_ui_collapsed') === '1'; } catch (_) {}
        if (collapsed) {
            let left = 14;
            let top = 85;
            try {
                const saved = JSON.parse(localStorage.getItem('nc_helper_ui_bounds') || 'null');
                if (saved && Number.isFinite(saved.left)) left = saved.left;
                if (saved && Number.isFinite(saved.top)) top = saved.top;
            } catch (_) {
                const rect = ui.getBoundingClientRect();
                if (rect.width && rect.height) { left = rect.left; top = rect.top; }
            }
            mini.style.left = Math.max(0, Math.min(window.innerWidth - 50, left)) + 'px';
            mini.style.top = Math.max(0, Math.min(window.innerHeight - 50, top)) + 'px';
            ui.style.display = 'none';
            mini.style.display = 'flex';
        } else {
            mini.style.display = 'none';
        }
    }

    function ensureAspdControl(ui) {
        if (!ui) return;
        let panel = ui.querySelector('#nch-aspd-panel');
        if (!panel) {
            panel = document.createElement('details');
            panel.id = 'nch-aspd-panel';
            panel.open = true;
            panel.style.cssText = 'margin-bottom:7px;background:#1a202c;padding:5px 7px;border-radius:5px;border:1px solid #2d3748;';
            panel.innerHTML = '<summary style="cursor:pointer;font-size:12px;color:#9ae6b4;">⚔️ Attack Speed Booster (ทดลอง)</summary><div style="margin-top:7px;font-size:11.5px;"><button id="nch-aspd-toggle" type="button" style="width:100%;padding:6px;border:0;border-radius:4px;background:#4a5568;color:#fff;font-weight:bold;cursor:pointer;">ปิดบูสเตอร์</button><div style="display:flex;justify-content:space-between;gap:8px;margin-top:7px;"><label for="nch-aspd-level">ระดับบูสเตอร์</label><b id="nch-aspd-level-value" style="color:#9ae6b4;"></b></div><input id="nch-aspd-level" type="range" min="1" max="10" step="1" style="width:100%;accent-color:#48bb78;"><div style="display:flex;justify-content:space-between;color:#a0aec0;"><span>ระดับ 1</span><span id="nch-aspd-mult"></span><span>ระดับ 10</span></div><div id="nch-aspd-hook-state" style="color:#fbd38d;margin-top:5px;">กำลังตรวจสูตรเกม...</div><div style="color:#a0aec0;margin-top:4px;">เปิดใช้เฉพาะตอนต้องการสู้บอส • ปิดแล้วคืนสูตรเดิม • ระดับสูงสุด 10</div></div>';
            const telegram = Array.from(ui.querySelectorAll('details')).find(d => /Telegram/.test(d.textContent));
            if (telegram) ui.insertBefore(panel, telegram); else ui.appendChild(panel);
        }
        const slider = panel.querySelector('#nch-aspd-level');
        const toggle = panel.querySelector('#nch-aspd-toggle');
        if (!slider || !toggle) return;
        slider.value = String(STATE.aspdTuneLevel);
        const update = () => {
            STATE.aspdTuneLevel = Math.max(1, Math.min(10, Number.parseInt(slider.value, 10) || 1));
            try { localStorage.setItem('nc_helper_aspd_level', String(STATE.aspdTuneLevel)); } catch (_) {}
            const label = panel.querySelector('#nch-aspd-level-value');
            const mult = panel.querySelector('#nch-aspd-mult');
            if (label) label.textContent = 'ระดับ ' + STATE.aspdTuneLevel + '/10';
            if (mult) mult.textContent = (1 + (STATE.aspdTuneLevel - 1) * 0.01).toFixed(2) + '×';
            renderBoosterState(panel);
        };
        if (slider.dataset.bound !== '1') {
            slider.dataset.bound = '1';
            slider.addEventListener('input', update);
        }
        if (toggle.dataset.bound !== '1') {
            toggle.dataset.bound = '1';
            toggle.addEventListener('click', () => {
                STATE.aspdBoosterEnabled = !STATE.aspdBoosterEnabled;
                try { localStorage.setItem('nc_helper_aspd_enabled', STATE.aspdBoosterEnabled ? '1' : '0'); } catch (_) {}
                renderBoosterState(panel);
            });
        }
        update();
        renderBoosterState(panel);
    }

    function renderBoosterState(panel) {
        if (!panel) return;
        const toggle = panel.querySelector('#nch-aspd-toggle');
        const state = panel.querySelector('#nch-aspd-hook-state');
        if (toggle) {
            toggle.textContent = STATE.aspdBoosterEnabled ? '⚡ เปิดบูสเตอร์อยู่ — กดเพื่อปิด' : 'ปิดบูสเตอร์ — กดเพื่อเปิด';
            toggle.style.background = STATE.aspdBoosterEnabled ? '#276749' : '#4a5568';
        }
        if (state) {
            state.textContent = !STATE.aspdHookInstalled
                ? 'กำลังรอจุดเชื่อมสูตรโจมตีของเกม...'
                : STATE.aspdBoosterEnabled
                    ? 'เชื่อมสูตรแล้ว • เปิดทดลองระดับ ' + STATE.aspdTuneLevel + '/10'
                    : 'เชื่อมสูตรแล้ว • ปิดอยู่ ใช้สูตรเดิม';
            state.style.color = STATE.aspdBoosterEnabled && STATE.aspdHookInstalled ? '#9ae6b4' : '#fbd38d';
        }
    }

    // ================= สร้างกล่องควบคุม (Floating UI) =================
    function ensureUI() {
        if (!document.body) return;
        const existingUI = document.getElementById('nc-helper-ui');
        if (existingUI) {
            // Refresh the heading when a newer userscript is injected over an older HUD.
            const existingTitle = existingUI.querySelector('#nch-drag-handle strong');
            if (existingTitle) existingTitle.textContent = '⛺ Night Camp Helper v1.4.5';
            existingUI.dataset.nchVersion = '1.4.5';
            ensureCollapseControls(existingUI);
            ensureAspdControl(existingUI);
            return;
        }

        const ui = document.createElement('div');
        ui.id = 'nc-helper-ui';
        ui.style.cssText = `
            position: fixed; top: 85px; left: 14px; z-index: 2147483647;
            background: rgba(18, 22, 28, 0.68); color: #f0f4f8;
            border: 1px solid rgba(99, 179, 237, 0.72); border-radius: 10px;
            padding: 9px 10px; font-family: sans-serif; font-size: 12.5px;
            width: 275px; min-width: 230px; min-height: 120px;
            max-width: min(92vw, 620px); max-height: 85vh; overflow: auto;
            resize: both; box-sizing: border-box;
            box-shadow: 0 4px 15px rgba(0,0,0,0.35);
            backdrop-filter: blur(7px); -webkit-backdrop-filter: blur(7px);
            user-select: none; pointer-events: auto;
        `;
        ui.innerHTML = `
            <div id="nch-drag-handle" title="ลากเพื่อย้ายหน้าต่าง • ปรับขนาดได้ที่มุมขวาล่าง" style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px; border-bottom:1px solid rgba(160,174,192,.35); padding-bottom:5px; cursor:move; touch-action:none;">
                <strong style="color:#63b3ed;">⛺ Night Camp Helper v1.4.4</strong>
                <span id="nch-ch" style="font-size:11px; background:rgba(45,55,72,.7); padding:2px 6px; border-radius:4px;">CH: -</span>
            </div>
            <div style="margin-bottom:6px; line-height:1.45;">
                <div>🗺️ ปัจจุบัน: <b id="nch-curmap" style="color:#9ae6b4;">-</b></div>
                <div>📍 เป้าหมาย: <b id="nch-map" style="color:#fbd38d;">${escapeHtml(STATE.targetMap || 'ยังไม่บันทึก')}</b></div>
                <div style="display:flex; justify-content:space-between;">
                    <span>🧪 ยา: <b id="nch-pots" style="color:#feb2b2;">0</b> / <b id="nch-sppots" style="color:#90cdf4;">0</b></span>
                    <span>🎒 หนัก: <b id="nch-wt" style="color:#faf089;">0%</b></span>
                </div>
                <div>👥 คนในแมพ: <b id="nch-players">1</b> คน</div>
                <div style="font-size:11.5px; color:#a0aec0; margin-top:2px;">สถานะ: <span id="nch-status">${escapeHtml(STATE.statusText)}</span></div>
            </div>
            <div style="display:flex; gap:5px; margin-bottom:6px;">
                <button id="nch-setmap" style="flex:1; padding:4px; background:#3182ce; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:12px;">📌 จำแมพนี้</button>
                <select id="nch-maxp" style="padding:4px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:4px; font-size:12px;">
                    <option value="2" ${STATE.maxPlayers === 2 ? 'selected' : ''}>หนีเมื่อ > 2 คน</option>
                    <option value="3" ${STATE.maxPlayers === 3 ? 'selected' : ''}>หนีเมื่อ > 3 คน</option>
                    <option value="4" ${STATE.maxPlayers === 4 ? 'selected' : ''}>หนีเมื่อ > 4 คน</option>
                    <option value="99" ${STATE.maxPlayers === 99 ? 'selected' : ''}>ไม่ย้าย CH</option>
                </select>
            </div>
            <details style="margin-bottom:6px; background:#1a202c; padding:5px 7px; border-radius:5px; border:1px solid #2d3748;">
                <summary style="cursor:pointer; font-size:12px; color:#fbd38d;">⚙️ ตั้งค่ายา & น้ำหนักกระเป๋า</summary>
                <div style="margin-top:6px; display:grid; grid-template-columns: 1fr 1fr; gap:5px; font-size:11.5px;">
                    <div>
                        <label>กลับเมื่อยาแดง <</label>
                        <input id="nch-min-red" type="number" value="${STATE.minPotRed}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <div>
                        <label>ซื้อยาแดง (ขวด)</label>
                        <input id="nch-buy-red" type="number" value="${STATE.buyQtyRed}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <div>
                        <label>กลับเมื่อยาฟ้า <</label>
                        <input id="nch-min-blue" type="number" value="${STATE.minPotBlue}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <div>
                        <label>ซื้อยาฟ้า (ขวด)</label>
                        <input id="nch-buy-blue" type="number" value="${STATE.buyQtyBlue}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <div style="grid-column: span 2;">
                        <label>กลับค่ายเมื่อน้ำหนักเกิน (%)</label>
                        <input id="nch-max-wt" type="number" value="${STATE.maxWeightPct}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <div style="grid-column: span 2;">
                        <label>ซ่อมเมื่อความทนทานอาวุธต่ำกว่า (%)</label>
                        <input id="nch-min-dur" type="number" min="1" max="99" value="${STATE.minDurPct}" style="width:100%; box-sizing:border-box; padding:3px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:3px;">
                    </div>
                    <button id="nch-cfg-save" style="grid-column: span 2; padding:4px; background:#2b6cb0; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:11.5px;">💾 บันทึกค่าตั้งค่ายา</button>
                </div>
            </details>
            <details style="margin-bottom:7px; background:#1a202c; padding:5px 7px; border-radius:5px; border:1px solid #2d3748;">
                <summary style="cursor:pointer; font-size:12px; color:#90cdf4;">🔔 ตั้งค่าแจ้งเตือน Telegram</summary>
                <div style="margin-top:6px; display:flex; flex-direction:column; gap:5px;">
                    <input id="nch-tg-token" type="password" placeholder="ใส่ Bot Token" value="${escapeHtml(STATE.tgToken)}" style="padding:4px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:4px; font-size:12px;">
                    <input id="nch-tg-chat" type="text" placeholder="ใส่ Chat ID" value="${escapeHtml(STATE.tgChatId)}" style="padding:4px; background:#2d3748; color:#fff; border:1px solid #4a5568; border-radius:4px; font-size:12px;">
                    <button id="nch-tg-save" style="padding:4px; background:#319795; color:#fff; border:none; border-radius:4px; cursor:pointer; font-size:12px;">💾 บันทึก & ทดสอบส่งข้อความ</button>
                </div>
            </details>
            <button id="nch-toggle" style="width:100%; padding:7px; font-weight:bold; background:${STATE.enabled ? '#e53e3e' : '#38a169'}; color:#fff; border:none; border-radius:5px; cursor:pointer;">
                ${STATE.enabled ? '⏹ หยุดระบบผู้ช่วย' : '▶ เริ่มระบบผู้ช่วย'}
            </button>
        `;
        document.body.appendChild(ui);
        ensureCollapseControls(ui);
        ensureAspdControl(ui);
        bindUIEvents();
    }

    function bindUIEvents() {
        const ui = document.getElementById('nc-helper-ui');
        const dragHandle = document.getElementById('nch-drag-handle');
        if (ui) {
            try {
                const saved = JSON.parse(localStorage.getItem('nc_helper_ui_bounds') || 'null');
                if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
                    ui.style.left = Math.max(0, Math.min(window.innerWidth - 80, saved.left)) + 'px';
                    ui.style.top = Math.max(0, Math.min(window.innerHeight - 60, saved.top)) + 'px';
                }
                if (saved && Number.isFinite(saved.width) && saved.width >= 230) ui.style.width = Math.min(saved.width, window.innerWidth * 0.92) + 'px';
                if (saved && Number.isFinite(saved.height) && saved.height >= 120) ui.style.height = Math.min(saved.height, window.innerHeight * 0.85) + 'px';
            } catch (_) {}
            const saveBounds = () => {
                const r = ui.getBoundingClientRect();
                localStorage.setItem('nc_helper_ui_bounds', JSON.stringify({
                    left: Math.round(r.left), top: Math.round(r.top),
                    width: Math.round(r.width), height: Math.round(r.height)
                }));
            };
            ui.addEventListener('pointerup', saveBounds);
            ui.addEventListener('mouseup', saveBounds);
            if (dragHandle) {
                let drag = null;
                dragHandle.addEventListener('pointerdown', event => {
                    if (event.button !== 0 || event.target.closest('button')) return;
                    drag = { x: event.clientX, y: event.clientY, left: ui.offsetLeft, top: ui.offsetTop };
                    dragHandle.setPointerCapture(event.pointerId);
                    event.preventDefault();
                });
                dragHandle.addEventListener('pointermove', event => {
                    if (!drag) return;
                    const maxLeft = Math.max(0, window.innerWidth - 80);
                    const maxTop = Math.max(0, window.innerHeight - 60);
                    ui.style.left = Math.max(0, Math.min(maxLeft, drag.left + event.clientX - drag.x)) + 'px';
                    ui.style.top = Math.max(0, Math.min(maxTop, drag.top + event.clientY - drag.y)) + 'px';
                });
                const stopDrag = () => { if (drag) { drag = null; saveBounds(); } };
                dragHandle.addEventListener('pointerup', stopDrag);
                dragHandle.addEventListener('pointercancel', stopDrag);
            }
        }
        const setMapBtn = document.getElementById('nch-setmap');
        if (setMapBtn) {
            setMapBtn.addEventListener('click', () => {
                const data = getGameData();
                if (data.mapName) {
                    STATE.targetMap = data.mapName;
                    localStorage.setItem('nc_bot_map', data.mapName);
                    const mapEl = document.getElementById('nch-map');
                    if (mapEl) mapEl.textContent = data.mapName;
                    setStatus(`📌 บันทึกแมพ "${data.mapName}" แล้ว`);
                } else {
                    setStatus('⚠️ ยังไม่เห็นชื่อแมพ');
                }
            });
        }

        const maxpSel = document.getElementById('nch-maxp');
        if (maxpSel) {
            maxpSel.addEventListener('change', (e) => {
                STATE.maxPlayers = parseInt(e.target.value, 10);
                localStorage.setItem('nc_bot_maxp', STATE.maxPlayers);
            });
        }

        const aspdLevel = document.getElementById('nch-aspd-level');
        if (aspdLevel) {
            const updateAspdLevel = () => {
                STATE.aspdTuneLevel = Math.max(1, Math.min(10, Number.parseInt(aspdLevel.value, 10) || 1));
                localStorage.setItem('nc_helper_aspd_level', String(STATE.aspdTuneLevel));
                const label = document.getElementById('nch-aspd-level-value');
                const mult = document.getElementById('nch-aspd-mult');
                if (label) label.textContent = `ระดับ ${STATE.aspdTuneLevel}/10`;
                if (mult) mult.textContent = `${(1 + (STATE.aspdTuneLevel - 1) * 0.01).toFixed(2)}×`;
            };
            aspdLevel.addEventListener('input', updateAspdLevel);
            updateAspdLevel();
        }

        const cfgSaveBtn = document.getElementById('nch-cfg-save');
        if (cfgSaveBtn) {
            cfgSaveBtn.addEventListener('click', () => {
                try {
                const values = [
                    ['nch-min-red', 0, 9999], ['nch-buy-red', 0, 9999],
                    ['nch-min-blue', 0, 9999], ['nch-buy-blue', 0, 9999],
                    ['nch-max-wt', 10, 100], ['nch-min-dur', 1, 99]
                ].map(([id, min, max]) => {
                    const raw = document.getElementById(id).value.trim();
                    const value = Number(raw);
                    if (raw === '' || !Number.isInteger(value) || value < min || value > max) throw new Error('ค่าตั้งค่าไม่ถูกต้อง: ' + id);
                    return value;
                });
                [STATE.minPotRed, STATE.buyQtyRed, STATE.minPotBlue, STATE.buyQtyBlue, STATE.maxWeightPct, STATE.minDurPct] = values;
                localStorage.setItem('nc_bot_min_red', STATE.minPotRed);
                localStorage.setItem('nc_bot_buy_red', STATE.buyQtyRed);
                localStorage.setItem('nc_bot_min_blue', STATE.minPotBlue);
                localStorage.setItem('nc_bot_buy_blue', STATE.buyQtyBlue);
                localStorage.setItem('nc_bot_max_wt', STATE.maxWeightPct);
                localStorage.setItem('nc_bot_min_dur', STATE.minDurPct);
                setStatus('💾 บันทึกตั้งค่ายาและน้ำหนักแล้ว');
                } catch (error) { setStatus('⚠️ ' + error.message); }
            });
        }

        const tgSaveBtn = document.getElementById('nch-tg-save');
        if (tgSaveBtn) {
            tgSaveBtn.addEventListener('click', async () => {
                STATE.tgToken = document.getElementById('nch-tg-token').value.trim();
                STATE.tgChatId = document.getElementById('nch-tg-chat').value.trim();
                if (!STATE.tgToken || !/^[-0-9]+$/.test(STATE.tgChatId)) {
                    setStatus('⚠️ กรุณาตรวจสอบ Bot Token และ Chat ID');
                    return;
                }
                try {
                    await gmSet('nc_tg_token', STATE.tgToken);
                    await gmSet('nc_tg_chatid', STATE.tgChatId);
                    localStorage.removeItem('nc_tg_token');
                    localStorage.removeItem('nc_tg_chatid');
                    sendTelegram('✅ ทดสอบการแจ้งเตือน Night Camp Helper v1.2.6');
                    setStatus('💾 บันทึกค่า Telegram แล้ว กำลังส่งข้อความทดสอบ');
                } catch (error) {
                    setStatus('❌ บันทึก Token ไม่สำเร็จ: ' + error.message);
                }
            });
        }

        const toggleBtn = document.getElementById('nch-toggle');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', async (e) => {
                if (!STATE.enabled) {
                    const data = getGameData();
                    if (!data.isReady) {
                        setStatus('⛔ Pre-Flight: ยังโหลดข้อมูลตัวละครไม่พร้อม');
                        return;
                    }
                    if (data.isDead) {
                        setStatus('⛔ Pre-Flight: ตัวละครหมดแรง ต้องกลับเข้าค่ายก่อน');
                        return;
                    }
                    if (!STATE.targetMap && data.mapName && !data.isAtCamp) {
                        STATE.targetMap = data.mapName;
                        localStorage.setItem('nc_bot_map', data.mapName);
                        const mapEl = document.getElementById('nch-map');
                        if (mapEl) mapEl.textContent = data.mapName;
                    }
                    if (!STATE.targetMap) {
                        setStatus('⛔ Pre-Flight: กรุณาเลือกแมพเป้าหมายก่อนเริ่ม');
                        return;
                    }
                    const NC = win.NC || {};
                    const mapKit = NC.MapWin && NC.MapWin.kit;
                    const targetEntry = Object.entries(NC.MAPS || {}).find(([id, item]) =>
                        id === STATE.targetMap ||
                        (item && typeof item.name === 'string' &&
                            (item.name === STATE.targetMap || item.name.includes(STATE.targetMap)))
                    );
                    const canTravel = Boolean(
                        targetEntry &&
                        mapKit &&
                        typeof mapKit.warpOf === 'function' &&
                        typeof mapKit.warpTo === 'function'
                    );
                    if (!canTravel) {
                        setStatus('⛔ Pre-Flight: ไม่พบแผนที่เป้าหมายหรือ API วาร์ปจริงของเกม');
                        return;
                    }

                    // TEMP TEST MODE: durability detection is bypassed so other
                    // helper systems can be live-tested. Repair automation is skipped
                    // whenever durability is unknown; restore this gate after detection is fixed.
                    const startButton = e.currentTarget;
                    const autoButton = getGameAutoButton();
                    if (!autoButton) {
                        setStatus('⛔ ไม่พบปุ่ม Auto ของเกม');
                        return;
                    }
                    const initialAutoState = readGameAutoState(autoButton);
                    if (initialAutoState === true) {
                        setStatus('⛔ กรุณาปิด Auto ของเกมก่อน แล้วกดเริ่มผู้ช่วยอีกครั้ง');
                        return;
                    }
                    if (initialAutoState !== false) {
                        setStatus('⛔ อ่านสถานะ Auto ไม่ได้ — หยุดก่อนเพื่อป้องกันการกดสลับผิด');
                        return;
                    }
                    helperAutoState = false;
                    STATE.busy = true;
                    setStatus('🛡️ ยืนยัน Auto ปิดแล้ว: กลับค่ายและตรวจความพร้อม...');
                    const autoOff = await setGameAutoEnabled(false);
                    if (!autoOff) {
                        STATE.busy = false;
                        setStatus('⛔ ไม่สามารถยืนยันว่า Auto ปิดอยู่ได้ — หยุดการเตรียมตัวไว้ก่อน');
                        return;
                    }
                    if (!data.isAtCamp) {
                        const campIssued = await warpToMap('ค่ายกลางป่า', 'camp');
                        const campData = getGameData();
                        if (!campIssued || !campData.isAtCamp) {
                            STATE.busy = false;
                            setStatus('⛔ กลับค่ายไม่สำเร็จหรือยืนยันตำแหน่งไม่ได้ — คงปิด Auto ไว้');
                            return;
                        }
                    }

                    const campCheck = getGameData();
                    if (!campCheck.isReady || campCheck.isDead || !campCheck.isAtCamp ||
                        !campCheck.weightKnown || campCheck.weightPct >= STATE.maxWeightPct) {
                        STATE.busy = false;
                        setStatus('⛔ Pre-Flight ไม่ผ่าน: สถานะตัวละคร/ค่าย/น้ำหนักยังไม่พร้อม — คงปิด Auto ไว้');
                        return;
                    }
                    if (!campCheck.durabilityKnown) {
                        setStatus('⚠️ โหมดทดสอบ: ข้ามการตรวจความทนทานชั่วคราว — ระบบซ่อมอาวุธจะไม่ทำงานจนกว่าจะอ่านค่าได้');
                    }

                    // Do not toggle the game's Auto here. runRoutine() performs camp
                    // preparation first and only enables Auto after verified return to target.
                    STATE.enabled = true;
                    STATE.busy = false;
                    startButton.textContent = '⏹ หยุดระบบผู้ช่วย';
                    startButton.style.background = '#e53e3e';
                    setStatus('🛡️ เริ่มขั้นตอนเตรียมตัวที่ค่ายแล้ว — ยังไม่เปิด Auto');
                } else {
                    STATE.enabled = false;
                    e.currentTarget.textContent = '▶ เริ่มระบบผู้ช่วย';
                    e.currentTarget.style.background = '#38a169';
                    setStatus('หยุดทำงานชั่วคราว');
                }
            });
        }
    }

    async function sendTelegram(msg) {
        if (!STATE.tgToken || !STATE.tgChatId) return false;
        if (!/^[-0-9]+$/.test(STATE.tgChatId) || !/^[0-9]+:[A-Za-z0-9_-]+$/.test(STATE.tgToken)) {
            setStatus('⚠️ รูปแบบ Telegram Token/Chat ID ไม่ถูกต้อง');
            return false;
        }
        try {
            const url = `https://api.telegram.org/bot${STATE.tgToken}/sendMessage`;
            const body = JSON.stringify({ chat_id: STATE.tgChatId, text: `⛺ [Night Camp]\n${String(msg).slice(0, 3500)}` });
            let result;
            if (typeof GM_xmlhttpRequest === 'function') {
                result = await new Promise((resolve, reject) => GM_xmlhttpRequest({
                    method: 'POST', url, headers: { 'Content-Type': 'application/json' }, data: body, timeout: 10000,
                    onload: response => {
                        let parsed;
                        try { parsed = JSON.parse(response.responseText); } catch (_) { return reject(new Error('Invalid Telegram response')); }
                        if (response.status < 200 || response.status >= 300) return reject(new Error(parsed?.description || `HTTP ${response.status}`));
                        resolve(parsed);
                    },
                    onerror: () => reject(new Error('Telegram network error')),
                    ontimeout: () => reject(new Error('Telegram request timed out'))
                }));
                if (result?.ok !== true) throw new Error(result?.description || 'Telegram rejected the message');
            } else {
                const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
                result = await response.json().catch(() => null);
                if (!response.ok || result?.ok !== true) throw new Error(result?.description || `HTTP ${response.status}`);
            }
            return true;
        } catch (error) {
            setStatus('⚠️ Telegram ส่งไม่สำเร็จ: ' + error.message);
            return false;
        }
    }

    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const setStatus = txt => {
        STATE.statusText = txt;
        const el = document.getElementById('nch-status');
        if (el) el.textContent = txt;
    };

    function playBeep() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(520, ctx.currentTime);
            osc.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.3);
        } catch (e) {}
    }

    function realClick(el) {
        if (!el) return;
        const opts = { bubbles: true, cancelable: true, view: win };
        if (typeof PointerEvent === 'function') {
            el.dispatchEvent(new PointerEvent('pointerdown', opts));
            el.dispatchEvent(new PointerEvent('pointerup', opts));
        }
        el.dispatchEvent(new MouseEvent('mousedown', opts));
        el.dispatchEvent(new MouseEvent('mouseup', opts));
        el.click();
    }

    function getGameAutoButton() {
        // The live game uses data-a="autoT"; autoS only opens its settings.
        return document.querySelector('[data-a="autoT"]') ||
            document.getElementById('af-onoff') || document.getElementById('mb-auto');
    }

    let helperAutoState = null;

    function readGameAutoState(button) {
        if (!button) return null;
        const aria = button.getAttribute('aria-pressed');
        if (aria === 'true' || aria === 'false') return aria === 'true';

        // Ignore the game's hidden label: it can retain the text "ON" even while Auto is OFF.
        const labelEl = button.querySelector('[data-f="afon"]');
        const labelVisible = Boolean(labelEl && !labelEl.hidden &&
            labelEl.getAttribute('aria-hidden') !== 'true' &&
            getComputedStyle(labelEl).display !== 'none' &&
            getComputedStyle(labelEl).visibility !== 'hidden');
        const label = labelVisible ? labelEl.textContent.trim().toUpperCase() : '';

        // On this game, the visible "ON" label / on class indicate enabled.
        if (label === 'ON' || button.classList.contains('on')) return true;
        if (label === 'OFF' || button.classList.contains('off')) return false;

        // The autoT control with no "on" state and a hidden ON label is OFF.
        if (button.matches('[data-a="autoT"]')) return false;
        return null;
    }

    async function setGameAutoEnabled(enabled) {
        let button = getGameAutoButton();
        if (!button) {
            setStatus('⚠️ ไม่พบปุ่ม Auto ของเกม');
            return false;
        }

        const current = readGameAutoState(button);
        if (current === enabled) {
            helperAutoState = current;
            return true;
        }
        if (current === null) {
            setStatus('⚠️ อ่านสถานะ Auto ไม่ได้ — ไม่ส่งคำสั่งสลับ');
            return false;
        }

        realClick(button);
        for (let attempt = 0; attempt < 20; attempt++) {
            await sleep(150);
            button = getGameAutoButton();
            if (!button) break;
            const observed = readGameAutoState(button);
            if (observed === enabled) {
                helperAutoState = enabled;
                return true;
            }
            if (observed === null) break;
        }
        setStatus('⚠️ กด Auto แล้ว แต่เกมยังไม่ยืนยันสถานะที่ต้องการ');
        return false;
    }

    // ================= อ่านข้อมูลจริงจาก NC.game.player & DOM =================
    function getGameData() {
        const NC = win.NC || {};
        const G = NC.game || {};
        const P = G.player || {};
        const isReady = Boolean(P && typeof P.lv === 'number' && P.lv > 0);

        let chId = '-';
        let mapName = '';

        const chBtn = document.querySelector('.chb');
        if (chBtn) {
            const m = (chBtn.innerText || '').match(/CH\s*(\d+)/i);
            if (m) chId = m[1];
            if (chBtn.parentElement) {
                const fullText = chBtn.parentElement.innerText || '';
                const cleaned = fullText.replace(/CH\s*\d+/gi, '').trim();
                if (cleaned && !cleaned.includes('เวอร์ชัน')) mapName = cleaned;
            }
        }
        if (!mapName) {
            const mwWhere = document.getElementById('mw-where');
            if (mwWhere && mwWhere.innerText) {
                mapName = mwWhere.innerText.replace('ตอนนี้อยู่ที่', '').trim();
            }
        }

        const isAtCamp = G.mapId === 'camp' || mapName.includes('ค่ายกลางป่า') || mapName === 'ค่าย';

        let potRed = 0;
        let potBlue = 0;
        if (isReady) {
            potRed = (P.potions || 0) + (P.potionsM || 0) + (P.potionsL || 0);
            potBlue = (P.spPotions || 0) + (P.spPotionsM || 0) + (P.spPotionsL || 0);
        }

        let weightPct = null;
        let weightKnown = false;
        if (isReady && P.load && typeof P.load.w === 'number' &&
            Number.isFinite(P.load.w) && typeof P.load.cap === 'number' && P.load.cap > 0) {
            weightPct = Math.round((P.load.w / P.load.cap) * 100);
            weightKnown = true;
        } else if (NC.Weight && typeof NC.Weight.of === 'function' && isReady) {
            try {
                const wInfo = NC.Weight.of(P);
                if (wInfo && typeof wInfo.pct === 'number' && Number.isFinite(wInfo.pct)) {
                    weightPct = wInfo.pct;
                    weightKnown = true;
                }
            } catch (e) {}
        }
        if (!weightKnown) {
            const wtEl = document.getElementById('iv-weight-t');
            if (wtEl && wtEl.innerText) {
                const wm = wtEl.innerText.match(/\((\d+)%\)/);
                if (wm) {
                    weightPct = parseInt(wm[1], 10);
                    weightKnown = true;
                }
            }
        }

        // The game exposes authoritative durability in player.dur, keyed by slot.
        // DurUI.rows() supplies the equipped item's copy ID for a weapon-only repair.
        let minDurPct = null;
        let durabilityKnown = false;
        let weaponCopyId = null;
        try {
            const durUI = NC.DurUI;
            const weaponPct = P.dur && P.dur.weapon;
            if (typeof weaponPct === 'number' && Number.isFinite(weaponPct)) {
                minDurPct = Math.max(0, Math.min(100, weaponPct));
                durabilityKnown = true;
            }
            if (durUI && typeof durUI.rows === 'function') {
                const weaponRow = durUI.rows().find(row => row && row.slot === 'weapon');
                if (weaponRow) {
                    if (typeof weaponRow.pct === 'number' && Number.isFinite(weaponRow.pct)) {
                        minDurPct = Math.max(0, Math.min(100, weaponRow.pct));
                        durabilityKnown = true;
                    }
                    if (weaponRow.c && weaponRow.c.u != null) weaponCopyId = weaponRow.c.u;
                }
            }
        } catch (error) {
            console.warn('[Night Camp Helper] weapon durability read failed:', error);
        }
        const needRepair = durabilityKnown && minDurPct < STATE.minDurPct;

        const goHomeBtn = document.getElementById('p3f-go');
        const fallWin = document.getElementById('p3fall');
        const isDead = Boolean(
            (P.dead > 0) ||
            (goHomeBtn && goHomeBtn.offsetParent !== null) ||
            (fallWin && getComputedStyle(fallWin).display !== 'none' && getComputedStyle(fallWin).visibility !== 'hidden')
        );

        let playerCount = 1;
        try {
            if (NC.Net && Array.isArray(NC.Net.remotes)) {
                playerCount = NC.Net.remotes.length + 1;
            } else if (NC.Online && NC.Online.remotes) {
                playerCount = Object.keys(NC.Online.remotes).length + 1;
            }
        } catch (e) {}

        const gameTarget = G.target || null;
        const lootCount = Array.isArray(G.loot) ? G.loot.length : 0;
        const isMoving = Boolean(P.moving) ||
            (typeof P.vx === 'number' && typeof P.vy === 'number' && Math.hypot(P.vx, P.vy) > 8);
        const isDashing = Boolean(P.dash);

        return { isReady, chId, mapName, isAtCamp, isDead, goHomeBtn, playerCount, potRed, potBlue, weightPct, weightKnown, minDurPct, durabilityKnown, weaponCopyId, needRepair, gameTarget, lootCount, isMoving, isDashing };
    }

    // ================= วาร์ปด้วย API จริงของเกม พร้อมตรวจผลตอบกลับและ mapId =================
    async function warpToMap(targetKeyword, mapCode) {
        const NC = win.NC || {};
        let resolvedCode = mapCode || '';

        if (!resolvedCode && targetKeyword && NC.MAPS) {
            if (/ค่ายกลางป่า|^ค่าย$/.test(targetKeyword)) {
                resolvedCode = 'camp';
            } else {
                const matches = Object.entries(NC.MAPS).filter(([, item]) =>
                    item && typeof item.name === 'string' &&
                    (item.name === targetKeyword || item.name.includes(targetKeyword))
                );
                if (matches.length === 1) resolvedCode = matches[0][0];
                else if (matches.length > 1) {
                    setStatus(`⚠️ ชื่อแมพ "${targetKeyword}" ตรงกันหลายแผนที่ — ยกเลิกวาร์ปเพื่อความปลอดภัย`);
                    return false;
                }
            }
        }

        const mapInfo = resolvedCode && NC.MAPS && NC.MAPS[resolvedCode];
        const kit = NC.MapWin && NC.MapWin.kit;
        if (!mapInfo || !kit || typeof kit.warpOf !== 'function' || typeof kit.warpTo !== 'function') {
            setStatus('⚠️ ไม่พบ API วาร์ปจริงของเกม หรือไม่รู้จักรหัสแผนที่เป้าหมาย');
            return false;
        }

        const getLiveMapId = () => {
            const liveNC = win.NC || {};
            return liveNC.game ? liveNC.game.mapId : undefined;
        };
        const fromMapId = getLiveMapId();
        if (fromMapId === resolvedCode) return true;

        let warpInfo;
        try {
            warpInfo = kit.warpOf.call(kit, resolvedCode);
        } catch (error) {
            const reason = error && error.message ? error.message : String(error);
            console.warn('[Night Camp Helper] warp eligibility check failed:', error);
            setStatus(`❌ ตรวจสิทธิ์วาร์ปไม่ผ่าน: ${reason.slice(0, 100)}`);
            return false;
        }

        if (!warpInfo || typeof warpInfo !== 'object' || warpInfo.cost == null) {
            const gateReason = warpInfo && (
                warpInfo.reason || warpInfo.message || warpInfo.error || warpInfo.why
            );
            const gateDetails = warpInfo && typeof warpInfo === 'object'
                ? `ข้อมูลที่เกมส่งกลับ: ${Object.keys(warpInfo).slice(0, 8).join(', ') || 'ไม่มีรายละเอียด'}`
                : `ผลตรวจสิทธิ์: ${String(warpInfo)}`;
            setStatus(`⚠️ เกมยังไม่อนุญาตให้วาร์ปไป "${mapInfo.name || resolvedCode}"${gateReason ? ` — ${String(gateReason).slice(0, 80)}` : ''} (${gateDetails})`);
            return false;
        }

        const costLabel = String(warpInfo.cost);
        setStatus(`🚀 ตรวจสิทธิ์วาร์ปผ่าน (ค่าใช้จ่าย ${costLabel}) — กำลังส่งคำสั่งไป "${mapInfo.name || resolvedCode}"...`);

        let commandResult;
        let commandPending = false;
        let econWarpCalled = false;
        let econWarpResult;
        let econWarpError = null;
        let econWarpArgs = null;
        const econ = NC.Econ;
        const originalEconWarp = econ && econ.warp;
        let wrappedEconWarp = null;
        try {
            // Capture the actual economy request used internally by the game's
            // MapWin.kit.warpTo(). This distinguishes a rejected/no-op game request
            // from a wrapper that simply returns undefined.
            if (typeof originalEconWarp === 'function') {
                wrappedEconWarp = function(...args) {
                    econWarpCalled = true;
                    econWarpArgs = args.map(value =>
                        value === null || ['string', 'number', 'boolean', 'undefined'].includes(typeof value)
                            ? String(value)
                            : Object.prototype.toString.call(value)
                    );
                    try {
                        econWarpResult = originalEconWarp.apply(this, args);
                        return econWarpResult;
                    } catch (error) {
                        econWarpError = error;
                        throw error;
                    }
                };
                try {
                    econ.warp = wrappedEconWarp;
                    if (econ.warp !== wrappedEconWarp) wrappedEconWarp = null;
                } catch (installError) {
                    console.warn('[Night Camp Helper] Econ.warp diagnostic hook unavailable:', installError);
                    wrappedEconWarp = null;
                }
            }

            // Keep the game's official eligibility and warp path; do not invent
            // another route or send a second request.
            const returned = kit.warpTo.call(kit, resolvedCode);
            if (returned && typeof returned.then === 'function') {
                const outcome = await Promise.race([
                    Promise.resolve(returned).then(
                        value => ({ value }),
                        error => ({ error })
                    ),
                    sleep(8000).then(() => ({ pending: true }))
                ]);
                if (outcome.error) throw outcome.error;
                if (outcome.pending) commandPending = true;
                else commandResult = outcome.value;
            } else {
                commandResult = returned;
            }

            // Some builds return no value from warpTo but return a Promise from
            // Econ.warp. Observe that real request result as well.
            if (econWarpResult && typeof econWarpResult.then === 'function') {
                const outcome = await Promise.race([
                    Promise.resolve(econWarpResult).then(
                        value => ({ value }),
                        error => ({ error })
                    ),
                    sleep(8000).then(() => ({ pending: true }))
                ]);
                if (outcome.error) throw outcome.error;
                if (outcome.pending) commandPending = true;
                else {
                    commandPending = false;
                    if (commandResult === undefined) commandResult = outcome.value;
                }
            } else if (commandResult === undefined && econWarpCalled) {
                commandResult = econWarpResult;
            }
            if (econWarpError) throw econWarpError;
        } catch (error) {
            const reason = error && error.message ? error.message : String(error);
            console.warn('[Night Camp Helper] game warp API failed:', error);
            setStatus(`❌ คำสั่งวาร์ปถูกปฏิเสธ/เกิดข้อผิดพลาด: ${reason.slice(0, 110)}`);
            return false;
        } finally {
            if (econ && wrappedEconWarp && econ.warp === wrappedEconWarp) {
                econ.warp = originalEconWarp;
            }
        }

        const deadline = Date.now() + 20000;
        while (Date.now() < deadline) {
            if (getLiveMapId() === resolvedCode) return true;
            await sleep(250);
        }

        const finalMapId = getLiveMapId();
        const livePlayer = (win.NC && win.NC.game && win.NC.game.player) || {};
        const resultLabel = commandPending
            ? 'คำสั่งยังรอผลตอบกลับ'
            : commandResult === undefined
                ? 'API ไม่ส่งค่าตอบกลับ'
                : `API ตอบกลับ ${typeof commandResult}: ${String(commandResult).slice(0, 45)}`;
        const deadLabel = Number(livePlayer.dead) > 0 ? 'ตัวละครยังมีสถานะตาย' : 'ตัวละครไม่อยู่ในสถานะตาย';
        const econLabel = econWarpCalled
            ? `Econ.warp ถูกเรียก (args: ${(econWarpArgs || []).join(', ')}; ผล: ${econWarpResult === undefined ? 'undefined' : String(econWarpResult).slice(0, 60)})`
            : 'Econ.warp ไม่ถูกเรียกจาก warpTo';
        setStatus(`⚠️ วาร์ปไป "${mapInfo.name || resolvedCode}" ไม่สำเร็จ: mapId จาก "${String(fromMapId)}" ยังเป็น "${String(finalMapId)}"; ค่าใช้จ่าย ${costLabel}; ${resultLabel}; ${econLabel}; ${deadLabel}`);
        return false;
    }

    // Walk to the confirmed Coco NPC, buy by the game's actual item IDs,
    // and wait for authoritative inventory changes after each server transaction.
    async function visitUncleCocoAndBuy(needRed, needBlue) {
        const NC = win.NC || {};
        const game = NC.game;
        const before = getGameData();
        const npc = NC.Shop && NC.Shop.npc;
        const travel = NC.Travel;

        if (!game || !game.player || game.player.dead > 0 ||
            !npc || !Number.isFinite(Number(npc.x)) || !Number.isFinite(Number(npc.y)) ||
            !travel || typeof travel.go !== 'function' ||
            !NC.Shop || typeof NC.Shop.canTrade !== 'function' ||
            typeof NC.Shop.buy !== 'function' ||
            !NC.HUD || typeof NC.HUD.panel !== 'function') {
            setStatus('⚠️ ไม่พบข้อมูล NPC/API ซื้อยา — หยุดการเตรียมตัว');
            return false;
        }
        if (NC.Auto && NC.Auto.on) {
            setStatus('⚠️ Auto ยังเปิดอยู่ จึงไม่เริ่มเดินทางไปลุงโกโก้');
            return false;
        }

        const target = {
            map: game.mapId,
            x: Number(npc.x),
            y: Number(npc.y),
            r: 28
        };
        let accepted = false;
        try { accepted = travel.go(game, target) === true; }
        catch (error) { console.warn('[Night Camp Helper] Coco Travel.go failed:', error); }
        if (!accepted) {
            setStatus('⚠️ เกมไม่รับคำสั่งเดินไปหาลุงโกโก้');
            return false;
        }

        setStatus('🏃 กำลังเดินไปหาลุงโกโก้...');
        let canTrade = false;
        for (let attempt = 0; attempt < 120; attempt++) {
            await sleep(500);
            if (!NC.game || NC.game.mapId !== target.map) {
                setStatus('⚠️ แผนที่เปลี่ยนระหว่างเดินไปลุงโกโก้ — ยกเลิกการซื้อยา');
                return false;
            }
            try { canTrade = NC.Shop.canTrade(NC.game) === true; }
            catch (_) { canTrade = false; }
            if (canTrade) break;
        }
        if (!canTrade) {
            setStatus('⚠️ เดินไปลุงโกโก้ไม่สำเร็จหรือยังไม่อยู่ในระยะซื้อขาย — หยุดก่อนกลับไปฟาร์ม');
            return false;
        }

        // Open the shop through the same game API used by Uncle Coco's native talk handler.
        // NC.Shop.canTrade only proves proximity; it does not open the shop window.
        try {
            game.paused = NC.HUD.panel('shop', true);
        } catch (error) {
            console.warn('[Night Camp Helper] opening Coco shop failed:', error);
            setStatus('⚠️ เปิดหน้าร้านลุงโกโก้ไม่สำเร็จ — หยุดก่อนซื้อยา/วาร์ป');
            return false;
        }

        let shopReady = false;
        for (let attempt = 0; attempt < 40; attempt++) {
            await sleep(250);
            const shopTabs = Array.from(document.querySelectorAll('button[data-tab="sell"]'))
                .filter(button => button.offsetParent !== null && !button.disabled);
            if (shopTabs.length === 1) { shopReady = true; break; }
            if (shopTabs.length > 1) {
                setStatus('⚠️ พบแท็บขายหลายปุ่ม — หยุดเพื่อป้องกันทำรายการผิด');
                return false;
            }
        }
        if (!shopReady) {
            setStatus('⚠️ เดินถึงลุงแล้วแต่หน้าร้านไม่เปิด — หยุดก่อนซื้อยา/วาร์ป');
            return false;
        }

        // Sell eligible materials using the game's own two-click confirmation flow.
        // v1.3.9: use the exact [data-sellall] selector from the native shopClick handler.
        // Never use equipment-sale controls; only data-sellall is allowed.
        const sellTabs = Array.from(document.querySelectorAll('button[data-tab="sell"]'))
            .filter(button => button.offsetParent !== null && !button.disabled);
        if (sellTabs.length !== 1) {
            setStatus('⚠️ ตรวจสอบแท็บขายวัสดุไม่ได้ — หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม');
            return false;
        }
        if (!sellTabs[0].classList.contains('on')) sellTabs[0].click();

        let sellTabReady = false;
        for (let attempt = 0; attempt < 20; attempt++) {
            await sleep(250);
            const currentTabs = Array.from(document.querySelectorAll('button[data-tab="sell"]'))
                .filter(button => button.offsetParent !== null && !button.disabled);
            if (currentTabs.length === 1 && currentTabs[0].classList.contains('on')) {
                sellTabReady = true;
                break;
            }
        }
        if (!sellTabReady) {
            setStatus('⚠️ เปิดแท็บขายวัสดุไม่สำเร็จ — หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม');
            return false;
        }

        let sellAllButton = null;
        for (let attempt = 0; attempt < 20; attempt++) {
            await sleep(250);
            const candidates = Array.from(document.querySelectorAll('[data-sellall]'))
                .filter(button => button.offsetParent !== null && !button.disabled &&
                    true);
            if (candidates.length === 1) { sellAllButton = candidates[0]; break; }
            if (candidates.length > 1) {
                setStatus('⚠️ พบปุ่มขายวัสดุทั้งหมดหลายปุ่ม — หยุดเพื่อป้องกันทำรายการผิด');
                return false;
            }
        }
        if (!sellAllButton) {
            setStatus('⚠️ ไม่พบปุ่มขายวัสดุทั้งหมด — หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม');
            return false;
        }

        const displayedNumbers = sellAllButton.textContent.replace(/,/g, '').match(/\d+/g);
        if (!displayedNumbers || !displayedNumbers.length) {
            setStatus('⚠️ อ่านมูลค่าจากปุ่ม data-sellall ไม่ได้ — หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม');
            return false;
        }
        const displayedValue = Number(displayedNumbers[displayedNumbers.length - 1]);
        if (displayedValue > 0) {
            const player = NC.game.player;
            const coinsBefore = Number(player.coins) || 0;
            const matsBefore = Object.values(player.mats || {}).reduce((sum, value) =>
                sum + (Number.isFinite(Number(value)) ? Number(value) : 0), 0);
            setStatus('💰 คลิกครั้งที่ 1 เพื่อเตรียมยืนยันการขายวัสดุ...');
            realClick(sellAllButton);

            // shopClick() refreshes the shop after arming. Wait for the refreshed UI,
            // then re-query the exact native data-sellall control and confirm its amount.
            await sleep(250);
            const freshSellTabs = Array.from(document.querySelectorAll('button[data-tab="sell"]'))
                .filter(button => button.offsetParent !== null && !button.disabled);
            const freshSellButtons = Array.from(document.querySelectorAll('[data-sellall]'))
                .filter(button => button.offsetParent !== null && !button.disabled &&
                    true);
            if (freshSellTabs.length !== 1 || !freshSellTabs[0].classList.contains('on') ||
                freshSellButtons.length !== 1) {
                setStatus('⚠️ เกมรีเฟรชหน้าขายหลังคลิกแรก แต่ตรวจปุ่มยืนยันครั้งที่สองไม่ได้ — หยุดโดยไม่คลิกซ้ำ');
                return false;
            }
            const freshNumbers = freshSellButtons[0].textContent.replace(/,/g, '').match(/\d+/g);
            if (!freshNumbers || !freshNumbers.length ||
                Number(freshNumbers[freshNumbers.length - 1]) !== displayedValue) {
                setStatus('⚠️ มูลค่าขายเปลี่ยนหลังคลิกแรก — หยุดเพื่อป้องกันขายผิดรายการ');
                return false;
            }

            setStatus('💰 คลิกครั้งที่ 2 เพื่อขายวัสดุทั้งหมด...');
            realClick(freshSellButtons[0]);

            let saleConfirmed = false;
            for (let attempt = 0; attempt < 24; attempt++) {
                await sleep(250);
                if (!NC.game || NC.game.mapId !== target.map) {
                    setStatus('⚠️ แผนที่เปลี่ยนระหว่างขายวัสดุ — ยกเลิกการซื้อยา');
                    return false;
                }
                const currentPlayer = NC.game.player || {};
                const coinsAfter = Number(currentPlayer.coins) || 0;
                const matsAfter = Object.values(currentPlayer.mats || {}).reduce((sum, value) =>
                    sum + (Number.isFinite(Number(value)) ? Number(value) : 0), 0);
                if (coinsAfter > coinsBefore || matsAfter < matsBefore) {
                    saleConfirmed = true;
                    break;
                }
            }
            if (!saleConfirmed) {
                setStatus('⚠️ คลิกยืนยันขายแล้วแต่ยังยืนยันผลไม่ได้ — หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม');
                return false;
            }
            setStatus('✅ ยืนยันการขายวัสดุแล้ว กำลังเตรียมซื้อยา...');
        } else {
            setStatus('ℹ️ แท็บขายพร้อมและเกมแสดงมูลค่าขาย 0 — ไม่มีวัสดุที่ขายได้ จึงดำเนินการซื้อยาต่อ');
        }

        // Catalog IDs are red/blue. "potions"/"spPotions" are inventory field names.
        const purchases = [
            { id: 'red', label: 'ยาแดง', amount: Math.max(0, Math.floor(needRed)), read: () => getGameData().potRed },
            { id: 'blue', label: 'ยาฟ้า', amount: Math.max(0, Math.floor(needBlue)), read: () => getGameData().potBlue }
        ];

        for (const purchase of purchases) {
            let remaining = purchase.amount;
            while (remaining > 0) {
                const batch = Math.min(100, remaining);
                const baseline = purchase.read();
                let sent = false;
                try { sent = NC.Shop.buy(NC.game, purchase.id, batch) === true; }
                catch (error) { console.warn('[Night Camp Helper] Coco purchase failed:', error); }
                if (!sent) {
                    setStatus(`⚠️ ส่งคำสั่งซื้อ${purchase.label}ไม่สำเร็จ — หยุดก่อนกลับไปฟาร์ม`);
                    return false;
                }

                // Current game flow: one explicit "ยืนยันซื้อ" click completes the purchase.
                // Do not use generic text matching or click more than once.
                setStatus(`🛒 ส่งคำสั่งซื้อ${purchase.label} ${batch} ขวด — รอปุ่มยืนยันซื้อ...`);
                let confirmButton = null;
                let ambiguousConfirm = false;
                for (let attempt = 0; attempt < 40; attempt++) {
                    await sleep(250);
                    if (!NC.game || NC.game.mapId !== target.map) {
                        setStatus('⚠️ แผนที่เปลี่ยนระหว่างรอยืนยันซื้อยา — ยกเลิก');
                        return false;
                    }
                    const candidates = Array.from(document.querySelectorAll('button[data-cgo="1"]'))
                        .filter(button => button.offsetParent !== null && !button.disabled &&
                            button.textContent.replace(/\s+/g, ' ').trim() === 'ยืนยันซื้อ');
                    if (candidates.length === 1) {
                        confirmButton = candidates[0];
                        break;
                    }
                    if (candidates.length > 1) {
                        ambiguousConfirm = true;
                        break;
                    }
                    if (purchase.read() >= baseline + batch) break;
                }
                if (ambiguousConfirm) {
                    setStatus(`⚠️ พบปุ่มยืนยันซื้อหลายปุ่ม — ไม่กดเพื่อป้องกันทำรายการผิด (${purchase.label})`);
                    return false;
                }
                if (confirmButton) {
                    confirmButton.click();
                    setStatus(`🛒 กดยืนยันซื้อ${purchase.label}แล้ว — กำลังรอเซิร์ฟเวอร์อัปเดตจำนวน...`);
                } else if (purchase.read() < baseline + batch) {
                    setStatus(`⚠️ ไม่พบปุ่มยืนยันซื้อของ${purchase.label} — หยุดโดยไม่ส่งคำสั่งซ้ำ`);
                    return false;
                }

                let confirmed = false;
                for (let attempt = 0; attempt < 60; attempt++) {
                    await sleep(500);
                    if (!NC.game || NC.game.mapId !== target.map) {
                        setStatus('⚠️ แผนที่เปลี่ยนระหว่างรอผลซื้อยา — ยกเลิก');
                        return false;
                    }
                    if (purchase.read() >= baseline + batch) {
                        confirmed = true;
                        break;
                    }
                }
                if (!confirmed) {
                    setStatus(`⚠️ เซิร์ฟเวอร์ยังไม่ยืนยันจำนวน${purchase.label}ที่ซื้อ — ไม่ส่งคำสั่งซ้ำเพื่อป้องกันซื้อซ้อน`);
                    return false;
                }
                remaining -= batch;
            }
        }

        const after = getGameData();
        const verified = after.potRed >= before.potRed + needRed &&
            after.potBlue >= before.potBlue + needBlue;
        if (!verified) setStatus('⚠️ จำนวนยาในตัวละครยังไม่ถึงเป้าหมาย — หยุดก่อนกลับไปฟาร์ม');
        else setStatus(`✅ เซิร์ฟเวอร์ยืนยันยาแล้ว: แดง ${after.potRed} / ฟ้า ${after.potBlue}`);
        return verified;
    }

    async function repairEquipmentAtCamp(data) {
        if (!data.needRepair) return true;
        const NC = win.NC || {};
        const G = NC.game || {};
        const durUI = NC.DurUI;
        if (!durUI || typeof durUI.rows !== 'function' ||
            typeof durUI.press !== 'function' || typeof durUI.near !== 'function') {
            setStatus('⚠️ ไม่พบ API ซ่อมอุปกรณ์ของเกม');
            return false;
        }

        try {
            let rows = durUI.rows();
            let weapon = rows.find(row => row && row.slot === 'weapon');
            if (!weapon || !weapon.c || weapon.c.u == null) {
                setStatus('⚠️ ไม่พบสำเนาธนูที่สวมอยู่ในรายการซ่อม');
                return false;
            }
            if (typeof weapon.pct === 'number' && weapon.pct >= STATE.minDurPct) return true;

            setStatus('🔨 กำลังไปหาป๋าหมูหริ่งเพื่อซ่อมธนู...');
            // DurUI.press starts the game's verified walk-to-forge route when not nearby.
            if (!durUI.near(G)) {
                durUI.press(G, weapon.c.u);
                const nearDeadline = Date.now() + 45000;
                while (Date.now() < nearDeadline && !durUI.near(G)) await sleep(500);
            }
            if (!durUI.near(G)) {
                setStatus('⚠️ เดินไปหาช่างไม่สำเร็จหรือยังไม่อยู่ในระยะซ่อม');
                return false;
            }

            // Refresh the equipped copy ID in case the inventory changed during travel.
            rows = durUI.rows();
            weapon = rows.find(row => row && row.slot === 'weapon');
            if (!weapon || !weapon.c || weapon.c.u == null) {
                setStatus('⚠️ ไม่พบธนูที่สวมอยู่หลังเดินถึงช่าง');
                return false;
            }
            setStatus('🔧 ส่งคำสั่งซ่อมธนู...');
            const accepted = durUI.press(G, weapon.c.u);
            if (!accepted) {
                setStatus('⚠️ เกมยังไม่รับคำสั่งซ่อมธนู');
                return false;
            }

            const repairDeadline = Date.now() + 12000;
            while (Date.now() < repairDeadline) {
                await sleep(500);
                const after = getGameData();
                if (after.durabilityKnown && after.minDurPct >= STATE.minDurPct) {
                    setStatus(`✅ ซ่อมธนูแล้ว ความทนทาน ${after.minDurPct}%`);
                    return true;
                }
            }
            setStatus('⚠️ ส่งคำสั่งซ่อมแล้ว แต่ค่าความทนทานธนูยังไม่ถึงเกณฑ์');
            return false;
        } catch (error) {
            console.warn('[Night Camp Helper] weapon repair failed:', error);
            setStatus('⚠️ เกิดข้อผิดพลาดระหว่างซ่อมธนู');
            return false;
        }
    }

    // v1.3.9 hotfix: dash is deliberately disabled until the game's genuine dash-start
    // path and target-direction semantics are verified. Never synthesize Shift.
    function maybeDashWhileFarming() {
        return false;
    }

    function stopAfterDeathRecoveryFailure(message) {
        STATE.enabled = false;
        const toggle = document.getElementById('nch-toggle');
        if (toggle) {
            toggle.textContent = '▶ เริ่มระบบผู้ช่วย';
            toggle.style.background = '#38a169';
        }
        setStatus(message);
    }

    // Find the live return-to-camp control again on every attempt. The game may
    // rebuild its death dialog after a click, so never keep a stale button reference.
    function findReturnToCampButton() {
        const fallWin = document.getElementById('p3fall');
        const candidates = [];
        const byId = document.getElementById('p3f-go');
        if (byId) candidates.push(byId);
        if (fallWin) candidates.push(...fallWin.querySelectorAll('button, [role="button"], a'));
        candidates.push(...document.querySelectorAll('button, [role="button"], a'));

        return candidates.find((el, index) => {
            if (candidates.indexOf(el) !== index || el.disabled ||
                el.getAttribute('aria-disabled') === 'true') return false;
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            const visible = style.display !== 'none' && style.visibility !== 'hidden' &&
                Number(style.opacity || 1) > 0 && rect.width > 0 && rect.height > 0;
            if (!visible) return false;
            if (el.id === 'p3f-go') return true;
            return /กลับค่าย/.test((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim());
        });
    }

    // Emergency path: repeatedly locate and click the live respawn control until
    // the camp map is confirmed. Then warp to the saved farm map and restore Auto.
    async function recoverFromDeath() {
        setStatus('💀 ตรวจพบว่าตาย — กำลังค้นหาและกดปุ่มกลับค่าย...');
        playBeep();
        sendTelegram(`💀 ตัวละครตายที่แมพ "${getGameData().mapName || 'ไม่ทราบชื่อ'}" กำลังกดกลับเมืองและวาร์ปกลับจุดฟาร์ม`);

        let arrivedAtCamp = false;
        let lastReturnClickAt = 0;
        const respawnDeadline = Date.now() + 30000;
        while (Date.now() < respawnDeadline) {
            const NC = win.NC || {};
            const current = getGameData();
            if (!current.isDead && NC.game && NC.game.mapId === 'camp') {
                arrivedAtCamp = true;
                break;
            }

            const now = Date.now();
            if (now - lastReturnClickAt >= 1200) {
                const goHome = findReturnToCampButton();
                if (goHome) {
                    setStatus('💀 พบปุ่มกลับค่าย — กดอีกครั้งจนกว่าเกมจะพากลับ...');
                    realClick(goHome);
                    lastReturnClickAt = now;
                }
            }
            await sleep(200);
        }

        if (!arrivedAtCamp) {
            stopAfterDeathRecoveryFailure('❌ กลับเมืองไม่สำเร็จ: ไม่พบการเกิดใหม่ที่ mapId=camp — หยุดผู้ช่วยไว้ก่อน');
            return false;
        }

        const NC = win.NC || {};
        const maps = Object.entries(NC.MAPS || {});
        const exactIdEntry = maps.find(([id]) => id === STATE.targetMap);
        const exactNameEntries = maps.filter(([, item]) =>
            item && typeof item.name === 'string' && item.name.trim() === STATE.targetMap.trim()
        );
        const partialNameEntries = exactNameEntries.length === 0
            ? maps.filter(([, item]) =>
                item && typeof item.name === 'string' &&
                item.name.includes(STATE.targetMap)
            )
            : [];
        const targetEntry = exactIdEntry ||
            (exactNameEntries.length === 1 ? exactNameEntries[0] :
                exactNameEntries.length > 1 ? null :
                    partialNameEntries.length === 1 ? partialNameEntries[0] : null);
        if (!STATE.targetMap || !targetEntry) {
            const reason = exactNameEntries.length > 1 || partialNameEntries.length > 1
                ? 'ชื่อแมพตรงกันหลายรายการ'
                : 'ไม่พบรหัสหรือชื่อแมพที่ตรงกับค่าที่บันทึก';
            stopAfterDeathRecoveryFailure(`❌ กลับค่ายแล้ว แต่หาแมพฟาร์มเดิมไม่เจอ (${reason}) — หยุดผู้ช่วยไว้ก่อน`);
            return false;
        }

        const [targetMapId, targetMap] = targetEntry;
        setStatus(`🚀 กลับค่ายแล้ว — กำลังวาร์ปกลับจุดฟาร์ม "${targetMap.name || targetMapId}"...`);
        const warpIssued = await warpToMap(targetMap.name || STATE.targetMap, targetMapId);
        const farmRestored = Boolean(NC.game && NC.game.mapId === targetMapId);
        if (!warpIssued || !farmRestored) {
            const warpReason = STATE.statusText && STATE.statusText !== 'รอกดเริ่มทำงาน'
                ? STATE.statusText
                : 'เกมยังไม่ยืนยัน mapId ปลายทาง';
            stopAfterDeathRecoveryFailure(`❌ กลับค่ายแล้ว แต่วาร์ปไป "${targetMap.name || targetMapId}" ไม่สำเร็จ: ${warpReason} — หยุดผู้ช่วยไว้ก่อน`);
            return false;
        }

        setStatus('⚡ ถึงจุดฟาร์มเดิมแล้ว — กำลังเปิด Auto...');
        const autoEnabled = await setGameAutoEnabled(true);
        if (!autoEnabled) {
            setStatus('⚠️ วาร์ปกลับจุดฟาร์มเดิมแล้ว แต่ยืนยันการเปิด Auto ไม่ได้ — โปรดตรวจปุ่ม Auto');
            return false;
        }

        setStatus('✅ ฟื้นกลับมาแล้ว: วาร์ปถึงจุดฟาร์มเดิมและเปิด Auto สำเร็จ');
        sendTelegram(`✅ ฟื้นกลับมาแล้ว: วาร์ปถึงจุดฟาร์ม "${targetMap.name || STATE.targetMap}" และเปิด Auto สำเร็จ`);
        return true;
    }

    // ================= ลำดับการทำงานอัตโนมัติ =================
    async function runRoutine() {
        ensureUI();
        const data = getGameData();

        const chEl = document.getElementById('nch-ch');
        const curMapEl = document.getElementById('nch-curmap');
        const plEl = document.getElementById('nch-players');
        const potEl = document.getElementById('nch-pots');
        const spEl = document.getElementById('nch-sppots');
        const wtEl = document.getElementById('nch-wt');

        if (chEl) chEl.textContent = `CH: ${data.chId}`;
        const durabilityEl = document.getElementById('nch-status');
        // Durability-unavailable warning is intentionally suppressed during temporary test mode.
        if (durabilityEl && data.durabilityKnown && data.needRepair) setStatus(`⚠️ อาวุธเหลือ ${data.minDurPct}% (เกณฑ์ ${STATE.minDurPct}%)`);
        if (curMapEl) curMapEl.textContent = data.mapName || 'ไม่พบชื่อแมพ';
        if (plEl) plEl.textContent = data.playerCount;
        if (potEl) potEl.textContent = data.potRed;
        if (spEl) spEl.textContent = data.potBlue;
        if (wtEl) wtEl.textContent = data.weightKnown ? `${data.weightPct}%` : 'ไม่ทราบ';

        if (!STATE.enabled || STATE.busy) return;

        // TEMP TEST MODE: durability is intentionally bypassed while other
        // helper systems are tested. Do not block the routine or attempt repair
        // until a reliable weapon durability value and copy ID are available.
        if (!data.durabilityKnown) {
            setStatus('🧪 โหมดทดสอบ: ข้ามการตรวจความทนทานชั่วคราว — ระบบยา/น้ำหนัก/กลับค่ายยังทำงาน');
        }

        // 1. Death recovery has priority: respawn, warp straight back to the saved farm,
        // then resume Auto. Deliberately skip camp repair/shop/sell on this emergency path.
        if (data.isDead) {
            STATE.busy = true;
            await recoverFromDeath();
            STATE.busy = false;
            return;
        }

        // 2. เช็กเงื่อนไขยาหมด (รวมถึงเป็น 0) หรือ น้ำหนักเกิน ขณะอยู่ที่แมพฟาร์ม -> วาร์ปกลับค่าย
        if (data.isReady && !data.isAtCamp && STATE.targetMap && data.mapName === STATE.targetMap) {
            const lowRed = data.potRed < STATE.minPotRed;
            const lowBlue = data.potBlue < STATE.minPotBlue;
            const overWeight = data.weightPct >= STATE.maxWeightPct;
            const needRepair = data.needRepair;

            if (lowRed || lowBlue || overWeight || needRepair) {
                STATE.busy = true;
                const reason = overWeight ? `น้ำหนักเกิน (${data.weightPct}%)` : needRepair ? `ความทนทานอาวุธต่ำ (${data.minDurPct}%)` : `ยาเหลือน้อย (แดง ${data.potRed} / ฟ้า ${data.potBlue})`;
                setStatus(`📦 ${reason} — กำลังปิด Auto ก่อนกลับค่าย...`);
                sendTelegram(`📦 ${reason} กำลังวาร์ปกลับค่ายเพื่อจัดการของและเติมยา`);

                // Stop the game's native Auto before leaving the farm map.
                // Never issue a warp while the native farming loop is still enabled.
                const autoStopped = await setGameAutoEnabled(false);
                if (!autoStopped) {
                    setStatus('⛔ ไม่สามารถยืนยันการปิด Auto ได้ — ยกเลิกการกลับค่ายและหยุดไว้ก่อน');
                    STATE.busy = false;
                    return;
                }

                setStatus(`📦 ${reason} — ปิด Auto แล้ว กำลังวาร์ปกลับค่าย...`);
                const issued = await warpToMap('ค่ายกลางป่า', 'camp');
                await sleep(4500);
                const arrived = getGameData().isAtCamp;
                if (!issued || !arrived) setStatus('⚠️ สั่งกลับค่ายแล้ว แต่ยังยืนยันการเดินทางไม่ได้');
                else setStatus('✅ กลับถึงค่ายแล้ว');
                STATE.busy = false;
                return;
            }
        }

        // 3. ถ้าอยู่ที่ค่ายกลางป่า -> ซ่อมของ + วิ่งไปหาลุงโกโก้ซื้อยา + วาร์ปกลับแมพเดิม
        if (data.isAtCamp && STATE.targetMap && !STATE.targetMap.includes('ค่ายกลางป่า') && !STATE.targetMap.includes('เวอร์ชัน')) {
            STATE.busy = true;

            setStatus(`🔨 กำลังตรวจ/ซ่อมอุปกรณ์ (เกณฑ์อาวุธ ${STATE.minDurPct}%)...`);
            const repairOk = await repairEquipmentAtCamp(data);
            if (!repairOk) {
                setStatus('⚠️ ซ่อมอาวุธไม่สำเร็จหรือยังยืนยันความทนทานไม่ได้ — หยุดก่อนกลับไปฟาร์ม');
                STATE.busy = false;
                return;
            }

            const needRed = Math.max(0, STATE.buyQtyRed - data.potRed);
            const needBlue = Math.max(0, STATE.buyQtyBlue - data.potBlue);
            // Always visit Coco on a camp return: sell eligible materials even when no potion top-up is needed.
            const purchased = await visitUncleCocoAndBuy(needRed, needBlue);
            if (!purchased) {
                // visitUncleCocoAndBuy already reports the exact failed stage.
                // Do not overwrite that diagnostic with a generic sale/potion message.
                STATE.busy = false;
                return;
            }

            const returnMap = STATE.targetMap;
            setStatus(`🚀 กำลังวาร์ปกลับ "${returnMap}"...`);
            const issued = await warpToMap(returnMap, null);
            // The character is exposed to high-level map danger immediately after arrival.
            // Do not add a fixed settling delay: verify the map and request Auto at once.
            const NC = win.NC || {};
            const returnCode = Object.entries(NC.MAPS || {}).find(([id, item]) =>
                id === returnMap ||
                (item && typeof item.name === 'string' &&
                    (item.name === returnMap || item.name.includes(returnMap)))
            )?.[0];
            const returned = Boolean(returnCode && NC.game && NC.game.mapId === returnCode);
            if (issued && returned) {
                setStatus('⚡ ถึงแมพฟาร์มแล้ว — กำลังเปิด Auto ทันที...');
                const autoEnabled = await setGameAutoEnabled(true);
                setStatus(autoEnabled
                    ? '✅ เตรียมตัวเสร็จ กลับถึงแมพเป้าหมายและยืนยันว่า Auto เปิดแล้ว'
                    : '⚠️ กลับถึงแมพเป้าหมายแล้ว แต่ยังยืนยันการเปิด Auto ไม่ได้ — โปรดตรวจด้วยตนเอง');
            } else {
                setStatus('⚠️ กลับแมพเป้าหมายไม่สำเร็จหรือยังยืนยันไม่ได้');
            }
            STATE.busy = false;
            return;
        }

        // 4. ถ้าอยู่แมพฟาร์ม -> เช็กจำนวนคนเพื่อย้าย CH
        if (data.mapName === STATE.targetMap && STATE.maxPlayers < 99) {
            const now = Date.now();
            const canHop = (now - STATE.lastHopTime) > 305000;

            if (data.playerCount > STATE.maxPlayers) {
                if (canHop) {
                    STATE.busy = true;
                    if (!(await setGameAutoEnabled(false))) {
                        setStatus('⚠️ ย้าย CH ไม่ได้ เพราะยังยืนยันการปิด Auto ไม่สำเร็จ');
                        STATE.busy = false;
                        return;
                    }
                    setStatus(`🏃 คนเกิน (${data.playerCount} คน) กำลังย้าย CH...`);
                    const chBadge = document.querySelector('.chb');
                    if (chBadge) realClick(chBadge);
                    await sleep(1000);
                    const chItems = Array.from(document.querySelectorAll('#chw-list button, #chw-list .chw-row'));
                    const targetCh = chItems.find(el => !el.classList.contains('on') && !el.classList.contains('cur'));
                    const oldCh = data.chId;
                    if (targetCh) realClick(targetCh);
                    await sleep(2500);
                    const hopVerified = Boolean(targetCh && getGameData().chId !== oldCh);
                    if (hopVerified) {
                        STATE.lastHopTime = Date.now();
                        sendTelegram(`🏃 พบผู้เล่น ${data.playerCount} คนในแมพ "${data.mapName}" ยืนยันการเปลี่ยน CH แล้ว`);
                    } else {
                        setStatus('⚠️ ยังยืนยันการเปลี่ยนแชนแนลไม่ได้');
                    }
                    await sleep(500);
                    const closeCh = document.getElementById('chw-x');
                    if (closeCh) realClick(closeCh);
                    await sleep(3500);
                    if (hopVerified) {
                        const autoEnabled = await setGameAutoEnabled(true);
                        if (!autoEnabled) setStatus('⚠️ ย้าย CH แล้ว แต่ยังยืนยันการเปิด Auto ไม่ได้');
                    }
                    STATE.busy = false;
                    return;
                } else {
                    const waitSec = Math.ceil((305000 - (now - STATE.lastHopTime)) / 1000);
                    setStatus(`⏳ คนเยอะ รอคูลดาวน์ย้าย CH (${waitSec} วิ)`);
                    return;
                }
            }
        }

        // Dash is temporarily disabled: no synthetic Shift until the game's real
        // target-directed dash activation path has been verified.
        setStatus('✅ กำลังฟาร์ม — ปิดแดชชั่วคราวเพื่อป้องกันการพุ่งสุ่ม');
    }

    // Add a small, user-adjustable calibration factor to the game's ASPD calculation.
    // Level 1 is the untouched game result; each level adds 1% (level 10 = +9%).
    // This is an experimental calibration aid, not a claim about real shots/second.
    function installAspdCalibrationHook() {
        const NC = win.NC;
        if (STATE.aspdHookInstalled || !NC || !NC.aspdOf || typeof NC.aspdOf.around !== 'function') return;
        try {
            NC.aspdOf.around('nch-aspd-calibration', function(next, player, weapon) {
                const base = next(player, weapon);
                if (!STATE.aspdBoosterEnabled) return base;
                const level = Math.max(1, Math.min(10, Number(STATE.aspdTuneLevel) || 1));
                const factor = 1 + (level - 1) * 0.01;
                return typeof base === 'number' && Number.isFinite(base) ? base * factor : base;
            });
            STATE.aspdHookInstalled = true;
            document.querySelectorAll('#nch-aspd-panel').forEach(panel => renderBoosterState(panel));
            console.info('[Night Camp Helper] ASPD calibration hook ready');
        } catch (error) {
            console.warn('[Night Camp Helper] ASPD calibration hook failed:', error);
        }
    }

    // Render the HUD immediately, before the first game-data poll.
    // This keeps the control panel visible even if a later game API read fails.
    try { ensureUI(); } catch (error) {
        console.error('[Night Camp Helper] HUD initialization failed:', error);
    }

    setInterval(() => {
        installAspdCalibrationHook();
        runRoutine().catch(error => {
            STATE.busy = false;
            setStatus('❌ Routine error: ' + (error?.message || String(error)));
            console.error('[Night Camp Helper] routine failed:', error);
        });
    }, 1500);
})();