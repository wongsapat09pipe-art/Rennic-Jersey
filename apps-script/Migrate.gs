/**
 * Migrate.gs — รันครั้งเดียว: แยก Sheet1 เป็น Products / Expenses / Summary
 * ไม่ลบ/ไม่แก้ Sheet1 (เก็บไว้เป็นสำรอง) — รันซ้ำได้ ถ้ามีแท็บใหม่อยู่แล้วจะหยุดและไม่เขียนทับ
 * วิธีใช้: เลือกฟังก์ชัน migrateSheet1ToTabs → Run → ดูผลที่ View > Logs
 */
function migrateSheet1ToTabs() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var src = ss.getSheetByName('Sheet1');
  if (!src) throw new Error('ไม่พบแท็บ Sheet1');
  ['Products', 'Expenses', 'Summary'].forEach(function (nm) {
    if (ss.getSheetByName(nm)) throw new Error('มีแท็บ ' + nm + ' อยู่แล้ว — หยุดเพื่อไม่ให้เขียนทับ (เปลี่ยนชื่อ/ลบแท็บนั้นก่อนถ้าจะรันใหม่)');
  });
  var raw = src.getDataRange().getValues();
  function num(v) { var x = parseFloat(String(v).replace(/,/g, '')); return isNaN(x) ? 0 : x; }

  // 1) แถวสรุป (คอลัมน์ H–N) — ใช้ตรรกะเดียวกับหน้าแอดมินเดิม
  var sr = raw.length > 1 ? raw[1] : [];
  for (var i = 0; i < Math.min(raw.length, 5); i++) { if (num(raw[i][7]) > 0) { sr = raw[i]; break; } }
  var old = { profit: num(sr[7]), cash: num(sr[8]), cost: num(sr[9]), sell: num(sr[10]), eom: num(sr[11]), jip: num(sr[13]) };

  // 2) สินค้า (คอลัมน์ A–G เริ่มที่แถวแรกที่คอลัมน์ A เป็น TRUE/FALSE)
  var dataStart = 0;
  for (var j = 0; j < raw.length; j++) {
    var v = String(raw[j][0]).toUpperCase().trim();
    if (v === 'TRUE' || v === 'FALSE') { dataStart = j; break; }
  }
  var prods = [];
  for (var k = dataStart; k < raw.length; k++) {
    var r = raw[k];
    if (r[1] === '' || r[1] === null || String(r[1]).trim() === '') continue;
    prods.push([String(r[0]).toUpperCase().trim() === 'TRUE', String(r[1]).trim(), num(r[2]), r[3] === '' ? '' : num(r[3]), '', r[5] === '' ? '' : num(r[5]), String(r[6] || '')]);
  }

  // 3) จิปาถะ (คอลัมน์ M–N)
  var exps = [];
  raw.forEach(function (r) {
    var nm = String(r[12] || '').trim();
    if (nm && nm !== 'จิปาถะ' && num(r[13]) > 0) exps.push(['', nm, num(r[13]), 'จิปาถะ', '']);
  });

  // เขียน Products
  var P = ss.insertSheet('Products');
  P.getRange(1, 1, 1, 7).setValues([['โพสต์แล้ว', 'ชื่อสินค้า', 'ต้นทุน', 'ราคาขาย', 'กำไร', 'ค่าส่ง', 'หมายเหตุ/ผ่อน']]).setFontWeight('bold');
  if (prods.length) {
    P.getRange(2, 1, prods.length, 7).setValues(prods);
    var f = [];
    for (var p = 0; p < prods.length; p++) f.push(['=IF(D' + (p + 2) + '>0,D' + (p + 2) + '-C' + (p + 2) + ',-C' + (p + 2) + ')']);
    P.getRange(2, 5, prods.length, 1).setFormulas(f);
    P.getRange(2, 1, prods.length, 1).insertCheckboxes();
  }
  P.setFrozenRows(1);

  // เขียน Expenses
  var E = ss.insertSheet('Expenses');
  E.getRange(1, 1, 1, 5).setValues([['วันที่', 'รายการ', 'จำนวนเงิน', 'หมวด', 'หมายเหตุ']]).setFontWeight('bold');
  if (exps.length) E.getRange(2, 1, exps.length, 5).setValues(exps);
  E.setFrozenRows(1);

  // เขียน Summary (แถว 2–7 ตำแหน่งตายตัว หน้าแอดมินอ่านตามลำดับนี้)
  var S = ss.insertSheet('Summary');
  S.getRange(1, 1, 7, 3).setValues([
    ['รายการ', 'ค่า', 'ที่มา'],
    ['กำไรรวม', '=SUM(Products!E2:E)', 'คำนวณอัตโนมัติ'],
    ['เงินเริ่มต้น', old.cash, 'กรอกเอง'],
    ['ต้นทุนรวม', '=SUM(Products!C2:C)', 'คำนวณอัตโนมัติ'],
    ['ยอดขายรวม', '=SUM(Products!D2:D)', 'คำนวณอัตโนมัติ'],
    ['เงินสิ้นเดือน', old.eom, 'กรอกเอง'],
    ['ค่าจิปาถะรวม', '=SUM(Expenses!C2:C)', 'คำนวณอัตโนมัติ']
  ]);
  S.getRange(1, 1, 1, 3).setFontWeight('bold');

  SpreadsheetApp.flush();
  var nw = { profit: S.getRange('B2').getValue(), cost: S.getRange('B4').getValue(), sell: S.getRange('B5').getValue(), jip: S.getRange('B7').getValue() };
  var msg = 'ย้ายสำเร็จ: สินค้า ' + prods.length + ' แถว, จิปาถะ ' + exps.length + ' แถว\n' +
    'ต้นทุน เดิม ' + old.cost + ' → ใหม่ ' + nw.cost + '\n' +
    'ยอดขาย เดิม ' + old.sell + ' → ใหม่ ' + nw.sell + '\n' +
    'กำไร เดิม ' + old.profit + ' → ใหม่ ' + nw.profit + '\n' +
    'จิปาถะ เดิม ' + old.jip + ' → ใหม่ ' + nw.jip + '\n' +
    'ถ้าตัวเลขไม่ตรง ให้ตรวจแถวที่ผิดใน Products ก่อนใช้งานจริง (Sheet1 ยังอยู่ครบ)';
  Logger.log(msg);
  return msg;
}
