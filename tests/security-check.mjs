import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../nightcamp-helper.user.js', import.meta.url), 'utf8');
assert.match(source, /@version\s+1.2.1/);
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
assert.match(source, /คำสั่งซ่อมและผลยืนยันการซ่อมยังไม่ผ่านการตรวจสอบ/);
assert.match(source, /ซ่อมอาวุธไม่สำเร็จ/);
assert.match(source, /หยุดก่อนกลับไปฟาร์ม/);
assert.match(source, /Pre-Flight/);
assert.match(source, /mapKit\.warpOf/);
assert.match(source, /mapKit\.warpTo/);
assert.match(source, /ไม่พบแผนที่เป้าหมายหรือ API วาร์ปจริง/);
assert.match(source, /Shop\.called only reports availability/);
assert.match(source, /NC\.game && NC\.game\.mapId === returnCode/);
assert.match(source, /if \(!data\.isReady\)/);
assert.match(source, /กรุณาเลือกแมพเป้าหมายก่อนเริ่ม/);

assert.match(source, /function getGameAutoButton/);
assert.match(source, /getAttribute\('aria-pressed'\)/);
assert.match(source, /async function setGameAutoEnabled\(enabled\)/);
assert.match(source, /await setGameAutoEnabled\(false\)/);
assert.match(source, /await setGameAutoEnabled\(true\)/);
assert.doesNotMatch(source, /triggerAutoOnce/);
assert.doesNotMatch(source, /NC\.Shop\.called\(NC\.game\)/);
assert.doesNotMatch(source, /NC\.Vend\.walkToCamp/);
assert.match(source, /aria-pressed ที่ยืนยันสถานะได้/);


assert.match(source, /NC\.QUI\.press\('wc:coco:go'\)/);
assert.match(source, /targetRed/);
assert.match(source, /targetBlue/);
assert.match(source, /NC\.CraftGo\.open\('repair'\)/);
assert.match(source, /getElementById\('cg-all'\)/);
assert.match(source, /after\.minDurPct >= STATE\.minDurPct/);

console.log('Static security checks passed.');
