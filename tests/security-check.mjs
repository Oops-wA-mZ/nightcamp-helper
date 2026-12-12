import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../nightcamp-helper.user.js', import.meta.url), 'utf8');
assert.match(source, /@version\s+1.3.1/);
assert.match(source, /@grant\s+GM_getValue/);
assert.match(source, /@grant\s+GM_setValue/);
assert.match(source, /@grant\s+GM_xmlhttpRequest/);
assert.match(source, /const escapeHtml/);
assert.match(source, /await gmSet\('nc_tg_token'/);
assert.doesNotMatch(source, /localStorage\.setItem\(['"]nc_tg_token/);
assert.match(source, /response\.ok/);
assert.match(source, /result\?\.ok !== true/);
assert.match(source, /runRoutine\(\)\.catch/);
assert.match(source, /hopVerified/);
assert.match(source, /position: fixed; top: 85px/);
assert.match(source, /function ensureCollapseControls\(ui\)/);
assert.match(source, /nch-mini/);
assert.match(source, /nc_helper_ui_collapsed/);
assert.match(source, /⚡ ถึงแมพฟาร์มแล้ว — กำลังเปิด Auto ทันที/);
assert.doesNotMatch(source, /const issued = await warpToMap\(returnMap, null\);\s*await sleep\(4500\)/);
assert.match(source, /NC\.MapWin\.kit/);
assert.match(source, /kit\.warpOf\(resolvedCode\)/);
assert.match(source, /kit\.warpTo\(resolvedCode\)/);
assert.match(source, /NC\.game && NC\.game\.mapId === resolvedCode/);
assert.doesNotMatch(source, /\.mw-warp/);
assert.match(source, /minDurPct/);
assert.match(source, /let durabilityKnown = false/);
assert.match(source, /if \(!data\.durabilityKnown\)/);
assert.doesNotMatch(source, /1100, y: 2600/);
assert.match(source, /needRepair/);
assert.match(source, /repairEquipmentAtCamp/);
assert.match(source, /ซ่อมอาวุธไม่สำเร็จ/);
assert.match(source, /หยุดก่อนกลับไปฟาร์ม/);
assert.match(source, /Pre-Flight/);
assert.match(source, /mapKit\.warpOf/);
assert.match(source, /mapKit\.warpTo/);
assert.match(source, /ไม่พบแผนที่เป้าหมายหรือ API วาร์ปจริง/);
assert.match(source, /NC\.game && NC\.game\.mapId === returnCode/);
assert.match(source, /if \(!data\.isReady\)/);
assert.match(source, /กรุณาเลือกแมพเป้าหมายก่อนเริ่ม/);

assert.match(source, /function getGameAutoButton/);
assert.match(source, /\[data-a="autoT"\]/);
assert.match(source, /async function setGameAutoEnabled\(enabled\)/);
assert.match(source, /await setGameAutoEnabled\(false\)/);
assert.match(source, /await setGameAutoEnabled\(true\)/);
assert.doesNotMatch(source, /triggerAutoOnce/);
assert.doesNotMatch(source, /NC\.Shop\.called\(NC\.game\)/);
assert.doesNotMatch(source, /NC\.Vend\.walkToCamp/);
assert.match(source, /readGameAutoState/);
assert.match(source, /function maybeDashWhileFarming\(data\)/);
assert.match(source, /^\s*maybeDashWhileFarming\(data\);/m);
assert.match(source, /Keep Shift dash active during farming/);
assert.match(source, /whether the dropped item is nearby or far away/);
assert.match(source, /key: 'Shift', code: 'ShiftLeft'/);
assert.match(source, /now - STATE\.lastDashTime < 1500/);
assert.match(source, /existingTitle\.textContent = '⛺ Night Camp Helper v1\.3\.1'/);


assert.doesNotMatch(source, /NC\.QUI\.press\('wc:coco:go'\)/);
assert.match(source, /travel\.go\(game, target\)/);
assert.match(source, /NC\.Shop\.canTrade\(NC\.game\)/);
assert.match(source, /button\[data-cgo="1"\]/);
assert.match(source, /confirmButton\.click\(\)/);
assert.match(source, /textContent\.replace\(\/\\s\+\/g, ' '\)/);
assert.match(source, /Number\(npc\.x\)/);
assert.match(source, /P\.dur && P\.dur\.weapon/);
assert.match(source, /durUI\.rows\(\)/);
assert.match(source, /row\.slot === 'weapon'/);
assert.match(source, /durUI\.press\(G, weapon\.c\.u\)/);
assert.match(source, /durUI\.near\(G\)/);
assert.match(source, /after\.minDurPct >= STATE\.minDurPct/);
assert.doesNotMatch(source, /NC\.CraftGo\.open\('repair'\)/);
assert.doesNotMatch(source, /getElementById\('cg-all'\)/);


assert.match(source, /Sell eligible junk materials at Coco on every camp visit/);
assert.match(source, /button\[data-tab="sell"\]/);
assert.match(source, /button\[data-sellall="1"\]/);
assert.match(source, /sellAllButton\.click\(\)/);
assert.match(source, /coinsAfter > coinsBefore \|\| matsAfter < matsBefore/);
assert.match(source, /Always visit Coco on a camp return/);
assert.match(source, /const purchased = await visitUncleCocoAndBuy\(needRed, needBlue\)/);
assert.doesNotMatch(source, /data-sellg|data-sellk/);


assert.match(source, /Match the 1\.5s helper poll/);
assert.match(source, /now - STATE\.lastDashTime < 1500/);
assert.match(source, /maybeDashWhileFarming\(data\);/);
assert.match(source, /whether the dropped item is nearby or far away/);

console.log('Static security checks passed.');
