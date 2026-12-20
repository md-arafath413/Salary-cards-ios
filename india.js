// India (domestic banks) module for Pocket. Shares state with the main page through window.__core.
import { buildXlsx } from './xlsx.js';
const C = window.__core;
const { $, esc, fmt, fmt0, iso, pd, nice, monthLabel, MNAME, today, titleCase, hashId, pdfLines, refreshCards, emiLeft, planLeft, planNext, planMonthly, toPay, daysTo, show, lsSave, setSave, dpersist, dblank } = C;
/* ================= DOMESTIC: Indian banks ================= */
const fR = n => C.ui.money(Number(n) || 0, 'INR', { dec: 0 });
const fR2 = n => C.ui.money(Number(n) || 0, 'INR');
const fRs = n => { const a = Math.abs(Number(n) || 0), s = n < 0 ? '−' : ''; return s + (a >= 1e7 ? '₹' + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? '₹' + (a / 1e5).toFixed(2) + ' L' : fR(a)); };
const p2 = n => String(n).padStart(2, '0');
const DCATS = ['salary', 'fromuae', 'interest', 'received', 'refund', 'groceries', 'food', 'shopping', 'bills', 'mobile', 'fuel', 'transport', 'health', 'education', 'rent', 'family', 'insurance', 'subs', 'upi', 'transfer', 'cash', 'other', 'invest', 'fd', 'emi', 'cc', 'charges'].map(C.catRow); // same names and colours as everywhere
const DCAT = C.CAT; // one category list (unknown keys read as Other)
const dcat = id => DCAT[id] || DCAT.other;
const dCatOpts = sel => DCATS.map(([id, name]) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(name)}</option>`).join('');
const DKW = [
  ['cash', /^TRAN DATE.*\/SELF|\/SELF-?$/],
  ['charges', /\bCHARGES|CHRG|CHGS|SMS ALERT|\bAMC\b|MIN(IMUM)? BAL|NON[- ]MAINT|DEBIT CARD (FEE|ANNUAL)|ANNUAL FEE|PENALTY|\bGST\b/],
  ['emi', /\bEMI\b|LOAN|TVS CREDIT|HDB FINANC|CHOLAMANDALAM|SHRIRAM FIN|\bNACH\b|\bACH\b|\bECS\b|BAJAJ FIN|MUTHOOT|MANAPPURAM|HOME ?FIN|HDFC LTD|LIC HFL|TATA CAPITAL/],
  ['cc', /CREDIT ?CARD|\bCC (PAY|BILL)|CARD ?BILL|\bCRED\b/],
  ['fd', /\bFD\b|FIXED DEP|TERM DEP|\bRD\b|RECURRING|DEPOSIT (BOOK|A\/C)|SWEEP/],
  ['invest', /\bSIP\b|MUTUAL ?FUND|\bMF\b|ZERODHA|GROWW|UPSTOX|ANGEL ?ONE|\bCAMS\b|KFIN|\bNPS\b|\bPPF\b|SUKANYA|\bSGB\b|GOLD BOND/],
  ['insurance', /\bLIC\b|LIFE INS|INSURANCE|POLICY|PREMIUM|STAR HEALTH|HDFC LIFE|ICICI PRU|SBI LIFE|CARE HEALTH|PMJJBY|PMSBY/],
  ['cash', /\bATM\b|CASH ?WDL|CASH WITHDRAWAL|\bATW\b|\bNFS\b|SELF CHQ|CASH PAID/],
  ['subs', /NETFLIX|JIOHOTSTAR|GOOGLE PLAY|PLAYSTORE|APPLE MEDIA|APPLE\.COM|ITUNES|SPOTIFY|HOTSTAR|JIOCINEMA|PRIME VIDEO|YOUTUBE|SONYLIV|ZEE5/],
  ['bills', /BHARAT ?CONNECT|BROADB|TNEB|TANGEDCO|TNPDCL|ELECTRICITY|\bEB BILL|BESCOM|KSEB|WATER|INDANE|BHARAT ?GAS|HP ?GAS|\bLPG\b|BROADBAND|\bBSNL\b|ACT FIBER|BILLDESK|\bBBPS\b|PROPERTY TAX|CORPORATION/],
  ['mobile', /RECHARGE|\bJIO\b|MYJIO|JIO PREPAID|AIRTEL|VODAFONE|\bVI\b|TATA ?PLAY|SUN DIRECT|\bDTH\b|DISH TV/],
  ['fuel', /PETROL|FUEL|DIESEL|INDIAN ?OIL|\bIOCL?\b|\bHPCL\b|\bBPCL\b|BHARAT PETRO|SHELL|NAYARA|SERVICE STATION|FILLING/],
  ['transport', /IRCTC|RAILWAY|\bUBER\b|\bOLA\b|RAPIDO|REDBUS|ABHIBUS|\bTNSTC\b|\bSETC\b|FASTAG|\bTOLL\b|METRO|INDIGO|AIR INDIA|MAKEMYTRIP|GOIBIBO|IXIGO/],
  ['groceries', /BIGBASKET|BLINKIT|ZEPTO|INSTAMART|D ?MART|AVENUE SUPER|RELIANCE (FRESH|SMART|RETAIL)|JIOMART|MORE RETAIL|SUPERMARKET|KIRANA|PROVISION|MILK|AAVIN|VEGETABLE|FRUITS/],
  ['food', /SWIGGY|ZOMATO|RESTAURANT|RESTAURA|FAST ?FOOD|PURE VEG|SNACKS|\bTEA\b|ROLL|CHOCOLATE|GOURMET|SUVAI|ANJAPPAR|BIRYANI|\bCAFE\b|BAKERY|BAKES|SWEETS|DOMINO|\bKFC\b|MCDONALD|ANNAPOORNA|SARAVANA BHAVAN|ADYAR ANANDA|HOTEL/],
  ['shopping', /AMAZON|EMMA SLEEP|MALIGAI|FURN|DELHIVERY|ELECTRICAL|NIGHTIES|ANANTHAM|FLIPKART|MYNTRA|MEESHO|\bAJIO\b|NYKAA|CROMA|RELIANCE DIGITAL|ZUDIO|TRENT|WESTSIDE|PANTALOONS|POORVIKA|SANGEETHA|CHENNAI SILKS|POTHYS|SARAVANA STORES|TANISHQ|JEWEL|LALITHAA|TEXTILE|SILKS|\bSTORES?\b/],
  ['health', /PHARMA|MEDICAL|HOSPITAL|CLINIC|APOLLO|DIAGNOSTIC|\bLABS?\b|MEDPLUS|NETMEDS|\b1MG\b|PHARMEASY|DENTAL/],
  ['education', /SCHOOL|COLLEGE|UNIVERSITY|TUITION|ACADEMY|COACHING|EXAM FEE/],
  ['rent', /\bRENT\b|HOUSE RENT|LEASE/],
];
const DIN = [
  ['salary', /SALARY|\bSAL\b|PAYROLL/],
  ['fromuae', /\/EBIL\/|\bEBIL\d|INWARD|REMIT|FOREIGN|SWIFT|FIRC|AL ANSARI|LULU|EXCHANGE|WESTERN UNION|MONEYGRAM|\bWISE\b|REMITLY|INSTAREM|\bAED\b|\bUAE\b|DUBAI|EMIRATES NBD|ENBD|MASHREQ/],
  ['interest', /\bINT\b|INT\.? ?PD|INTEREST|INT\.? ?CR|INT\.COLL/],
  ['refund', /REFUND|REVERSAL|\bREV\b|CASHBACK|CASH BACK/],
  ['fd', /\bFD\b|FIXED DEP|TERM DEP|\bRD\b|MATURITY|CLOSURE PROCEEDS|PREMAT/],
];
function dDescribe(desc, amount) {
  const D = C.bankText(desc).toUpperCase(); // the one bank-text cleaner (index.html)
  let name = '', m, to = '';
  if ((m = D.match(/^([A-Z][A-Z .']{2,40}?)\s*\/\s*TRANSFER TO\b/))) { name = m[1]; to = 'To '; }
  else if ((m = D.match(/MERCHNT:\s*(?:\d+\s*)?(.+?)\s+IN\s+POS\b/))) name = /THANJAV$/.test(m[1]) ? m[1].replace(/\s*THANJAV$/, '') : m[1].replace(/\s+[A-Z]{4,9}$/, '');
  else if (/^(SMS_CHGS|ATM_AMC|ATM ENQ)|SERVICE CHARGES/.test(D)) name = /SMS/.test(D) ? 'SMS alert charges' : /AMC/.test(D) ? 'Debit card yearly fee' : /ENQ/.test(D) ? 'ATM balance enquiry fee' : 'Bank charges';
  else if (/^CREDIT INTEREST/.test(D)) name = 'Interest credited';
  else if ((m = D.match(/^[A-Z]{4}0[A-Z0-9]{6}(?:UPI)?\/([A-Z][A-Z0-9 .&']{1,40}?)\s*\//))) name = m[1];
  else if ((m = D.match(/UPI\/(?:DR|CR|P2A|P2M|REV)\/\d{6,}\/([^/]{2,40})\//))) name = m[1];
  else if ((m = D.match(/UPI[-\/](?:(?:DR|CR)[-\/])?(?:\d{9,}[-\/])?([A-Z][A-Z0-9 .&']{1,40}?)[-\/@]/))) name = m[1];
  else if ((m = D.match(/(?:NEFT|IMPS|RTGS)[-\/ ](?:(?:DR|CR)[-\/ ])?(?:[A-Z]{0,6}\d[A-Z0-9]{6,}[-\/ ])?([A-Z][A-Z .&']{2,40}?)(?:[-\/]|$)/))) name = m[1];
  const clean = D.replace(/\b[A-Z]{0,6}\d[\dA-Z]{5,}\b/g, ' ').replace(/[\/_|:@-]+/g, ' ').replace(/\b(UPI|NEFT|IMPS|RTGS|TO|BY|TRANSFER|TRF|DR|CR|POS|ECOM|PUR|PAYMENT)\b/g, ' ').replace(/\s+/g, ' ').trim();
  let label = (name ? to + titleCase(name.replace(/^(MR|MRS|MS|DR)\.?\s+/, '')) : titleCase(clean || D)).slice(0, 40);
  if (/^TRAN DATE.*\/SELF|\/SELF-?$/.test(D)) label = 'ATM cash withdrawal';
  else if (/\/EBIL\//.test(D) && amount > 0) label = 'From Emirates NBD (UAE)';
  let cat;
  if (amount > 0) { const k = DIN.find(([, re]) => re.test(D)); cat = k ? k[0] : 'received'; }
  else { const k = DKW.find(([, re]) => re.test(D)); cat = k ? k[0] : /UPI|^[A-Z]{4}0[A-Z0-9]{6}\//.test(D) ? 'upi' : /NEFT|IMPS|RTGS|TRANSFER|TRF/.test(D) ? 'transfer' : 'other'; }
  return { label, key: label.toUpperCase(), cat };
}

C.dDescribe = dDescribe;

/* ----- statement parsing (any Indian bank: PDF text, CSV, TSV, HTML-as-XLS) ----- */
const DMON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
const yy = y => y < 100 ? 2000 + y : y;
const okDate = (y, mo, d) => (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) ? '' : `${y}-${p2(mo)}-${p2(d)}`;
function dParseDate(s) {
  s = String(s ?? '').trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
  let m;
  // Excel date serial (days since 30 Dec 1899), as .xlsx files store dates
  if (/^\d{5}(\.0+)?$/.test(s) && +s > 30000 && +s < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(+s) * 864e5); return okDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\D|$)/))) return okDate(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})(?:\s|$)/))) return okDate(yy(+m[3]), +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[\s\-\/]?([A-Za-z]{3,9})[\s\-\/]*(\d{2,4})(?:\s|$)/))) { const mo = DMON[m[2].slice(0, 3).toUpperCase()]; return mo == null ? '' : okDate(yy(+m[3]), mo + 1, +m[1]); }
  return '';
}
const DSTART = /^(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{1,2}[\s\-\/]?[A-Za-z]{3,9}[\s\-\/,]*\d{2,4})(?=\s|$)/;
function dNum(s) {
  s = String(s ?? '').trim(); if (!s || s === '-') return null;
  const neg = /^\(.*\)$/.test(s);
  const m = s.replace(/INR|Rs\.?|[(),₹\s]/gi, '').match(/^([+-]?\d+(?:\.\d+)?)(CR|DR)?$/i);
  if (!m) return null;
  let v = parseFloat(m[1]); if (neg) v = -Math.abs(v);
  return { v, s: m[2] ? m[2].toUpperCase() : '' };
}
const signed = n => n ? (n.s === 'DR' ? -Math.abs(n.v) : n.v) : null;
const AMTT = /^\(?[+-]?(?:\d{1,3}(?:,\d{2,3})+|\d+)\.\d{1,2}\)?(?:CR|DR|Cr|Dr)?$/;
const SKIPLINE = /transaction details|debits\s+credits|page \d|statement|opening bal|closing bal|total|generated|computer|branch|ifsc|customer|narration|withdrawal|deposit amt|this is a|account no|a\/c no|address|email|phone|nominee|currency|period/i;
function finishRows(rows, opening) {
  if (rows.length > 1 && rows[0].date > rows[rows.length - 1].date) rows.reverse();
  let prev = opening, checked = 0, withBal = 0;
  rows.forEach(r => {
    if (r.amount == null) {
      let sign = 0;
      if (prev != null && r.balance != null) { const d = Math.round((r.balance - prev) * 100) / 100; if (Math.abs(Math.abs(d) - r.amt) < 0.015) sign = d >= 0 ? 1 : -1; }
      if (!sign) sign = r.sfx === 'CR' ? 1 : r.sfx === 'DR' ? -1 : (/\b(BY|CREDIT|DEPOSIT|SALARY|INTEREST|REFUND|INT\.? ?PD)\b|UPI\/CR|NEFT CR|IMPS CR|\bCR\b/i.test(r.desc) ? 1 : -1);
      r.amount = sign * r.amt;
    }
    r.amount = Math.round(r.amount * 100) / 100;
    if (prev != null && r.balance != null) { withBal++; if (Math.abs(prev + r.amount - r.balance) < 0.015) checked++; }
    if (r.balance != null) prev = r.balance;
    delete r.amt; delete r.sfx;
    r.desc = r.desc.replace(/\bDate\s+Transaction Details\s+Debits\s+Credits\s+Balance\b/i, ' ').replace(/\s+/g, ' ').trim();
  });
  return { rows, opening, checked, withBal };
}
function dParseTextRows(lines) {
  const rows = []; let opening = null, cur = null, cont = 0;
  for (const raw of lines) {
    const t = String(raw).replace(/\s+/g, ' ').trim(); if (!t) continue;
    const ob = t.match(/(?:OPENING BALANCE|BALANCE B\/F|BROUGHT FORWARD|\bB\/F\b)[^\d]*?([\d,]+\.\d{2})\s*(CR|DR)?/i);
    if (ob) { if (opening == null) opening = signed(dNum(ob[1] + (ob[2] || ''))); cur = null; continue; }
    const dm = t.match(DSTART), date = dm ? dParseDate(dm[1]) : '';
    if (date) {
      let rest = t.slice(dm[0].length).trim().replace(/\b(?:INR|Rs\.?)\s*(?=[\d(+-])/gi, '').replace(/₹\s*/g, '');
      const d2 = rest.match(DSTART); if (d2 && dParseDate(d2[1])) rest = rest.slice(d2[0].length).trim();
      const toks = rest.split(' ').filter(Boolean), nums = [];
      while (toks.length) {
        const k = toks[toks.length - 1];
        if (/^(CR|DR)$/i.test(k) && toks.length > 1 && AMTT.test(toks[toks.length - 2])) { nums.unshift(toks[toks.length - 2] + k); toks.splice(-2); }
        else if (AMTT.test(k)) { nums.unshift(k); toks.pop(); }
        else if ((k === '-' || k === '0') && nums.length) { nums.unshift('0.00'); toks.pop(); }
        else if (/[\/.\-]/.test(k) && dParseDate(k)) toks.pop();
        else break;
      }
      if (!nums.length) { cur = null; continue; }
      const vals = nums.map(dNum);
      cur = { date, desc: toks.join(' '), balance: vals.length >= 2 ? signed(vals[vals.length - 1]) : null };
      if (vals.length >= 3) cur.amount = Math.abs(vals[vals.length - 2].v) - Math.abs(vals[vals.length - 3].v);
      else { cur.amt = Math.abs(vals[0].v); cur.sfx = vals[0].s; }
      rows.push(cur); cont = 0;
    } else if (cur && cont < 2 && t.length < 90 && !SKIPLINE.test(t) && !/\d\.\d{2}\s*(CR|DR)?$/i.test(t)) { cur.desc += ' ' + t; cont++; }
  }
  return finishRows(rows, opening);
}
function parseDelim(text, d) {
  const out = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); out.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); out.push(row); }
  return out;
}
function dParseTable(text) {
  let grid;
  if (Array.isArray(text)) grid = text;
  else if (/<t[dr][\s>]/i.test(text) && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    grid = [...doc.querySelectorAll('tr')].map(tr => [...tr.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim()));
  } else {
    const head = text.split(/\r?\n/).slice(0, 40).join('\n');
    const n = ch => head.split(ch).length - 1;
    grid = parseDelim(text, n('\t') >= 5 ? '\t' : n(';') > n(',') ? ';' : ',');
  }
  const hi = grid.findIndex(r => r.some(c => /date/i.test(c)) && r.some(c => /withdraw|debit|\bdr\b|amount|amt/i.test(c)));
  if (hi < 0) return null;
  const H = grid[hi].map(c => String(c).toLowerCase());
  const col = (re, not) => H.findIndex(h => re.test(h) && !(not && not.test(h)));
  let cDate = col(/(txn|tran|transaction|posting|post)\.?\s*date|^date\b/, /value/); if (cDate < 0) cDate = col(/date/);
  const cDesc = col(/narration|description|particular|details|remark/);
  const cType = col(/dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|type|indicator/);
  const cDr = col(/withdraw|debit|\bdr\b/, /\/|type|indicator/);
  const cCr = col(/deposit|credit|\bcr\b/, /\/|type|indicator/);
  const cAmt = col(/amount|amt/, /withdraw|debit|deposit|credit|balance/);
  const cBal = col(/balance/);
  const rows = [];
  for (const r of grid.slice(hi + 1)) {
    const date = dParseDate(r[cDate]); if (!date) continue;
    let amount;
    if (cDr >= 0 || cCr >= 0) {
      const dr = cDr >= 0 ? dNum(r[cDr]) : null, cr = cCr >= 0 ? dNum(r[cCr]) : null;
      if (!dr && !cr) continue;
      amount = (cr ? Math.abs(cr.v) : 0) - (dr ? Math.abs(dr.v) : 0);
    } else if (cAmt >= 0) {
      const a = dNum(r[cAmt]); if (!a) continue;
      const ty = (String(cType >= 0 ? r[cType] ?? '' : '') + ' ' + a.s).toUpperCase().trim();
      amount = /^(DR|D|DEBIT)\b|\bDR$/.test(ty) ? -Math.abs(a.v) : /^(CR|C|CREDIT)\b|\bCR$/.test(ty) ? Math.abs(a.v) : a.v;
    } else continue;
    const desc = cDesc >= 0 ? r[cDesc] : r.filter((c, i) => i !== cDate && i !== cBal && !dNum(c)).join(' ');
    rows.push({ date, desc: String(desc || ''), amount, balance: cBal >= 0 ? signed(dNum(r[cBal])) : null });
  }
  return rows.length ? finishRows(rows, null) : null;
}

/* Excel (.xlsx) reader: unzip with the browser's own inflate, then read the first sheet into rows of text. */
async function xlsxGrid(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), td = new TextDecoder();
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const files = {}; let p = dv.getUint32(e + 16, true);
  for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    files[td.decode(buf.subarray(p + 46, p + 46 + nl))] = { method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), off: dv.getUint32(p + 42, true) };
    p += 46 + nl + xl + cl;
  }
  const get = async name => {
    const f = files[name]; if (!f) return null;
    const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true), data = buf.subarray(start, start + f.size);
    if (f.method === 0) return td.decode(data);
    const out = new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')));
    return td.decode(await out.arrayBuffer());
  };
  const P = new DOMParser(), xml = t => P.parseFromString(t, 'application/xml');
  const ss = await get('xl/sharedStrings.xml');
  const strs = ss ? [...xml(ss).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheet = Object.keys(files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0];
  const grid = [];
  for (const row of xml(await get(sheet)).getElementsByTagName('row')) {
    const r = [];
    for (const c of row.getElementsByTagName('c')) {
      const col = (c.getAttribute('r') || '').replace(/\d+/g, '').split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t'), v = (c.getElementsByTagName('v')[0] || {}).textContent ?? '';
      r[col >= 0 ? col : r.length] = t === 's' ? strs[+v] ?? '' : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : v;
    }
    grid.push(Array.from(r, x => String(x ?? '').trim()));
  }
  return grid;
}

/* ----- deposits & loans maths ----- */
const addM = (s, k) => { const d0 = pd(s), d = new Date(d0); d.setMonth(d.getMonth() + k); if (d.getDate() !== d0.getDate()) d.setDate(0); return d; };
const monthsBetween = (a, b) => (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0);
function depCalc(d, now) {
  const r = (+d.rate || 0) / 100, start = pd(d.start), n = Math.max(0, +d.months || 0);
  const end = addM(d.start, n); end.setDate(end.getDate() + (+d.days || 0));
  const span = Math.max(1, end - start), yrs = span / (365 * 864e5);
  const t0 = now || today(), el = Math.min(span, Math.max(0, t0 - start)), elY = el / (365 * 864e5);
  const grow = (p, y) => d.kind === 'Other' ? p * (1 + r) ** y : yrs < 0.5 ? p * (1 + r * y) : p * (1 + r / 4) ** (4 * y);
  let invested, maturity, payout = 0, valueNow, paidIn;
  if (d.kind === 'RD') {
    invested = d.amt * n; maturity = 0;
    for (let i = 1; i <= n; i++) maturity += d.amt * (1 + r / 4) ** (i / 3);
    const made = Math.min(n, Math.max(0, monthsBetween(start, t0) + 1));
    paidIn = d.amt * made; valueNow = 0;
    for (let i = 0; i < made; i++) valueNow += d.amt * (1 + r / 4) ** (Math.max(0, monthsBetween(addM(d.start, i), t0)) / 3);
  } else if (d.kind === 'FD' && d.payout && d.payout !== 'cum') {
    invested = paidIn = valueNow = maturity = d.amt; payout = d.amt * r / (d.payout === 'm' ? 12 : 4);
  } else { invested = paidIn = d.amt; maturity = grow(d.amt, yrs); valueNow = grow(d.amt, elY); }
  const totalInt = payout ? payout * Math.round(yrs * (d.payout === 'm' ? 12 : 4)) : maturity - invested;
  const matured = t0 >= end;
  if (matured) valueNow = maturity;
  return { end: iso(end), invested, maturity, totalInt, payout, paidIn, valueNow, yearly: totalInt / Math.max(yrs, 1 / 12), done: el / span, daysLeft: Math.max(0, Math.round((end - t0) / 864e5)), matured };
}
function loanCalc(L, now) {
  const P = +L.amt || 0, r = (+L.rate || 0) / 1200, n = Math.max(1, +L.months || 1), t0 = now || today();
  const bullet = L.repay === 'bullet';
  const emiCalc = bullet ? 0 : r ? P * r * (1 + r) ** n / ((1 + r) ** n - 1) : P / n;
  const emi = bullet ? 0 : (+L.emi || emiCalc);
  let k = 0; while (k < n && addM(L.first, k) <= t0) k++;
  if (L.paid !== '' && L.paid != null && !isNaN(+L.paid)) k = Math.min(n, Math.max(0, +L.paid));
  const bal = j => r ? Math.max(0, P * (1 + r) ** j - emi * ((1 + r) ** j - 1) / r) : Math.max(0, P - emi * j);
  const end = iso(addM(L.first, n - 1));
  if (bullet) {
    const mElapsed = Math.min(n, Math.max(0, monthsBetween(pd(L.first), t0)));
    const due = iso(addM(L.first, n));
    return { bullet, emi: 0, k, n, out: P, accrued: P * r * mElapsed, perMonth: P * r, totalInt: P * r * n, due, dueAmt: P + P * r * n, next: '', end, intLeft: P * r * (n - mElapsed), intPaid: 0 };
  }
  const out = k >= n ? 0 : bal(k);
  const totalInt = emi * n - P, intPaid = emi * k - (P - out);
  return { bullet, emi, emiCalc, k, n, out, totalInt, intPaid, intLeft: Math.max(0, emi * (n - k) - out), next: k < n ? iso(addM(L.first, k)) : '', end, done: k >= n };
}
function loanPrepay(L, c, x) {
  const r = (+L.rate || 0) / 1200, left = c.n - c.k, B = c.out - x;
  if (!(x > 0) || c.bullet || !left) return null;
  if (B <= 0) return { cleared: true, monthsSaved: left, interestSaved: c.intLeft };
  const m = r ? -Math.log(1 - B * r / c.emi) / Math.log(1 + r) : B / c.emi;
  if (!isFinite(m) || m <= 0) return null;
  return { monthsSaved: Math.max(0, left - Math.ceil(m - 1e-9)), interestSaved: Math.max(0, c.intLeft - (c.emi * m - B)) };
}

/* ----- domestic data helpers ----- */
const BANKS = ['State Bank of India', 'Indian Bank', 'Indian Overseas Bank', 'Canara Bank', 'Bank of Baroda', 'Punjab National Bank', 'Union Bank of India', 'Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'IDFC FIRST Bank', 'Federal Bank', 'South Indian Bank', 'Karur Vysya Bank', 'City Union Bank', 'Tamilnad Mercantile Bank', 'IndusInd Bank', 'Yes Bank', 'India Post', 'Co-operative bank'];
const ALLB = () => [...new Set([...BANKS.filter(b => b !== 'Co-operative bank' && b !== 'India Post'), ...((window.POCKET_BANKS || {}).india || [])])];
const acctById = id => id === 'cash' ? { id: 'cash', bank: 'Cash', nick: 'Cash' } : C.dom.accounts.find(a => a.id === id);
const acctName = a => a ? `${a.nick || C.placeName(a.bank, 'savings', C.acctProduct(a.type))}${a.last4 ? ' ••' + a.last4 : ''}` : 'Account';
const dChron = (a, b) => a.date.localeCompare(b.date) || (a.seq || 0) - (b.seq || 0);
const dMonths = () => [...new Set(C.dtx.map(t => t.date.slice(0, 7)))].sort().reverse();
const thisMonth = () => iso(today()).slice(0, 7);
const prevMonth = (m, k = 1) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 - k, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
// a month of India money, counted by the app's one rule (count.js); saved = money put into deposits and investments
function dMonthStats(m) {
  const mine = C.actItems().filter(x => x.cur === 'INR' && !String(x.k || '').startsWith('w:')), accts = new Set(mine.map(x => x.acct));
  const T = C.tally(mine, m + '-01', m + '-31', a => accts.has(a)), by = {};
  for (const x of T.L) if (x.kind === 'spend') by[x.cat] = (by[x.cat] || 0) + x.a;
  const saved = -C.dtx.filter(t => t.date.startsWith(m) && /^(fd|invest)$/.test(t.cat)).reduce((a, t) => a + t.amount, 0);
  return { by, income: T.I, spent: T.O, saved, left: T.I - T.O - saved };
}
function dBalAt(acctId, dateStr) {
  let b = null;
  for (const t of C.dtx) if (t.acct === acctId && t.balance != null && t.date <= dateStr && (b == null || dChron(t, b) > 0)) b = t;
  return b ? b.balance : null;
}
function dAMB(acctId, m) {
  const rows = C.dtx.filter(t => t.acct === acctId && t.balance != null).sort(dChron);
  if (!rows.length) return null;
  const inM = rows.filter(t => t.date.startsWith(m)), before = rows.filter(t => t.date < m + '-01');
  if (!inM.length && !(before.length && rows.some(t => t.date > m + '-31'))) return null;
  let bal = before.length ? before[before.length - 1].balance : inM[0].balance - inM[0].amount;
  const [y, mo] = m.split('-').map(Number);
  const days = m === thisMonth() ? today().getDate() : new Date(y, mo, 0).getDate();
  let sum = 0, i = 0;
  for (let d = 1; d <= days; d++) { const ds = `${m}-${p2(d)}`; while (i < inM.length && inM[i].date <= ds) { bal = inM[i].balance; i++; } sum += bal; }
  return sum / days;
}
const depName = d => `${d.kind === 'RD' ? 'RD' : d.kind === 'Other' ? (d.name || 'Savings') : 'FD'}${d.bank ? ' · ' + d.bank : ''}${d.name && d.kind !== 'Other' ? ' · ' + d.name : ''}`;
const loanName = L => `${L.kind}${L.lender ? ' · ' + L.lender : ''}`;
// An Indian account's balance now: the bank's figure plus hand/SMS entries made after that figure was taken
function acctBalNow(a) {
  if (a.balance == null || a.balance === '') return null;
  const p = C.dtx.filter(t => t.manual && t.acct === a.id && (a.balAt && t.at ? t.at > a.balAt : t.date > (a.asOf || ''))).reduce((s, t) => s + t.amount, 0);
  return Math.round(((+a.balance) + p) * 100) / 100;
}
C.acctBalNow = acctBalNow;
function domTotals() {
  const bal = C.dom.accounts.reduce((a, x) => a + (acctBalNow(x) || 0), 0);
  const dep = C.dom.deposits.filter(d => !d.closed).reduce((a, d) => a + depCalc(d).valueNow, 0);
  const loans = C.dom.loans.filter(l => !l.closed).reduce((a, l) => a + loanCalc(l).out, 0);
  const emis = C.dom.loans.filter(l => !l.closed).reduce((a, l) => { const c = loanCalc(l); return a + (c.next ? c.emi : 0); }, 0);
  return { bal, dep, loans, emis, net: bal + dep - loans };
}
function intlTotals() {
  refreshCards();
  const last = {};
  for (const x of C.acctLatest()) last[x.src] = { d: x.d, b: x.b }; // end of each balance chain (shared rule)
  const OB = C.bankTotals();
  const bal = Object.values(last).reduce((a, x) => a + x.b, 0) + OB.bal + (C.acctPending ? C.acctPending() : 0);
  const cards = C.settings.cards.reduce((a, c) => a + (c.balance || 0) + emiLeft(c), 0) + OB.owed;
  const bnpl = C.settings.plans.filter(p => !p.viaCard && planLeft(p)).reduce((a, p) => a + planLeft(p) * p.amt, 0);
  return { bal, has: Object.keys(last).length > 0 || (C.settings.banks || []).length > 0, cards, bnpl, net: bal - cards - bnpl };
}
/* One ledger: every page takes its account figures and net worth from here, so the same number shows everywhere.
   Assets count plus, debts count minus. Card instalments are already inside the card balance, so they are not counted again. */
// Cash in hand, one rule for every country: the amount you last counted, plus cash in and out since.
// Until you count it once, Pocket doesn't guess (no made-up negative cash).
const cashList = c => c === 'AE' ? C.tx.filter(isCash) : c === 'IN' ? C.dtx.filter(t => t.acct === 'cash') : (C.settings.wtx || []).filter(t => t.item === 'cash:' + c);
C.cashNow = c => { const st = (C.settings.cashStart || {})[c]; if (!st) return null; return Math.round((st.amt + cashList(c).filter(t => (t.at || 0) > st.at).reduce((a, t) => a + t.amount, 0) + (C.cashLinked ? C.cashLinked(c, st.at) : 0)) * 100) / 100; }; // plus deposits, withdrawals and loans you linked to cash
C.cashRow = (c, cur) => { const v = C.cashNow(c); return row(`data-cashset="${c}"`, C.tile('', 'cash'), C.placeName('', 'cash'), v == null ? 'Tap to count your cash' : 'Tap to update', v == null ? '<small>Set</small>' : C.ui.amount(v, cur)); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cashset]'); if (!b) return; const c = b.dataset.cashset;
  const v = await C.sheet({ title: 'Cash in hand now', fields: [{ id: 'a', label: 'Amount', type: 'number', value: C.cashNow(c) ?? '' }], ok: 'Save' }); if (!v) return;
  const a = parseFloat(String(v.a).replace(/[^\d.-]/g, '')); if (!isFinite(a)) return;
  (C.settings.cashStart ||= {})[c] = { amt: a, at: Date.now() }; C.persist([], true); C.renderAll();
});
function ledger() {
  const I = intlTotals(), D = domTotals(), W = C.dom.wallet || {};
  const TB = (C.tabbyNow && C.tabbyNow()) || {};
  const cardOwed = C.settings.cards.reduce((a, c) => a + (+C.cardTotal(c).out || 0), 0) + C.bankTotals().owed;
  const aeCash = C.cashNow('AE') || 0;
  const inCash = C.cashNow('IN') || 0;
  const AE = { bank: I.bal, cash: aeCash, tabbyCash: +W.tbCash || 0, card: cardOwed, tabbyOwed: +TB.owed || 0, bnpl: I.bnpl };
  AE.net = AE.bank + AE.cash + AE.tabbyCash - AE.card - AE.tabbyOwed - AE.bnpl;
  const IN = { bank: D.bal, deposits: D.dep, cash: inCash, loans: D.loans };
  IN.net = IN.bank + IN.deposits + IN.cash - IN.loans;
  for (const L of [AE, IN]) for (const k in L) L[k] = Math.round(L[k] * 100) / 100;
  return { AE, IN };
}
C.ledger = ledger;
function autoFx() {
  for (const t of C.tx) { if (t.cat !== 'remit' || t.amount >= 0) continue; const m = String(t.desc).toUpperCase().match(/INR\s*([\d,]+(?:\.\d+)?)/); if (m) { const inr = +m[1].replace(/,/g, ''); if (inr > 0) return { rate: inr / -t.amount, date: t.date }; } }
  return null;
}
/* Market rates for every currency from open.er-api.com (AED base; the free feed updates once a day; checked at most every 30 minutes). Emirates NBD publishes no rate feed an app can read. */
let fxLive = (() => { try { const v = JSON.parse(localStorage.getItem('sc.fxlive') || 'null'); return v && v.rates ? v : null; } catch (e) { return null; } })();
async function getLiveFx(force) {
  if (!force && fxLive && Date.now() - fxLive.at < 30 * 6e4) return;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/AED', { cache: 'no-store' }); const j = await r.json();
    if (j && j.result === 'success' && j.rates && j.rates.INR > 0) { fxLive = { rates: j.rates, at: Date.now(), upd: (j.time_last_update_unix || 0) * 1000 }; try { localStorage.setItem('sc.fxlive', JSON.stringify(fxLive)); } catch (e) {} if ($('fxRateT')) paintFx(); }
  } catch (e) {}
}
const fxRate = () => +C.dom.fx || (fxLive && fxLive.rates.INR) || (autoFx() || {}).rate || 24;
C.dUpcoming = d => dUpcoming(d); // feeds the one due list (Home, Notifications)
function dUpcoming(days) {
  const t0 = today(), end = new Date(t0); end.setDate(end.getDate() + days); const out = [];
  for (const L of C.dom.loans) {
    if (L.closed) continue; const c = loanCalc(L);
    if (c.bullet) { const d = pd(c.due); if (d <= end) out.push({ date: c.due, what: `${loanName(L)} – repay principal + interest`, amt: c.dueAmt, late: d < t0 }); }
    else if (c.next && pd(c.next) <= end) out.push({ date: c.next, what: `${loanName(L)} EMI (${c.k + 1}/${c.n})`, amt: c.emi });
  }
  for (const d of C.dom.deposits) { if (d.closed) continue; const c = depCalc(d), e = pd(c.end); if (e <= end && (e >= t0 || !d.closed)) out.push({ date: c.end, what: `${depName(d)} ${e < t0 ? 'matured – renew or close it' : 'matures'}`, amt: c.maturity, income: true }); }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
// a due item's icon: the lender's tile when Pocket knows it (Tamara, Tabby, ENBD…), else its first letter in the same square
const dueIc = x => { const p = x.prov || String(x.what).split(/\s[–-]\s/)[0]; return !x.income && C.provider(p).known ? C.tile(p, /^Card\b|credit card/i.test(p) ? 'card' : 'paylater') : `<span class="mic ${x.late ? 'late' : x.income ? 'inc' : ''}">${esc((x.what.match(/[A-Za-z0-9]/) || ['•'])[0].toUpperCase())}</span>`; };
// when it's due, in the words you'd say: Overdue 2 days, Today, Tomorrow, In 4 days, 12 Jan
const dueWhen = x => { const d = C.daysTo(x); return x.late ? (d < 0 ? `Overdue ${-d} day${d === -1 ? '' : 's'}` : 'Overdue') : d <= 0 ? 'Today' : d === 1 ? 'Tomorrow' : d < 7 ? `In ${d} days` : nice(x.date); };
const dueRow = (x, cur) => `<div class="mrow">${dueIc(x)}<span class="mt"><b>${esc(x.name || x.what)}</b><span class="${x.late ? 'neg' : ''}">${[dueWhen(x), x.of, x.part ? `${C.fmtH(x.part)} paid` : ''].filter(Boolean).join(' · ')}</span></span><span class="ma">${C.ui.amount(x.income ? x.amt : -x.amt, cur === 'INR' ? 'INR' : 'AED', { sign: x.income ? 'always' : '' })}</span></div>`;
const dueRowAny = (x, cur) => x.pass ? `<div class="mrow" data-pass="${esc(x.pass)}"><span class="mic ${x.late ? 'late' : ''}">${esc((x.what.match(/[A-Za-z0-9]/) || ['•'])[0].toUpperCase())}</span><span class="mt"><b>${esc(x.what)}</b><span class="${x.late ? 'neg' : ''}">${x.late ? 'Expired ' : 'Expires '}${nice(x.date)}</span></span><span class="ma">Renew</span></div>` : dueRow(x, cur);
const tfacts = arr => arr.map(([l, v]) => `<div><div class="tl">${esc(l)}</div><div class="tv">${esc(v)}</div></div>`).join('');

/* ----- hub ----- */
function renderHub() {
  const h = new Date().getHours(), first = window.__auth?.firstName || '';
  const I_ = n => `<svg class="i" viewBox="0 0 24 24"><use href="#i-${n}"/></svg>`;
  $('hubDate').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const hi = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  // with a name: "Good evening / Sam"; without one the greeting is the title, never "Your profile"
  $('hubHi').textContent = hi;
  $('hubName').textContent = first || 'Welcome';
  const D = domTotals(), I = intlTotals(), fx = fxRate(), fa = autoFx();
  const n2 = v => { const [i, d] = fmt(Math.abs(v)).split('.'); return `${v < 0 ? '−' : ''}${i}.${d}`; };
  // Wallet cards: amounts hidden by default; the eye shows them
  const hid = document.documentElement.classList.contains('hideamt');
  const W = C.dom.wallet || {};
  const cs = C.settings.cards.map(c => { const n = C.cardTotal(c); return { out: +n.out || 0, lim: n.limit, av: n.avail }; });
  const ccOut = cs.reduce((a, x) => a + x.out, 0);
  let ccLim = cs.reduce((a, x) => a + (x.lim || 0), 0), ccAv = cs.length && cs.every(x => x.av != null) ? cs.reduce((a, x) => a + x.av, 0) : null;
  if (ccAv == null && W.ccLimit) { ccLim = W.ccLimit; ccAv = W.ccLimit - ccOut; }
  const tbOk = C.tabbyReady();
  const TB = (C.tabbyNow && C.tabbyNow()) || { avail: W.tbAvail ?? W.tbLimit };
  walletCards = [
    // Every card: one way to record money on it, one way to open it
    I.has ? { id: 'ae', name: C.placeName('Emirates NBD', 'current'), v: I.bal, cur: 'AED', lab: 'Available', meta: I.has ? (C.lowMsg ? C.lowMsg('enbd-acct') : '') : 'Add your Emirates NBD statement', acts: [['!q:uae:acct', 'plus', 'Add spend'], ['!ovacc', 'send', 'Open']] } : { id: 'ae', name: C.placeName('Emirates NBD', 'current'), setup: 'Add your Emirates NBD statement', acts: [['statements', 'doc', 'Add statement']] },
    !cs.length ? { id: 'cc', name: C.placeName('Emirates NBD', 'card'), setup: 'Add your card statement', acts: [['statements', 'doc', 'Add statement']] }
      : ccAv != null ? { id: 'cc', name: C.placeName('Emirates NBD', 'card'), v: -ccOut, cur: 'AED', lab: 'Owed', meta: `Available ${hid ? '••••' : fmt(ccAv)}${ccLim ? ` of ${hid ? '••••' : fmt0(ccLim)}` : ''}`, acts: [['!q:uae:card', 'plus', 'Add spend'], ['!ovcrd', 'send', 'Open']] }
      : { id: 'cc', name: C.placeName('Emirates NBD', 'card'), v: -ccOut, cur: 'AED', lab: 'Owed', meta: 'Add your limit to see what’s available', acts: [['@cc', 'plus', 'Add limit'], ['!ovcrd', 'send', 'Open']] },
    tbOk ? { id: 'tc', name: C.placeName('Tabby', 'card'), v: -(TB.owed || 0), cur: 'AED', lab: 'Owed', meta: `Available ${hid ? '••••' : fmt(TB.avail ?? 0)}${TB.next ? ` · due ${nice(TB.next.date)}` : ''}`, acts: [['!tbadd', 'plus', 'Add purchase'], ['!tb:card', 'send', 'Open']] }
      : { id: 'tc', name: C.placeName('Tabby', 'card'), setup: 'Add your limit from the Tabby app', acts: [['@card', 'plus', 'Set up']] },
    W.tbCash != null ? { id: 'tk', name: 'Tabby Cash', v: W.tbCash, cur: 'AED', lab: 'Available', meta: W.tbCashAsOf ? `Updated ${nice(W.tbCashAsOf)}` : '', acts: [['@cash', 'pen', 'Update balance'], ['!tb:cash', 'send', 'Open']] }
      : { id: 'tk', name: 'Tabby Cash', setup: 'Add your balance from the Tabby app', acts: [['@cash', 'plus', 'Set up']] },
    // one card per account in India, each from its own account (name, balance, number, logo): opening one never changes another
    ...C.dom.accounts.map(a => ({ id: 'in:' + a.id, name: C.placeName(a.bank, 'savings', C.acctProduct(a.type)), v: acctBalNow(a) || 0, cur: 'INR', lab: 'Available', meta: a.nick || '', acts: [['!q:india:' + a.id, 'plus', 'Add spend'], ['!dgo:' + a.id, 'send', 'Open']] })),
  ];
  inCardMove();
  homeAll = walletCards.filter(c => !c.setup).concat(C.worldStackCards ? C.worldStackCards().filter(c => !c.setup) : []);
  // Only accounts and cards you have added appear in the stack, all shown the same way
  if (C.worldStackCards) walletCards.push(...C.worldStackCards()); // every bank or card you add, any country
  walletCards = homeOrder(walletCards.filter(c => !c.setup));
  // a new Pocket: one plain card that says where to start – no bank's card picture until you add that bank
  if (!walletCards.length) walletCards = [{ id: 'new', name: 'Add your first account', setup: 'Bank, card or cash', acts: [['accounts', 'plus', 'Add an account']] }];
  renderWallet();
  // Bank pages: the real card designs
  const amtT = (v, cur) => `${v < 0 ? '−' : ''}${C.fmtH(Math.abs(v))}<small>${cur}</small>`;
  const accSrc = (C.tx.find(t => !t.onCard && t.balance != null) || {}).src || '', accLast = (accSrc.match(/(\d{4})$/) || [])[1];
  const ccC = walletCards.find(c => c.id === 'cc');
  const railHTML = `
    <button class="rc" data-go="transactions" role="listitem" aria-label="Debit card, current account">
      <img src="cards/enbd-debit.webp" alt="Emirates NBD nol Visa Gold debit card" loading="lazy" width="880" height="552">
      <span class="rc-t"><span>Debit card${accLast ? ' ••' + accLast : ''}</span><b>${amtT(I.bal, 'AED')}</b><em>Available in your current account</em></span>
    </button>
    <button class="rc" data-go="cards" role="listitem" aria-label="Credit card">
      <img src="cards/enbd-credit.webp" alt="Emirates NBD U By Emaar Visa credit card" loading="lazy" width="880" height="552">
      <span class="rc-t"><span>${esc(C.placeName('Emirates NBD', 'card'))}${C.settings.cards[0] && C.settings.cards[0].last4 ? ' ••' + C.settings.cards[0].last4 : ''}</span>${ccC && !ccC.setup ? `<b>${amtT(ccC.v, 'AED')}</b><em>${ccC.lab === 'Owed' ? 'Owed – add your limit to see what’s available' : esc(ccC.meta || 'Available')}</em>` : '<b>Set up</b><em>Add your card statement</em>'}</span>
    </button>`;
  $('cardsRail').innerHTML = ''; // the Cards page shows each card once, in its own block
  // Coming up
  // the one due list – the same items the bell shows, next two weeks
  const due = toPay().filter(x => x.late || daysTo(x) <= 14).map(x => ({ ...x, cur: x.cur || 'AED' })).sort((a, b) => (b.late ? 1 : 0) - (a.late ? 1 : 0) || a.date.localeCompare(b.date));
  // payments waiting for a Yes/No come first; then overdue, then by date; then a quiet line for what was paid this week
  const asks = C.planAsks ? C.planAsks() : [], paidWk = C.planPaidRecent ? C.planPaidRecent(7).filter(x => x.full).length : 0;
  const tot = ['AED', 'INR'].map(c => [c, due.filter(x => !x.income && x.cur === c).reduce((a, x) => a + (x.amt || 0), 0)]).filter(x => x[1] > 0);
  $('hubDueTot').textContent = tot.map(([c, v]) => C.ui.money(v, c, { dec: 0 })).join(' · ');
  $('hubDue').innerHTML = (asks.slice(0, 2).map(a => `<div class="mrow">${C.tile(a.p.prov, 'paylater')}${C.planAskRow(a)}</div>`).join('')
    + due.filter(x => !asks.some(a => a.p.id === x.plan && a.i === x.i)).slice(0, Math.max(0, 4 - Math.min(2, asks.length))).map(x => dueRowAny(x, x.cur)).join('') || (asks.length ? '' : '<p class="empty" style="text-align:left;padding:8px 0 2px">Nothing due in the next two weeks.</p>'))
    + (paidWk ? `<button type="button" class="cu-paid" data-go="reminders">${paidWk} paid this week<span>See all ›</span></button>` : '');
  // Accounts
  const last = {};
  for (const x of C.acctLatest()) last[x.src] = { src: x.src, d: x.d, b: x.b };
  // the same up-to-date figure as the account page and Home: newest statement or SMS balance, plus entries since
  { const L = Object.values(last).sort((x, y) => y.d.localeCompare(x.d))[0]; if (L && C.acctPending) L.b = Math.round((L.b + C.acctPending()) * 100) / 100; }
  const aeRows = Object.values(last).map(x => { const m = x.src.match(/^(.*?)\s*(?:••)(\d{4})$/); const pr = C.acctProduct((m ? m[1] : x.src).replace(/^Emirates NBD\s*/i, '')); return row('data-ovgo="acc"', C.tile('Emirates NBD', 'current'), C.placeName('Emirates NBD', 'current', pr), (m ? '••' + m[2] : '') + (C.lastUpd && C.lastUpd('enbd-acct') ? ' · ' + esc(C.lastUpd('enbd-acct')) : ''), C.ui.amount(x.b, 'AED')); }).join('');
  const inRows = C.dom.accounts.map(a => row(`data-dgo="${esc(a.id)}"`, C.tile(a.bank, 'savings'), C.placeName(a.bank, 'savings', C.acctProduct(a.type)), esc(a.nick ? a.nick + (a.last4 ? ' · ' : '') : '') + (a.last4 ? '••' + esc(a.last4) : '') + (C.lastUpd && C.lastUpd('in:' + a.id) ? ' · ' + esc(C.lastUpd('in:' + a.id)) : ''), C.ui.amount(acctBalNow(a) || 0, 'INR'))).join('');
  const obRow = b => { const k = b.type === 'card' ? 'card' : b.type === 'savings' ? 'savings' : 'current'; return row(`data-ovgo="${k === 'card' ? 'crd' : 'acc'}" data-ovbank="${esc(b.id)}"`, C.tile(b.bank, k), C.placeName(b.bank, k), b.last4 ? '••' + esc(b.last4) : '', C.ui.amount(k === 'card' ? -(b.bal || 0) : (b.bal || 0), 'AED')); };
  const obL = (C.settings.banks || []).filter(b => (b.country || 'AE') === 'AE');
  const obRows = obL.map(obRow).join(''), obBank = obL.filter(b => b.type !== 'card').map(obRow).join(''), obCard = obL.filter(b => b.type === 'card').map(obRow).join('');
  $('hubAccts').innerHTML = aeRows + obRows + inRows + (C.worldHubRows ? C.worldHubRows() : '') || '<p class="empty" style="text-align:left;padding:8px 0 2px">No accounts yet</p><button type="button" class="ghost small" data-wadd="">Add an account</button>';
  if (C.worldHide) C.worldHide($('hubAccts'));
  renderAccounts({ I, D, TB, W, tbOk, ccOut, ccAv, aeRows, obRows, obBank, obCard, inRows });
  renderEmis(D);
  renderActivity();
  renderStatements();
  // Converter
  paintFx();
}
/* ----- Which cards are on Home, and in what order: ONE saved list in your data (synced), used by the stack, its drag to
   reorder and the "Cards on Home" sheet, so they always agree. settings.homeCards = { order: [card ids], off: [card ids] }.
   A card not in the list yet (a new account) shows, after the others: nothing ever disappears on its own. */
function homeOrder(list) {
  const H = C.settings.homeCards || {}, ord = H.order || [], off = new Set(H.off || []);
  const pos = c => { const i = ord.indexOf(c.id); return i < 0 ? 1e6 + list.indexOf(c) : i; };
  const on = list.filter(c => !off.has(c.id)).sort((a, b) => pos(a) - pos(b));
  return on.length ? on : list.slice(0, 1); // never an empty stack
}
let homeAll = []; // every card that could be on Home, in the saved order (for the sheet)
function saveHome(order, off) { C.settings.homeCards = { order, off }; C.persist([], true); C.renderAll(); }
/* ----- wallet: Apple Wallet-style stack of the real card pictures ----- */
let wSpread = false, wPeek = null, wDragged = 0; // the stack: spread out by a press-and-drag (wPeek: 0 stacked … 1 spread, while dragging)
let walletCards = [], wOpen = false, wSel = (() => { try { return localStorage.getItem('sc.wsel') || 'ae'; } catch (e) { return 'ae'; } })();
const WART = { ae: 'cards/enbd-debit.webp', cc: 'cards/enbd-credit.webp', tc: 'cards/tabby-card.webp', tk: 'cards/tabby-cash.webp' };
// ONE card face for every card: Photo style shows your own picture or the bank's picture; Plain style, and any card with
// no picture, uses Pocket's one plain face (C.plainFace), filled here from the same live figures as the rest of the app.
const cardStyle = () => C.settings.cardStyle === 'plain' ? 'plain' : 'photo';
// a card for an account in India: 'in:<account id>' (the network logo was already kept under that key)
const inAcctOf = c => c && String(c.id).startsWith('in:') ? acctById(c.id.slice(3)) : null;
const netKey = c => c.id;
// Before build 156 Home had ONE India card ('in') that took the name of whichever account you'd last opened. Its saved
// picture, place in the stack and selection move once to the account it was showing; nothing else changes.
function inCardMove() {
  const S = C.settings, to = 'in:' + ((acctById(dSel) || C.dom.accounts[0] || {}).id || ''); if (to === 'in:') return;
  let moved = false;
  if (S.cardArt && S.cardArt.in) { if (!S.cardArt[to]) S.cardArt[to] = S.cardArt.in; delete S.cardArt.in; moved = true; }
  const H = S.homeCards; if (H) for (const k of ['order', 'off']) if ((H[k] || []).includes('in')) { H[k] = H[k].map(x => x === 'in' ? to : x); moved = true; }
  if (wSel === 'in') { wSel = to; try { localStorage.setItem('sc.wsel', to); } catch (e) {} }
  if (moved) C.persist([], true);
}
// where each card keeps its own last 4 digits: the same field its other forms use
// (reading never creates a record; only saving does: make = true)
function last4Of(c, make = false) {
  const inA = inAcctOf(c);
  const enbdSrc = (C.tx.find(t => !t.onCard && t.balance != null) || {}).src || '', o = (box, k) => box[k] || (make ? (box[k] = {}) : {});
  if (c.id === 'ae') return enbdSrc ? [o(o(C.settings, 'acctInfo'), enbdSrc), 'card4'] : null;
  if (c.id === 'cc') return C.settings.cards[0] ? [C.settings.cards[0], 'last4'] : null;
  if (c.id === 'tc') return [o(C.settings, 'tabby'), 'last4'];
  if (c.id === 'tk') return [o(C.dom, 'wallet'), 'tbCash4'];
  if (inA) return [inA, 'card4'];
  const b = (C.settings.banks || []).find(x => 'w' + x.id === c.id); return b ? [b, b.type === 'card' ? 'last4' : 'card4'] : null;
}
function faceOf(c) {
  const inA = inAcctOf(c), f = c.id === 'ae' ? { bank: 'Emirates NBD', type: 'Debit Card' } : c.id === 'cc' ? { bank: 'Emirates NBD', type: 'Credit Card' }
    : c.id === 'tc' ? { bank: 'Tabby', type: 'Card' } : c.id === 'tk' ? { bank: 'Tabby', type: 'Cash' }
    : inA ? { bank: inA.bank, type: 'Debit Card', color: C.bankColor(inA.bank) }
    : c.id === 'new' ? { bank: 'Pocket', type: 'Add your first account' } : { bank: (c.face || {}).bank || c.name, type: (c.face || {}).type === 'Credit card' ? 'Credit Card' : 'Debit Card' };
  const L = last4Of(c); f.last4 = L ? L[0][L[1]] : '';
  f.net = (C.settings.cardNet || {})[netKey(c)] || '';
  if (c.v != null && !c.setup) Object.assign(f, { lab: c.lab, v: c.v, cur: c.cur });
  return f;
}
function cardFace(c) {
  const inA = inAcctOf(c), art = (C.settings.cardArt || {})[c.id] || (inA ? INCARD[inA.bank] : WART[c.id]);
  if (cardStyle() === 'photo' && art) return `<img src="${art}" alt="" draggable="false">`;
  const f = faceOf(c); if (cardStyle() === 'photo') delete f.v; // in Photo style the amount is on the tag
  return C.plainFace(f);
}
C.cardFace = cardFace;
// a row in a list shows the card's own picture when Pocket has one, the same face as the stack
function renderWallet() {
  const hid = document.documentElement.classList.contains('hideamt');
  const amt = c => c.id === 'new' ? 'Add' : c.setup ? 'Set up' : C.ui.fig(c.v, c.cur);
  if (!walletCards.some(c => c.id === wSel)) wSel = walletCards[0].id;
  const html = walletCards.map(c => {
    return `<button class="wcard" data-wid="${esc(c.id)}" aria-label="${esc(c.name)}, ${esc(amt(c))}">${cardFace(c)}<span class="wtag">${esc(amt(c))}</span></button>`;
  }).join('');
  // Rebuild the pictures only when something on them changed, so the cards never blink when you come back to Home
  const box = $('wStack'); box.classList.toggle('plain', cardStyle() === 'plain');
  paintCardStyle();
  if (box.dataset.sig !== html) { box.dataset.sig = html; box.innerHTML = html + '<div class="wdet" id="wDet" aria-live="polite"></div>'; }
  if (!$('v-hub').hidden) layoutWallet(false);
}
const CS_IC = { photo: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18"/></svg>', plain: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-5 4 4 2.5-2.5L20 17"/></svg>' };
function paintCardStyle() { // the button shows what a tap switches to
  const st = cardStyle(), b = $('cardStyle'); if (!b) return;
  $('cardStyleIc').innerHTML = CS_IC[st]; b.setAttribute('aria-label', st === 'photo' ? 'Show plain cards' : 'Show card pictures');
  if ($('cardStyleV')) $('cardStyleV').textContent = st === 'photo' ? 'Photo' : 'Plain';
}
document.addEventListener('click', e => { if (!e.target.closest('#cardStyle,#cardStyleRow')) return; C.settings.cardStyle = cardStyle() === 'photo' ? 'plain' : 'photo'; C.persist([], true); C.renderAll(); });
function wDetails(c) {
  const hid = document.documentElement.classList.contains('hideamt');
  const I_ = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  // a plain card already carries its name, label and balance on the face: below it, only the note and the actions
  const onFace = cardStyle() === 'plain' && !c.setup && c.v != null;
  const big = c.setup ? `<div class="wd-n setup">Set up</div><div class="wd-meta">${esc(c.setup)}</div>`
    : `${onFace ? '' : `<div class="wd-n">${C.ui.hero(c.v, c.cur)}</div>`}<div class="wd-foot">${onFace ? '' : `<button class="mc-eye" data-eye aria-label="Show or hide amounts">${c.lab} ${I_(hid ? 'eyeoff' : 'eye')}</button>`}${c.meta ? `<span class="wd-meta">${esc(c.meta)}</span>` : ''}</div>`;
  const acts = c.acts.concat(c.id === 'new' ? [] : [['!art', 'doc', 'Card']]).map(([go, ic, t]) => go.startsWith('!q:') ? `<button data-quick="${go.split(':')[1]}" data-quickpay="${esc(go.split(':')[2])}">${I_(ic)}${t}</button>` : go.startsWith('!tb:') ? `<button data-go="tabby" data-tbmode="${go.slice(4)}">${I_(ic)}${t}</button>` : go === '!tbadd' ? `<button data-tbadd>${I_(ic)}${t}</button>` : go === '!art' ? `<button data-cardart="${esc(c.id)}">${I_(ic)}${t}</button>` : go.startsWith('!dgo') ? `<button data-dgo="${esc(go.slice(5))}">${I_(ic)}${t}</button>` : go.startsWith('!ov') ? `<button data-ovgo="${go.slice(3)}">${I_(ic)}${t}</button>` : go[0] === '@' ? (go === '@cc' ? `<button data-cclimit>${I_(ic)}${t}</button>` : `<button data-wallet="${go.slice(1)}">${I_(ic)}${t}</button>`) : `<button data-go="${go}">${I_(ic)}${t}</button>`).join('');
  return `${onFace ? '' : `<div class="wd-name">${esc(c.name)}</div>`}${big}<div class="wd-acts">${acts}</div>`;
}
// write a class / style only when it changes: a drag re-places the cards every frame, and needless writes make the faces repaint (blink)
const setCls = (el, k, on) => { if (el.classList.contains(k) !== !!on) el.classList.toggle(k, !!on); };
const setSt = (el, k, v) => { if (el.style[k] !== String(v)) el.style[k] = v; };
/* ONE layout for the closed stack, the spread and every frame of a drag between them: wPeek is how far it's spread (0 = stack,
   1 = spread), and each card moves from its place in the stack to its place in the spread (your saved order, top to bottom), frame by frame, so nothing jumps */
function layoutWallet(animate = true) {
  const box = $('wStack'), det = $('wDet'); if (!box || !det) return;
  const W = box.clientWidth || 360, H = W / 1.594;
  const cards = [...box.querySelectorAll('.wcard')];
  setCls(box, 'noanim', !animate); setCls(box, 'open', wOpen);
  if (!cards.some(el => el.dataset.wid === wSel) && cards[0]) wSel = cards[0].dataset.wid;
  if (!wOpen) {
    setCls(det, 'on', false);
    const t = wPeek != null ? wPeek : wSpread ? 1 : 0;
    // the stack: your card in front, up to three tucked behind it at the top, each a little smaller
    // (plain cards show their logo and ending in the strip above the front card, so their strips are a little taller)
    const back = cards.filter(el => el.dataset.wid !== wSel), nb = Math.min(3, back.length), S = cardStyle() === 'plain' ? Math.round(W * 0.115) : 20;
    const order = [...back].reverse().concat(cards.filter(el => el.dataset.wid === wSel)), gap = H + 12, n = order.length;
    order.forEach((el, k) => {
      const d = n - 1 - k, vis = d <= nb, sel = d === 0; // d: how far behind the front card
      const y0 = vis ? (nb - d) * S : nb * S, s0 = sel ? 1 : vis ? 1 - 0.06 * d : 0.8, o0 = vis ? 1 : 0;
      const y = y0 + (cards.indexOf(el) * gap - y0) * t, sc = s0 + (1 - s0) * t, o = o0 + (1 - o0) * t; // spread: your saved order, top to bottom
      setSt(el, 'transform', `translateY(${Math.round(y * 10) / 10}px)${sc < 1 ? ` scale(${Math.round(sc * 1000) / 1000})` : ''}`);
      el.style.setProperty('--sc', Math.round(sc * 1000) / 1000); // the strip above undoes the card's shrink: every logo the same height
      setSt(el, 'zIndex', sel ? 20 : vis ? 10 - d : 1); setSt(el, 'opacity', Math.round(o * 1000) / 1000);
      setCls(el, 'sel', sel && t === 0); setCls(el, 'back', !sel && t === 0); setCls(el, 'pile', false);
      if (el.getAttribute('aria-expanded') !== 'false') el.setAttribute('aria-expanded', 'false');
    });
    const more = back.length > 3 && t === 0 ? '+' + (back.length - 3) : ''; if (box.dataset.more !== more) box.dataset.more = more;
    setSt(box, 'height', Math.round(nb * S + H + ((n - 1) * gap - nb * S) * t) + 'px');
  } else {
    const c = walletCards.find(x => x.id === wSel);
    det.innerHTML = wDetails(c); det.style.top = (H + 14) + 'px'; setCls(det, 'on', true);
    const pileTop = H + 14 + det.offsetHeight + 16; let j = 0;
    box.dataset.more = '';
    cards.forEach(el => {
      el.style.opacity = 1; setCls(el, 'back', false);
      if (el.dataset.wid === wSel) { el.style.transform = 'translateY(0)'; el.style.zIndex = 60; setCls(el, 'sel', true); setCls(el, 'pile', false); el.setAttribute('aria-expanded', 'true'); }
      else { el.style.transform = `translateY(${pileTop + j * 12}px) scale(.94)`; el.style.zIndex = 10 + j; setCls(el, 'pile', true); setCls(el, 'sel', false); el.setAttribute('aria-expanded', 'false'); j++; }
    });
    box.style.height = (pileTop + Math.max(0, j - 1) * 12 + 58) + 'px';
  }
  if (!animate) requestAnimationFrame(() => setCls(box, 'noanim', false));
}
addEventListener('resize', () => layoutWallet(false));
// Every card stack: press and hold, then drag down to spread the cards out, up to stack them again.
// The cards follow your finger frame by frame (one layout per frame, nothing rebuilt), and let go they settle open or closed.
{
  let hold = null, y0 = 0, t0 = 0, on = false, frame = 0, want = 0;
  // with the cards spread out, press and hold one, then drag it up or down: the others slide aside; let go to put it there
  let mv = null; // { el, i0, to, gap, els }
  const box = () => $('wStack');
  const moveTo = dy => {
    const { el, i0, gap, els } = mv; mv.to = Math.max(0, Math.min(els.length - 1, i0 + Math.round(dy / gap)));
    els.forEach((x, k) => { const sh = x === el ? dy : k > i0 && k <= mv.to ? -gap : k < i0 && k >= mv.to ? gap : 0; setSt(x, 'transform', `translateY(${Math.round(k * gap + sh)}px)`); });
  };
  const range = () => (box().clientWidth || 360) / 1.594 * 1.6; // how far you drag for a full spread
  document.addEventListener('touchstart', e => {
    const c = e.target.closest('#wStack .wcard'); if (!c || wOpen) return;
    y0 = e.touches[0].clientY; clearTimeout(hold);
    if (wSpread) { // spread: hold to pick a card up and move it
      hold = setTimeout(() => {
        const els = [...box().querySelectorAll('.wcard')], W = box().clientWidth || 360;
        mv = { el: c, i0: els.indexOf(c), to: els.indexOf(c), gap: W / 1.594 + 12, els };
        box().classList.add('drag', 'moving'); setSt(c, 'zIndex', 50); c.classList.add('lift'); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {}
      }, 320);
      return;
    }
    hold = setTimeout(() => { on = true; t0 = wSpread ? 1 : 0; box().classList.add('drag'); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {} }, 280);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (mv) { e.preventDefault(); const dy = e.touches[0].clientY - y0; if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (mv) moveTo(dy); }); return; }
    if (!on) { if (hold && Math.abs(e.touches[0].clientY - y0) > 8) { clearTimeout(hold); hold = null; } return; }
    e.preventDefault(); want = Math.max(0, Math.min(1, t0 + (e.touches[0].clientY - y0) / range()));
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (!on) return; wPeek = want; layoutWallet(true); });
  }, { passive: false });
  const end = () => {
    clearTimeout(hold); hold = null;
    if (mv) {
      const { el, i0, to, els } = mv; mv = null; cancelAnimationFrame(frame); frame = 0; el.classList.remove('lift'); box().classList.remove('drag', 'moving'); wDragged = Date.now();
      if (to !== i0) { // the new order of the cards on Home, then any switched off, as they were
        const ids = els.map(x => x.dataset.wid); ids.splice(to, 0, ids.splice(i0, 1)[0]);
        const H = C.settings.homeCards || {}, rest = (H.order || []).concat(homeAll.map(c => c.id)).filter((x, k, a) => !ids.includes(x) && a.indexOf(x) === k);
        saveHome(ids.concat(rest), H.off || []);
      } else layoutWallet(true);
      return;
    }
    if (!on) return; on = false; cancelAnimationFrame(frame); frame = 0; box().classList.remove('drag');
    wSpread = (wPeek != null ? wPeek : t0) > 0.5; wPeek = null; wDragged = Date.now(); layoutWallet(true);
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
  document.addEventListener('contextmenu', e => { if (e.target.closest('#wStack')) e.preventDefault(); });
}
document.addEventListener('click', e => {
  const card = e.target.closest('.wcard'); if (!card) return;
  if (Date.now() - wDragged < 400) return; // the end of a drag isn't a tap
  const id = card.dataset.wid;
  // spread out: tapping a card stacks them all again, with that card in front (hold a card to move it instead)
  if (wSpread && !wOpen) { wSel = id; wSpread = false; try { localStorage.setItem('sc.wsel', id); } catch (er) {} layoutWallet(true); return; }
  // a card tucked behind comes to the front first; the front card opens
  if (!wOpen && card.classList.contains('back')) { wSel = id; try { localStorage.setItem('sc.wsel', id); } catch (er) {} layoutWallet(true); return; }
  if (!wOpen) { wOpen = true; wSel = id; try { localStorage.setItem('sc.wsel', id); } catch (er) {} }
  else { wOpen = false; wSpread = false; } // tapping the open card or the pile puts the cards back in the stack
  layoutWallet(true);
  if (wOpen) setTimeout(() => { const r = $('wStack').getBoundingClientRect(); if (r.top < 0) scrollBy({ top: r.top - 12, behavior: 'smooth' }); }, 50);
});
// "Cards on Home" (Accounts, the small card icon): a switch per card and ≡ to drag the order. Saved to the one list above.
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-homecards]')) return;
  const H = C.settings.homeCards || {}, ord = H.order || [], off = new Set(H.off || []);
  const pos = c => { const i = ord.indexOf(c.id); return i < 0 ? 1e6 + homeAll.indexOf(c) : i; };
  const L = homeAll.slice().sort((a, b) => pos(a) - pos(b));
  const I_ = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const rows = L.map(c => `<div class="hc-row" data-hc="${esc(c.id)}"><span class="hc-grip" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 8h14M5 12h14M5 16h14"/></svg></span><span class="hc-face">${cardFace(c)}</span><b>${esc(c.name)}</b><input type="checkbox" class="sw" aria-label="${esc(c.name)} on Home" ${off.has(c.id) ? '' : 'checked'}></div>`).join('');
  const done = C.sheet({ title: 'Cards on Home', html: `<div class="hc-list" id="hcList">${rows}</div>`, ok: 'Done', cancel: null });
  const box = $('hcList');
  // the last card on Home can't be switched off: the stack is never empty
  const guard = () => { const on = [...box.querySelectorAll('.sw')].filter(x => x.checked); for (const x of box.querySelectorAll('.sw')) x.disabled = x.checked && on.length === 1; };
  box.addEventListener('change', guard); guard();
  dragRows(box, '.hc-row', '.hc-grip');
  await done;
  const ids = [...box.querySelectorAll('.hc-row')].map(r => r.dataset.hc), offN = [...box.querySelectorAll('.hc-row')].filter(r => !r.querySelector('.sw').checked).map(r => r.dataset.hc);
  if (JSON.stringify(ids) !== JSON.stringify(L.map(c => c.id)) || JSON.stringify(offN.sort()) !== JSON.stringify([...off].filter(x => ids.includes(x)).sort())) saveHome(ids, offN);
});
// Drag a row by its handle to a new place in its list (touch or mouse); the others slide aside, the order is the DOM order.
function dragRows(box, rowSel, handleSel) {
  box.addEventListener('pointerdown', e => {
    const h = e.target.closest(handleSel); if (!h) return;
    const row = h.closest(rowSel), rows = [...box.querySelectorAll(rowSel)], y0 = e.clientY, hgt = row.offsetHeight + 2, i0 = rows.indexOf(row);
    let to = i0; e.preventDefault(); row.setPointerCapture(e.pointerId); row.classList.add('hc-drag');
    const move = ev => {
      const dy = ev.clientY - y0; row.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(rows.length - 1, i0 + Math.round(dy / hgt)));
      rows.forEach((r, k) => { if (r === row) return; const sh = k > i0 && k <= to ? -hgt : k < i0 && k >= to ? hgt : 0; r.style.transform = sh ? `translateY(${sh}px)` : ''; r.style.transition = 'transform .15s'; });
    };
    const up = () => {
      row.removeEventListener('pointermove', move); row.removeEventListener('pointerup', up); row.removeEventListener('pointercancel', up);
      rows.forEach(r => { r.style.transform = ''; r.style.transition = ''; }); row.classList.remove('hc-drag');
      if (to !== i0) { const ref = rows[to]; to > i0 ? ref.after(row) : ref.before(row); }
    };
    row.addEventListener('pointermove', move); row.addEventListener('pointerup', up); row.addEventListener('pointercancel', up);
  });
}
document.addEventListener('click', e => {
  if (!e.target.closest('[data-cclimit]')) return;
  $('ccLim').value = (C.dom.wallet || {}).ccLimit ?? ''; $('ccDlg').showModal(); setTimeout(() => $('ccLim').focus(), 50);
});
$('ccDlg').addEventListener('close', () => {
  if ($('ccDlg').returnValue !== 'save') return;
  const v = $('ccLim').value.trim();
  C.dom.wallet = { ...(C.dom.wallet || {}), ccLimit: v === '' ? null : Math.max(0, parseFloat(v)) }; dpersist([], true); renderHub();
});
/* ----- Your own picture for any card: cut to card shape, sized, name and number area blurred ----- */
{
  let forId = null, chosen = null;
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-cardart]'); if (!b) return; forId = b.dataset.cardart;
    // one sheet for how a card looks: its network logo, and its picture for Photo style
    const c = walletCards.find(x => x.id === forId), key = c ? netKey(c) : forId, own = (C.settings.cardArt || {})[forId];
    const v = await C.sheet({ title: c ? c.name : 'Card', fields: [
      ...(last4Of(c || {}) ? [{ id: 'l4', label: 'Card, last 4 digits', value: (r => C.four(r[0][r[1]]))(last4Of(c)), inputmode: 'numeric' }] : []),
      { id: 'net', label: 'Network', value: (C.settings.cardNet || {})[key] || '', options: [['', 'None'], ['visa', 'Visa'], ['rupay', 'RuPay']] },
      ...(own ? [{ id: 'pic', label: 'Picture (Photo style)', value: 'keep', options: [['keep', 'Your picture'], ['reset', 'Use the bank picture']] }] : [])], ok: 'Save',
      // a real file button: iPhone opens Photos only from a tap on it, never from code run after the sheet closes
      html: `<label class="ghost small pk-file">Choose a picture<input type="file" accept="image/*" id="pkArt" hidden></label><p class="sub" id="pkArtN"></p>` });
    if (!v) { chosen = null; return; }
    const L = c && last4Of(c, true); if (L && 'l4' in v) { if (C.four(v.l4)) L[0][L[1]] = C.four(v.l4); else delete L[0][L[1]]; if (L[0] === C.dom.wallet || C.dom.accounts.includes(L[0])) dpersist([], true); }
    if (v.net) (C.settings.cardNet ||= {})[key] = v.net; else if (C.settings.cardNet) delete C.settings.cardNet[key];
    if (v.pic === 'reset') delete C.settings.cardArt[forId];
    C.persist([], true); renderHub();
    if (chosen) { const f = chosen; chosen = null; await setArt(f); }
  });
  document.addEventListener('change', e => { if (e.target.id !== 'pkArt') return; chosen = e.target.files[0] || null; const n = $('pkArtN'); if (n) n.textContent = chosen ? 'New picture chosen: tap Save' : ''; });
  async function setArt(f) {
    if (!f || !forId) return;
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(f); });
    const W = 640, H = 402, r = W / H, sw = img.width / img.height > r ? img.height * r : img.width, sh = sw / r;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
    // the lower part of a card carries the name and number: blur it so neither is ever kept
    const band = Math.round(H * 0.42); x.filter = 'blur(22px)'; x.drawImage(cv, 0, H - band, W, band, 0, H - band, W, band); x.filter = 'none';
    (C.settings.cardArt ||= {})[forId] = cv.toDataURL('image/jpeg', 0.6); // small enough to sync
    C.persist([], true); renderHub();
  }
}
/* ----- Currency converter (home page): any two currencies, swap, own rate per pair ----- */
let fxFrom = 'a';
// the converter starts from your own two countries' money (or your money and US dollars), not a fixed pair
const fxStart = () => { const L = (C.worldCountries ? C.worldCountries() : []).map(c => C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED'); const a = L[0] || 'AED', b = L.find(x => x !== a) || (a === 'USD' ? 'EUR' : 'USD'); return a + '>' + b; };
let [fxA, fxB] = (() => { try { const p = (localStorage.getItem('sc.fxpair') || fxStart()).split('>'); return p.length === 2 ? p : ['AED', 'INR']; } catch (e) { return ['AED', 'INR']; } })();
const fxNum = v => { const n = parseFloat(String(v).replace(/[^\d.]/g, '')); return n > 0 ? n : 0; };
const fxFmt = n => n ? n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
const FXPOP = ['AED', 'INR', 'USD', 'EUR', 'GBP', 'SAR', 'QAR', 'OMR', 'KWD', 'BHD', 'PKR', 'LKR', 'BDT', 'NPR', 'PHP', 'EGP', 'SGD', 'MYR', 'CAD', 'AUD', 'CNY', 'JPY', 'CHF', 'TRY'];
const curName = (() => { let d = null; try { d = new Intl.DisplayNames(['en'], { type: 'currency' }); } catch (e) {} return c => { try { return d ? d.of(c) : c; } catch (e) { return c; } }; })();
const regName = (() => { let d = null; try { d = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {} return r => { try { return d ? d.of(r) : r; } catch (e) { return r; } }; })();
const curFlag = c => { const r = c.slice(0, 2).toUpperCase(); if (c[0] === 'X' || !/^[A-Z]{2}$/.test(r) || regName(r) === r) return '🏳️'; return String.fromCodePoint(...[...r].map(ch => 0x1f1a5 + ch.charCodeAt(0))); };
const ownKey = (a, b) => a + '>' + b;
function ownRate(a, b) {
  if (a === 'AED' && b === 'INR' && +C.dom.fx) return +C.dom.fx;
  if (a === 'INR' && b === 'AED' && +C.dom.fx) return 1 / +C.dom.fx;
  const o = C.dom.fxOwn || {}; return +o[ownKey(a, b)] || (+o[ownKey(b, a)] ? 1 / +o[ownKey(b, a)] : 0);
}
// one converter for every total in Pocket: your own rate when set, else today's market rate
C.fxTo = (v, a, b) => a === b ? v : v * (ownRate(a, b) || marketRate(a, b) || 0);
function marketRate(a, b) {
  if (a === b) return 1;
  const R = fxLive && fxLive.rates; if (R && R[a] > 0 && R[b] > 0) return R[b] / R[a];
  if (a === 'AED' && b === 'INR') return (autoFx() || {}).rate || 24;
  if (a === 'INR' && b === 'AED') return 1 / ((autoFx() || {}).rate || 24);
  return 0;
}
const pairRate = () => ownRate(fxA, fxB) || marketRate(fxA, fxB);
const rateTxt = r => r >= 100 ? r.toFixed(2) : r >= 1 ? r.toFixed(4).replace(/0{1,2}$/, '') : r.toPrecision(4);
function paintFx() {
  const r = pairRate(), fa = autoFx(), own = ownRate(fxA, fxB);
  $('fxFlagA').textContent = curFlag(fxA); $('fxCodeA').textContent = fxA; $('fxFlagB').textContent = curFlag(fxB); $('fxCodeB').textContent = fxB;
  $('fxRateT').textContent = r ? `1 ${fxA} = ${rateTxt(r)} ${fxB}` : 'Getting the rate';
  if (fxFrom === 'a') { if (document.activeElement !== $('fxInr')) $('fxInr').value = r ? fxFmt(fxNum($('fxAed').value) * r) : ''; }
  else if (document.activeElement !== $('fxAed')) $('fxAed').value = r ? fxFmt(fxNum($('fxInr').value) / r) : '';
  const ENBD = '<a href="https://www.emiratesnbd.com/en/foreign-exchange" target="_blank" rel="noopener">See ENBD’s rate</a>';
  const isAI = (fxA === 'AED' && fxB === 'INR') || (fxA === 'INR' && fxB === 'AED');
  $('fxNote').innerHTML = own ? `Your own rate for ${fxA} → ${fxB}. <button type="button" class="link" id="fxAuto">Use the market rate</button>`
    : fxLive && fxLive.rates[fxA] && fxLive.rates[fxB] ? `Market rate for ${nice(iso(new Date(fxLive.upd || fxLive.at)))}, updated daily by <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">ExchangeRate-API</a>. Banks and exchange houses pay a little less after their margin. Tap the rate to type your own. ${ENBD}`
    : isAI && fa ? `Rate from your transfer home on ${nice(fa.date)}, fees included. ${ENBD}` : `Market rates haven’t loaded yet. Tap the rate to type your own. ${ENBD}`;
  { const SR = C.sendRates && C.sendRates(); if (SR && ((fxA === SR.from && fxB === SR.to) || (fxA === SR.to && fxB === SR.from))) { const a = fxA === SR.from ? SR.avg : 1 / SR.avg, b = fxA === SR.from ? SR.best : 1 / SR.best; $('fxNote').innerHTML += `<br>Your sends: average ${rateTxt(a)} · best ${rateTxt(b)}${r && fxA === SR.from && r > SR.avg ? ' · today is better than usual' : ''}`; $('fxNote').classList.remove('hide'); } }
}
for (const [id, side] of [['fxAed', 'a'], ['fxInr', 'b']]) {
  $(id).addEventListener('input', () => { fxFrom = side; paintFx(); });
  $(id).addEventListener('focus', e => { e.target.value = String(fxNum(e.target.value) || '').replace(/\.00$/, ''); });
  $(id).addEventListener('blur', e => { e.target.value = fxFmt(fxNum(e.target.value)); });
}
const savePair = () => { try { localStorage.setItem('sc.fxpair', fxA + '>' + fxB); } catch (e) {} };
$('fxSwap').addEventListener('click', () => {
  [fxA, fxB] = [fxB, fxA]; const va = $('fxAed').value; $('fxAed').value = $('fxInr').value; $('fxInr').value = va; fxFrom = fxFrom === 'a' ? 'b' : 'a';
  $('fxSwap').classList.remove('spin'); void $('fxSwap').offsetWidth; $('fxSwap').classList.add('spin');
  savePair(); paintFx();
});
$('fxRateBtn').addEventListener('click', () => { $('fxRateBtn').classList.add('hide'); $('fxRate').classList.remove('hide'); $('fxRate').setAttribute('aria-label', `${fxB} for 1 ${fxA}`); $('fxRate').value = rateTxt(pairRate() || 0); $('fxRate').focus(); $('fxRate').select(); });
const fxDone = () => {
  const v = parseFloat($('fxRate').value.trim()), ok = v > 0, mk = marketRate(fxA, fxB);
  const keep = ok && !(mk && Math.abs(v - mk) / mk < 1e-6); // typing the market rate back means "no own rate"
  if ((fxA === 'AED' && fxB === 'INR') || (fxA === 'INR' && fxB === 'AED')) C.dom.fx = keep ? (fxA === 'AED' ? v : 1 / v) : null;
  else { const o = C.dom.fxOwn = { ...(C.dom.fxOwn || {}) }; delete o[ownKey(fxB, fxA)]; if (keep) o[ownKey(fxA, fxB)] = v; else delete o[ownKey(fxA, fxB)]; }
  $('fxRate').classList.add('hide'); $('fxRateBtn').classList.remove('hide'); dpersist([], true); paintFx();
};
$('fxRate').addEventListener('change', fxDone); $('fxRate').addEventListener('blur', () => { if (!$('fxRate').classList.contains('hide')) fxDone(); });
$('fxRate').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('fxRate').blur(); } });
document.addEventListener('click', e => {
  if (e.target.id !== 'fxAuto') return;
  if ((fxA === 'AED' && fxB === 'INR') || (fxA === 'INR' && fxB === 'AED')) C.dom.fx = null;
  else if (C.dom.fxOwn) { delete C.dom.fxOwn[ownKey(fxA, fxB)]; delete C.dom.fxOwn[ownKey(fxB, fxA)]; }
  dpersist([], true); paintFx(); getLiveFx(true);
});
$('fxInfo').addEventListener('click', () => { const on = $('fxNote').classList.toggle('hide'); $('fxInfo').setAttribute('aria-expanded', String(!on)); });
/* currency picker sheet */
let fxPickSide = 'a';
function paintFxPick() {
  const q = $('fxpQ').value.trim().toLowerCase(), cur = fxPickSide === 'a' ? fxA : fxB;
  const all = [...new Set([...FXPOP, ...Object.keys((fxLive && fxLive.rates) || {}).sort()])];
  const hit = q ? all.filter(c => c.toLowerCase().includes(q) || curName(c).toLowerCase().includes(q)) : all;
  const row = c => `<button type="button" class="bp-row${c === cur ? ' on' : ''}" data-fxp="${c}"><span class="bi fxp-flag">${curFlag(c)}</span><span><b>${c}</b> <span class="fxp-n">${esc(curName(c))}</span></span>${c === cur ? '<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>`;
  $('fxpList').innerHTML = q ? (hit.map(row).join('') || '<p class="empty">No currency matches that.</p>')
    : `<h3 class="acc-sub">Popular</h3>${FXPOP.map(row).join('')}<h3 class="acc-sub">All currencies</h3>${all.filter(c => !FXPOP.includes(c)).map(row).join('')}`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fxside]'); if (b) { fxPickSide = b.dataset.fxside; $('fxpTitle').textContent = fxPickSide === 'a' ? 'You send' : 'They get'; $('fxpQ').value = ''; paintFxPick(); $('fxPickDlg').showModal(); $('fxpList').scrollTop = 0; return; }
  const c = e.target.closest('[data-fxp]'); if (!c) return;
  const v = c.dataset.fxp;
  if (fxPickSide === 'a') { if (v === fxB) fxB = fxA; fxA = v; } else { if (v === fxA) fxA = fxB; fxB = v; }
  savePair(); $('fxPickDlg').close(); paintFx();
});
$('fxpQ').addEventListener('input', paintFxPick);
$('fxpClose').addEventListener('click', () => $('fxPickDlg').close());
getLiveFx(); setInterval(() => { if (!document.hidden) getLiveFx(); }, 5 * 6e4);
document.addEventListener('visibilitychange', () => { if (!document.hidden) getLiveFx(); });

/* ----- domestic home ----- */
let dEditAcct = null, dSel = (() => { try { return localStorage.getItem('sc.dacct') || ''; } catch (e) { return ''; } })();
const INCARD = { 'Indian Bank': 'cards/indian-bank.webp' };
const acctType = a => { const t = a.type || 'Savings'; return /account/i.test(t) ? t : t + ' account'; };
function acctInfo(a) {
  const cp = (v, l) => v ? `<button class="cp" data-copy="${esc(v)}" aria-label="Copy ${esc(l)}"><svg class="i" viewBox="0 0 24 24"><use href="#i-copy"/></svg></button>` : '';
  const fy = (() => { const d = today(); return `${d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1}-04-01`; })();
  const intRead = C.dtx.filter(t => t.acct === a.id && t.cat === 'interest' && t.date >= fy).reduce((s2, t) => s2 + t.amount, 0);
  const intY = a.intYear != null && a.intYear !== '' ? +a.intYear : intRead || null;
  $('aiT').textContent = `${a.bank || 'Bank'}${a.last4 ? ' ••' + a.last4 : ''}`;
  $('aiList').innerHTML = [['Account holder name', a.holder, a.holder], ['Account type', acctType(a)], ['Account number', a.acctNo || (a.last4 ? '•••• ' + a.last4 : ''), a.acctNo], ['Debit card', a.card4 && '•••• ' + a.card4], ['Bank IFSC', a.ifsc, a.ifsc], ['Branch', [a.branch, a.branchCode && 'code ' + a.branchCode].filter(Boolean).join(', ')], ['Account status', a.status || 'Open'], ['Opened on', a.opened && nice(a.opened) + ' ' + a.opened.slice(0, 4)], ['Nominee', a.nominee], ['Available balance', a.balance != null ? fR2(acctBalNow(a)) : ''], ['Interest this year', intY != null ? fR2(intY) : '']]
    .filter(r => r[1]).map(([l, v, c]) => `<div><span>${esc(l)}</span><span>${esc(v)}${c ? cp(c, l) : ''}</span></div>`).join('');
  const all = [['Name', a.holder], ['Account number', a.acctNo], ['IFSC', a.ifsc], ['Bank', a.bank], ['Branch', a.branch]].filter(r => r[1]).map(([l, v]) => `${l}: ${v}`).join('\n');
  $('aiCopyAll').dataset.copy = all; $('aiCopyAll').classList.toggle('hide', !a.acctNo);
  $('aiEdit').dataset.acct = a.id; $('aiEdit').dataset.enbd = ''; $('aiEdit').classList.remove('hide');
  $('acctInfoDlg').showModal();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-dinfo]'); if (b) { const a = acctById(b.dataset.dinfo); if (a) acctInfo(a); } });
$('aiEdit').addEventListener('click', () => $('acctInfoDlg').close());
const fRk = v => C.shortNum(v, 'INR');
const DCI = { groceries: 'bag', food: 'fork', shopping: 'bag', bills: 'globe', mobile: 'media', fuel: 'car', transport: 'car', health: 'plus', education: 'doc', rent: 'home', family: 'user', insurance: 'flag', subs: 'media', upi: 'send', transfer: 'send', cash: 'wallet', other: 'card', invest: 'trend', fd: 'bank', emi: 'loan', cc: 'card', charges: 'flag' };
function dListHTML(list, both) {
  let lastD = ''; const y = String(new Date().getFullYear());
  return list.map(t => {
    const c = dcat(t.cat), inn = t.amount > 0;
    const head = t.date !== lastD ? `<div class="tbx-d">${nice(t.date)}${t.date.slice(0, 4) !== y ? ' ' + t.date.slice(0, 4) : ''}</div>` : ''; lastD = t.date;
    const sub = [c.name, both ? acctName(acctById(t.acct)) : ''].filter(Boolean).map(esc).join(' · ');
    return head + C.ui.tx({ attr: `data-dtx="${esc(t.id)}"`, cat: t.cat, color: c.color, title: t.label || t.desc, sub, v: t.amount, cur: 'INR' });
  }).join('');
}
function renderDHome() {
  const D = domTotals(), latest = C.dom.accounts.map(a => a.asOf).filter(Boolean).sort().pop();
  const A = C.dom.accounts;
  if (!A.some(x => x.id === dSel)) dSel = (A[0] || {}).id || '';
  const a = acctById(dSel);
  $('dChips').classList.toggle('hide', A.length < 2);
  $('dChips').innerHTML = A.map(x => `<button type="button" role="tab" data-dchip="${esc(x.id)}" aria-selected="${x.id === dSel}"><i style="background:${C.bankColor(x.bank)}"></i>${esc(x.bank || 'Bank')}${x.last4 ? ' ••' + esc(x.last4) : ''}</button>`).join('') + '<button type="button" data-acct="new" aria-label="Add a bank">+</button>';
  const m = thisMonth();
  if (!a) { $('dTop').innerHTML = `<div class="card"><h2>Add your bank in India</h2><p class="sub">Add an account to start</p><button data-acct="new">Add account</button></div>`; }
  else {
    const ms6 = Array.from({ length: 6 }, (_, i) => prevMonth(m, 5 - i));
    const bal = ms6.map((mm, i) => { const end = i === 5 ? iso(today()) : `${mm}-31`; const v = dBalAt(a.id, end); return v == null && i === 5 && a.balance != null ? acctBalNow(a) : v; });
    const mx = Math.max(1, ...bal.filter(v => v != null).map(Math.abs));
    const amb = dAMB(a.id, m), low = amb != null && a.minAmb && amb < a.minAmb;
    const fy = (() => { const d = today(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-04-01`; })();
    const intRead = C.dtx.filter(t => t.acct === a.id && t.cat === 'interest' && t.date >= fy).reduce((s2, t) => s2 + t.amount, 0);
    const intY = a.intYear != null && a.intYear !== '' ? +a.intYear : intRead || null;
    const img = INCARD[a.bank];
    const recent = C.dtx.filter(t => t.acct === a.id).sort((x, y) => -dChron(x, y)).slice(0, 5); // the latest 5; See all opens Activity
    const cp = (v, l) => v ? `<button class="cp" data-copy="${esc(v)}" aria-label="Copy ${esc(l)}"><svg class="i" viewBox="0 0 24 24"><use href="#i-copy"/></svg></button>` : '';
    $('dTop').innerHTML = `<div class="etile acc">
        ${img ? `<img class="et-card" src="${img}" alt="${esc(a.bank)} debit card" width="365" height="235">` : C.plainFace({ bank: a.bank || 'Bank', type: 'Debit Card', last4: a.card4 || a.last4, net: (C.settings.cardNet || {})['in:' + a.id] })}
        <span class="et-row"><span>${esc(acctType(a))}${a.last4 ? ' ••' + esc(a.last4) : ''}</span><span>${a.asOf ? 'as of ' + nice(a.asOf) : 'balance not set'}</span></span>
        <span class="et-n">${C.ui.hidden() ? '••••' : (acctBalNow(a) < 0 ? '−' : '') + Math.abs(acctBalNow(a) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.(\d\d)$/, '<span class="dec">.$1</span>')}<span class="cur">INR</span></span>
        <div class="iban">${a.acctNo ? `${esc(a.acctNo.replace(/(\d{4})(?=\d)/g, '$1 '))}${cp(a.acctNo, 'account number')}` : a.ifsc ? `IFSC ${esc(a.ifsc)}${cp(a.ifsc, 'IFSC')}` : ''}<button class="cp" data-dinfo="${esc(a.id)}" aria-label="Account details">Account details</button></div>
        <p class="sub" style="font-size:12px;margin:0 0 6px;display:flex;justify-content:space-between;gap:8px">${C.balCheck ? C.balCheck('in:' + a.id) : ''}<span>${C.lastUpd ? esc(C.lastUpd('in:' + a.id)) : ''}</span></p>
        <div class="vbars" role="img" aria-label="Month-end balance, last 6 months">${ms6.map((mm, i) => { const v = bal[i], h = v == null ? 0 : Math.max(2, Math.abs(v) / mx * 92); return `<div class="vb" title="${monthLabel(mm)}: ${v == null ? 'no statement' : fR(v)}"><span class="vv">${v == null ? '' : fRk(v)}</span><b class="${i === 5 ? 'now' : ''}" style="height:${h.toFixed(1)}%"></b><span class="vm">${MNAME[+mm.slice(5) - 1]}</span></div>`; }).join('')}</div>
        <p class="sub" style="font-size:12px;margin:0">Month-end balance</p>
        ${a.nominee === 'Not registered' ? '<p class="nom-warn">No nominee is registered on this account. Adding one takes a few minutes in the bank’s app or at the branch, and makes it simple for your family to claim the money if ever needed.</p>' : ''}
      </div>
      <div class="qa sq" style="margin:4px 0 0">
        <button data-wup="india" data-acct="${esc(a.id)}"><span><svg class="i" viewBox="0 0 24 24"><use href="#i-docplus"/></svg></span>Add statement</button>
        <button data-dsee="${esc(a.id)}"><span><svg class="i" viewBox="0 0 24 24"><use href="#i-list"/></svg></span>All activity</button>
        <button data-go="d-deposits"><span><svg class="i" viewBox="0 0 24 24"><use href="#i-bank"/></svg></span>Deposits</button>
        <button data-go="d-loans"><span><svg class="i" viewBox="0 0 24 24"><use href="#i-loan"/></svg></span>Loans</button>
      </div>
      <div class="card"><div class="sec-h"><span>Transactions</span><button data-dsee="${esc(a.id)}">See all</button></div>
        ${recent.length ? dListHTML(recent) : '<p class="empty">Add a statement from this bank to see its transactions.</p>'}</div>
      `;
  }
  $('daBanks').innerHTML = ALLB().map(b => `<option value="${esc(b)}">`).join('');
  const ms = dMonths(), cm = ms.includes(m) ? m : ms[0];
  if (cm && C.tally) { // the counting rule loads last; the first paint before it skips this card
    const s = dMonthStats(cm), cats = Object.entries(s.by).filter(([, v]) => v < 0).map(([c, v]) => [c, -v]).sort((a, b) => b[1] - a[1]).slice(0, 5), max = cats[0] ? cats[0][1] : 1;
    $('dMonthSum').innerHTML = `<p class="sub">${monthLabel(cm)}</p><div class="facts">${[['Money in', s.income, 'pos'], ['Spent', s.spent, ''], ['Saved & invested', s.saved, ''], ['Left over', s.left, s.left < 0 ? 'neg' : '']].map(([l, v, c]) => `<div><div class="l">${l}</div><div class="n ${c}">${fR(v)}</div></div>`).join('')}</div>
      <div class="bars">${cats.map(([c, v]) => `<div class="bar"><span>${esc(dcat(c).name)}</span><span class="t"><b style="width:${(v / max * 100).toFixed(1)}%;background:${dcat(c).color}"></b></span><span class="v">${fR(v)}</span></div>`).join('')}</div>
      <button class="ghost small" data-go="d-insights" style="margin-top:12px">See all insights</button>`;
  } else if (!cm) $('dMonthSum').innerHTML = '<p class="empty">Add a statement to see where your rupees go each month.</p><button class="small" data-go="d-import">Add statement</button>';
  // money sent from UAE
  const fx = fxRate(), rows = [];
  for (let k = 0; k < 4; k++) {
    const mm = prevMonth(thisMonth(), k);
    const aed = -C.tx.filter(t => !t.onCard && t.cat === 'remit' && t.date.startsWith(mm)).reduce((a, t) => a + t.amount, 0);
    const inr = C.tx.filter(t => !t.onCard && t.cat === 'remit' && t.date.startsWith(mm)).reduce((a, t) => { const x = String(t.desc).toUpperCase().match(/INR\s*([\d,]+(?:\.\d+)?)/); return a + (x ? +x[1].replace(/,/g, '') : -t.amount * fx); }, 0);
    const got = C.dtx.filter(t => t.cat === 'fromuae' && t.date.startsWith(mm)).reduce((a, t) => a + t.amount, 0);
    if (aed || got) rows.push(`<tr><td>${monthLabel(mm)}</td><td class="num">${aed ? C.MH(aed, 'AED', 0) : '–'}</td><td class="num">${inr ? fR(inr) : '–'}</td><td class="num">${got ? fR(got) : '–'}</td></tr>`);
  }
  $('dUae').innerHTML = `<h2>Money home from the UAE</h2>${rows.length ? `<div class="scroll"><table><thead><tr><th>Month</th><th class="num">Sent (ENBD)</th><th class="num">In rupees</th><th class="num">Received in India</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>` : '<p class="empty">Nothing sent home yet</p>'}`;
}
const daFields = ['bank', 'nick', 'type', 'last4', 'card4', 'ifsc', 'branch', 'balance', 'asOf', 'minAmb', 'acctNo', 'holder', 'status', 'branchCode', 'opened', 'nominee', 'intYear'];
function openAcctForm(id) {
  const a = id && id !== 'new' ? acctById(id) : null; dEditAcct = a ? a.id : null;
  for (const f of daFields) { const el = $('da_' + f); el.value = a ? (a[f] ?? (f === 'status' ? 'Open' : '')) : f === 'type' ? 'Savings' : f === 'status' ? 'Open' : f === 'asOf' ? iso(new Date()) : ''; }
  $('dAcctFormT').textContent = a ? `Edit ${acctName(a)}` : 'Add an Indian bank account';
  $('daDel').classList.toggle('hide', !a); $('dAcctForm').hidden = false; $('dAcctForm').open = true; if (curViewIsNotDHome()) show('d-home'); setTimeout(() => { $('dAcctForm').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('da_bank').focus(); }, 60);
}
const curViewIsNotDHome = () => document.body.dataset.view !== 'd-home';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acct]'); if (b) { openAcctForm(b.dataset.acct); return; }
  const ch = e.target.closest('[data-dchip]'); if (ch) { dSel = ch.dataset.dchip; try { localStorage.setItem('sc.dacct', dSel); } catch (er) {} renderDHome(); return; }
  const see = e.target.closest('[data-dsee]'); if (see) { C.openActivity('india', see.dataset.dsee === 'all' || !see.dataset.dsee ? '' : 'in:' + see.dataset.dsee); return; }
  const go = e.target.closest('[data-dgo]'); if (go) { if (go.dataset.dgo) { dSel = go.dataset.dgo; try { localStorage.setItem('sc.dacct', dSel); } catch (er) {} } show('d-home'); try { history.replaceState(null, '', '#d-home'); } catch (er) {} renderDHome(); }
});
$('daSave').addEventListener('click', () => {
  const v = f => $('da_' + f).value.trim();
  if (!v('bank')) { $('da_bank').focus(); return; }
  const a = dEditAcct ? acctById(dEditAcct) : { id: 'a' + Date.now().toString(36) };
  const oldBal = a.balance;
  for (const f of daFields) a[f] = ['balance', 'minAmb'].includes(f) ? (v(f) === '' ? null : parseFloat(v(f))) : v(f);
  if (a.balance !== oldBal) a.balAt = Date.now(); // a typed balance is the new bank figure
  a.acctNo = (a.acctNo || '').replace(/\s/g, ''); if (a.acctNo && !a.last4) a.last4 = a.acctNo.slice(-4); a.last4 = C.four(a.last4); a.card4 = C.four(a.card4); a.ifsc = (a.ifsc || '').toUpperCase(); a.intYear = a.intYear === '' ? null : a.intYear == null ? null : +a.intYear;
  if (!dEditAcct) C.dom.accounts.push(a);
  dSel = a.id; dEditAcct = null; $('dAcctForm').open = false; $('dAcctForm').hidden = true; dpersist([], true); C.renderAll();
});
$('daDel').addEventListener('click', () => {
  if (!dEditAcct) return; const id = dEditAcct, n = C.dtx.filter(t => t.acct === id).length;
  if ($('daDel').dataset.sure !== id && n) { $('daDel').dataset.sure = id; $('daDel').textContent = `Also deletes ${n} transactions – tap again`; return; }
  const ms = new Set(C.dtx.filter(t => t.acct === id).map(t => t.date.slice(0, 7)));
  C.dom.accounts = C.dom.accounts.filter(a => a.id !== id); C.dtx = C.dtx.filter(t => t.acct !== id); C.rebaseRows(); // you confirmed: the account and its rows go
  $('daDel').textContent = 'Remove account'; delete $('daDel').dataset.sure;
  dEditAcct = null; $('dAcctForm').open = false; $('dAcctForm').hidden = true; dpersist([...ms], true); C.renderAll();
});
$('daCancel').addEventListener('click', () => { dEditAcct = null; $('dAcctForm').open = false; $('dAcctForm').hidden = true; });

/* ----- domestic activity ----- */
let dtAcct = '', dtMonth = '', dtCat = '', dtQ = '';
const acctOpts = (sel, all) => (all ? `<option value="">${all}</option>` : '') + C.dom.accounts.map(a => `<option value="${esc(a.id)}"${a.id === sel ? ' selected' : ''}>${esc(acctName(a))}</option>`).join('');
function renderDTx() {
  const ms = dMonths();
  if (!ms.includes(dtMonth) && dtMonth !== 'all') dtMonth = ms[0] || 'all';
  $('dtAcct').innerHTML = acctOpts(dtAcct, 'All accounts');
  $('dtMonth').innerHTML = `<option value="all">All months</option>` + ms.map(m => `<option value="${m}"${m === dtMonth ? ' selected' : ''}>${monthLabel(m)}</option>`).join('');
  $('dtCat').innerHTML = `<option value="">All categories</option>` + dCatOpts(dtCat);
  $('dmAcct').innerHTML = acctOpts($('dmAcct').value || (C.dom.accounts[0] || {}).id);
  const q = dtQ.toUpperCase();
  const list = C.dtx.filter(t => (!dtAcct || t.acct === dtAcct) && (dtMonth === 'all' || t.date.startsWith(dtMonth)) && (!dtCat || t.cat === dtCat) && (!q || (t.desc + ' ' + t.label).toUpperCase().includes(q)));
  const inn = list.filter(t => t.amount > 0).reduce((a, t) => a + t.amount, 0), out = list.filter(t => t.amount < 0).reduce((a, t) => a - t.amount, 0);
  $('dtInfo').textContent = `${list.length} transactions · in ${fR2(inn)} · out ${fR2(out)}. Tap one to change its category or swap money in and out.`;
  const shown = list.slice(0, 400);
  $('dtBody').innerHTML = shown.length ? dListHTML(shown, !dtAcct) + (list.length > 400 ? '<p class="empty">Showing the first 400 – narrow by month or search.</p>' : '')
    : `<p class="empty">${C.dtx.length ? 'No transactions match.' : 'No transactions yet. Add a statement or an entry by hand.'}</p>`;
}
let dtxEdit = null;
document.addEventListener('click', e => {
  const r = e.target.closest('[data-dtx]'); if (!r) return;
  const t = C.dtx.find(x => x.id === r.dataset.dtx); if (!t) return;
  dtxEdit = t.id; $('dtxDlg').dataset.tid = t.id; $('dtxDlg').dataset.c = 'IN';
  $('dtdT').textContent = t.label || t.desc;
  $('dtdSub').textContent = `${nice(t.date)} ${t.date.slice(0, 4)} · ${t.amount > 0 ? '+' : '−'}${fR2(Math.abs(t.amount))} · ${acctName(acctById(t.acct))}`;
  $('dtdRaw').textContent = t.desc !== t.label ? t.desc : '';
  $('dtdCat').innerHTML = dCatOpts(t.cat); $('dtdDel').classList.toggle('hide', !t.manual);
  $('dtxDlg').showModal();
});
$('dtxDlg').addEventListener('close', () => {
  const v = $('dtxDlg').returnValue, t = C.dtx.find(x => x.id === dtxEdit); if (!t) return;
  if (v === 'del') { t.gone = 'You deleted it'; C.dtx = C.dtx.filter(x => x !== t); dpersist([t.date.slice(0, 7)]); C.renderAll(); return; }
  if (v === 'flip') { t.amount = -t.amount; t.cat = dDescribe(t.desc, t.amount).cat; dpersist([t.date.slice(0, 7)]); C.renderAll(); return; }
  if (v !== 'save' || $('dtdCat').value === t.cat) return;
  C.dom.rules[t.key] = $('dtdCat').value; const ms = new Set();
  for (const x of C.dtx) if (x.key === t.key && (x.amount > 0) === (t.amount > 0)) { x.cat = $('dtdCat').value; ms.add(x.date.slice(0, 7)); }
  dpersist([...ms], true); C.renderAll();
});
$('dtAcct').addEventListener('change', e => { dtAcct = e.target.value; renderDTx(); });
$('dtMonth').addEventListener('change', e => { dtMonth = e.target.value; renderDTx(); });
$('dtCat').addEventListener('change', e => { dtCat = e.target.value; renderDTx(); });
$('dtQ').addEventListener('input', e => { dtQ = e.target.value; renderDTx(); });
$('dmCat').innerHTML = dCatOpts('groceries'); $('dmDate').value = iso(new Date());
$('dmAdd').addEventListener('click', () => {
  const amt = parseFloat($('dmAmt').value), desc = $('dmDesc').value.trim(), date = $('dmDate').value, acct = $('dmAcct').value;
  if (!acct) { $('dmNote').textContent = 'Add an account on the Home tab first.'; return; }
  if (!(amt > 0) || !desc || !date) { $('dmNote').textContent = 'Fill in date, description and amount.'; return; }
  const amount = $('dmIn').checked ? amt : -amt;
  C.dtx.push({ id: 'dm' + Date.now().toString(36), acct, date, desc, amount, balance: null, seq: 0, label: desc, key: desc.toUpperCase(), cat: $('dmCat').value, manual: true });
  C.dtx.sort((a, b) => -dChron(a, b)); $('dmNote').textContent = 'Added.';
  dpersist([date.slice(0, 7)]); $('dmAmt').value = ''; $('dmDesc').value = ''; C.renderAll();
});


/* ----- deposits ----- */
let dEditDep = null;
function renderDDeps() {
  const act = C.dom.deposits.filter(d => !d.closed), cs = act.map(d => depCalc(d));
  const nxt = cs.filter(c => !c.matured).sort((a, b) => a.end.localeCompare(b.end))[0];
  $('ddKpis').innerHTML = [['Put in so far', fRs(cs.reduce((a, c) => a + c.paidIn, 0))], ['Worth now', fRs(cs.reduce((a, c) => a + c.valueNow, 0))], ['Interest to earn', fRs(cs.reduce((a, c) => a + c.totalInt, 0))], ['Next maturity', nxt ? nice(nxt.end) + ' ' + nxt.end.slice(0, 4) : '–']]
    .map(([l, v]) => `<div class="kpi"><div class="l">${l}</div><div class="n" style="font-size:clamp(19px,5vw,24px)">${esc(v)}</div></div>`).join('');
  $('ddList').innerHTML = C.dom.deposits.length ? C.dom.deposits.map(d => {
    const c = depCalc(d);
    const tax = d.tax === 'NRE' ? 'NRE interest is tax-free in India.' : d.tax === 'NRO' ? 'NRO interest: TDS of about 30% plus surcharge and cess from the first rupee.' : c.yearly > 50000 ? `About ${fR(c.yearly)} interest a year. Banks deduct 10% TDS (with PAN) once your interest at one bank passes ₹50,000 a year (₹1 lakh for seniors).` : `About ${fR(c.yearly)} interest a year – under the ₹50,000 TDS limit if it's your only deposit at this bank.`;
    return `<div class="card${d.closed ? ' dim' : ''}"><div class="cardhead"><div><span class="pill p">${esc(d.kind === 'Other' ? 'Savings' : d.kind)}</span> <span class="pill">${esc(d.tax || 'Resident')}</span><h3 style="margin-top:6px">${esc(depName(d))}</h3></div><span class="big" style="font-size:20px;white-space:nowrap">${fR(c.maturity)}</span></div>
      <div class="prog"><b style="width:${(c.done * 100).toFixed(1)}%"></b></div>
      <p class="sub">${d.closed ? 'Closed' : c.matured ? `<b class="neg">Matured on ${nice(c.end)} ${c.end.slice(0, 4)}</b> – renew it or mark closed` : `Matures ${nice(c.end)} ${c.end.slice(0, 4)} · ${c.daysLeft} days left`}</p>
      <div class="facts">${[[d.kind === 'RD' ? 'Monthly instalment' : 'Deposit', fR(d.amt)], ['Rate', (+d.rate).toFixed(2) + '% a year'], [d.kind === 'RD' ? 'Paid in so far' : 'Worth now', fR(d.kind === 'RD' ? c.paidIn : c.valueNow)], [c.payout ? `Interest paid ${d.payout === 'm' ? 'monthly' : 'quarterly'}` : 'Interest at maturity', fR(c.payout || c.totalInt)]].map(([l, v]) => `<div><div class="l">${l}</div><div class="n">${v}</div></div>`).join('')}</div>
      <p class="sub" style="font-size:13px">${esc(tax)}</p>
      <div class="row"><button class="ghost small" data-dep-edit="${esc(d.id)}">Edit</button><button class="ghost small" data-dep-close="${esc(d.id)}">${d.closed ? 'Reopen' : 'Mark closed'}</button><button class="ghost small" data-dep-del="${esc(d.id)}">Delete</button></div></div>`;
  }).join('') : '<div class="card"><p class="empty">No deposits yet</p></div>';
  $('ddBanks').innerHTML = ALLB().map(b => `<option value="${esc(b)}">`).join('');
  depFormKind();
}
function depFormKind() { const k = $('dd_kind').value; $('dd_amtL').textContent = k === 'RD' ? 'Monthly instalment (₹)' : 'Amount deposited (₹)'; $('dd_payoutBox').classList.toggle('hide', k !== 'FD'); }
$('dd_kind').addEventListener('change', depFormKind);
const ddF = ['kind', 'bank', 'name', 'tax', 'amt', 'rate', 'start', 'months', 'days', 'payout'];
function resetDepForm() { dEditDep = null; for (const f of ddF) $('dd_' + f).value = { kind: 'FD', tax: 'Resident', start: iso(new Date()), months: 12, days: 0, payout: 'cum' }[f] ?? ''; $('ddFormT').textContent = 'Add a fixed or recurring deposit'; $('ddCancel').classList.add('hide'); depFormKind(); }
$('ddSave').addEventListener('click', () => {
  const v = f => $('dd_' + f).value.trim(), amt = parseFloat(v('amt')), rate = parseFloat(v('rate')), months = parseInt(v('months'), 10);
  if (!(amt > 0) || !(rate >= 0) || !v('start') || !(months >= 0)) { $('ddNote').textContent = 'Fill in amount, rate, start date and tenure.'; return; }
  const d = { id: dEditDep || 'fd' + Date.now().toString(36), kind: v('kind'), bank: v('bank'), name: v('name'), tax: v('tax'), amt, rate, start: v('start'), months, days: parseInt(v('days'), 10) || 0, payout: v('payout') || 'cum' };
  const old = C.dom.deposits.find(x => x.id === d.id); if (old) Object.assign(old, d); else C.dom.deposits.push(d);
  $('ddNote').textContent = ''; $('ddForm').open = false; resetDepForm(); dpersist([], true); C.renderAll();
});
$('ddCancel').addEventListener('click', () => { resetDepForm(); $('ddForm').open = false; });
$('ddList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.depEdit || b.dataset.depClose || b.dataset.depDel, d = C.dom.deposits.find(x => x.id === id); if (!d) return;
  if (b.dataset.depEdit) { dEditDep = d.id; for (const f of ddF) $('dd_' + f).value = d[f] ?? ''; $('ddFormT').textContent = 'Edit deposit'; $('ddCancel').classList.remove('hide'); depFormKind(); $('ddForm').open = true; $('dd_amt').focus(); return; }
  if (b.dataset.depClose) d.closed = !d.closed;
  if (b.dataset.depDel) C.dom.deposits = C.dom.deposits.filter(x => x !== d);
  dpersist([], true); C.renderAll();
});

/* ----- loans ----- */
let dEditLoan = null; const prepayVal = {};
function renderDLoans() {
  const act = C.dom.loans.filter(l => !l.closed), cs = act.map(l => loanCalc(l));
  const last = cs.map(c => c.bullet ? c.due : c.end).sort().pop();
  $('dlKpis').innerHTML = [['Owed now', fRs(cs.reduce((a, c) => a + c.out, 0))], ['EMIs a month', fR(cs.reduce((a, c) => a + (c.next ? c.emi : 0), 0))], ['Interest still to pay', fRs(cs.reduce((a, c) => a + c.intLeft, 0))], ['Debt-free by', last ? MNAME[+last.slice(5, 7) - 1] + ' ' + last.slice(0, 4) : '–']]
    .map(([l, v]) => `<div class="kpi"><div class="l">${l}</div><div class="n" style="font-size:clamp(19px,5vw,24px)">${esc(v)}</div></div>`).join('');
  $('dlList').innerHTML = C.dom.loans.length ? C.dom.loans.map(L => {
    const c = loanCalc(L), late = c.bullet && pd(c.due) < today();
    const pv = prepayVal[L.id] || '', pp = pv ? loanPrepay(L, c, +pv) : null;
    const facts = c.bullet
      ? [['Principal', fR(L.amt)], ['Interest each month', fR2(c.perMonth)], ['Interest so far', fR(c.accrued)], ['Repay by ' + nice(c.due) + ' ' + c.due.slice(0, 4), fR(c.dueAmt)]]
      : [['EMI', fR2(c.emi)], ['Rate', (+L.rate).toFixed(2) + '% a year'], ['Next EMI', c.next ? nice(c.next) : '–'], ['Last EMI', MNAME[+c.end.slice(5, 7) - 1] + ' ' + c.end.slice(0, 4)], ['Interest paid so far', fR(c.intPaid)], ['Interest still to pay', fR(c.intLeft)]];
    return `<div class="card${L.closed ? ' dim' : ''}"><div class="cardhead"><div><span class="pill p">${esc(L.kind)}</span><h3 style="margin-top:6px">${esc(loanName(L))}${L.name ? ' · ' + esc(L.name) : ''}</h3></div><span class="big" style="font-size:20px;white-space:nowrap">${fR(c.out)}</span></div>
      ${c.bullet ? `<p class="sub">${L.closed ? 'Closed' : late ? `<b class="neg">Due date ${nice(c.due)} has passed</b> – renew or repay, then mark closed` : 'Interest-only: principal and interest are repaid at the end.'}</p>` : `<div class="prog"><b style="width:${(c.k / c.n * 100).toFixed(1)}%"></b></div><p class="sub">${L.closed ? 'Closed' : `${c.k} of ${c.n} EMIs paid · ${fR(c.out)} principal left`}</p>`}
      <div class="facts">${facts.map(([l, v]) => `<div><div class="l">${esc(l)}</div><div class="n">${v}</div></div>`).join('')}</div>
      ${!c.bullet && !L.closed && c.out > 0 ? `<details class="edit"${pv ? ' open' : ''}><summary>What if I prepay?</summary><div class="form" style="margin:10px 0 6px"><div><label for="pp_${esc(L.id)}">One-time extra payment (₹)</label><input id="pp_${esc(L.id)}" data-pp="${esc(L.id)}" type="number" inputmode="decimal" min="0" step="1000" value="${esc(pv)}" placeholder="e.g. 50000"></div></div>
        <p class="sub">${pp ? (pp.cleared ? 'That clears the loan.' : `Keeping the same EMI, you finish <b>${pp.monthsSaved} month${pp.monthsSaved === 1 ? '' : 's'} earlier</b> and save about <b class="pos">${fR(pp.interestSaved)}</b> in interest.`) : 'Type an amount to see months and interest saved.'}</p></details>` : ''}
      <div class="row" style="margin-top:10px"><button class="ghost small" data-ln-edit="${esc(L.id)}">Edit</button><button class="ghost small" data-ln-close="${esc(L.id)}">${L.closed ? 'Reopen' : 'Mark closed'}</button><button class="ghost small" data-ln-del="${esc(L.id)}">Delete</button></div></div>`;
  }).join('') : '<div class="card"><p class="empty">No loans yet</p></div>';
  loanFormKind();
}
function loanFormKind() { const b = $('dl_repay').value === 'bullet'; $('dl_firstL').textContent = b ? 'Loan date' : 'First EMI date'; $('dl_emiBox').classList.toggle('hide', b); $('dl_paidBox').classList.toggle('hide', b); }
$('dl_repay').addEventListener('change', loanFormKind);
$('dl_kind').addEventListener('change', () => { if ($('dl_kind').value === 'Gold loan' && !dEditLoan) { $('dl_repay').value = 'bullet'; $('dl_months').value = 12; loanFormKind(); } });
const dlF = ['kind', 'lender', 'name', 'amt', 'rate', 'months', 'first', 'repay', 'emi', 'paid'];
function resetLoanForm() { dEditLoan = null; for (const f of dlF) $('dl_' + f).value = { kind: 'Home loan', repay: 'emi', months: 240, first: iso(new Date()) }[f] ?? ''; $('dlFormT').textContent = 'Add a loan'; $('dlCancel').classList.add('hide'); loanFormKind(); }
$('dlSave').addEventListener('click', () => {
  const v = f => $('dl_' + f).value.trim(), amt = parseFloat(v('amt')), rate = parseFloat(v('rate')), months = parseInt(v('months'), 10);
  if (!(amt > 0) || !(rate >= 0) || !(months > 0) || !v('first')) { $('dlNote').textContent = 'Fill in amount, rate, tenure and date.'; return; }
  const L = { id: dEditLoan || 'ln' + Date.now().toString(36), kind: v('kind'), lender: v('lender'), name: v('name'), amt, rate, months, first: v('first'), repay: v('repay'), emi: v('emi') === '' ? null : parseFloat(v('emi')), paid: v('paid') };
  const old = C.dom.loans.find(x => x.id === L.id); if (old) Object.assign(old, L); else C.dom.loans.push(L);
  $('dlNote').textContent = ''; $('dlForm').open = false; resetLoanForm(); dpersist([], true); C.renderAll();
});
$('dlCancel').addEventListener('click', () => { resetLoanForm(); $('dlForm').open = false; });
$('dlList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.lnEdit || b.dataset.lnClose || b.dataset.lnDel, L = C.dom.loans.find(x => x.id === id); if (!L) return;
  if (b.dataset.lnEdit) { dEditLoan = L.id; for (const f of dlF) $('dl_' + f).value = L[f] ?? ''; $('dlFormT').textContent = 'Edit loan'; $('dlCancel').classList.remove('hide'); loanFormKind(); $('dlForm').open = true; $('dl_amt').focus(); return; }
  if (b.dataset.lnClose) L.closed = !L.closed;
  if (b.dataset.lnDel) C.dom.loans = C.dom.loans.filter(x => x !== L);
  dpersist([], true); C.renderAll();
});
$('dlList').addEventListener('change', e => { const i = e.target.closest('[data-pp]'); if (!i) return; prepayVal[i.dataset.pp] = i.value; renderDLoans(); const el = $('pp_' + i.dataset.pp); if (el) el.focus(); });

/* ----- import ----- */
// a bank from its IFSC code: the list of Indian banks (logos/in/banks.js, keyed by the code's first 4 letters);
// two keep the names Pocket gave them before that list, so existing accounts don't change name
const IFSC_KEEP = { IDFB: 'IDFC FIRST Bank', IPOS: 'India Post' };
const ifscBank = p => IFSC_KEEP[p] || ((window.POCKET_INBANKS || {})[String(p).toLowerCase()] || [])[0] || '';
function dHeader(text) {
  const T = String(text || '').replace(/\s+/g, ' ');
  const acno = (T.match(/(?:Account|A\/c)\s*(?:Number|No\.?)\s*:?\s*(\d{9,18})/i) || [])[1] || '';
  const ifsc = ((T.match(/IFSC(?:\s*Code)?\s*:?\s*([A-Z]{4}0[A-Z0-9]{6})/i) || [])[1] || '').toUpperCase();
  const branch = (T.match(/Branch(?:\s*Name)?\s*:?\s*([A-Z][A-Za-z .]{2,30}?)\s+(?:IFSC|Account|Customer|Ending|Opening|MICR|Total|Address|Post|Product|Email|Branch)/) || [])[1] || '';
  const ty = (T.match(/Account Type\s*:?\s*([A-Za-z]+)/i) || [])[1] || '';
  const type = /\bNRE\b/.test(T) ? 'NRE' : /\bNRO\b/.test(T) ? 'NRO' : /current/i.test(ty) ? 'Current' : 'Savings';
  const holder = ((T.match(/(?:A\/C|Account)\s*Holder\s*Name\s*:?\s*([A-Z][A-Z .]{2,40}?)\s+(?:Bank|Address|IFSC|Branch|Account|Customer)\b/) || [])[1] || '').replace(/\s+/g, ' ').trim();
  const branchCode = (T.match(/Branch\s*Code\s*:?\s*(\d{3,6})/i) || [])[1] || '';
  return { last4: acno.slice(-4), acctNo: acno, holder, branchCode, ifsc, branch: titleCase(branch), type, bank: ifscBank(ifsc.slice(0, 4)) };
}
// A statement period written in the file ("Statement Period 01-11-2026 to 30-11-2026", "07-Jun-25 to 06-Jul-25"), any bank
C.periodIn = text => {
  const D = String.raw`\d{1,2}[\/.\- ](?:\d{1,2}|[A-Za-z]{3,9})[\/.\- ]\d{2,4}|\d{4}-\d{2}-\d{2}`, re = new RegExp(`(${D})\\s*(?:to|till|until|-|–|—)\\s*(${D})`, 'i');
  const m = String(text || '').replace(/\s+/g, ' ').match(re), a = m && dParseDate(m[1]), b = m && dParseDate(m[2]);
  return a && b && a <= b ? [a, b] : null;
};
// What Save statement needs from a statement Pocket reads as rows (Indian banks, and any statement with dated rows):
// the account from its header, the period it states (else its first and last row), and its figures
C.dStmtInfo = lines => {
  const P = dParseTextRows(lines); if (!P || !P.rows.length) return null;
  const H = dHeader(lines.slice(0, 60).join(' ')), per = C.periodIn(lines.slice(0, 80).join(' ')), R = P.rows, z = R[R.length - 1], r2 = v => Math.round(v * 100) / 100;
  return { bank: H.bank || '', type: `${H.type || 'Savings'} Account`, last4: H.last4, holder: H.holder, from: per ? per[0] : R[0].date, to: per ? per[1] : z.date,
    opening: P.opening ?? (R[0].balance != null ? r2(R[0].balance - R[0].amount) : null), closing: z.balance, credits: r2(R.filter(r => r.amount > 0).reduce((a, r) => a + r.amount, 0)),
    debits: r2(R.filter(r => r.amount < 0).reduce((a, r) => a - r.amount, 0)), sure: !!(per && H.last4) };
};
async function dImportFile(file, password) {
  const log = $('dImpLog'), box = document.createElement('div'); box.className = 'alert warn'; box.innerHTML = `<b>${esc(file.name)}</b>Reading…`; log.prepend(box);
  let acct = acctById($('dImpAcct').value), parsed = null, headText = '', created = false;
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44) {
      let pages;
      try { pages = await pdfLines(buf, password); }
      catch (e) { if (e && e.name === 'PasswordException') { if (window.upPill.locked(file)) box.remove(); else { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>This PDF is password-protected. Add it with the upload button to enter the password.`; } return; } throw e; }
      const lines = pages.flat().map(l => l.items.map(i => i.s).join(' ')); headText = lines.slice(0, 60).join(' ');
      parsed = dParseTextRows(lines);
    } else if ((buf[0] === 0x50 && buf[1] === 0x4b) || (buf[0] === 0xd0 && buf[1] === 0xcf)) {
      if (buf[0] === 0xd0) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>This is an old Excel (.xls) file. Download the statement as .xlsx, PDF or CSV instead.`; return; }
      const grid = await xlsxGrid(buf); headText = grid.slice(0, 25).map(r => r.join(' ')).join(' ');
      parsed = dParseTable(grid);
    } else {
      const text = new TextDecoder().decode(buf); headText = text.slice(0, 4000);
      parsed = dParseTable(text); if (!parsed || !parsed.rows.length) parsed = dParseTextRows(text.split(/\r?\n/));
    }
  } catch (e) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Couldn't open this file. Download the statement again from net banking as PDF or CSV.`; return; }
  if (!parsed || !parsed.rows.length) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>No transactions found. If it's a scanned PDF, download the e-statement from net banking instead, or send it to Claude in chat so the app can learn this layout.`; return; }
  const H = dHeader(headText);
  if (H.last4) {
    const same = C.dom.accounts.find(a => a.last4 === H.last4);
    if (same) { acct = same; for (const k of ['acctNo', 'holder', 'branchCode', 'branch', 'ifsc']) if (!acct[k] && H[k]) acct[k] = H[k]; }
    else if (acct && !acct.last4) Object.assign(acct, { last4: H.last4, ifsc: acct.ifsc || H.ifsc, branch: acct.branch || H.branch });
    else { acct = { id: 'a' + Date.now().toString(36), bank: H.bank || 'Bank', nick: '', type: H.type, last4: H.last4, ifsc: H.ifsc, branch: H.branch, acctNo: H.acctNo, holder: H.holder, branchCode: H.branchCode, status: 'Open', balance: null, asOf: '', minAmb: null }; C.dom.accounts.push(acct); created = true; }
  }
  if (!acct) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Couldn't tell which account this is. Add the account on the Home tab, choose it above and add the file again.`; return; }
  const have = new Set(C.dtx.map(t => t.id)), seen = {}, ms = new Set(); let added = 0;
  // The same statement as PDF and as Excel (or two that overlap) reads a little differently: one movement is still kept once (same.js)
  const bankRows = C.dtx.filter(t => !t.manual && t.acct === acct.id), imp = hashId(file.name + '|' + Date.now());
  parsed.rows.forEach((r, i) => {
    const k = ['D', acct.id, r.date, r.amount, r.balance, r.desc].join('|'); seen[k] = (seen[k] || 0) + 1;
    const id = hashId(k + '|' + seen[k]); if (have.has(id)) return;
    const twin = bankRows.find(t => t.imp !== imp && window.__same.sameMove(t, r));
    if (twin) { // already saved from the other file: keep the fuller wording of the two
      if (String(r.desc).length > String(twin.desc).length) { const d = dDescribe(r.desc, r.amount); Object.assign(twin, { desc: r.desc, label: d.label, key: d.key }); ms.add(twin.date.slice(0, 7)); }
      return;
    }
    const d = dDescribe(r.desc, r.amount);
    C.dtx.push({ id, imp, acct: acct.id, date: r.date, desc: r.desc, amount: r.amount, balance: r.balance, seq: i, label: d.label, key: d.key, cat: C.dom.rules[d.key] || d.cat });
    have.add(id); added++; ms.add(r.date.slice(0, 7));
  });
  C.dtx.sort((a, b) => -dChron(a, b));
  // the balance where the statement's chain ends, known up to the last day it covers (shared rule: newest figure wins)
  const lastB = window.__same.chainEnd(parsed.rows), cov = parsed.to && lastB && parsed.to > lastB.date ? parsed.to : lastB && lastB.date;
  if (lastB && window.__same.newer({ asOf: cov, at: Date.now() }, { asOf: acct.asOf, at: acct.balAt })) { acct.balance = lastB.balance; acct.asOf = cov; acct.balAt = Date.now(); }
  const from = parsed.rows[0].date, to = parsed.rows[parsed.rows.length - 1].date;
  C.dom.imports = C.dom.imports.filter(x => !(x.acct === acct.id && x.from === from && x.to === to));
  C.dom.imports.unshift({ acct: acct.id, name: file.name, from, to, n: parsed.rows.length, at: iso(new Date()) });
  { // a hand-added or SMS entry on this account is dropped once the statement shows the same amount within 3 days
    const used = new Set(), gone = new Map(), dd = (a, b) => Math.abs(new Date(a) - new Date(b)) / 864e5;
    for (const m of C.dtx.filter(t => t.manual && t.acct === acct.id && !t.apart)) {
      const b = C.dtx.find(t => !t.manual && t.acct === acct.id && !used.has(t.id) && Math.abs(t.amount - m.amount) < 0.005 && dd(t.date, m.date) <= (m.sms ? 7 : 3));
      if (b) { used.add(b.id); gone.set(m.id, b.id); if (m.sms && !b.note) b.note = 'Matched your SMS'; ms.add(m.date.slice(0, 7)); }
    }
    // folded into the statement row it matched: every link to the entry moves with it (C.archive)
    if (gone.size) { for (const t of C.dtx) if (gone.has(t.id)) C.archive('dtx', t, gone.get(t.id), 'Your entry, now on the statement'); C.dtx = C.dtx.filter(t => !gone.has(t.id)); }
  }
  dpersist([...ms], true);
  const ok = parsed.withBal > 0 && parsed.checked === parsed.withBal, bad = parsed.withBal - parsed.checked;
  box.className = 'alert ' + (ok ? 'ok' : 'warn');
  box.innerHTML = `<b>${esc(file.name)}</b>${created ? 'New account added from the statement: ' : ''}${esc(acctName(acct))}, ${nice(from)} – ${nice(to)} ${to.slice(0, 4)}: ${parsed.rows.length} transactions read, ${added} new${added < parsed.rows.length ? ` (${parsed.rows.length - added} already saved)` : ''}.`
    + (parsed.withBal ? (ok ? '<br>Running balance checks out on every row.' : `<br><span class="neg">${bad} row${bad === 1 ? '' : 's'} didn't match the running balance – check them on the Activity tab (⇅ swaps in/out).</span>`) : '<br>No running balance in this file, so money in vs out was read from the wording – check the Activity tab.');
  if (ms.size) { const m = [...ms].sort().pop(); dtMonth = m; }
  C.renderAll();
}
const ddrop = $('dDrop');
ddrop.addEventListener('click', () => $('dPick').click());
ddrop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('dPick').click(); } });
$('dPick').addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; C.autoBackup && C.autoBackup('upload'); const tgt = window.__upTarget && window.__upTarget.isConnected ? window.__upTarget : $('dDrop'); window.__upTarget = null; await window.upPill.run(tgt, fs, (f, pw) => dImportFile(f, pw), 'dImpLog'); });
['dragenter', 'dragover'].forEach(t => ddrop.addEventListener(t, e => { e.preventDefault(); ddrop.classList.add('on'); }));
['dragleave', 'drop'].forEach(t => ddrop.addEventListener(t, e => { e.preventDefault(); ddrop.classList.remove('on'); }));
ddrop.addEventListener('drop', async e => { await window.upPill.run($('dDrop'), [...e.dataTransfer.files], (f, pw) => dImportFile(f, pw), 'dImpLog'); });
function renderDImports() {
  const sel = $('dImpAcct').value;
  $('dImpAcct').innerHTML = C.dom.accounts.length ? acctOpts(sel || C.dom.accounts[0].id) : '<option value="">New account (read from the statement)</option>';
  { const none = !C.dom.imports.length && !C.settings.imports.length; $('stAdded').classList.toggle('hide', none); }
  $('dImports').innerHTML = C.dom.imports.length ? C.dom.imports.map(i => `<div class="item"><span style="flex:1">${esc(acctName(acctById(i.acct)))}<span class="raw">${esc(i.name)} · ${nice(i.from)} – ${nice(i.to)} ${i.to.slice(0, 4)}</span></span><span class="a">${i.n} rows</span></div>`).join('') : '<p class="empty">Nothing added yet.</p>';
}
$('dWipe').addEventListener('click', async () => {
  const ms = dMonths(); C.dom = dblank(); C.dtx = []; C.rebaseRows(); // erasing India data is meant
  if (C.mode === 'cloud') { const col = C.db.collection('data/users/' + C.uid); try { await Promise.all(ms.map(m => col.doc('dtx-' + m).delete()).concat(col.doc('domestic').delete())); } catch (e) {} setSave('Indian bank data deleted'); }
  else lsSave();
  C.renderAll();
});
function renderDom() { renderDHome(); renderDTx(); renderDDeps(); renderDLoans(); renderDImports(); }
resetDepForm(); resetLoanForm();
document.addEventListener('click', e => { if (e.target.closest('[data-dq]')) { show('d-activity'); try { history.replaceState(null, '', '#d-activity'); } catch (er) {} $('dManual').open = true; $('dmDesc').focus(); } });

C.addDom = (amt, note, inc, opt = {}) => {
  const a = opt.acct === 'cash' ? { id: 'cash' } : acctById(opt.acct) || C.dom.accounts[0]; if (!a) return 'Add an Indian bank account first, or choose Cash.';
  const date = opt.date || iso(new Date()), amount = inc ? amt : -amt, d = dDescribe(note, amount);
  // The same purchase already here (bank statement, SMS or typed in)? Count it once.
  const kind = opt.sms ? 'sms' : opt.via ? 'sc' : 'hand';
  if (a.id !== 'cash' && !opt.force) {
    const ks = t => t.manual ? new Set([t.sms ? 'sms' : String(t.id).startsWith('sc') ? 'sc' : 'hand', ...(t.ks || [])]) : new Set(Object.keys(t.mm || {}));
    const day = s => new Date(s + 'T00:00:00').getTime();
    const hit = C.dtx.filter(t => t.acct === a.id && !t.sep && Math.round(t.amount * 100) === Math.round(amount * 100) && Math.abs(day(t.date) - day(date)) <= 3 * 864e5 && !ks(t).has(kind))
      .sort((x, y) => (x.manual ? 1 : 0) - (y.manual ? 1 : 0) || Math.abs(day(x.date) - day(date)) - Math.abs(day(y.date) - day(date)))[0];
    if (hit) {
      if (hit.manual) { hit.ks = [...new Set([...(hit.ks || []), kind])]; if (kind === 'hand') { hit.label = hit.desc = note; hit.key = note.toUpperCase(); } if (date < hit.date) hit.date = date; }
      else { (hit.mm ||= {})[kind] = opt.id || 'x' + Date.now().toString(36); if (kind === 'hand') hit.note = note; }
      dpersist([hit.date.slice(0, 7)], true); C.renderAll(); return '';
    }
  }
  C.dtx.push({ ...(opt.force ? { sep: true } : {}), id: opt.id || 'dm' + Date.now().toString(36), at: Date.now(), acct: a.id, date, desc: note, amount, balance: null, seq: 0, label: note, key: note.toUpperCase(), cat: d.cat, manual: true, ...(opt.sms ? { sms: true } : {}) });
  C.dtx.sort((x, y) => -dChron(x, y)); dpersist([date.slice(0, 7)]); C.renderAll(); return '';
};
C.renderDom = renderDom; C.renderHub = renderHub; C.dUpcoming = dUpcoming;

/* ----- Accounts tab: every account, card and wallet, grouped by country ----- */
const aed = v => C.ui.amount(v, 'AED');
const inr = v => C.ui.amount(v, 'INR');
const chev = '<svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg>';
const row = (...a) => C.ui.row(...a);
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const thisM = () => iso(new Date()).slice(0, 7);
const isCash = t => t.src === 'Manual' && (!t.paid || t.paid === 'cash');
function renderAccounts({ I, D, TB, W, tbOk, ccOut, ccAv, aeRows, obRows, obBank = '', obCard = '', inRows }) {
  const box = $('accBody'); if (!box) return;
  const cards = C.settings.cards;
  const ccRow = cards.length ? row('data-ovgo="crd"', C.tile('Emirates NBD', 'card'), C.placeName('Emirates NBD', 'card'), `${cards[0].last4 ? '••' + esc(cards[0].last4) : ''}${ccAv != null ? (cards[0].last4 ? ' · ' : '') + fmt0(ccAv) + ' available' : ''}`, aed(-ccOut)) : '';
  const tbRow = tbOk ? row('data-go="tabby" data-tbmode="card"', C.tile('Tabby', 'card'), C.placeName('Tabby', 'card'), TB.owed ? `Owes ${C.fmtH(TB.owed)}${TB.next ? ' · due ' + nice(TB.next.date) : ''}` : 'Nothing owed', aed(-(TB.owed || 0)))
    : row('data-go="tabby" data-tbmode="card"', C.tile('Tabby', 'card'), C.placeName('Tabby', 'card'), 'Add your limit from the Tabby app', '<small>Set up</small>');
  const tkRow = W.tbCash != null ? row('data-go="tabby" data-tbmode="cash"', C.tile('Tabby', 'wallet'), C.placeName('Tabby', 'wallet'), W.tbCashAsOf ? 'Updated ' + nice(W.tbCashAsOf) : 'Balance', aed(W.tbCash)) : '';
  const cm = thisM(), cash = C.tx.filter(t => isCash(t) && t.date.startsWith(cm));
  const cashOut = cash.reduce((a, t) => a + (t.amount < 0 ? -t.amount : 0), 0);
  const inHand = C.tx.filter(isCash).reduce((a, t) => a + t.amount, 0);
  const cashRow = C.cashRow('AE', 'AED');
  const enbd = aeRows; // only banks you added; "Add an account" is under each country
  const LG = ledger(), aeNet = LG.AE.net;
  const deps = C.dom.deposits.filter(d => !d.closed);
  const depRow = deps.length ? row('data-go="d-deposits"', C.tile('', 'deposit'), 'Fixed Deposits', `${deps.length} running`, inr(D.dep)) : '';
  const inBody = inRows;
  const dCash = C.dtx.filter(t => t.acct === 'cash'), dHand = dCash.reduce((a, t) => a + t.amount, 0);
  const dOut = dCash.filter(t => t.date.startsWith(cm) && t.amount < 0).reduce((a, t) => a - t.amount, 0);
  const inCash = C.cashRow('IN', 'INR');
  const ae = `<div class="hcard"><div class="acc-h"><span><span aria-hidden="true">🇦🇪</span> UAE</span><span class="acc-net">Net worth <b class="${aeNet < 0 ? 'neg' : ''}">${aeNet < 0 ? '−' : ''}${C.MH(Math.abs(aeNet), 'AED', 0)}</b></span></div>
      <h3 class="acc-sub">Bank</h3>${enbd}${ccRow}${obRows}
      <h3 class="acc-sub">Tabby</h3>${tbRow}${tkRow}
      <h3 class="acc-sub">Cash</h3>${cashRow}</div>`;
  const ind = `<div class="hcard"><div class="acc-h"><span><span aria-hidden="true">🇮🇳</span> India</span><span class="acc-net">Net worth <b class="${LG.IN.net < 0 ? 'neg' : ''}">${fRs(LG.IN.net)}</b></span></div>
      <h3 class="acc-sub">Bank</h3>${inBody}${depRow}
      <h3 class="acc-sub">Cash</h3>${inCash}</div>`;
  // One set of categories everywhere: Banks · Cards · Wallet · Bank EMI · Pay later · Cash
  const loanRows = C.dom.loans.filter(l => !l.closed).map(L => { const c = loanCalc(L); return c.done ? '' : row('data-go="d-loans"', C.tile(L.bank || L.lender || '', 'loan'), loanName(L), c.bullet ? 'Repay by ' + nice(c.due) : `EMI ${fR(c.emi)} · ${c.k} of ${c.n} paid`, inr(-c.out)); }).join('');
  const parts = {
    AE: { banks: enbd + obBank, cards: ccRow + (tbOk || C.settings.tabby ? tbRow : '') + obCard, wallet: tkRow, cash: cashRow, net: aeNet, cur: 'AED' },
    IN: { banks: inBody + depRow, emiExtra: loanRows, cash: inCash, net: LG.IN.net, cur: 'INR' }
  };
  if (C.worldAccounts) C.worldAccounts({ ae, ind, parts }); // the Accounts page (world.js, which loads after this file and draws it then)
}

/* ----- EMIs tab: pay-later plans and card instalments (UAE) and loans (India) ----- */
function renderEmis(D) {
  const box = $('emiBody'); if (!box) return;
  if (C.renderInstalments) C.renderInstalments(box);
}

/* ----- Activity tab: every transaction, newest first ----- */
let actKind = 'all', actAcct = '', actMonth = '', actLimit = 30, seenRegion = ''; // 30 rows, then Show more
// one icon per category, for every country
for (const [k, v] of Object.entries(DCI)) if (!(k in C.CI)) C.CI[k] = v; // India's categories join the one icon map
let actCache = null, actVer = -1;
function actItems() { if (actVer === C.dataVer && actCache) return actCache; actVer = C.dataVer; return (actCache = actItems0()); }
function actItems0() {
  const out = [], ae = C.CAT, add = (x, cat, cmap) => out.push({ ...x, c: (cmap[cat] || cmap.other || {}).name || 'Other', col: (cmap[cat] || cmap.other || {}).color, cat });
  for (const t of C.tx) { const cash = isCash(t), card = !cash && (t.paid === 'card' || t.onCard);
    add({ id: t.id, note: t.note, shop: t.shop, label0: t.label0, desc: t.desc, attr: `data-txid="${esc(t.id)}"`, d: t.date, t: t.label || t.desc, w: cash ? C.placeName('', 'cash') : card ? C.placeName('Emirates NBD', 'card') : C.placeName('Emirates NBD', 'current'), acct: cash ? 'cash:AE' : card ? 'enbd-card' : 'enbd-acct', a: t.amount, cur: 'AED', k: cash ? 'cash' : 'uae' }, t.cat, ae); }
  for (const t of (C.settings.tabby && C.settings.tabby.tx) || [])
    add({ id: t.id, attr: `data-tbedit="${esc(t.id)}"`, d: t.date, t: t.mer, w: C.placeName('Tabby', 'card'), acct: 'tabby-card', a: t.refund ? t.amt : -t.amt, cur: 'AED', k: 'tabby' }, t.cat, ae);
  const bank = Object.fromEntries(C.dom.accounts.map(a => [a.id, C.placeName(a.bank, 'savings', C.acctProduct(a.type))]));
  for (const t of C.dtx) add({ id: t.id, shop: t.shop, label0: t.label0, desc: t.desc, attr: `data-dtx="${esc(t.id)}"`, d: t.date, t: t.label || t.desc, w: t.acct === 'cash' ? C.placeName('', 'cash') : bank[t.acct] || 'India', acct: t.acct === 'cash' ? 'cash:IN' : 'in:' + t.acct, a: t.amount, cur: 'INR', k: t.acct === 'cash' ? 'cash' : 'india' }, t.cat, DCAT);
  if (C.worldActItems) for (const x of C.worldActItems()) out.push({ ...x, attr: x.attr || `data-go="${esc(x.go || 'accounts')}"`, col: (C.CATM[x.cat] || [])[2] });
  return out;
}
// money sent home is one move: the AED leaving and the rupees arriving show as one line (paired by the linker, watch.js)
function pairHome(list) {
  const by = new Map(list.map(x => [x.id, x])), used = new Set();
  const out = [];
  for (const x of list) { if (used.has(x)) continue; const l = x.cat === 'remit' && x.a < 0 && C.linkOf && C.linkOf(x.id), m = l && l.to === 'home' && by.get(l.ref); if (m) { used.add(m); out.push({ ...x, sub: `${x.w} → ${m.w}`, pair: m }); } else out.push(x); } // a copy: the shared rows stay as they are
  return out.filter(x => !used.has(x));
}
// accounts the Activity can be narrowed to, in the order they were filtered by country
function actAccounts(list) { const m = new Map(); for (const x of list) if (x.acct && !m.has(x.acct)) m.set(x.acct, x.w.split(' → ')[0] + (/^cash:/.test(x.acct) ? ` · ${x.acct === 'cash:AE' ? 'UAE' : x.acct === 'cash:IN' ? 'India' : x.acct.slice(5)}` : '')); return [...m]; }
C.actItems = () => actItems();
// every bank account's balance now, for any country: what Watch uses to look ahead
C.bankNow = () => { const out = []; try { const I = intlTotals(); if (I.has) out.push({ name: C.placeName('Emirates NBD', 'current'), acct: 'enbd-acct', country: 'AE', cur: 'AED', v: I.bal }); } catch (e) {}
  for (const a of C.dom.accounts || []) out.push({ name: a.bank || 'Bank', acct: 'in:' + a.id, country: 'IN', cur: 'INR', v: acctBalNow(a) || 0 });
  return out.concat(C.worldBanksNow ? C.worldBanksNow() : []); };
// what Activity is showing now, for Insight
C.actScope = () => { const k = actKind, a = actAcct; const name = a ? (actAccounts(actItems()).find(([x]) => x === a) || [, 'Account'])[1] : k === 'all' ? 'Everything' : k === 'uae' ? 'UAE' : k === 'india' ? 'India' : k.startsWith('w:') ? k.slice(2) : k;
  return { name, kind: k, acct: a, f: x => (k === 'all' || x.k === k || (k === 'uae' && x.cur === 'AED' && !String(x.k).startsWith('w:')) || (k === 'india' && x.cur === 'INR' && !String(x.k).startsWith('w:'))) && (!a || x.acct === a) }; };
C.dSelAcct = () => dSel || (C.dom.accounts[0] || {}).id || '';
C.openActivity = (kind, acct, o = {}) => { actKind = kind || 'all'; actAcct = acct || ''; actLimit = 30; actMonth = o.month || ''; $('actQ').value = o.q || ''; show('activity'); try { history.replaceState(null, '', '#activity'); } catch (er) {} renderActivity(); };
function renderActivity() {
  const box = $('actBody'); if (!box) return;
  if (C.region && C.regionReady() && seenRegion !== C.region()) { if (seenRegion && !actAcct) actKind = C.actOfRegion(C.region()); seenRegion = C.region(); } // a country picked on another page shows here too; All stays until then
  if (C.worldActSeg) { const v = C.worldActSeg($('actSeg'), actKind); if (v !== actKind) actKind = v; }
  else document.querySelectorAll('#actSeg [data-act]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.act === actKind)));
  const q = ($('actQ').value || '').trim().toLowerCase();
  const byKind = actItems().filter(x => actKind === 'all' || x.k === actKind || (actKind === 'uae' && x.cur === 'AED' && !String(x.k).startsWith('w:')) || (actKind === 'india' && x.cur === 'INR' && !String(x.k).startsWith('w:')) || (actKind === 'cash' && x.w === 'Cash'));
  const accts = actAccounts(byKind.sort((a, b) => b.d.localeCompare(a.d)));
  if (actAcct && !accts.some(([k]) => k === actAcct)) actAcct = '';
  let pick = $('actAcct'); if (!pick) { pick = document.createElement('select'); pick.id = 'actAcct'; pick.className = 'act-acct'; pick.setAttribute('aria-label', 'Account'); box.before(pick); pick.addEventListener('change', () => { actAcct = pick.value; actLimit = 30; renderActivity(); }); }
  pick.innerHTML = `<option value="">All accounts</option>` + accts.map(([k, n]) => `<option value="${esc(k)}"${k === actAcct ? ' selected' : ''}>${esc(n)}</option>`).join('');
  pick.hidden = accts.length < 2;
  // month, and money in / out for what's shown
  let mp = $('actMonth'); if (!mp) { mp = document.createElement('select'); mp.id = 'actMonth'; mp.className = 'act-acct'; mp.setAttribute('aria-label', 'Month'); pick.after(mp); mp.addEventListener('change', () => { actMonth = mp.value; actLimit = 30; renderActivity(); }); }
  const months = [...new Set(byKind.map(x => x.d.slice(0, 7)))].sort().reverse();
  mp.innerHTML = `<option value="">All months</option>` + months.map(m => `<option value="${m}"${m === actMonth ? ' selected' : ''}>${monthLabel(m)}</option>`).join('');
  let list = byKind.filter(x => (!actAcct || x.acct === actAcct) && (!actMonth || x.d.startsWith(actMonth)));
  if (!actAcct) list = pairHome(list);
  list = list.filter(x => !q || (x.t + ' ' + x.c + ' ' + x.w + ' ' + (x.note || '') + ' ' + (x.shop || '') + ' ' + Math.abs(x.a).toFixed(2)).toLowerCase().includes(q));
  if (!list.length) { box.innerHTML = `<div class="hcard"><p class="empty" style="text-align:left;padding:4px 0">${q ? 'Nothing matches' : 'No transactions yet'}</p></div>`; return; }
  // a month's in and out, by the app's one counting rule (count.js), per currency; no month chosen, no all-time sum
  let totals = '';
  if (actMonth && C.tally) {
    const shown = byKind.filter(x => (!actAcct || x.acct === actAcct) && (!q || (x.t + ' ' + x.c + ' ' + x.w + ' ' + (x.note || '') + ' ' + (x.shop || '')).toLowerCase().includes(q))), accts = new Set(shown.map(x => x.acct)), curs = [...new Set(shown.map(x => x.cur))];
    totals = `<div class="act-tot">${curs.map(c => { const T = C.tally(shown.filter(x => x.cur === c), actMonth + '-01', actMonth + '-31', a => accts.has(a)); return T.I || T.O ? `<span>In <b class="pos">${C.ui.money(T.I, c)}</b></span><span>Out <b>${C.ui.money(T.O, c)}</b></span>` : ''; }).join('')}</div>`;
  }
  const t0 = iso(new Date()), y = new Date(); y.setDate(y.getDate() - 1); const t1 = iso(y);
  const dayName = d => d === t0 ? 'Today' : d === t1 ? 'Yesterday' : nice(d) + (d.slice(0, 4) !== t0.slice(0, 4) ? ' ' + d.slice(0, 4) : '');
  let html = '', last = ''; const SR = C.sendRates ? C.sendRates() : null; // the rate you got when sending home, above or below your average
  for (const x of list.slice(0, actLimit)) {
    if (x.d !== last) { if (last) html += '</div>'; html += `<h3 class="gh">${esc(dayName(x.d))}</h3><div class="hcard act-day">`; last = x.d; }
    // the same row as every other list in Pocket; on one account's list the line under shows the category instead
    const rt = SR && SR.by[x.id] ? ` · ${SR.by[x.id].toFixed(2)} per ${SR.from}${SR.by[x.id] >= SR.avg ? ' ▲' : ' ▼'}` : '';
    html += C.ui.tx({ attr: x.attr, cat: x.cat, color: x.col, title: String(x.t || ''), sub: esc((C.linkLabel && C.linkLabel(x.id)) || (x.sub || x.c) + rt), v: x.a, cur: x.cur }); // under the name: its category (the account is the filter above)
  }
  html = totals + html + '</div>';
  if (list.length > actLimit) html += `<button class="ghost act-more" id="actMore">Show more (${list.length - actLimit} left)</button>`;
  box.innerHTML = html;
}
document.addEventListener('click', e => {
  const k = e.target.closest('[data-act]');
  if (k && k.closest('#actSeg,.act-seg')) { actKind = k.dataset.act; actAcct = ''; actLimit = 30; const r = C.regionOfAct(actKind); if (r) { seenRegion = r; C.setRegion(r, true); } else renderActivity(); return; } // a country here is the app's country
  // a row elsewhere (Cash in hand, Tabby…) opens Activity on that account
  if (k) { const c = (k.closest('[data-c]') || {}).dataset?.c || 'AE', v = k.dataset.act; C.openActivity('all', v === 'cash' ? 'cash:' + c : v === 'tabby' ? 'tabby-card' : ''); return; }
  if (e.target.closest('#actMore')) { actLimit += 60; renderActivity(); }
});
$('actQ').addEventListener('input', () => { actLimit = 30; renderActivity(); });
$('actSearch').addEventListener('submit', e => { e.preventDefault(); $('actQ').blur(); });

/* ----- Tabby card + cash (typed in) ----- */
document.addEventListener('click', e => {
  const w = e.target.closest('[data-wallet]'); if (!w || e.target.closest('[data-eye]')) return;
  const W = C.dom.wallet || {};
  $('tbL4').value = W.tbL4 || ''; $('tbLimit').value = W.tbLimit ?? ''; $('tbAvail').value = W.tbAvail ?? ''; $('tbCash').value = W.tbCash ?? '';
  // one thing at a time: the card's figures, or Tabby Cash's balance
  const m = w.dataset.wallet === 'cash' ? 'cash' : 'card'; $('walletDlg').dataset.m = m; $('tbWT').textContent = m === 'cash' ? 'Tabby Cash' : 'Tabby Card';
  $('walletDlg').showModal();
  setTimeout(() => (m === 'cash' ? $('tbCash') : $('tbLimit')).focus(), 50);
});
$('walletDlg').addEventListener('close', () => {
  if ($('walletDlg').returnValue !== 'save') return;
  const num = id => { const v = $(id).value.trim(); return v === '' ? null : Math.max(0, parseFloat(v)); };
  const old = C.dom.wallet || {}, W = { ...old, tbL4: ($('tbL4').value.match(/\d{4}/) || [''])[0], tbLimit: num('tbLimit'), tbAvail: num('tbAvail'), tbCash: num('tbCash') };
  const now = new Date().toISOString();
  if (W.tbAvail !== old.tbAvail || W.tbLimit !== old.tbLimit) { W.tbAsOf = now; W.tbOwedAt = C.tabbyNow ? C.tabbyNow().owed : null; } // from here, "available" moves with what you owe
  if (W.tbCash !== old.tbCash) W.tbCashAsOf = iso(new Date());
  if (W.tbLimit != null && W.tbAvail != null && W.tbAvail > W.tbLimit) W.tbAvail = W.tbLimit;
  C.dom.wallet = W; dpersist([], true); renderHub(); if (C.renderTabby) C.renderTabby();
});

/* ----- details pasted from Claude: { inAcct: { match: { bank, last4 }, set: {...} } } ----- */
function importClaude(text) {
  const raw = String(text || '').trim().replace(/^.*#(acct|tabby)=/, '');
  let j; try { j = JSON.parse(raw); } catch (e) { try { j = JSON.parse(decodeURIComponent(escape(atob(raw.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (er) { return 'That doesn’t look like details from Claude.'; } }
  if (j && (j.stmts || j.tx) && C.importTabby) return C.importTabby(JSON.stringify(j));
  if (!j || !j.inAcct) return 'That doesn’t look like details from Claude.';
  const { match = {}, set = {} } = j.inAcct;
  let a = C.dom.accounts.find(x => C.holds(x, match.last4)) || C.dom.accounts.find(x => x.bank === match.bank && C.dom.accounts.filter(y => y.bank === match.bank).length === 1);
  const isNew = !a; if (!a) { a = { id: 'a' + Date.now().toString(36), bank: match.bank, last4: match.last4 || '' }; C.dom.accounts.push(a); }
  Object.assign(a, set); dSel = a.id; try { localStorage.setItem('sc.dacct', dSel); } catch (e) {}
  dpersist([], true); C.renderAll();
  return `${isNew ? 'Added' : 'Updated'} ${a.bank}${a.last4 ? ' ••' + a.last4 : ''}.`;
}
$('clGo').addEventListener('click', () => { $('clMsg').textContent = importClaude($('clPaste').value); if (/^(Added|Updated)/.test($('clMsg').textContent)) $('clPaste').value = ''; });


/* ----- Statements page: download every account and card as one Excel file ----- */
let stRng = 'm';
function stSources() {
  const out = [];
  const cards = C.settings.cards || [];
  if (C.tx.some(t => !t.onCard && t.src !== 'Manual')) out.push({ id: 'enbd', name: C.placeName('Emirates NBD', 'current'), cur: 'AED' });
  for (const c of cards.length ? cards : C.tx.some(t => t.onCard) ? [{ last4: '' }] : []) out.push({ id: 'cc:' + (c.last4 || ''), name: 'ENBD credit card' + (c.last4 ? ' ' + c.last4 : ''), cur: 'AED' });
  if ((C.settings.tabby && C.settings.tabby.tx || []).length) out.push({ id: 'tabby', name: 'Tabby Card', cur: 'AED' });
  if (C.tx.some(isCash)) out.push({ id: 'cash', name: 'Cash (UAE)', cur: 'AED' });
  if (C.settings.plans.length || C.dom.loans.length) out.push({ id: 'emis', name: 'EMIs & plans', cur: '' });
  for (const a of C.dom.accounts) out.push({ id: 'in:' + a.id, name: acctName(a), cur: 'INR' });
  if (C.dtx.some(t => t.acct === 'cash')) out.push({ id: 'in:cash', name: 'Cash (India)', cur: 'INR' });
  return out;
}
let stOff = new Set();
function stPeriod() {
  const t = new Date(), to = iso(t);
  if (stRng === 'c') return [$('stFrom').value || to.slice(0, 8) + '01', $('stTo').value || to];
  if (stRng === 'm') return [to.slice(0, 8) + '01', to];
  const f = new Date(t.getFullYear(), t.getMonth() - (+stRng - 1), 1); return [iso(f), to];
}
function renderStatements() {
  if (!$('stAccts')) return;
  document.querySelectorAll('#stRange [data-rng]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.rng === stRng)));
  $('stDates').classList.toggle('hide', stRng !== 'c');
  const src = stSources();
  $('stAccts').innerHTML = src.length ? src.map(x => `<label class="st-chk"><input type="checkbox" data-st="${esc(x.id)}" ${stOff.has(x.id) ? '' : 'checked'}><span>${esc(x.name)}</span>${x.cur ? `<small>${x.cur}</small>` : ''}</label>`).join('')
    : '<p class="sub">Nothing to download yet. Add a statement below first.</p>';
  $('stDl').disabled = !src.length;
  const ib = document.querySelector('.st-in .bn b'); if (ib) ib.textContent = stBankName();
}
C.renderStatements = renderStatements;
const stBankName = () => { const n = [...new Set(C.dom.accounts.map(a => a.bank).filter(Boolean))]; return n.length ? n.join(', ') : 'Bank in India'; };
$('stRange').addEventListener('click', e => { const b = e.target.closest('[data-rng]'); if (!b) return; stRng = b.dataset.rng; if (stRng === 'c' && !$('stFrom').value) { const [f, t] = [iso(new Date()).slice(0, 8) + '01', iso(new Date())]; $('stFrom').value = f; $('stTo').value = t; } renderStatements(); });
$('stAccts').addEventListener('change', e => { const c = e.target.closest('[data-st]'); if (!c) return; c.checked ? stOff.delete(c.dataset.st) : stOff.add(c.dataset.st); });
const TXC = [{ h: 'Date', w: 13, t: 'date' }, { h: 'Description', w: 38 }, { h: 'Category', w: 20 }, { h: 'Money out', w: 14, t: 'money', sum: true }, { h: 'Money in', w: 14, t: 'money', sum: true }, { h: 'Balance', w: 14, t: 'money' }, { h: 'Note', w: 26 }];
const txRow = (date, desc, cat, amt, bal, note) => [date, desc, cat, amt < 0 ? -amt : null, amt > 0 ? amt : null, bal ?? null, note || ''];
$('stDl').addEventListener('click', async () => {
  const [from, to] = stPeriod(); if (from > to) { $('stMsg').textContent = 'The start date is after the end date.'; return; }
  const inR = d => d >= from && d <= to, src = stSources().filter(x => !stOff.has(x.id));
  if (!src.length) { $('stMsg').textContent = 'Tick at least one account.'; return; }
  const cn = id => (C.CAT[id] || {}).name || 'Other', sheets = [], sum = [];
  const asc = (a, b) => a.date.localeCompare(b.date);
  for (const x of src) {
    let rows = [];
    if (x.id === 'enbd') rows = C.tx.filter(t => !t.onCard && t.src !== 'Manual' && inR(t.date)).sort(asc).map(t => txRow(t.date, t.label || t.desc, cn(t.cat), t.amount, t.balance, t.note));
    else if (x.id.startsWith('cc:')) { const l4 = x.id.slice(3); rows = C.tx.filter(t => t.onCard && (!l4 || !t.card || t.card === l4) && inR(t.date)).sort(asc).map(t => txRow(t.date, t.label || t.desc, cn(t.cat), t.amount, null, t.note)); }
    else if (x.id === 'tabby') rows = C.settings.tabby.tx.filter(t => inR(t.date)).sort(asc).map(t => txRow(t.date, t.mer, cn(t.cat), t.refund ? t.amt : -t.amt, null, t.refund ? 'Refund' : ''));
    else if (x.id === 'cash') rows = C.tx.filter(t => isCash(t) && inR(t.date)).sort(asc).map(t => txRow(t.date, t.label || t.desc, cn(t.cat), t.amount, null, t.note));
    else if (x.id.startsWith('in:')) { const id = x.id.slice(3); rows = C.dtx.filter(t => t.acct === id && inR(t.date)).sort((a, b) => dChron(a, b)).map(t => txRow(t.date, t.label || t.desc, dcat(t.cat).name, t.amount, t.balance, t.note)); }
    if (x.id === 'emis') {
      const pr = C.settings.plans.map(p => [p.prov, p.name, 'AED', p.amt, p.paid, p.n, p.remaining ?? planLeft(p) * p.amt, planNext(p) || '', p.viaCard ? 'On card bill' : '']);
      const lr = C.dom.loans.filter(l => !l.closed).map(L => { const c = loanCalc(L); return [L.lender || 'Loan', loanName(L), 'INR', c.bullet ? c.dueAmt : c.emi, c.bullet ? null : c.k, c.bullet ? null : c.n, c.out, (c.bullet ? c.due : c.next) || '', c.done ? 'Finished' : '']; });
      sheets.push({ name: 'EMIs & plans', cols: [{ h: 'Provider', w: 16 }, { h: 'Plan', w: 28 }, { h: 'Currency', w: 10 }, { h: 'Instalment', w: 14, t: 'money' }, { h: 'Paid', w: 8, t: 'int' }, { h: 'Of', w: 8, t: 'int' }, { h: 'Left to pay', w: 14, t: 'money' }, { h: 'Next due', w: 13, t: 'date' }, { h: 'Note', w: 16 }], rows: pr.concat(lr) });
      continue;
    }
    const out = rows.reduce((a, r) => a + (r[3] || 0), 0), inn = rows.reduce((a, r) => a + (r[4] || 0), 0);
    sum.push([x.name, x.cur, rows.length, out, inn, inn - out]);
    sheets.push({ name: x.name, cols: x.id.startsWith('in:') || x.id === 'enbd' ? TXC : TXC.filter(c => c.h !== 'Balance'), rows: x.id.startsWith('in:') || x.id === 'enbd' ? rows : rows.map(r => r.filter((_, i) => i !== 5)), total: true });
  }
  sheets.unshift({ name: 'Summary', cols: [{ h: 'Account', w: 30 }, { h: 'Currency', w: 10 }, { h: 'Transactions', w: 13, t: 'int' }, { h: 'Money out', w: 15, t: 'money' }, { h: 'Money in', w: 15, t: 'money' }, { h: 'Net', w: 15, t: 'money' }], rows: sum.concat([[], [`Period: ${nice(from)} ${from.slice(0, 4)} – ${nice(to)} ${to.slice(0, 4)}`], ['Made with Pocket on ' + nice(iso(new Date())) + ' ' + iso(new Date()).slice(0, 4)]]) });
  const bytes = buildXlsx(sheets), name = `Pocket statement ${from} to ${to}.xlsx`;
  const file = new File([bytes], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  $('stMsg').textContent = '';
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); window.fxOk && window.fxOk($('stDl'), 'Saved'); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('stMsg').textContent = 'Saved ' + name; window.fxOk && window.fxOk($('stDl'), 'Saved');
});

// First paint once everything above is set up (an earlier call here stopped the rest of this file from loading)
show(location.hash.slice(1));
C.renderAll();
