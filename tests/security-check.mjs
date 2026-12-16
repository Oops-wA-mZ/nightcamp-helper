import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../nightcamp-helper.user.js', import.meta.url), 'utf8');
assert.match(source, /@version\\s+1\\.4\\.5/);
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
assert.match(source, /aspdBoosterEnabled: localStorage\.getItem\('nc_helper_aspd_enabled'\) === '1'/);
assert.match(source, /if \(!STATE\.aspdBoosterEnabled\) return base/);
assert.match(source, /nch-aspd-toggle/);
assert.match(source, /nch-aspd-level/);
assert.match(source, /ensureAspdControl\(ui\)/);
assert.match(source, /nch-mini/);
assert.match(source, /nc_helper_ui_collapsed/);
assert.match(source, /⚡ ถึงแมพฟาร์มแล้ว — กำลังเปิด Auto ทันที/);
assert.doesNotMatch(source, /const issued = await warpToMap\(returnMap, null\);\s*await sleep\(4500\)/);
assert.match(source, /NC\.MapWin\.kit/);
assert.match(source, /kit\.warpOf\.call\(kit, resolvedCode\)/);
assert.match(source, /kit\.warpTo\.call\(kit, resolvedCode\)/);
assert.match(source, /getLiveMapId\(\) === resolvedCode/);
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
assert.match(source, /function maybeDashWhileFarming\(\)/);
assert.doesNotMatch(source, /new win\.KeyboardEvent\(['"]keydown/);
assert.doesNotMatch(source, /maybeDashWhileFarming\(data\);/);
assert.match(source, /existingTitle\\.textContent = '⛺ Night Camp Helper v1\\.4\\.5'/);


assert.doesNotMatch(source, /NC\.QUI\.press\('wc:coco:go'\)/);
assert.match(source, /travel\.go\(game, target\)/);
assert.match(source, /r: 28/);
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


assert.match(source, /Sell eligible materials using the game's own two-click confirmation flow/);
assert.match(source, /button\[data-tab="sell"\]/);
assert.match(source, /\[data-sellall\]/);
assert.match(source, /sellTabs\.length !== 1/);
assert.match(source, /sellTabReady/);
assert.match(source, /if \(!displayedNumbers \|\| !displayedNumbers.length\)/);
assert.ok(source.includes('const displayedNumbers = sellAllButton.textContent'), 'sell-all amount parser must read numeric groups');
assert.ok(source.includes("querySelectorAll('[data-sellall]')"), 'sell-all lookup must use the native data-sellall selector');
assert.match(source, /if \(!sellAllButton\)/);
assert.match(source, /realClick\(sellAllButton\)/);
assert.ok(source.includes("querySelectorAll('[data-sellall]')"), 'fresh sell-all lookup must use the native data-sellall selector');
assert.ok(source.includes('const freshNumbers = freshSellButtons[0].textContent'), 'fresh sell-all amount parser must read numeric groups');
assert.doesNotMatch(source, /replace\(\/\\\\s\+\/g/);
assert.doesNotMatch(source, /match\(\/\(\\\\d\+\)/);
assert.doesNotMatch(source, /sellAllButton\.click\(\)/);
assert.match(source, /หยุดซื้อยาและไม่วาร์ปกลับไปฟาร์ม/);
assert.match(source, /coinsAfter > coinsBefore \|\| matsAfter < matsBefore/);
assert.match(source, /Always visit Coco on a camp return/);
assert.match(source, /const purchased = await visitUncleCocoAndBuy\(needRed, needBlue\)/);
assert.match(source, /visitUncleCocoAndBuy already reports the exact failed stage/);
assert.doesNotMatch(source, /ขายวัสดุหรือซื้อยาไม่สำเร็จ\/ยังยืนยันผลไม่ได้/);
assert.doesNotMatch(source, /data-sellg|data-sellk/);



assert.match(source, /async function recoverFromDeath\(\)/);
const deathRecovery = source.slice(source.indexOf('async function recoverFromDeath'), source.indexOf('// ================= ลำดับการทำงานอัตโนมัติ ================='));
assert.match(deathRecovery, /const respawnDeadline = Date\.now\(\) \+ 30000/);
assert.match(deathRecovery, /now - lastReturnClickAt >= 1200/);
assert.match(deathRecovery, /realClick\(goHome\)/);
assert.match(deathRecovery, /NC\.game\.mapId === 'camp'/);
assert.match(deathRecovery, /const warpIssued = await warpToMap\(targetMap\.name \|\| STATE\.targetMap, targetMapId\)/);
assert.match(deathRecovery, /await setGameAutoEnabled\(true\)/);
assert.doesNotMatch(deathRecovery, /visitUncleCocoAndBuy|repairEquipmentAtCamp|sellAll/);
assert.match(source, /if \(data\.isDead\) \{\s*STATE\.busy = true;\s*await recoverFromDeath\(\);/);


assert.ok(source.includes("querySelectorAll('[data-sellall]')"));
assert.ok(!source.includes('button[data-sellall="1"]'));
assert.ok(source.includes('await sleep(250);'));
assert.ok(source.includes('const displayedNumbers = sellAllButton.textContent'));
assert.ok(source.includes('const freshNumbers = freshSellButtons[0].textContent'));


assert.match(source, /Promise\.race/);
assert.match(source, /Promise\.resolve\(returned\)/);
assert.match(source, /sleep\(8000\)/);
assert.match(source, /const deadline = Date\.now\(\) \+ 20000/);
assert.match(source, /mapId จาก/);
assert.match(source, /API ไม่ส่งค่าตอบกลับ/);
assert.match(source, /warpOf\.call\(kit, resolvedCode\)/);
assert.match(source, /warpTo\.call\(kit, resolvedCode\)/);

console.log('Static security checks passed.');
