# Night Camp Helper

Tampermonkey userscript สำหรับช่วยจัดการการฟาร์มในเกม Night Camp: https://play.nightcamp.app/

## ติดตั้ง
1. ติดตั้ง Tampermonkey
2. สร้าง Userscript ใหม่ แล้ววางเนื้อหาจาก nightcamp-helper.user.js
3. เปิดเกม ตั้งค่าแมพเป้าหมาย จำนวนยา และเกณฑ์น้ำหนักก่อนเริ่ม
4. หากใช้ Telegram ให้ตั้ง Bot Token และ Chat ID ในแผงควบคุม แล้วทดสอบส่ง

รุ่น 1.2.1 เก็บ Telegram Bot Token ในพื้นที่จัดเก็บแยกของ Tampermonkey (GM_setValue) แทน localStorage ของเว็บไซต์ ผู้ใช้ต้องกรอก Token ใหม่ในแผงควบคุมเพื่อบันทึกลงพื้นที่ดังกล่าว (ระบบจะไม่ย้าย Token เก่าอัตโนมัติ)

## ความสามารถ
- แสดงแมพปัจจุบัน/เป้าหมาย จำนวนผู้เล่น ยาแดง ยาฟ้า และน้ำหนักกระเป๋า
- กลับค่ายเมื่อยาเหลือต่ำหรือกระเป๋าถึงเกณฑ์
- ซ่อมอุปกรณ์ เติมยา และกลับไปยังแมพเป้าหมาย
- ตรวจจับสถานะหมดแรงและพยายามกลับค่าย
- ย้ายแชนแนลเมื่อผู้เล่นเกินเกณฑ์ พร้อมตรวจสอบรหัส CH หลังสั่งงาน
- แจ้งเตือนผ่าน Telegram

## ความปลอดภัยและข้อจำกัด
- Escape ข้อมูลจากเกม/Storage ก่อนแสดงใน UI เพื่อลด HTML injection
- จำกัดช่วงค่าตัวเลข และรองรับค่า 0
- ตรวจ HTTP status และผล JSON จาก Telegram API
- ตรวจผลการเดินทาง การซื้อยา และการย้าย CH หลังสั่งงาน
- DOM/API ภายในเกมอาจเปลี่ยนได้ จึงต้องทดสอบกับเกมจริงก่อนใช้งานต่อเนื่อง
- อย่าเผยแพร่ Bot Token หรือฝัง Token ในซอร์สโค้ด

## ตรวจสอบ
ใช้ Node.js 20 ขึ้นไป:
```bash
node --check nightcamp-helper.user.js
node tests/security-check.mjs
```

## Changelog
### v1.2.1
- ย้าย Telegram Token ไป Tampermonkey isolated storage โดยไม่เก็บ Token ใน localStorage
- ป้องกัน HTML injection ในข้อมูลที่นำไปแสดงใน UI
- ตรวจผล Telegram API, การเดินทาง, การซื้อยา และการย้าย CH
- จำกัดช่วงค่าตั้งค่าและรองรับค่า 0
- ป้องกัน busy ค้างเมื่อ routine เกิดข้อผิดพลาด
- เพิ่ม GitHub Actions สำหรับตรวจ syntax และ static security checks
- เพิ่ม Pre-Flight Check ก่อนเริ่ม, วาร์ปผ่าน MapWin/.mw-pin/.mw-warp พร้อม fallback, เกณฑ์ความทนทานอาวุธ และหยุดกระบวนการเมื่อซื้อยาไม่สำเร็จ

### v1.1.1
- ปรับการตรวจสอบยา น้ำหนักกระเป๋า และการกลับค่าย
