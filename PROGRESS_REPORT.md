# รายงานความคืบหน้า Night Camp Helper
วันที่: 13 ธันวาคม 2026

## ภาพรวม
- Repository: `Oops-wA-mZ/nightcamp-helper`
- Branch ทำงาน: `work/v1.2.1-feature-parity`
- PR: [#2 — v1.2.1: restore requested features and strengthen pre-flight safety](https://github.com/Oops-wA-mZ/nightcamp-helper/pull/2)
- สถานะ PR: Open / Draft
- Base ของ PR: `work/v1.2.0-security-hardening`
- สถานะ `main`: ไม่มีการแก้ไขและไม่มีการ merge

## สิ่งที่ทำแล้วในโค้ด

### HUD
- แผงควบคุมเป็นพื้นหลังโปร่งแสงและมี blur
- ลากย้ายจากแถบหัวหน้าต่างได้
- ปรับขนาดด้วย resize handle ได้
- บันทึกตำแหน่งและขนาดไว้ใน localStorage
- ยังต้องตรวจ/เติมความสามารถย่อเป็นปุ่มวงกลม หากต้องการให้ครบตามข้อกำหนดเดิม

### Auto และลำดับเริ่มทำงาน
- ใช้ปุ่มเกม `[data-a="autoT"]` เป็นปุ่ม Auto จริง; `data-a="autoS"` เป็นปุ่มตั้งค่า ไม่ใช่ปุ่มสลับ
- มีหลักฐานจาก DOM จริงว่าเมื่อ Auto ON ปุ่มมี class `on` และข้อความ `[data-f="afon"]` เป็น `ON`
- Start ตรวจสถานะ Auto ก่อนเริ่ม และปฏิเสธเมื่อพบว่าเปิดอยู่หรืออ่านสถานะไม่ได้
- ระหว่างเตรียมตัว ระบบคง Auto ไว้ OFF; จะขอเปิดหลังเตรียมของและยืนยันกลับถึงแผนที่เป้าหมาย
- ข้อควรระวัง: สถานะ OFF อาศัยการไม่มี class `on` บนปุ่ม `autoT`; ยังต้องทดสอบ ON → OFF → ON ในเกมจริงเพื่อยืนยันครบวงจร

### ความทนทานและการซ่อมอาวุธ
- ยืนยันจากการตรวจ API ในเกมว่า `NC.game.player.dur` เก็บค่าความทนทานแยกตาม slot
- `NC.DurUI.rows()` คืนรายการอุปกรณ์ที่สวม พร้อม `slot`, `pct` และ copy ID `c.u`
- `NC.DurUI.near(game)` ใช้ตรวจระยะถึงช่าง
- `NC.DurUI.press(game, copyId)` เป็นคำสั่งซ่อมจริง; หากยังไม่อยู่ใกล้ช่างจะเริ่มเส้นทางเดินไปเตาหลอม/ช่าง
- โค้ดปัจจุบันอ่านเฉพาะแถว `slot === 'weapon'`, เดินไปช่าง, ส่งซ่อมเฉพาะอาวุธที่สวม และรออ่านค่าความทนทานหลังซ่อม
- สถานะ: ยืนยันโครงสร้าง API จาก DevTools แล้ว แต่ยังไม่ได้ทดสอบการเดินถึงช่าง การส่งคำสั่งซ่อม และผลหลังซ่อมในเกมจริง

### เตรียมตัวก่อนฟาร์ม
- ตรวจความพร้อมตัวละคร, สถานะตาย/หมดแรง, แผนที่เป้าหมาย, น้ำหนัก และความทนทาน
- ใช้ `NC.MapWin.kit.warpOf/warpTo` และตรวจ `NC.game.mapId` หลังวาร์ป
- มีเส้นทางไปลุงโกโก้ผ่าน `NC.QUI.press('wc:coco:go')` และคำสั่งซื้อยา; ยังต้องทดสอบการเดินทาง/ซื้อและตรวจจำนวนยาในเกมจริง
- หากข้อมูลสำคัญไม่พร้อม ระบบควรหยุดและไม่ปล่อย Auto ให้เริ่มล่า

## ผลตรวจอัตโนมัติ
- GitHub Actions run #101: ผ่าน
- GitHub Actions run #102: ผ่าน
- ทั้งสอง run ทำงานบน source/test commit `c6618bc75f143fc01b6267e37572cd6ee836f815`
- run #99 และ #100 ที่ล้มเหลวเป็นการตรวจชุดเก่าก่อนปรับ static assertions; run #101 และ #102 หลังแก้ผ่านแล้ว
- ผล CI ยืนยัน syntax และ static checks เท่านั้น ไม่ใช่ผลทดสอบ gameplay จริง

## ยังไม่เสร็จ / ต้องทดสอบ
1. ทดสอบ Auto OFF → ON และการยืนยันสถานะจริงหลังคลิก
2. ทดสอบกรณีอาวุธต่ำกว่า threshold: เดินไปช่าง, ซ่อมอาวุธ copy ที่สวม, อ่านค่าหลังซ่อม
3. ทดสอบกลับค่าย, ซื้อยา, ตรวจจำนวนยา และกลับแผนที่เป้าหมาย
4. ตรวจความสามารถย่อ HUD เป็นปุ่มวงกลมให้ครบตาม requirement
5. ระบบเก็บของตกพื้นและใช้ dash ยังพักไว้ตามคำสั่งผู้ใช้; ยังไม่พัฒนาเพราะต้องยืนยัน schema ของของตกพื้นและ API dash ก่อน

## ลำดับงานถัดไป
- ทำ live test ทีละส่วนโดยเริ่มจาก Auto state และ durability/repair
- แก้เฉพาะจุดที่ผลทดสอบจริงยืนยันว่ามีปัญหา
- อัปเดตรายงานและ HANDOFF ทุกครั้งที่มี milestone
- ห้าม merge PR หรือแก้ `main` จนกว่าจะได้รับอนุญาตชัดเจน

---
รายงานนี้แยกสถานะ "มีโค้ดแล้ว", "ยืนยัน API จาก DevTools", และ "ผ่านการทดสอบในเกมจริง" ออกจากกัน เพื่อไม่ให้เข้าใจว่า CI ผ่านเท่ากับ gameplay ผ่าน


## โหมดทดสอบชั่วคราว: ข้ามการตรวจความทนทาน (2026-12-13)
- ผู้ใช้ขอให้ข้ามการตรวจความทนทานตอนกดเริ่ม เพื่อทดสอบระบบส่วนอื่นในเกมก่อน แล้วค่อยหาสาเหตุการอ่านค่าความทนทานแยกต่างหาก
- Source commit: `a1ec3e611b11656871c1f84cb28489cb0d3f1f89` บน branch `work/v1.2.1-feature-parity`
- ถอดเงื่อนไขหยุด Start เมื่อ `durabilityKnown === false` และถอดความทนทานออกจากเงื่อนไขปฏิเสธความพร้อมที่ค่าย
- ยังคงตรวจสถานะตัวละคร/หมดแรง, ตำแหน่งค่าย, แผนที่และ API วาร์ป, การยืนยัน Auto ปิด และน้ำหนักตามเดิม
- หากอ่านความทนทานไม่ได้ ระบบจะไม่สั่งซ่อมอาวุธ เพราะยังระบุความจำเป็นและสำเนาอาวุธที่สวมได้ไม่ปลอดภัย แต่ระบบส่วนอื่นสามารถทำงานต่อได้
- เป็นโหมดทดสอบชั่วคราวเท่านั้น ห้ามกล่าวอ้างว่าการตรวจหรือซ่อมอาวุธอัตโนมัติใช้งานได้ จนกว่าจะอ่านค่าได้และทดสอบจริง
- ยังไม่มีผล live gameplay จากการเปลี่ยนแปลงนี้; `main` ไม่ถูกแก้และ PR #2 ยังไม่ merge

- ปรับข้อความแจ้งเตือนเมื่ออ่านความทนทานไม่ได้ให้ระบุชัดว่าเป็นโหมดทดสอบชั่วคราว และระบบยา/น้ำหนัก/กลับค่ายยังทำงาน; ข้อความนี้เป็นการแจ้งสถานะ ไม่ใช่เงื่อนไขหยุดระบบ (commit `6992e85a7ec66bc512253ed0a682c9e6ba3ef756`)


## 2026-12-13 — stale durability warning fix
- Found a second, older durability warning in the HUD refresh path (`durabilityEl && !data.durabilityKnown`) that still displayed the pre-test-mode wording even after the routine status was updated.
- Removed that stale status write. The temporary test-mode status remains responsible for explaining that durability checks/repair are skipped while other readiness and automation steps continue.
- Auto safety gate is unchanged: Start requires the in-game Auto toggle to be OFF and verified before preparation. This prevents the character from moving before readiness checks. User must turn Auto OFF in the game once before pressing Start.
- Commit: `9a2c77427d00e9e8dca05f30a6ced2d3e2415281`. Live gameplay still requires user verification.


## 2026-12-13 — HUD missing after test-mode warning edit
- Root cause: the previous edit removed the `if` condition but accidentally left an `else if` in `runRoutine()`, causing a JavaScript parse error. The whole userscript therefore failed to load, so the HUD disappeared.
- Fixed the conditional and suppressed the old durability warning during temporary test mode.
- Corrected `@updateURL` and `@downloadURL` to point to the active feature branch instead of `main`, preventing Tampermonkey update metadata from pulling the wrong branch.
- Fix commit: `8ad770148d10480cfa04c574cd6cc9609ba05b5c`.
- `main` remains untouched. Live browser/game verification is still pending.


## 2026-12-13 — HUD still missing: version bump and early initialization
- The prior syntax error is fixed in the branch source. The userscript metadata still said version `1.2.1`, however, so an update flow could retain the same-version installed script instead of replacing it.
- Bumped userscript version to `1.2.2` and added an explicit guarded `ensureUI()` call before the polling interval. HUD creation no longer waits for the first game-data polling cycle; initialization errors are logged clearly.
- Commit: `383c418484c752856e90bbfc14257e606a8cece0`.
- Test branch only; `main` untouched. No live browser verification yet.


## 2026-12-13 — HUD version label correction
- Fixed stale hard-coded `v1.2.1` text in the HUD heading and Telegram test notification; both now show `v1.2.2`.
- No gameplay logic changed; live HUD display still requires user-side refresh verification.


## 2026-12-13 — Auto OFF false-positive fix
- Corrected `readGameAutoState()` precedence to trust explicit game label ON/OFF before CSS classes; stale `on` class no longer overrides explicit OFF.
- Live-game test still pending.


## 2026-12-13 — Auto hidden-label false positive fix (v1.2.3)
- DOM evidence: Auto button had class `ghost ay` (no `on`) while its `ON` label was hidden.
- Updated state reader to ignore hidden/invisible label text and bumped userscript version to 1.2.3.
- Awaiting live-game verification.


## 2026-12-13 — แก้เส้นทางเดินไปลุงโกโก้ (v1.2.4)
- ตรวจจาก DevTools พบว่า `NC.QUI.press(ev, o)` เป็นตัวจัดการ Pointer Event ไม่ใช่คำสั่งเดินทาง การส่งข้อความ `wc:coco:go` จึงไม่ทำให้ตัวละครเดิน
- ยืนยันข้อมูลเกม: `NC.Shop.npc` คือลุงโกโก้ พิกัดค่าย X=1604, Y=2562; ระยะซื้อขาย `NC.Shop.talk=240); `NC.Shop.canTrade(game)` ใช้ยืนยันว่าอยู่ในระยะซื้อขาย; `NC.Travel.go(game,target)` เป็น API เดินทาง
- v1.2.4 เปลี่ยนไปใช้ `NC.Travel.go` ด้วยพิกัด NPC จริง รอ `canTrade` สูงสุด 60 วินาที ก่อนซื้อยาและตรวจจำนวนยาอีกครั้ง
- ป้องกันไม่ให้เริ่มเดินทางหาก Auto ยังเปิด และยกเลิกเมื่อ map เปลี่ยนหรือเดินไม่ถึงระยะซื้อขาย
- ปรับ static regression checks ให้ตรวจเส้นทางใหม่ และเอาการเรียก `QUI.press('wc:coco:go')` ออก
- สถานะ: ยืนยัน API จาก DevTools และแก้โค้ดแล้ว แต่ยังต้องทดสอบการเดินจริง/ซื้อยา/กลับไปฟาร์มในเกม ไม่ถือว่า live-tested; `main` ไม่ถูกแก้และ PR #2 ยังไม่ merge.


## 2026-12-13 — แก้รหัสสินค้าและรอผลยืนยันการซื้อยา (v1.2.5)
- จากข้อมูล DevTools ยืนยันว่า ID สินค้าใน `NC.Shop.POTIONS` คือ `red` และ `blue`; `potions` / `spPotions` เป็นชื่อฟิลด์จำนวนยา ไม่ใช่ ID สำหรับสั่งซื้อ
- แก้คำสั่งซื้อเป็น `NC.Shop.buy(game, 'red', จำนวน)` และ `NC.Shop.buy(game, 'blue', จำนวน)`
- ซื้อทีละรายการ/ทีละชุด (ไม่เกิน 100) เพราะ API ปฏิเสธคำสั่งใหม่ขณะ `shopBuy` ยังรอผล และรอจนจำนวนยาเพิ่มขึ้นครบก่อนส่งรายการถัดไป
- ไม่ถือว่า `buy()` คืนค่า true คือซื้อสำเร็จ; หากไม่เห็นจำนวนยาเพิ่มภายใน 30 วินาที จะหยุดโดยไม่ส่งซ้ำเพื่อป้องกันซื้อซ้อน และไม่กลับไปฟาร์ม
- เพิ่มเวอร์ชันเป็น 1.2.5; ตรวจโค้ดแบบ static เท่านั้น ยังต้องทดสอบในเกมจริง; ไม่แก้ `main` และไม่ merge PR


## 2026-12-13 — ปรับระบบยืนยันซื้อยาให้คลิกครั้งเดียว (v1.2.6)
- User confirmed the updated game no longer uses the former two-step OK + confirm flow; purchase now requires only one final confirmation click.
- Live DOM evidence identifies the purchase confirmation control as the visible, enabled `button[data-cgo="1"]` with exact text `ยืนยันซื้อ`.
- v1.2.6 waits for exactly one matching visible confirmation button after `NC.Shop.buy()`, clicks it once, then waits for the authoritative potion inventory increase before continuing. It stops safely if the button is missing or ambiguous and never retries a purchase automatically.
- Bumped userscript metadata and visible version labels to 1.2.6. Static review only; in-game purchase and server inventory update still require user verification. Branch `work/v1.2.1-feature-parity` only; `main` untouched and PRs not merged.


## 2026-12-13 — เพิ่มแดช Shift และแก้ชื่อเวอร์ชันบน HUD (v1.2.7)
- User clarified that the in-game dash key is Shift and it must have a 3-second delay.
- Added guarded Shift keydown/keyup dispatch while the helper is enabled, the player is alive on the selected farm map, and the game's Auto control is confirmed ON. Dash requests are throttled to one every 3000 ms; the Shift key is released after 90 ms. It avoids dispatch while an input/select/textarea/contenteditable control has focus.
- Fixed stale HUD heading behavior: if an older `#nc-helper-ui` already exists when the new script initializes, its title is refreshed to v1.2.7 instead of returning without updating it. New HUD instances also show v1.2.7.
- Updated static checks for Shift/cooldown and HUD refresh. Synthetic keyboard events may be ignored by game code that requires trusted physical input; live dash behavior still needs in-game verification. Branch `work/v1.2.1-feature-parity` only; `main` untouched and PRs not merged.

- CI validation run 176 completed successfully: userscript syntax check and static security checks passed after removing two obsolete potion-target assertions from the test file. This is not a live-game dash test.


## 2026-12-13 — ปรับ Shift ให้ใช้เฉพาะวิ่งเก็บของไกล (v1.2.8)
- ผู้ใช้ยืนยันว่า Shift ใช้เฉพาะตอนวิ่งไปเก็บของตกพื้นที่อยู่ไกล ไม่ใช่ใช้ระหว่างฟาร์มปกติ
- ถอดการเรียกแดชแบบไม่มีเงื่อนไขออกจาก routine แล้ว เพื่อไม่ให้กด Shift เองระหว่างฟาร์ม
- ตัวส่ง Shift ถูกพักไว้จนกว่าจะตรวจพบเป้าหมายของตกพื้นและระยะไกลจากข้อมูลเกมได้อย่างน่าเชื่อถือ
- คูลดาวน์ 3 วินาทีจะเป็นเพียงตัวจำกัดความถี่เมื่อมีเป้าหมายเก็บของไกล ไม่ใช่รอบเวลาสั่งแดช
- อัปเดตเวอร์ชันเป็น 1.2.8 และ static regression checks; ยังไม่ถือว่าทดสอบในเกมจริง; `main` ไม่ถูกแก้และ PR ยังไม่ merge


## 2026-12-13 — ย่อ/ขยาย HUD และเปิด Auto ทันทีหลังวาร์ป (v1.2.9)
- เพิ่มปุ่มย่อที่หัว HUD; เมื่อย่อจะเหลือปุ่มวงกลม ⛺ ลอยบนจอ กดเพื่อขยายกลับได้ และจำสถานะย่อ/ขยายไว้ใน localStorage
- หลังเตรียมตัวที่ค่ายเสร็จ ระบบวาร์ปกลับแมพฟาร์มและรอการยืนยัน `mapId` จากนั้นสั่งเปิด Auto ทันที โดยถอดการรอ 4.5 วินาทีเดิมออก
- ยังคงปิด Auto ระหว่างเตรียมตัวที่ค่าย และไม่เปิดหากยังยืนยันแมพเป้าหมายไม่ได้
- เพิ่ม static regression checks; GitHub Actions run #201 ผ่านทั้ง syntax และ static security checks หลังแก้ source ล่าสุดแล้ว แต่ยังต้องทดสอบ gameplay จริง; `main` ไม่ถูกแก้และ PR ยังไม่ merge


## 2026-12-13 — ขายวัสดุที่ขายได้ทุกครั้งที่กลับค่าย (v1.3.0)
- เพิ่มการเปิดแท็บขายและคลิกปุ่มเกม `data-sellall="1"` ก่อนซื้อยาเมื่อเดินถึงลุงโกโก้
- ใช้ตัวกรองและระบบขายของเกมเอง; ไม่กดปุ่มขายอุปกรณ์ `data-sellg` / `data-sellk`
- เรียกขั้นตอนลุงโกโก้ทุกครั้งที่เตรียมตัวจากค่าย แม้จำนวนยาไม่ต่ำกว่าเป้าหมาย เพื่อขายวัสดุที่ขายได้ก่อนกลับไปฟาร์ม
- รอการยืนยันด้วยยอดเหรียญเพิ่มหรือจำนวนวัสดุลดลง; หากไม่พบการเปลี่ยนแปลงจะหยุดก่อนซื้อยาและวาร์ปกลับ
- Static checks เพิ่มแล้ว; ต้องทดสอบการขายจริงในเกม. ไม่ถือว่า live-tested; `main` ไม่ถูกแก้และ PRs ไม่ merge.

- GitHub Actions run #210 (`49013580566`) ผ่านทั้ง Check userscript syntax และ Run static security checks; ยังไม่มีผล live gameplay จากผู้ใช้


## 2026-12-13 — ใช้แดชต่อเนื่องระหว่างฟาร์ม (v1.3.1)
- เรียก Shift dash ระหว่างฟาร์มโดยไม่แยกระยะของตกใกล้หรือไกล เมื่อผู้ช่วยเปิดใช้งาน อยู่แมพเป้าหมาย ตัวละครยังมีชีวิต และ Auto ON
- ลด helper cooldown 3 วินาทีเป็น 1.5 วินาทีตามรอบ polling; เกมยังควบคุมคูลดาวน์แดชจริง
- ตรวจพบว่า userscript ไม่มีระบบสั่งโจมตี/สกิลแยก การโจมตีและสกิลเป็นหน้าที่ Auto ของเกม จึงยังไม่แก้ delay ภายในเกมโดยไม่มี API ที่ยืนยัน
- เพิ่ม static regression checks; รอ CI และผลทดสอบจริง; `main` ไม่ถูกแก้และ PR ไม่ merge.

- GitHub Actions run #226 (`49014237362`) ผ่าน Check userscript syntax และ Run static security checks; ยังไม่ได้ยืนยันผลในเกมจริง


## Hotfix v1.3.2 — 13 ธันวาคม 2026
- ปิดคำสั่งแดชจำลอง Shift ชั่วคราว เพราะยังยืนยันเส้นทางเริ่มแดชจริงและทิศทางเป้าหมายของเกมไม่ได้ ป้องกันการพุ่งสุ่ม
- กลับค่ายแล้วต้องเปิดและยืนยันแท็บขายวัสดุก่อนซื้อยา หากหาแท็บ/ปุ่มขายไม่พบ หรือยืนยันการเปิดแท็บไม่ได้ จะหยุดขั้นตอนซื้อยาและไม่กลับไปฟาร์ม
- หากแท็บขายเปิดสำเร็จและเกมแสดงมูลค่าขาย 0 จึงถือว่าไม่มีวัสดุขายได้ในขณะนั้น
- หากมีมูลค่าขาย ต้องยืนยันยอดเหรียญเพิ่มหรือจำนวนวัสดุลดลงก่อนซื้อยา
- ยังรอ CI และทดสอบในเกมจริง


## 2026-12-13 — v1.3.2 CI verification update
- Latest source commit `3f0c36884db0092e869b11af249099d7a2b8a4b1` has a successful GitHub Actions push run: run #268 (`49025449200`), workflow “Validate userscript”, conclusion `success`.
- This supersedes the earlier failed validation runs (#254, #259, #263), which were caused by stale/mismatched static-test assertions; the latest run is green.
- v1.3.2 safety state remains: helper-generated Shift dash is disabled; camp return requires the game's sell tab and sell-all control to be uniquely identified; sale confirmation is required before potion purchase when a positive sale amount is shown; explicit zero sale amount is treated as no sellable materials.
- CI success confirms automated syntax/static checks only. Camp sale, potion purchase, return-to-farm flow, and HUD behavior still need live gameplay confirmation. `main` untouched; no PR merged.


## v1.3.2 hotfix follow-up — repair sell amount parsing
- Found a concrete regression in the sell-all UI parser: the regular expressions for digits and whitespace were double-escaped in the userscript source, so the displayed sale amount could not be parsed. The routine then returned false before potion purchases and the return-to-farm step.
- Corrected the expressions to use JavaScript regex digit/whitespace classes and added static regression assertions for both patterns.
- New source commit `1cc4e449d2f7dbd2f869411d57deaae223c259e6`; test commit `e2425217fdf4691096f55e425ffe6c1af6d9b4ba`. Awaiting CI and live in-game verification. This fix addresses the confirmed parser defect; it does not yet prove the sale UI's live text format matches the parser.
- `main` untouched; no PR merged.


## 2026-12-13 — v1.3.4 Coco failure diagnostics
- User reports the combined status “ขายวัสดุ/ซื้อยาไม่สำเร็จ”; user suspects the sale stage.
- Confirmed code defect: `visitUncleCocoAndBuy()` sets stage-specific failure messages, but `runRoutine()` overwrote them with one generic sale-or-potion error.
- v1.3.4 removes that overwrite. The HUD now retains the exact stage message (e.g. sell tab not opened, sell-all button missing, sale result unconfirmed, or potion confirmation failure).
- This is a diagnostics correction only. It does not prove the underlying sale action works. The sale flow still needs live-game evidence before claiming success.
- v1.3.3 already changed the sell-all activation to `realClick(sellAllButton)`; that behavior is not yet confirmed in live gameplay.
- Do not merge to main. Test only on `work/v1.2.1-feature-parity`.


## 2026-12-13 — v1.3.5 ปรับระยะเข้าหาลุงโกโก้
- ปรับ `NC.Travel.go` target radius จาก `NC.Shop.talk - 20` (ประมาณ 220) เหลือ `28` หน่วย เพื่อให้ตัวละครเดินเข้าใกล้ NPC มากกว่าเดิมอย่างชัดเจน
- ยังคงใช้พิกัด `NC.Shop.npc` ที่อ่านจากเกม ไม่กำหนดพิกัด NPC เอง
- เพิ่ม static regression assertion ตรวจ `r: 28` และอัปเดตเลขเวอร์ชันเป็น 1.3.5
- เป็นการปรับระยะเดินเท่านั้น ยังไม่ใช่การยืนยันว่าคลิกคุย NPC/ขายวัสดุสำเร็จในเกมจริง
- `main` ไม่ถูกแก้; ทำงานเฉพาะ `work/v1.2.1-feature-parity`.


## 2026-12-13 — v1.3.6 แก้เปิดร้านลุงโกโก้และขายวัสดุสองคลิก
- ผู้ใช้ยืนยันจากการลองเล่นจริงว่าเกมต้องคลิก “ขายวัสดุทั้งหมด” สองครั้ง: ครั้งแรกเตรียมยืนยัน (`allArmed`), ครั้งที่สองเรียก `b.sellGoods(...)`; หลังคลิกแต่ละครั้งเกมรีเฟรชหน้าร้าน
- แก้ข้อบกพร่องอีกจุด: `NC.Shop.canTrade(game)` ยืนยันเพียงว่าอยู่ใกล้ NPC ไม่ได้เปิดหน้าร้านเอง จึงเรียก `NC.HUD.panel('shop', true)` ตามเส้นทางเดียวกับ native talk handler ของลุงโกโก้ และกำหนด `game.paused` จากค่าที่คืนมา
- v1.3.6 เลือกแท็บขาย จากนั้นคลิกครั้งแรก แล้วค้นหา DOM ใหม่ (ไม่ใช้ node เก่า) ตรวจแท็บ/ปุ่ม/มูลค่าขายอีกครั้ง ก่อนคลิกครั้งที่สอง
- หลังคลิกครั้งที่สองต้องพบเหรียญเพิ่มหรือวัสดุลดลงก่อน จึงจะซื้อยาและวาร์ปกลับ; ไม่เรียกปุ่มขายอุปกรณ์ทุกชนิด
- การซื้อยายังคงกด `data-cgo="1"` “ยืนยันซื้อ” เพียงครั้งเดียวตามข้อมูลเกม
- Source commit: `aa6decd9222edd26bd29b07e8483fe88191fc777`.
- ยังต้องรอ CI และผู้ใช้ทดสอบ v1.3.6 ในเกมจริง; ห้ามสรุปว่าผ่าน live test. `main` ไม่ถูกแก้และ PR ไม่ merge.


## แก้บั๊กขายวัสดุหลังร้านรีเฟรช (13 ธันวาคม 2026)
- ตรวจพบสาเหตุใน v1.3.6: Regex ที่ใช้ค้นหาปุ่มขายใหม่หลังคลิกแรก escape เครื่องหมาย backslash เกิน ทำให้ค้นหาช่องว่างและตัวเลขไม่ตรงกับข้อความจริง จึงขึ้นสถานะว่าเกมรีเฟรชแต่ตรวจปุ่มยืนยันครั้งที่สองไม่ได้
- แก้เป็น v1.3.7 โดยแก้ Regex สองตำแหน่ง: normalize ช่องว่างของข้อความปุ่ม และอ่านยอดขายจากปุ่มใหม่
- เพิ่ม regression assertions ใน `tests/security-check.mjs` เพื่อป้องกันบั๊กเดิมกลับมา
- Source commit: `522e71725eb753138879115d6ab6793eac78a086`; test commit: `4b7614b18dfec7ca47e78fc5aac29bdab7325c9f`
- ยังไม่ได้ทดสอบในเกมจริง; ต้องรอ CI และให้ผู้ใช้ทดสอบก่อนยืนยันว่าขายสำเร็จ


## ระบบตายแล้วกลับจุดฟาร์มทันที (v1.3.8)
- แยกเส้นทางฉุกเฉินเมื่อผู้เล่นตายออกจากขั้นตอนกลับค่ายตามปกติ
- รอปุ่มจริง #p3f-go แล้วคลิกเพียงครั้งเดียวทันทีที่ปุ่มปรากฏ ไม่คลิกซ้ำทุก polling รอบ
- รอจนตัวละครฟื้นและยืนยัน NC.game.mapId === 'camp' ก่อนดำเนินการ
- ใช้จุดฟาร์มเดิมที่บันทึกไว้ใน STATE.targetMap ค้นรหัสจาก NC.MAPS แล้ววาร์ปด้วย API จริง NC.MapWin.kit.warpOf/warpTo
- เมื่อยืนยัน mapId ของจุดฟาร์มเดิมแล้ว จึงสั่งเปิด Auto และตรวจสถานะอีกครั้ง
- เพื่อให้กลับไว เส้นทางหลังตายจะข้ามซ่อมอุปกรณ์/ขายวัสดุ/ซื้อยา ไม่ปะปนกับขั้นตอนกลับค่ายปกติ
- หากกลับค่ายหรือวาร์ปกลับไม่สำเร็จ จะหยุดผู้ช่วยไว้ ไม่ไหลไปทำขั้นตอนขาย/ซื้อยาโดยไม่ตั้งใจ
- เพิ่ม regression checks; ยังต้องทดสอบการตายและวาร์ปจริงในเกม ไม่ถือว่า live-tested; แก้เฉพาะ branch work/v1.2.1-feature-parity, ไม่แตะ main และไม่ merge PR


## แก้ปุ่มขายวัสดุและบังคับอัปเดตเวอร์ชัน (v1.3.9)
- เทียบกับโค้ดเกมใน 00012.txt พบว่าเกมใช้ selector [data-sellall]; แก้ผู้ช่วยจาก selector ที่แคบเกินไป button[data-sellall="1"] ให้ตรงกับเกม
- ยังคงจำกัดการขายไว้ที่ปุ่มขายวัสดุทั้งหมดของเกม ไม่แตะปุ่มขายอุปกรณ์/ของขวัญ/ชนิดอื่น
- เพิ่มเวลารอหลังคลิกเตรียมขายเป็น 250 ms ก่อนค้นปุ่มสดใหม่ และอ่านยอดตัวเลขจากข้อความปุ่มโดยไม่บังคับให้ตัวเลขอยู่ท้ายสุด
- เปลี่ยน metadata และหัว HUD เป็น v1.3.9 เพื่อบังคับให้ตัวจัดการสคริปต์เห็นรุ่นใหม่
- ต้องทดสอบขายในเกมจริงอีกครั้ง; CI ยืนยันเฉพาะ Syntax/Static Security

- CI #352 ผ่านแล้วทั้ง Syntax และ Static Security; ยังต้องทดสอบขายวัสดุในเกมจริงเพื่อยืนยันผลธุรกรรม


## 2026-12-13 — v1.4.2 Experimental Attack Speed Booster
- เพิ่มปุ่มเปิด/ปิด Attack Speed Booster แยกจาก Auto Farm; ค่าเริ่มต้นปิด และจำสถานะไว้ใน localStorage
- เพิ่มระดับปรับได้ 1–10 (ตัวคูณ 1.00× ถึง 1.09×); เมื่อปิด Hook จะคืนค่าผลคำนวณเดิมของเกม
- สร้างแผงควบคุมทั้งตอนเริ่ม HUD ใหม่และตอนอัปเกรด HUD เก่า
- ยังยืนยันไม่ได้ว่าตัวเลขจาก `NC.aspdOf` เป็นความถี่โจมตีหรือคูลดาวน์ และค่าแสดง ASPD 190 ถูก clamp อยู่แล้ว จึงห้ามใช้ตัวเลข 190 บนจอเป็นหลักฐานว่าตีเร็วขึ้นจริง
- ต้องทดสอบในเกมจริงอย่างระมัดระวัง โดยเริ่มระดับต่ำก่อน; หากการโจมตี/การเคลื่อนที่ผิดปกติให้ปิดทันที. CI #387 ผ่านทั้ง Syntax และ Static Security; live test ยัง pending
- แก้เฉพาะ `work/v1.2.1-feature-parity`; `main` ไม่ถูกแก้และ PR ไม่ merge.


## 2026-12-13 — Death recovery warp v1.4.4

- Investigated the reported failure where returning to camp succeeded but the farm destination `mapId` never changed.
- Updated `nightcamp-helper.user.js` to await a Promise returned by the verified game warp API, preserve fire-and-forget compatibility, and observe the destination map for up to 20 seconds.
- Improved HUD failure diagnostics to include source/destination map IDs, eligibility/cost details, API response state, and whether the player still appears dead.
- Ambiguous map-name matches now fail safely instead of selecting the first partial match.
- Fixed a double-escaped whitespace regex in the return-to-camp button text matcher.
- Updated regression assertions and HUD version to v1.4.4.
- Syntax validation: PASS. Static security/regression assertions: PASS.
- Live-game verification: NOT YET DONE. Keep the helper stopped until a controlled test is authorized; do not claim the warp is fixed until the owner confirms it in-game.
