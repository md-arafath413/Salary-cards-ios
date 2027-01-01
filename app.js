// Pocket's core: data, saving and sync, History, pages and shared helpers (moved from index.html in build 226, unchanged,
// so the page protection can refuse any script that isn't one of Pocket's own files).
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* How amounts and dates look (Settings › Currency & Format, synced): display only, never a figure.
   num: '' each currency its own way (INR 1,23,456 · AED 123,456) | 'intl' 1,234,567 everywhere | 'in' 12,34,567 everywhere.
   date: '' 31 Dec | 'mdy' Dec 31 | 'num' 31/12. (settings is read when called; before it exists, the defaults) */
const prefs = () => { try { return (settings && settings.prefs) || {}; } catch (e) { return {}; } };
const numLoc = (cur, n = prefs().num) => { return n === 'intl' ? 'en-US' : n === 'in' ? 'en-IN' : cur === 'INR' ? 'en-IN' : 'en-US'; };
const fmt = n => (Number(n) || 0).toLocaleString(numLoc(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = n => Math.round(Number(n) || 0).toLocaleString(numLoc());
const MON = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };
const MNAME = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
// a date in words; the year shows when it isn't this year, so an old date never reads as a coming one ("4 Jan 2026")
// the one date rule for all of Pocket: "6 Jan", plus the year only when it isn't this year. Callers never add a year.
const nice = (s, st = prefs().date) => { if (!s || typeof s !== 'string') return ''; const d = pd(s); if (isNaN(d)) return ''; const y = d.getFullYear() !== new Date().getFullYear();
  if (st === 'num') return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}${y ? '/' + d.getFullYear() : ''}`;
  if (st === 'mdy') return `${MNAME[d.getMonth()]} ${d.getDate()}${y ? ', ' + d.getFullYear() : ''}`;
  return `${d.getDate()} ${MNAME[d.getMonth()]}${y ? ' ' + d.getFullYear() : ''}`; };
const monthLabel = m => { const [y, mo] = m.split('-'); return `${MNAME[+mo - 1]} ${y}`; };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const titleCase = s => String(s).toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\s+/g, ' ').trim();

/* ---------- categories ---------- */
// ONE category list for every country and every page: one name, one colour per category.
// Each country shows the ones that fit it (UAE_CATS / IN_CATS), but a category is always called the same.
const CATM = {
  salary: ['Salary', 'in', '#0b7a55'], received: ['Money received', 'in', '#3aa37f'], fromuae: ['From abroad', 'in', '#2f9e74'], interest: ['Interest', 'in', '#5bb894'], refund: ['Refunds', 'in', '#7cc8a9'],
  food: ['Food & dining', 'spend', '#ff2e7e'], groceries: ['Groceries', 'spend', '#ff7aa8'], transport: ['Transport', 'spend', '#1f6f8b'], fuel: ['Fuel & car', 'spend', '#3d93b1'],
  shopping: ['Shopping', 'spend', '#8b5cf6'], bills: ['Bills & utilities', 'spend', '#b07ad9'], mobile: ['Mobile & internet', 'spend', '#4dabf7'], rent: ['Rent', 'spend', '#5b4fd1'], gov: ['Government fees', 'spend', '#7b8794'], care: ['Personal care', 'spend', '#f783ac'],
  subs: ['Subscriptions', 'spend', '#c084fc'], health: ['Health', 'spend', '#e05d5d'], education: ['Education', 'spend', '#d98b2b'], fun: ['Entertainment & travel', 'spend', '#f2b544'],
  family: ['Household', 'spend', '#ae3ec9'], insurance: ['Insurance', 'spend', '#1098ad'], upi: ['UPI payments', 'spend', '#868e96'],
  cash: ['Cash', 'spend', '#8a8f98'], transfer: ['Transfers', 'spend', '#6c8a96'], other: ['Other', 'spend', '#a7b6bd'],
  invest: ['Investments', 'save', '#2b8a3e'], fd: ['Deposits', 'save', '#37b24d'],
  remit: ['Family & savings', 'remit', '#06222e'], ccpay: ['Card repayment', 'debt', '#ff8c42'], cc: ['Card repayment', 'debt', '#ff8c42'], bnpl: ['Pay-later repayment', 'debt', '#ffb07a'],
  loan: ['Card EMI & loans', 'debt', '#ffcba4'], emi: ['Card EMI & loans', 'debt', '#ffcba4'], charges: ['Card & bank fees', 'fees', '#d7263d'],
};
const catRow = id => [id, ...CATM[id]];
const CATS = ['salary', 'received', 'refund', 'food', 'groceries', 'transport', 'fuel', 'shopping', 'bills', 'mobile', 'rent', 'gov', 'subs', 'health', 'care', 'education', 'fun', 'family', 'cash', 'transfer', 'other', 'remit', 'ccpay', 'bnpl', 'loan', 'charges'].map(catRow);
// any category key Pocket doesn't know reads as Other, so no page can break on one
const catProxy = o => new Proxy(o, { get: (t, k) => (typeof k === 'string' && !(k in t) && t.other && !['then', 'toJSON', 'constructor'].includes(k) ? t.other : t[k]) });
const CAT = catProxy(Object.fromEntries(Object.entries(CATM).map(([id, [name, group, color]]) => [id, { id, name, group, color }])));
const catColor = id => (id === 'remit' ? 'light-dark(#06222e,#9fd3e6)' : (CAT[id] || CAT.other).color);
const KW = [
  ['salary', /SALARY|PAYROLL|\bWPS\b/],
  ['charges', /\b(FEES?|CHARGES?|COMMISSION|PENALTY|LATE PAYMENT|OVER ?LIMIT|FINANCE CHARGE|INTEREST CHARGE|VAT ON|ANNUAL FEE|CREDIT SHIELD)\b/],
  ['ccpay', window.__same.cardPayOut], // one rule for every way a bank writes a payment to a card (same.js)
  ['remit', /RMA REF:.*INR|REMIT|AL ANSARI|LULU EXCHANGE|LULU MONEY|WESTERN UNION|AL FARDAN|UAE EXCHANGE|INSTAREM|\bWISE\b|GCC EXCHANGE|ORIENT EXCHANGE/],
  ['bnpl', /TABBY|TABB\*|TAMARA|POSTPAY|CASHEW|SPOTII/],
  ['loan', /\bLOAN\b|\bEMI\b|INSTAL+MENT|\bIPP\b/],
  ['cash', /\bATM\b|CASH W/],
  ['gov', /DIGITAL DUBAI|SMART DUBAI|\bICP\b|GDRFA|\bAMER\b|TASHEEL|TAS-HEEL|DUBAI POLICE|\bMOI\b|MOHRE|DUBAI COURTS|DUBAI MUNICIPALITY/],
  ['care', /SALOON|SALON|BARBER|\bSPA\b|LAUNDRY|TAILOR|COSMETIC/],
  ['mobile', /\bDU\b|EMIRATES INTEGRATED|ETISALAT|\bE&|INTERNET|RECHARGE|BROADBAND|\bJIO\b|AIRTEL|BSNL|\bVI\b/],
  ['education', /DRIVING|ECO DRIVE|BELHASA|GALADARI|SCHOOL|UNIVERSITY|COURSE|UDEMY|COURSERA/],
  ['fuel', /ENOC|ADNOC|EPPCO|EMARAT|PETROL|CAR WASH|AUTOMOBILE|GARAGE|TYRE/],
  ['food', /^KFC|KUWAIT FOOD|TALABAT|DELIVEROO|CAREEM ?FOOD|NOON ?FOOD|ZOMATO|UBER ?EATS|MCDONALD|KFC|BURGER|PIZZA|SUBWAY|STARBUCKS|COSTA|TIM HORTON|CAFE|COFFEE|RESTAURANT|SHAWARMA|BIRYANI|KITCHEN|GRILL|BAKERY|DOMINO|HARDEE|POPEYES|SHAKE SHACK|\bFOOD\b|LUNCH|DINNER|BREAKFAST|CAFETERIA|\bREST\b|RESTAUR|SMILES FOOD|MANDI|KARAK|KEETA|NOON ?MINUTES/],
  ['groceries', /CARREFOUR|LULU|SPINNEYS|WAITROSE|UNION CO|CHOITHRAM|GRANDIOSE|\bVIVA\b|NESTO|AL MAYA|KIBSONS|SUPERMARKET|HYPERMARKET|GROCER|BAQALA|WEST ZONE|CO-?OP|INSTASHOP|MINIMA|MINI ?MART|SUPER M\b|\bMART\b/],
  ['transport', /\bRTA\b|\bNOL\b|SALIK|CAREEM|UBER|TAXI|\bHALA\b|METRO|PARKING|MAWAQIF|YANGO|\bBOLT\b|\bBUS\b/],
  ['bills', /DEWA|SEWA|ADDC|FEWA|EMPOWER|TABREED|EMICOOL|INTERNET|RECHARGE/],
  ['rent', /\bRENT\b|EJARI|PROPERTY|REAL ESTATE|BED ?SPACE|\bROOM\b|LANDLORD/],
  ['subs', /NETFLIX|SPOTIFY|APPLE\.COM|ITUNES|GOOGLE|YOUTUBE|\bOSN\b|SHAHID|ANGHAMI|PRIME VIDEO|AMAZON ?PRIME|GOOGLE ONE|DISNEY|OPENAI|CHATGPT|ANTHROPIC|CLAUDE\.AI|ICLOUD|MICROSOFT|ADOBE|PLAYSTATION|XBOX|STEAM/],
  ['health', /POLYCLINIC|\bPOLY\b|OPTICAL|PHARMA|ASTER|BOOTS|BIN SINA|CLINIC|HOSPITAL|MEDICAL|DENTAL|\bNMC\b|MEDICLINIC|OPTIC|APOLLO|MEDPLUS|NETMEDS|\b1MG\b|LIFE ?PHARMACY|SUPERCARE|\bLAB(S|ORATORY)?\b|DIAGNOSTIC/],
  ['shopping', /LANDMARK|AMAZON|\bNOON\b|NAMSHI|SHEIN|TEMU|IKEA|CENTRE ?POINT|CENTER ?POINT|MAX FASHION|SPLASH|H&M|ZARA|DECATHLON|SHARAF DG|EMAX|JUMBO|VIRGIN|\bACE\b|DRAGON MART|\bMALL\b|DAISO|DUTY FREE|ALIEXPRESS|LIFESTYLE|ACME TRADING/],
  ['fun', /CINEMA|\bVOX\b|REEL|NOVO|EMIRATES AIRLINE|FLYDUBAI|AIR ARABIA|AIR INDIA|INDIGO|BOOKING\.COM|AGODA|HOTEL|\bGYM\b|FITNESS|TICKET|PLATINUMLIST|GLOBAL VILLAGE/],
];
const FEE_RE = KW.find(k => k[0] === 'charges')[1]; // what counts as a fee, interest or VAT line, everywhere
const guessCat = d => (KW.find(([id, re]) => id !== 'salary' && re.test(String(d || '').toUpperCase())) || [])[0] || '';
function describe(desc, amount) {
  desc = bankText(desc); // every reader starts from the same clean text
  const D = desc.toUpperCase();
  let label = titleCase(desc).slice(0, 60), note = '', card = '';
  let m;
  if (/SALARY/.test(D)) label = 'Salary';
  else if (window.__same.cardPayOut.test(D) && (card = window.__same.cardRef(D))) label = `Payment to credit card ••${card}`; // any masked card number (same.js)
  else if ((m = D.match(/RMA REF:.*?INR\s*([\d,.]+)@\s*([\d.]+)/))) { label = 'Sent home (India)'; note = `INR ${Number(m[1].replace(/,/g, '')).toLocaleString('en-IN')} at about ${(1 / Number(m[2])).toFixed(2)} per AED`; }
  else if ((m = D.match(/^RMA \d/))) { const ib = D.match(/AE\d{2}[\d*X]{6,}/g); label = 'Bank transfer' + (ib ? ` to account …${ib[ib.length - 1].replace(/\D/g, '').slice(-4)}` : ''); } // the IBAN is the last AE… number, masked or not
  else if ((m = D.match(/^IPP\s+\S+.*?AED\s*[\d.,]+\s+([A-Z][A-Z ]+?)(?=\s+(?:FAMILY|SUPPORT|GIFT|LOAN|RENT|SALARY|PAYMENT|EDUCATION|OTHERS?|MEDICAL|BUSINESS|TRAVEL|PERSONAL|SAVINGS|INVESTMENT|BILLS?|FEES?|DONATION|CHARITY)\b|\s*$)/))) label = `${amount < 0 ? 'To' : 'From'} ${titleCase(m[1].trim())}`;
  else if ((m = D.match(/TRANSFER TO\s+(.+?)\s+(MOBIL|BNK|ACC|IBAN)/))) label = `To ${titleCase(m[1])}`;
  else if ((m = D.match(/TRANSFER FROM\s+(.+?)\s+(MOBIL|BNK|ACC|IBAN)/))) label = `From ${titleCase(m[1])}`;
  else if (/\b(SWITCH WDL|ATM WDL|CASH WITHDRAWAL)\b/.test(D) && !/\b(FEES?|CHGS?|CHARGES?)\b/.test(D)) label = 'ATM withdrawal';
  // the merchant after the card number, written 400000XXXXXX9003 or 4000-0XXX-XXXX-9003 (2023–2025 statements)
  else if ((m = D.match(/CARD NO\.?\s*[\dX*-]{8,}?(\d{4})\s+(.+?)(?=\s+(?:ABU\s+)?\S*:AE\b|\s+(?:DUBAI|SHARJAH|ABU DHABI|AJMAN|AL AIN|FUJAIRAH)\b|\s+\d{6}\b|\s+\d{2}-\d{2}-|:AE\b|$)/)) && !/^\d+$/.test(m[2])) label = shortName(m[2].replace(/\s+HTTPS?:.*$/, ''));
  const nm = D.match(/BNK REF\.?-?[\d-]+\s+([A-Z][A-Z .]{1,30})$/);
  if (nm) note = titleCase(nm[1]);
  // category
  let cat = '';
  if (amount > 0) cat = /SALARY/.test(D) ? 'salary' : /REFUND|REVERSAL/.test(D) ? 'refund' : 'received';
  else {
    if (/^IPP\s/.test(D)) cat = 'transfer'; // a person-to-person transfer, not a loan
    if (!cat && /TRANSFER TO/.test(D) && note) { const k = KW.find(([, re]) => re.test(note.toUpperCase())); if (k) cat = k[0]; }
    if (!cat) { const merchantPart = /CARD NO/.test(D) ? D.replace(/CARD NO\.?\s*\d{4,6}[*X]+\d{4}/, '') : D; const k = KW.find(([id, re]) => id !== 'salary' && re.test(merchantPart)); cat = k ? k[0] : ''; }
    if (!cat) cat = /TRANSFER TO|^RMA \d|FASTPAY/.test(D) ? 'transfer' : 'other';
  }
  return { label, note, card, cat, key: label.toUpperCase() };
}

// Transfers that only show your own name (e.g. money moved between your accounts) aren't a person to label
const isMyName = t => { try { const me = String((window.__auth && window.__auth.profile && window.__auth.profile().name) || '').toLowerCase().split(/\s+/).filter(w => w.length > 2); const w = String(t || '').toLowerCase().split(/\s+/); return me.length > 0 && me.every(x => w.includes(x)); } catch (e) { return false; } };
/* ---------- shared parts: every page shows money and rows the same way ----------
   One format everywhere (his rule): the currency code first, then the number, on one line: −AED 1,234.56 · INR 1,23,456.
   money()  in a sentence or a tag
   amount() at the right of a list row: the code small, the number in full size
   hero()   a big figure, the same way
   Hidden amounts show •••• everywhere (the eye button). */
const ui = (() => {
  const hidden = () => document.documentElement.classList.contains('hideamt');
  const num = (v, cur, dec = 2) => Math.abs(+v || 0).toLocaleString(numLoc(cur), { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const sym = cur => (cur || 'AED') + ' ';
  const sg = (v, s) => s === 'always' ? (v > 0 ? '+' : v < 0 ? '−' : '') : (v < 0 ? '−' : '');
  const money = (v, cur = 'AED', o = {}) => hidden() && !o.show ? `${sym(cur)}••••` : `${sg(v, o.sign)}${sym(cur)}${num(v, cur, o.dec ?? 2)}`;
  const amount = (v, cur = 'AED', o = {}) => `<span class="amt${o.sign === 'always' && v > 0 ? ' pos' : ''}">${hidden() ? '' : sg(v, o.sign)}<small>${esc(cur)}</small> ${hidden() ? '••••' : num(v, cur, o.dec ?? 2)}</span>`;
  // (hidden is shared too, so a chart label hides the same way)
  const hero = (v, cur = 'AED', o = {}) => `<span class="amt hero-a">${hidden() ? '' : sg(v, o.sign)}<small>${esc(cur)}</small> ${hidden() ? '••••' : num(v, cur, o.dec ?? 2)}</span>`;
  const chev = '<svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg>';
  // prov: whose account it is, always first on the second line, so two "Savings account" rows never look alike
  // an ending number (••1234) is never shown on a list (see the masking script), so it is taken out here with its dot
  const line2 = (prov, sub) => [prov ? esc(prov) : '', String(sub || '').replace(/\s*\u2022{2,4}\s?\d{3,4}\b/g, '').replace(/^\s*·\s*|\s*·\s*$/g, '').replace(/·\s*·/g, '·').trim()].filter(Boolean).join(' · ');
  const row = (attr, ic, title, sub, val, prov) => `<button class="brow" ${attr}><span class="bi">${ic}</span><span class="bn"><b>${esc(title)}</b><span>${line2(prov, sub)}</span></span><span class="bv">${val}</span>${chev}</button>`;
  // one payment row for every list: the icon comes from txIcon (money in, a person, or the category)
  // the one icon tile for anything with a category: a payment, a bill coming up, a card or pass (no letter circles)
  const ic = (cat, v, title, color) => `<span class="tbx-ic${v > 0 ? ' inn' : ''}" style="--c:${color || catColor(cat || 'other')}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${txIcon(cat, v, title)}"/></svg></span>`;
  const tx = ({ attr = '', cat, color, title, sub, v, cur = 'AED', tag = 'button' }) => `<${tag} class="tbx" ${attr}>${ic(cat, v, title, color || 'var(--mute)')}<span class="tbx-t"><b>${esc(title)}</b><span>${sub}</span></span><span class="tbx-r">${amount(v, cur, { sign: 'always' })}</span></${tag}>`;
  // a figure on a card or tag: plain text, the same as money()
  const fig = (v, cur = 'AED') => money(v, cur);
  return { hidden, num, money, amount, hero, row, tx, ic, chev, fig };
})();
// an amount in a sentence: "AED 1,234.00", or "AED ••••" while amounts are hidden – the one way every page writes it
// a number shown on a page: •••• while amounts are hidden (inputs keep fmt)
const fmtH = v => ui.hidden() ? '••••' : fmt(v), fmtH0 = v => ui.hidden() ? '••••' : fmt0(v);
const MH = (v, cur = 'AED', dec = 2) => ui.hidden() ? `${cur} ••••` : `${v < 0 ? '−' : ''}${cur} ${ui.num(v, cur, dec ? 2 : 0)}`;
/* ---------- state + storage ---------- */
const blank = () => ({ rules: {}, cards: [], plans: [], imports: [], budget: null, method: 'avalanche', salary: null });
let tx = [], settings = blank();
const dblank = () => ({ accounts: [], deposits: [], loans: [], rules: {}, imports: [], fx: null });
let dom = dblank(), dtx = [];
let db = null, uid = null, mode = 'loading';
const dirtyMonths = new Set(); let settingsDirty = false, saveTimer = null;
const dDirtyMonths = new Set(); let dSettDirty = false;
const writeChain = {};
/* What this device holds that the account may not have yet: each saved part (tx-<month>, dtx-<month>, settings, domestic)
   stays listed here until the account confirms it, and the list is kept on the device with the account it belongs to.
   When Pocket opens, the account's copy is the truth and only these listed parts are put back on top of it, so a change
   made on another device (a delete included) is never undone by an older copy on this one. */
let syncOwner = null, pend = {}, pendSeq = 0, localStale = false;
// pend[part] is when this device saved the part (ms), so a merge can tell which of two saves is later.
const pendNow = () => (pendSeq = Math.max(pendSeq + 1, Date.now()));
/* pbase[part]: the part as it was when this device last had the account's copy, kept until the account has this device's
   change. Merging against it tells what changed here from what changed on your other device (overlayPending). */
let pbase = {};
const baseSave = () => devPut('salaryCards.base', JSON.stringify(Object.fromEntries(Object.keys(pend).filter(k => pbase[k] != null).map(k => [k, baseOf(k)])))).catch(e => fault('keeping the sync base', e, 'remembering what this device last synced'));
function syncLoad() { try { const s = JSON.parse(localStorage.getItem('salaryCards.sync') || 'null'); if (s) { syncOwner = s.owner || null; pend = s.pend || {}; localStale = !!s.stale; } } catch (e) {} }
function syncSave() { try { localStorage.setItem('salaryCards.sync', JSON.stringify({ owner: syncOwner, pend, stale: localStale })); } catch (e) {} }
/* The copy of your data on this device lives in the browser's database (IndexedDB: room for hundreds of MB), not its small
   key store (about 5 MB on iPhone, which real data outgrows). A copy still in the key store is moved across once and
   checked byte for byte before the old space is freed; if the move fails, the old copy stays where it is. */
// The connection is reopened whenever iPhone has closed it (it does that to a web app left in the background), and a read
// or write that finds it gone is tried once more on a fresh one. Only a full disk is reported as full (lsSave).
const devDb = (() => { let p = null;
  const get = () => p ||= new Promise((ok, no) => { const r = indexedDB.open('pocket-device', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => { const d = r.result; d.onclose = () => { if (p) p = null; }; d.onversionchange = () => { d.close(); p = null; }; ok(d); }; r.onerror = () => { p = null; no(r.error); }; });
  get.reset = () => { p = null; }; return get; })();
const devTx = async (mode, run) => { for (let i = 0; ; i++) { try { const d = await devDb(); return await new Promise((ok, no) => {
  const t = d.transaction('kv', mode), q = run(t.objectStore('kv')); t.oncomplete = () => ok(mode === 'readonly' ? (q.result ?? null) : true); t.onerror = t.onabort = () => no(t.error || q.error); });
  } catch (e) { if (i || (e && e.name === 'QuotaExceededError')) throw e; devDb.reset(); } } };
const devGet = k => devTx('readonly', o => o.get(k));
const devPut = (k, v) => devTx('readwrite', o => v == null ? o.delete(k) : o.put(v, k));
const lsDrop = () => { try { localStorage.removeItem('salaryCards'); localStorage.removeItem('salaryCards.beforeSync'); } catch (e) {} };
async function lsLoad() {
  syncLoad(); let raw = null, old = null;
  try { pbase = JSON.parse((await devGet('salaryCards.base')) || '{}'); } catch (e) { pbase = {}; }
  try { raw = await devGet('salaryCards'); } catch (e) {}
  if (raw == null) try { raw = old = localStorage.getItem('salaryCards'); } catch (e) {}
  try { const s = JSON.parse(raw || 'null'); if (s) { tx = s.tx || []; settings = Object.assign(blank(), s.settings || {}); dom = Object.assign(dblank(), s.dom || {}); dtx = s.dtx || []; } }
  catch (e) {
    // unreadable: kept as it is under its own name before anything can be saved over it, and never put back over the account
    fault('device copy unreadable', e, 'reading the copy saved on this phone (it is kept aside, unchanged)');
    old = null; localStale = true; syncSave();
    try { await devPut('salaryCards.unreadable.' + Date.now(), raw); } catch (er) { fault('keeping the unreadable copy', er, 'keeping the unreadable copy aside'); }
  }
  if (old) devPut('salaryCards', old).then(() => devGet('salaryCards')).then(v => { if (v === old) lsDrop(); }).catch(() => {}); // moved and checked; else kept
  histBase();
}
// Saved in the background; if a save fails, the copy on this device is marked out of date (never put back over the account),
// the real error goes to the fault log, and the save line says what happened until a later save works
let devSeq = 0, devMsg = '';
function lsSave() {
  const n = ++devSeq;
  devPut('salaryCards', JSON.stringify({ tx, settings, dom, dtx }))
    .then(() => { if (n !== devSeq) return; lsDrop(); if (localStale) { localStale = false; syncSave(); } if (devMsg) { devMsg = ''; setSave(''); } })
    .catch(e => { fault('saving the copy on this phone', e); if (!localStale) { localStale = true; syncSave(); }
      devMsg = e && e.name === 'QuotaExceededError' ? FULL : NOSAVE; setSave(''); });
}
const FULL = 'This iPhone’s storage for Pocket is full – changes still reach your account, but not this device’s copy';
const NOSAVE = 'Couldn’t save the copy on this phone – changes still reach your account; Pocket tries again with the next change';
// the save line only speaks up when something needs you (offline, the phone's copy not saving); routine saving is silent,
// and a routine word never hides a problem with the phone's copy
function setSave(t) { const quiet = !t || /^(Saved on this device|Synced to your account|Saving…|Syncing…|Saved to your Claude account|Loading…)$/.test(t);
  if (quiet && devMsg) { t = devMsg; } $('saveState').textContent = t; $('saveState').hidden = quiet && !devMsg; }
// Exploring without an account (sample data): nothing is saved, and any change asks you to sign in first (guest.js)
function persist(months, sett) {
  dataChanged(); // a change: every count worked out from the old data is stale, and the after-change steps run again
  if (mode === 'demo') { window.__guest?.blocked?.(); return; }
  for (const m of months || []) dirtyMonths.add(m);
  if (sett) settingsDirty = true;
  clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600);
}
function dpersist(months, sett) {
  dataChanged(); // a change: every count worked out from the old data is stale, and the after-change steps run again
  if (mode === 'demo') { window.__guest?.blocked?.(); return; }
  for (const m of months || []) dDirtyMonths.add(m);
  if (sett) dSettDirty = true;
  clearTimeout(saveTimer); saveTimer = setTimeout(flush, 600);
}
// the parts that are about to be saved, by their name in the account
const dirtyParts = () => [...[...dirtyMonths].map(m => 'tx-' + m), ...(settingsDirty ? ['settings'] : []), ...[...dDirtyMonths].map(m => 'dtx-' + m), ...(dSettDirty ? ['domestic'] : [])];
// A save the account refused or couldn't take is tried again: after 30 s, then less often (up to every 10 minutes), and when the iPhone is back online.
let retryTimer = null, retryWait = 0;
function retryPending() {
  clearTimeout(retryTimer); retryTimer = null;
  if (mode !== 'cloud' || !Object.keys(pend).length) return;
  overlayPending(null, pend, true); flush();
}
function scheduleRetry() { clearTimeout(retryTimer); retryWait = Math.min(600e3, retryWait ? retryWait * 2 : 30e3); retryTimer = setTimeout(retryPending, retryWait); }
addEventListener('online', () => { retryWait = 0; retryPending(); });
const lastPart = {}; let dataVer = 0;
async function flush() {
  if (held) return; // a statement is waiting for you to say Add; nothing is saved until then
  if (mode === 'demo') { dirtyMonths.clear(); settingsDirty = false; dDirtyMonths.clear(); dSettDirty = false; return; }
  if (hBase) for (const k of dirtyParts()) if (!(k in pend) && pbase[k] == null) { const hb = hBase; pbase[k] = () => baseFrom(hb, k); } // read only if a merge needs it
  recordChange();
  if (mode !== 'cloud') {
    for (const k of dirtyParts()) pend[k] = pendNow(); // not in the account yet: sent when it connects
    lsSave(); syncSave(); baseSave();
    setSave(mode === 'local' ? 'Saved on this device' : ''); dirtyMonths.clear(); settingsDirty = false; dDirtyMonths.clear(); dSettDirty = false; return;
  }
  setSave('Saving…');
  const jobs = [], batch = dirtyParts(), seq = pendNow(), sent = [];
  for (const k of batch) pend[k] = seq;
  const col = db.collection('data/users/' + uid);
  // each document's writes go in order; one that fails doesn't stop the next one from being tried
  const put = (id, body) => { writeChain[id] = (writeChain[id] || Promise.resolve()).catch(() => {}).then(() => { const d = col.doc(id); return d.setIf ? d.setIf(body, docAt[id] || 0).then(at => { docAt[id] = at; }) : d.set(body); }); return writeChain[id]; };
  for (const m of dirtyMonths) jobs.push(put('tx-' + m, { items: tx.filter(t => t.date.slice(0, 7) === m) }));
  if (settingsDirty) {
    const S = JSON.parse(JSON.stringify(settings)), W = S.wtx || [], TT = (S.tabby && S.tabby.tx) || [];
    delete S.wtx; if (S.tabby) delete S.tabby.tx; const LOG = S.smsLog; delete S.smsLog; const HIST = S.history; delete S.history;
    jobs.push(put('settings', S));
    // other countries' rows by month, Tabby rows and the SMS log on their own; only what changed is written
    const parts = { 'tabbytx': { items: TT }, 'smslog': { items: LOG || [] }, 'history': { items: HIST || [] } }; for (const t of W) ((parts['wtx-' + t.date.slice(0, 7)] ||= { items: [] }).items).push(t);
    for (const k of Object.keys(lastPart)) if (k.startsWith('wtx-') && !parts[k]) parts[k] = { items: [] };
    for (const [k, b] of Object.entries(parts)) { const j = JSON.stringify(b); if (lastPart[k] !== j) { lastPart[k] = j; sent.push(k); jobs.push(put(k, b)); } }
  }
  for (const m of dDirtyMonths) jobs.push(put('dtx-' + m, { items: dtx.filter(t => t.date.slice(0, 7) === m) }));
  if (dSettDirty) jobs.push(put('domestic', JSON.parse(JSON.stringify(dom))));
  dirtyMonths.clear(); settingsDirty = false; dDirtyMonths.clear(); dSettDirty = false;
  lsSave(); syncSave();
  try {
    await Promise.all(jobs);
    for (const k of batch) if (pend[k] === seq) { delete pend[k]; delete pbase[k]; }
    syncSave(); retryWait = 0; crossed = 0;
    setSave(Object.keys(pend).length ? 'Saving…' : 'Synced to your account');
  } catch (e) {
    for (const k of sent) lastPart[k] = ''; // written again on the next try
    baseSave();
    if (e && e.code === 'pocket/changed' && crossed++ < 3) { try { await pullAndMerge(); return flush(); } catch (er) { fault('merging a save that crossed', er, 'saving'); } }
    console.error('sync', e);
    const code = e && e.code;
    setSave(code === 'invalid-argument' || code === 'resource-exhausted' ? 'Couldn’t sync: your data is too big for one save – kept on this device, trying again'
      : code === 'permission-denied' || code === 'unauthenticated' ? 'Couldn’t sync: sign in again – kept on this device'
      : code === 'unavailable' ? 'Offline – kept on this device, sent when you’re back online'
      : 'Couldn’t sync – kept on this device, trying again');
    scheduleRetry();
  }
}
/* ---------- Change history: one log for every change Pocket saves ----------
   Every save goes through flush(), so flush() is the one place that notes what changed: for each payment (by id) and each
   setting, the value before and a fingerprint of the value after. Undo puts the "before" back, only when nothing has
   changed it since, and that Undo is itself logged, so it can be undone too. No page writes history itself. */
const H_SKIP = new Set(['history', 'wtx', 'smsLog', 'smsSeen', 'smsHealth', 'lastBackup', 'acctImpAt', 'acctLive', 'remAdded', 'cardSeen']); // kept elsewhere, or bookkeeping that changes by itself
const H_DSKIP = new Set(['fx']);
const H_MAX = 400e3, H_DAYS = 365; // the log stays under 400 KB and a year, newest kept
const rowJ = r => JSON.stringify(r, (k, v) => k[0] === '_' ? undefined : v); // _i/_r are display order, not data
const hFp = s => s == null ? '' : s.length + ':' + hashId(s);
const hCols = () => ({ tx, dtx, wtx: (settings.wtx ||= []), ttx: settings.tabby ? (settings.tabby.tx ||= []) : [] }); // the real arrays, so Undo writes into them
// card numbers waiting for the vault (passes.js) never go into History: it keeps their last 4 and that they're sealed
const hPass = (k, v) => k === 'pend' || k === 'number' ? undefined : v && typeof v === 'object' && !Array.isArray(v) && (v.pend || v.number) ? { ...v, sealed: 1, last4: v.last4 || String(v.number || '').replace(/[^0-9A-Za-z]/g, '').slice(-4) } : v;
const hObjs = () => {
  const S = {}, D = {};
  for (const [k, v] of Object.entries(settings)) if (!H_SKIP.has(k)) S[k] = k === 'tabby' && v ? JSON.stringify({ ...v, tx: undefined }) : k === 'passes' || k === 'passGone' ? JSON.stringify(v, hPass) : JSON.stringify(v);
  for (const [k, v] of Object.entries(dom)) if (!H_DSKIP.has(k)) D[k] = JSON.stringify(v);
  return { S, D };
};
let hBase = null, hSettle = true;
// What Pocket does by itself when data loads or arrives (repairs, the name book naming new or old rows) is not your change:
// until the first full draw after data arrives has run all of that, nothing is logged, and its result is the starting point.
function histBase() { hSettle = true; dataChanged(); histSnap(); } // new data arrived (loaded or from the account): the after-change steps run on it
function histSnap() {
  const c = {}; for (const [k, L] of Object.entries(hCols())) c[k] = new Map(L.map(r => [r.id, rowJ(r)]));
  hBase = { c, ...hObjs() };
}
// what a change was, in a few words: the setting's name, or what happened to the payments
const H_NAMES = { names: 'Payment names', rules: 'Categories', plans: 'EMI plans', cards: 'Cards', budget: 'Budget', budgets: 'Budget', loans: 'Lending', passes: 'Cards & documents', passGone: 'Cards & documents', passOrder: 'Cards & documents', cardLook: 'Cards & documents',
  subsHide: 'Subscriptions', subsManual: 'Subscriptions', remState: 'Reminders', remindDays: 'Reminders', banks: 'Accounts', world: 'Accounts', acctInfo: 'Accounts', accounts: 'Accounts',
  folded: 'Kept aside', cardStyle: 'Card style', cardNet: 'Card design', links: 'Links', tabby: 'Tabby', cashStart: 'Cash in hand', cardArt: 'Card design', cardNums: 'Card numbers', gold: 'Gold', family: 'Family budget', imports: 'Statements', deposits: 'Deposits', wallet: 'Wallet', salary: 'Salary' };
const H_FIELDS = { label: 'Renamed', cat: 'Category', link: 'Linked', note: 'Note', amount: 'Amount', date: 'Date', card: 'Card', shop: 'Shop' };
function histLabel(rows, keys) {
  const add = rows.filter(r => r[2] == null).length, del = rows.filter(r => r[3] === '').length, ch = rows.filter(r => r[2] != null && r[3] !== '');
  const pl = n => `${n} payment${n === 1 ? '' : 's'}`, out = [];
  if (add) out.push(`Added ${pl(add)}`); if (del) out.push(`Removed ${pl(del)}`);
  if (ch.length) {
    const f = new Set(); let name = '';
    for (const [c, id, b] of ch) { const o = JSON.parse(b), n = hCols()[c].find(x => x.id === id) || {}; name ||= n.label || n.desc || '';
      for (const k of new Set([...Object.keys(o), ...Object.keys(n)])) if (k[0] !== '_' && JSON.stringify(o[k]) !== JSON.stringify(n[k])) f.add(H_FIELDS[k] || 'Changed'); }
    out.push(`${[...f].slice(0, 2).join(', ') || 'Changed'} · ${ch.length === 1 && name ? name : pl(ch.length)}`);
  }
  const s = [...new Set(keys.map(k => (k === 'family' && famChange()) || H_NAMES[k] || 'Settings'))]; if (s.length && !out.length) out.push(s.slice(0, 2).join(', '));
  return out.join(' · ') || 'Changed';
}
// what changed in the family budget, in a few words ("Dad: INR 8,000 → 10,000", "Added Rent INR 4,000"), so Undo can be chosen with confidence
function famChange() {
  try {
    const o = JSON.parse(hBase.D.family || '{}'), n = dom.family || {}, M = (v, c) => ui.money(v, c || 'INR', { dec: 0, show: 1 });
    const oe = new Map((o.entries || []).map(e => [e.id, e])), ne = new Map((n.entries || []).map(e => [e.id, e]));
    const added = [...ne.values()].filter(e => !oe.has(e.id)), gone = [...oe.values()].filter(e => !ne.has(e.id));
    const what = e => `${e.note || (e.kind === 'rent' ? 'Rent' : e.kind === 'give' ? 'Given' : 'Expense')} ${M(e.amt)}`;
    if (added.length) return `Added ${what(added[0])}${added.length > 1 ? ` +${added.length - 1}` : ''}`;
    if (gone.length) return `Removed ${what(gone[0])}${gone.length > 1 ? ` +${gone.length - 1}` : ''}`;
    for (const [k, b] of Object.entries(n.budgets || {})) { const a = (o.budgets || {})[k]; if (!a) return `New budget ${k.split('|')[1] || ''}`.trim();
      if (a.total !== b.total) return `Budget ${M(a.total, b.cur)} → ${M(b.total, b.cur)}`;
      for (const c of b.cats || []) { const p = (a.cats || []).find(x => x.id === c.id); if (!p) return `Added part ${c.name}`; if (p.alloc !== c.alloc) return `${c.name}: ${M(p.alloc, b.cur)} → ${M(c.alloc, b.cur)}`; if (p.name !== c.name) return `Renamed part ${p.name} → ${c.name}`; }
      for (const p of a.cats || []) if (!(b.cats || []).some(x => x.id === p.id)) return `Removed part ${p.name}`; }
    const na = (n.allocs || []).filter(x => !x.removed).length, oa = (o.allocs || []).filter(x => !x.removed).length;
    if (na !== oa) return na > oa ? 'Linked a payment' : 'Took back a payment';
    if (JSON.stringify(o.monthEnd) !== JSON.stringify(n.monthEnd)) return 'Month end choice';
    if ((n.people || []).length !== (o.people || []).length) return (n.people || []).length > (o.people || []).length ? 'Added a member' : 'Removed a member';
  } catch (e) {}
  return '';
}
let hNote = ''; // an Undo names itself
function recordChange() {
  if (!hBase || hSettle || mode === 'demo') return null;
  const now = { c: hCols(), ...hObjs() }, rows = [], keys = [], ch = [];
  for (const [k, L] of Object.entries(now.c)) {
    const B = hBase.c[k] || new Map(), seen = new Set();
    for (const r of L) { seen.add(r.id); const j = rowJ(r), b = B.get(r.id); if (b !== j) rows.push([k, r.id, b == null ? null : b, hFp(j)]); }
    for (const [id, b] of B) if (!seen.has(id)) rows.push([k, id, b, '']);
  }
  for (const [g, cur] of [['S', now.S], ['D', now.D]]) { const B = hBase[g];
    for (const k of new Set([...Object.keys(B), ...Object.keys(cur)])) if (B[k] !== cur[k]) { ch.push([g, k, B[k] == null ? null : B[k], hFp(cur[k])]); keys.push(k); } }
  if (!rows.length && !ch.length) return null;
  const e = { id: hashId(String(Date.now()) + Math.random()), at: Date.now(), t: hNote || histLabel(rows, keys), rows, ch };
  hNote = '';
  histSnap();
  const L = (settings.history ||= []); L.unshift(e);
  // trim: a year at most, and the oldest go first when the log grows past its size; an entry too big to keep loses its Undo, not its line
  const cut = Date.now() - H_DAYS * 864e5; let n = 0;
  settings.history = L.filter(x => x.at >= cut).slice(0, 1000).map(x => { if (x.gone) return x; n += JSON.stringify(x).length; return n > H_MAX ? { id: x.id, at: x.at, t: x.t, gone: 1 } : x; });
  settingsDirty = true;
  return e;
}
function undoChange(id) {
  const e = (settings.history || []).find(x => x.id === id);
  if (!e || e.gone || e.undone) return 'This change can’t be undone any more';
  recordChange(); // anything not yet logged is logged first, so the check below sees today's values
  const now = { c: hCols(), ...hObjs() };
  for (const [k, rid, , fp] of e.rows) { const r = now.c[k].find(x => x.id === rid); if (hFp(r ? rowJ(r) : null) !== fp) return 'Changed again since — undo the newer change first'; }
  for (const [g, k, , fp] of e.ch) if (hFp(now[g][k]) !== fp) return 'Changed again since — undo the newer change first';
  for (const [k, rid, b] of e.rows) {
    const L = hCols()[k], i = L.findIndex(x => x.id === rid);
    if (i >= 0) { const old = L[i]; (k === 'dtx' ? dDirtyMonths : dirtyMonths).add(old.date.slice(0, 7)); L.splice(i, 1); }
    if (b != null) { const r = JSON.parse(b); L.push(r); (k === 'dtx' ? dDirtyMonths : dirtyMonths).add(r.date.slice(0, 7)); }
    if (k === 'wtx' || k === 'ttx') settingsDirty = true;
  }
  for (const [g, k, b] of e.ch) {
    const o = g === 'S' ? settings : dom;
    if (b == null) delete o[k]; else if (g === 'S' && k === 'tabby') o.tabby = { ...JSON.parse(b), tx: (o.tabby && o.tabby.tx) || [] }; else o[k] = JSON.parse(b);
    if (g === 'S') settingsDirty = true; else dSettDirty = true;
  }
  sortTx(); dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  dataChanged(); e.undone = 1; hNote = e.t.startsWith('Undo: ') ? 'Redo: ' + e.t.slice(6) : e.t.startsWith('Redo: ') ? 'Undo: ' + e.t.slice(6) : 'Undo: ' + e.t; recordChange(); flush(); renderAll();
  return '';
}
/* ---------- sync with your Firebase account (called by auth.js after sign-in) ---------- */
function applyDocs(docs) {
  tx = []; settings = blank(); dom = dblank(); dtx = []; partAt = {}; docAt = {};
  for (const { id, b, at } of docs) {
    docAt[id] = at || 0;
    const part = /^(tx|dtx)-/.test(id) || id === 'domestic' ? id : 'settings'; partAt[part] = Math.max(partAt[part] || 0, at || 0);
    if (id === 'settings') { const has = a => Array.isArray(a) && a.length; settings = Object.assign(blank(), b, { wtx: has(settings.wtx) ? settings.wtx : b.wtx || [], smsLog: has(settings.smsLog) ? settings.smsLog : b.smsLog, history: has(settings.history) ? settings.history : b.history || [], tabby: Object.assign({}, b.tabby, { tx: has(settings.tabby && settings.tabby.tx) ? settings.tabby.tx : (b.tabby && b.tabby.tx) || [] }) }); }
    else if (id.startsWith('wtx-')) { (settings.wtx ||= []).push(...(b.items || [])); lastPart[id] = JSON.stringify(b); }
    else if (id === 'tabbytx') { (settings.tabby ||= {}).tx = b.items || []; lastPart[id] = JSON.stringify(b); }
    else if (id === 'smslog') { settings.smsLog = b.items || []; lastPart[id] = JSON.stringify(b); }
    else if (id === 'history') { settings.history = b.items || []; lastPart[id] = JSON.stringify(b); }
    else if (id === 'domestic') dom = Object.assign(dblank(), b);
    else if (id.startsWith('tx-')) tx.push(...(b.items || []));
    else if (id.startsWith('dtx-')) dtx.push(...(b.items || []));
  }
  sortTx();
  dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  histBase(); // what arrived is the starting point, not a change
}
const hasData = () => tx.length || dtx.length || settings.imports.length || settings.plans.length || settings.cards.length || dom.accounts.length || dom.deposits.length || dom.loans.length;
// Put this device's unsaved parts (P, from the list above) back on top of what the account sent. L is this device's data
// from before the account's copy was loaded; without L the parts are only marked to be saved again.
/* ---------- Two devices, one account: merging by row ----------
   A part this device changed (pend) may also have been changed on your other device. Instead of putting this device's
   whole part back over the account's, the two are merged against the part as it was when this device last synced (pbase):
   what changed on only one device is kept; a payment deleted on one device stays deleted; the same field changed on both
   keeps the later save. Whatever the merge chose between two values is noted in History, where Undo puts the other one back. */
const canon = v => JSON.stringify(v, (k, x) => k[0] === '_' ? undefined : x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x);
const eqJ = (a, b) => canon(a) === canon(b);
const isRows = v => Array.isArray(v) && v.length > 0 && v.every(x => x && typeof x === 'object' && !Array.isArray(x));
// a list item is matched by its id (a card by its number); an item with neither is matched by its whole content
const rowKey = x => x.id != null ? 'i' + x.id : x.last4 != null ? 'c' + x.last4 : canon(x);
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const rowsOk = v => v == null || (Array.isArray(v) && (!v.length || isRows(v)));
const NOBASE = new Set([...H_SKIP].filter(k => k !== 'wtx')); // logs and bookkeeping History doesn't keep: joined, never compared
// one merge; `win` is the side ('L' this device, 'R' the account) whose value is kept when both changed it; `del` keeps a delete over an edit
function merge3(B, L, R, win, del) {
  if (eqJ(L, B)) return R; if (eqJ(R, B) || eqJ(L, R)) return L;
  if ((isRows(L) || isRows(R)) && rowsOk(L) && rowsOk(R)) {
    const b = new Map((isRows(B) ? B : []).map(x => [rowKey(x), x])), l = new Map((L || []).map(x => [rowKey(x), x])), r = new Map((R || []).map(x => [rowKey(x), x])), out = [];
    for (const id of new Set([...r.keys(), ...l.keys()])) {
      const o = b.get(id), x = l.get(id), y = r.get(id);
      if (x && y) out.push(merge3(o, x, y, win, del));
      else if (x ? !eqJ(x, o) && (o ? !del : true) : y && (!o || (!eqJ(y, o) && !del))) out.push(x || y); // added on one device, or edited on one while the other deleted it (the delete is kept unless del is off)
    }
    return out;
  }
  if (isObj(L) && isObj(R)) {
    const o = isObj(B) ? B : {}, out = {};
    for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) { const v = merge3(o[k], L[k], R[k], win, del); if (v !== undefined) out[k] = v; }
    return out;
  }
  return win === 'L' ? L : R;
}
// a part's rows (or object) from History's snapshot, which is how this device's data was before its unsynced change
function baseFrom(hb, k) {
  const rows = (c, m) => [...(hb.c[c] || new Map()).values()].map(j => JSON.parse(j)).filter(r => !m || String(r.date || '').slice(0, 7) === m);
  if (k.startsWith('tx-')) return rows('tx', k.slice(3));
  if (k.startsWith('dtx-')) return rows('dtx', k.slice(4));
  const o = {}; for (const [q, j] of Object.entries(k === 'settings' ? hb.S : hb.D)) if (j !== undefined) o[q] = JSON.parse(j);
  if (k === 'settings') { o.wtx = rows('wtx'); if (o.tabby) o.tabby.tx = rows('ttx'); }
  return o;
}
const baseOf = k => { const v = pbase[k]; return typeof v === 'function' ? (pbase[k] = v()) : v; };
let partAt = {}; // when the account last got each part (ms, from the account), for the later-save rule
/* Each save checks the account's copy first: a document is written only if it is still the one this device last saw
   (docAt, its save time). If your other device saved it in between, the save is refused, Pocket reads the account's
   copy, merges (overlayPending) and saves again, so two saves never cross. */
let docAt = {}, crossed = 0, phoneHadData = false;
async function pullAndMerge() {
  const snap = await db.collection('').get(), L = { tx, settings, dom, dtx };
  applyDocs(snap.docs.map(d => ({ id: d.id, b: d.data(), at: d.at })));
  overlayPending(L, pend, true); lsSave(); syncSave(); renderAll();
}
// this part's value on one side: a month's rows, or the settings / domestic object
const partOf = (D, k) => k.startsWith('tx-') ? D.tx.filter(t => t.date.slice(0, 7) === k.slice(3)) : k.startsWith('dtx-') ? D.dtx.filter(t => t.date.slice(0, 7) === k.slice(4)) : k === 'settings' ? D.settings : D.dom;
function mergePart(k, B, Lv, Rv, lt) {
  const rt = partAt[k] || 0, win = lt >= rt ? 'L' : 'R', obj = isObj(Lv) && isObj(Rv);
  const strip = o => { if (!obj || !isObj(o)) return o; const c = { ...o }; for (const q of NOBASE) delete c[q]; return c; };
  const v = merge3(strip(B), strip(Lv), strip(Rv), win, true), alt = merge3(strip(B), strip(Lv), strip(Rv), win === 'L' ? 'R' : 'L', false);
  if (obj) for (const q of NOBASE) if (q in Lv || q in Rv) { // logs and bookkeeping have no base: both devices' entries are kept (this device's copy of one entry), else this device's value
    const a = Lv[q], r = Rv[q], key = x => x && x.id != null ? 'i' + x.id : canon(x);
    v[q] = alt[q] = Array.isArray(a) && Array.isArray(r) ? (h => [...a, ...r.filter(x => !h.has(key(x)))])(new Set(a.map(key))) : a !== undefined ? a : r;
    if (q === 'history' && Array.isArray(v[q])) v[q] = alt[q] = [...v[q]].sort((x, y) => (y.at || 0) - (x.at || 0));
  }
  return { v, alt };
}
function overlayPending(L, P, markDirty) {
  const keys = Object.keys(P || {}); if (!keys.length) return 0;
  const sortD = () => dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  const choices = { rows: [], ch: [] }, R0 = L && { tx, dtx, settings, dom };
  for (const k of keys) {
    const B = L && pbase[k] != null ? baseOf(k) : null;
    let v = L ? partOf(L, k) : null;
    if (B != null) { const Rv = partOf(R0, k), m = mergePart(k, B, v, Rv, P[k]); v = m.v; noteChoices(k, m.v, m.alt, choices); pbase[k] = JSON.parse(JSON.stringify(Rv)); } // the account's copy is now what this device has seen
    if (k.startsWith('tx-')) { const m = k.slice(3); if (L) tx = tx.filter(t => t.date.slice(0, 7) !== m).concat(v); if (markDirty) dirtyMonths.add(m); }
    else if (k.startsWith('dtx-')) { const m = k.slice(4); if (L) dtx = dtx.filter(t => t.date.slice(0, 7) !== m).concat(v); if (markDirty) dDirtyMonths.add(m); }
    else if (k === 'settings') { if (L) settings = Object.assign(blank(), v); if (markDirty) settingsDirty = true; }
    else if (k === 'domestic') { if (L) dom = Object.assign(dblank(), v); if (markDirty) dSettDirty = true; }
  }
  if (L) { sortTx(); sortD(); histBase(); if (choices.rows.length || choices.ch.length) mergeChoices = choices; baseSave(); }
  return keys.length;
}
// rows and settings where the merge chose between two devices' values: [where, id or key, the other value]
function noteChoices(k, v, alt, C) {
  if (Array.isArray(v)) { const col = k.startsWith('dtx-') ? 'dtx' : 'tx', a = new Map(alt.map(x => [x.id, x])), m = new Map(v.map(x => [x.id, x]));
    for (const id of new Set([...a.keys(), ...m.keys()])) if (!eqJ(a.get(id), m.get(id))) C.rows.push([col, id, a.get(id)]); return; }
  for (const q of new Set([...Object.keys(alt), ...Object.keys(v)])) {
    if (NOBASE.has(q) || eqJ(alt[q], v[q])) continue;
    if (k === 'settings' && q === 'wtx') { const a = new Map((alt.wtx || []).map(x => [x.id, x])), m = new Map((v.wtx || []).map(x => [x.id, x])); for (const id of new Set([...a.keys(), ...m.keys()])) if (!eqJ(a.get(id), m.get(id))) C.rows.push(['wtx', id, a.get(id)]); continue; }
    if (k === 'settings' && q === 'tabby') { const a = new Map(((alt.tabby || {}).tx || []).map(x => [x.id, x])), m = new Map(((v.tabby || {}).tx || []).map(x => [x.id, x])); for (const id of new Set([...a.keys(), ...m.keys()])) if (!eqJ(a.get(id), m.get(id))) C.rows.push(['ttx', id, a.get(id)]);
      if (eqJ({ ...alt.tabby, tx: undefined }, { ...v.tabby, tx: undefined })) continue; }
    C.ch.push([k === 'settings' ? 'S' : 'D', q, alt[q]]);
  }
}
let mergeChoices = null; // logged by afterChange, once the repairs have run on the merged data
// one History entry for all of a merge's choices, so Undo puts the other device's (or this device's) values back
function logChoices(C) {
  if (!C.rows.length && !C.ch.length) return;
  const now = { c: hCols(), ...hObjs() };
  const rows = C.rows.map(([c, id, b]) => { const r = now.c[c].find(x => x.id === id); return [c, id, b === undefined ? null : rowJ(b), hFp(r ? rowJ(r) : null)]; });
  const ch = C.ch.map(([g, k, b]) => [g, k, b === undefined ? null : g === 'S' && k === 'tabby' ? JSON.stringify({ ...b, tx: undefined }) : JSON.stringify(b), hFp(now[g][k])]);
  (settings.history ||= []).unshift({ id: hashId(String(Date.now()) + Math.random()), at: Date.now(), t: `Changed on two devices · the later change kept (${rows.length + ch.length})`, rows, ch });
  persist([], true);
}
async function attachCloud(adapter, id, listen) {
  db = adapter; uid = id;
  setSave('Syncing…');
  const snap = await db.collection('').get();
  const docs = snap.docs.map(d => ({ id: d.id, b: d.data(), at: d.at }));
  const had = hasData(), mine = syncOwner === id, other = !!syncOwner && !mine;
  // The copy on this device counts only if it was saved for this account and is up to date (another account's data is never mixed in)
  const P = mine && !localStale ? { ...pend } : {};
  if (had && !mine) devPut('salaryCards.beforeSync', JSON.stringify({ tx, settings, dom, dtx })).catch(() => {}); // this device's copy, kept aside before the account's is loaded
  syncOwner = id; pend = {};
  for (const k of Object.keys(pbase)) if (!(k in P)) delete pbase[k]; // a base is kept only for a part this device still has to send
  if (!docs.length) {
    // First device to sync: upload what is on this device (unless it belongs to another account).
    mode = 'cloud';
    if (other) { tx = []; settings = blank(); dom = dblank(); dtx = []; histBase(); }
    if (hasData()) { for (const t of tx) dirtyMonths.add(t.date.slice(0, 7)); for (const t of dtx) dDirtyMonths.add(t.date.slice(0, 7)); settingsDirty = dSettDirty = true; await flush(); }
    else { lsSave(); syncSave(); setSave('Synced to your account'); }
  } else {
    // The account's copy is the truth. Only what this device changed and the account hasn't confirmed yet is put back on top
    // (and saved), so a delete or edit made on another device stays done.
    const L = { tx, settings, dom, dtx };
    applyDocs(docs); mode = 'cloud';
    if (overlayPending(L, P, true)) await flush();
    else { lsSave(); syncSave(); setSave('Synced to your account'); }
  }
  renderAll();
  dispatchEvent(new CustomEvent('pocket:cloud', { detail: { existing: docs.length > 0 } })); // the account's copy is here (welcome.js: an account with data isn't new)
  // Changes made on your other devices arrive here; this device's own changes that aren't in the account yet stay on top.
  listen(docs2 => {
    if (saveTimer && (dirtyMonths.size || settingsDirty || dDirtyMonths.size || dSettDirty)) return;
    const L = { tx, settings, dom, dtx };
    applyDocs(docs2); const n = overlayPending(L, pend, false); lsSave(); renderAll(); if (!n) setSave('Synced to your account');
  });
}
let storeReadyRes; const storeReady = new Promise(r => { storeReadyRes = r; });
// every part of Pocket is a script that adds its own pages and Home cards; DOMContentLoaded comes after the last one has run,
// so the first drawing of Home has all of them (Home never builds up piece by piece in front of you)
const allParts = new Promise(r => document.readyState === 'complete' ? r() : addEventListener('DOMContentLoaded', r, { once: true }));
// Sample data for exploring before sign-in: kept in memory only, never saved or synced.
async function demoStart(data) {
  await storeReady;
  if (mode === 'cloud' || hasData()) return false;
  const d = JSON.parse(JSON.stringify(data));
  tx = d.tx || []; settings = Object.assign(blank(), d.settings || {}); dom = Object.assign(dblank(), d.dom || {}); dtx = d.dtx || [];
  mode = 'demo'; dataChanged(); sortTx(); dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  renderAll(); setSave(''); return true;
}
function demoEnd() {
  if (mode !== 'demo') return;
  tx = []; settings = blank(); dom = dblank(); dtx = []; mode = 'local'; dataChanged(); lsLoad().then(renderAll); setSave('');
}
function detachCloud() { db = null; uid = null; mode = 'local'; setSave('Saved on this device'); }
async function initStore() {
  let ok = false;
  try {
    if (window.claude && window.claude.use) {
      const timeout = new Promise(r => setTimeout(() => r([null, null]), 10000));
      const [d, u] = await Promise.race([Promise.all([window.claude.use('db'), window.claude.use('user')]), timeout]);
      if (d && u) { const id = await u.id(); if (id) {
        db = d; uid = id;
        const snap = await db.collection('data/users/' + uid).get();
        tx = []; settings = blank(); dom = dblank(); dtx = [];
        for (const doc of snap.docs) { const b = doc.data() || {}; if (doc.id === 'settings') settings = Object.assign(blank(), JSON.parse(JSON.stringify(b))); else if (doc.id.startsWith('tx-')) tx.push(...(b.items || []).map(x => ({ ...x }))); else if (doc.id === 'domestic') dom = Object.assign(dblank(), JSON.parse(JSON.stringify(b))); else if (doc.id.startsWith('dtx-')) dtx.push(...(b.items || []).map(x => ({ ...x }))); }
        mode = 'cloud'; ok = true; setSave('Saved to your Claude account');
      } }
    }
  } catch (e) { ok = false; }
  if (!ok) { mode = 'local'; await lsLoad(); setSave('Saved on this device'); }
  await allParts;
  phoneHadData = hasData(); // before the signed-out sample can stand in for it (welcome.js: a new Pocket is one with nothing saved)
  dataChanged(); // whichever copy was loaded is new data for the after-change steps
  sortTx();
  dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  renderAll();
  storeReadyRes(); window.__pocketReady = true; dispatchEvent(new Event('pocket:ready')); // Home is drawn: the opening screen can go
  openToast();
}

/* ---------- PDF reading ---------- */
let pdfjs = null;
async function loadPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = await import(new URL('pdf.min.mjs', document.baseURI).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', document.baseURI).href;
  return pdfjs;
}
// A statement's own file, unlocked and named by what Pocket read in it, for you to keep (Save to Files / iCloud)
let pdflib = null;
async function unlockPdf(file, password) {
  if (!password) return file;
  pdflib ||= await import(new URL('pdf-lib.min.mjs', document.baseURI).href);
  const doc = await pdflib.PDFDocument.load(new Uint8Array(await file.arrayBuffer()), { password });
  return new Blob([await doc.save()], { type: 'application/pdf' });
}
// ---- A statement's own PDF, unlocked and named by what's in it, for you to keep (Save to Files / iCloud) – any bank ----
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The month a statement is FOR. A card's: the month of its statement date – its billing cycle ends then, whatever day the
// PDF was made or downloaded. An account's: the month most of its period falls in.
function stmtMonth(kind, from, to, stmtDate) {
  if (kind === 'card') return (stmtDate || to || '').slice(0, 7);
  if (!from || !to) return (to || from || '').slice(0, 7);
  return iso(new Date((pd(from).getTime() + pd(to).getTime()) / 2)).slice(0, 7);
}
// a bank's short name for a file: the one Pocket knows (ENBD), a name that starts with one (HDFC Bank → HDFC), the initials of a
// long name (State Bank of India → SBI, Punjab National Bank → PNB); else the name itself (Indian_Bank)
function bankShort(bank) {
  const p = provider(bank), n = String(bank || 'Bank').trim(), w = n.split(/\s+/), sig = w.filter(x => !/^(of|and|the|&)$/i.test(x));
  const s = p.known && p.name.length <= 6 && p.name !== n ? p.name : /^[A-Z]{2,6}$/.test(w[0]) ? w[0] : sig.length >= 3 ? sig.map(x => x[0].toUpperCase()).join('') : n;
  return s.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '');
}
// ENBD_CreditCard_July_2025.pdf · SBI_SavingsAccount_November_2026.pdf – with the last 4 digits when you have two of that kind at one bank
function stmtSaveName(x) {
  const [y, m] = String(x.month || '').split('-');
  return [bankShort(x.bank), String(x.type || 'Statement').replace(/\s+/g, ''), x.two && x.last4 ? x.last4 : '', MONTHS[+m - 1] || '', y || ''].filter(Boolean).join('_') + '.pdf';
}
// the accounts you have, as Save statement lists them: one per account or card, any country
function stmtAccounts(country) {
  const out = [];
  for (const x of (window.__core.worldItems ? window.__core.worldItems() : [])) {
    if (x.country !== country || x.kind !== 'bank') continue;
    if (x.id === 'enbd-acct') for (const src of acctSrcs()) out.push({ id: src, bank: 'Emirates NBD', type: /savings/i.test(src) ? 'Savings Account' : 'Current Account', last4: (src.match(/(\d{4})\s*$/) || [])[1] || '' });
    else if (x.card) out.push({ id: x.id, bank: x.name, type: 'Credit Card', last4: (x.ref && x.ref.last4) || (x.sub.match(/\d{4}/) || [])[0] || '' });
    else if (x.id.startsWith('in:')) { const a = x.ref || {}; out.push({ id: x.id, bank: a.bank || x.name, type: acctProduct(a.type) || 'Savings Account', last4: a.last4 || '' }); }
    else { const b = x.ref || {}; out.push({ id: x.id, bank: b.bank || x.name, type: b.type === 'card' ? 'Credit Card' : b.type === 'savings' ? 'Savings Account' : 'Current Account', last4: b.last4 || '' }); }
  }
  return out;
}
// The statement's own facts, read from inside it (never from the file name): which bank, account and period, and its figures.
// sure:false = Pocket couldn't tell for certain; you confirm the month.
async function stmtRead(buf, password) {
  const pages = await pdfLines(buf, password); // a locked file without its password throws PasswordException
  const lines = pages.flat().map(l => l.items.map(i => i.s).join(' ')), text = lines.join('\n');
  const flows = (rows, newestFirst) => { const L = newestFirst ? [...rows].reverse() : rows, a = L[0], z = L[L.length - 1], r2 = v => Math.round(v * 100) / 100;
    return { opening: a && a.balance != null ? r2(a.balance - a.amount) : null, closing: z && z.balance != null ? z.balance : null,
      credits: r2(rows.filter(r => r.amount > 0).reduce((s, r) => s + r.amount, 0)), debits: r2(rows.filter(r => r.amount < 0).reduce((s, r) => s - r.amount, 0)) }; };
  const cs = parseEnbdCard(pages);
  if (cs) { const I = cs.info; return { kind: 'card', bank: 'Emirates NBD', type: 'Credit Card', last4: I.last4, from: I.from, to: I.to, stmtDate: I.stmtDate, due: I.due, minDue: I.minDue,
    opening: I.prev ?? null, closing: I.totalDue ?? null, credits: I.credits ?? null, debits: I.purchases != null ? Math.round(((I.purchases || 0) + (I.charges || 0)) * 100) / 100 : null, sure: !!(I.stmtDate || I.to) }; }
  const st = parseEnbdAccount(pages) || parseEnbdAccount2(pages);
  if (st) return { kind: 'account', bank: st.bank, type: (/savings/i.test(st.type) ? 'Savings' : 'Current') + ' Account', last4: st.account, holder: st.info && st.info.name, from: st.from, to: st.to, ...flows(st.rows, true), sure: !!(st.from && st.to) };
  const d = window.__core.dStmtInfo ? window.__core.dStmtInfo(lines) : null; // Indian banks, and any statement with dated rows
  if (d) return { kind: 'account', ...d };
  const per = window.__core.periodIn ? window.__core.periodIn(text) : null;
  return { kind: /credit\s+card/i.test(text) ? 'card' : 'account', bank: '', type: /credit\s+card/i.test(text) ? 'Credit Card' : '', last4: (text.match(/(?:ending(?:\s+in)?|X{4}|\*{4})\s*(\d{4})\b/i) || [])[1] || '', from: per ? per[0] : '', to: per ? per[1] : '', sure: false, unknown: true };
}
/* Save statement (Accounts, every country): pick one or many PDFs from Files → one password for the locked ones (asked
   again only for a file it doesn't open) → Pocket reads each one and finds its account itself (card, current, savings,
   by the last 4 digits) → one list: the account, month and name of each, anything doubtful flagged → one share sheet
   saves every ticked file to Files. The files you picked are never changed: Pocket saves new, unlocked copies.
   Passwords are used for this batch only and never kept. */
let ss = null;
const ssMoney = v => v == null ? '' : fmt(v);
const ssAll = () => { const C = window.__core, cs = [...new Set((C.worldItems ? C.worldItems() : []).map(x => x.country))]; return cs.flatMap(c => stmtAccounts(c).map(a => ({ ...a, country: c }))); };
const ssLabel = a => placeName(a.bank, /card/i.test(a.type) ? 'card' : 'current', a.type);
function ssOpen(country) { ss = { country, A: ssAll(), files: [], pws: [], step: 'pick', msg: '' }; ssDraw(); $('ssDlg').showModal(); }
// the account a statement belongs to: same last 4 digits and kind (card or bank account); else the only one of that kind at that bank
function ssMatch(I) {
  const card = I.kind === 'card', kind = a => /card/i.test(a.type) === card, L = ss.A.filter(kind);
  return L.find(a => I.last4 && a.last4 === I.last4) || (I.bank ? (b => b.length === 1 ? b[0] : null)(L.filter(a => bankShort(a.bank) === bankShort(I.bank))) : null) || null;
}
function ssFile(x) { // month, name and what to check, from what was read and the account chosen
  const A = ss.A[x.ai], I = x.info, w = [];
  if (x.ai < 0) w.push(`Pocket couldn't find which account this ${I.kind === 'card' ? 'card' : 'bank'} statement is for: choose it.`);
  else {
    if (x.auto && !x.sure) w.push(`Is this for ${ssLabel(A)}? Pocket matched it by ${I.last4 ? 'its kind' : 'its bank'} only.`);
    if (I.last4 && A.last4 && I.last4 !== A.last4) w.push('The statement shows a different account number than the account chosen.');
    if ((I.kind === 'card') !== /card/i.test(A.type) && !I.unknown) w.push(`This is a ${I.kind === 'card' ? 'credit card' : 'bank account'} statement; the account chosen is a ${A.type}.`);
  }
  if (I.unknown) w.push("Pocket doesn't know this layout: check the month.");
  else if (!I.sure) w.push("Pocket couldn't be sure of the period: check the month.");
  if (!x.month) w.push('Choose the month.');
  const was = A && (settings.stmtSaved || []).find(y => y.acct === A.id && y.month === x.month); if (was) w.push(`Saved before on ${nice(was.at)} as ${was.name}.`);
  return w;
}
function ssNameOf(x) {
  const A = ss.A[x.ai] || { bank: x.info.bank, type: x.info.type || 'Statement', last4: x.info.last4 }, type = A.type;
  const two = ss.A.filter(y => bankShort(y.bank) === bankShort(A.bank) && y.type === type).length > 1;
  return stmtSaveName({ bank: A.bank || x.info.bank, type, last4: x.info.last4 || A.last4, two, month: x.month });
}
// Which months each account has no saved statement for: from its first statement (saved or imported) to last month.
// A month imported into Pocket but not saved to Files is told apart from a month Pocket has no statement for at all.
// One account's statement months: saved to Files, read into Pocket, or none, from its first statement to last month
// (a statement read this month counts too). Statements in Files and every account page read the same answer.
const prevMon = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return iso(d).slice(0, 7); };
const stepMon = m => { let [y, mo] = m.split('-').map(Number); mo++; if (mo > 12) { mo = 1; y++; } return `${y}-${String(mo).padStart(2, '0')}`; };
function stmtCover(a) {
  const card = /card/i.test(a.type), saved = new Set((settings.stmtSaved || []).filter(x => x.acct === a.id).map(x => x.month));
  const mine = i => a.id.startsWith('in:') ? i.acct === a.id.slice(3) : card ? /\bcard\b/i.test(i.src || '') && (!a.last4 || String(i.src).endsWith(a.last4)) : i.src === a.id;
  const imp = new Map();
  for (const i of [...(settings.imports || []), ...(dom.imports || [])]) if (!i.export && i.to && mine(i)) imp.set(stmtMonth(card ? 'card' : 'account', i.from, i.to, card ? i.to : ''), i);
  const all = [...saved, ...imp.keys()].sort(), months = [], end = [prevMon(), all[all.length - 1] || ''].sort()[1];
  if (all.length) for (let m = all[0]; m <= end; m = stepMon(m)) months.push(m);
  return { a, saved, imp, months };
}
function stmtMissing(country) {
  const prev = prevMon();
  return stmtAccounts(country).map(a => {
    const K = stmtCover(a); if (!K.months.length) return null;
    const notSaved = [], none = [];
    for (const m of K.months) if (m <= prev && !K.saved.has(m)) (K.imp.has(m) ? notSaved : none).push(m);
    return { a, saved: K.saved.size, notSaved: notSaved.reverse(), none: none.reverse() };
  }).filter(Boolean);
}
// The Statements section of every account page: newest month first, what was read, or that it is missing.
// id: a Statements account id (an ENBD account's source, 'card:<last4>', 'in:<id>'…)
const stmtRows = (id, n = 4) => {
  const a = ['uae', 'india'].flatMap(stmtAccounts).find(x => x.id === id);
  if (!a) return [];
  const K = stmtCover(a);
  return K.months.slice().reverse().slice(0, n).map(m => {
    const i = K.imp.get(m);
    return { title: window.__core.monLabel(m), sub: i ? esc(`${nice(i.from || i.to)} – ${nice(i.to)} · ${i.n || 0} entries`) : K.saved.has(m) ? 'Saved to Files' : '<span class="neg">Not added</span>', amt: i ? '✓' : '', attr: 'data-go="statements"' };
  });
};
const monList = L => L.slice(0, 6).map(m => window.__core.monLabel(m)).join(', ') + (L.length > 6 ? ` and ${L.length - 6} more` : ''); // the Statements page's month words
function ssMissingHTML(country) {
  const L = stmtMissing(country); if (!L.length) return '';
  return `<h3 class="ss-h">Statements in Files</h3>${L.map(x => `<div class="ss-miss"><b>${esc(ssLabel(x.a))}</b>${!x.notSaved.length && !x.none.length ? '<span class="ss-okl">Every month saved</span>'
    : `${x.none.length ? `<span>No statement: ${esc(monList(x.none))}</span>` : ''}${x.notSaved.length ? `<span>In Pocket, not saved to Files: ${esc(monList(x.notSaved))}</span>` : ''}`}</div>`).join('')}`;
}
function ssDraw() {
  const b = $('ssBody'), S = ss; if (!S) return;
  const msg = S.msg ? `<p class="ss-msg" role="alert">${esc(S.msg)}</p>` : '';
  if (S.step === 'pick') b.innerHTML = `<p class="sub">Pick one or more statement PDFs. Pocket finds each one's account and month, and saves an unlocked copy to Files.</p>${msg}<button type="button" class="ss-go" data-sspick>Choose PDFs</button>${ssMissingHTML(S.country)}`;
  else if (S.step === 'pw') { const x = S.files[S.at];
    b.innerHTML = `<p class="sub"><b>${esc(x.file.name)}</b> is locked. Type its password; Pocket uses it for these files only and doesn't keep it.</p>
      <input type="text" class="secret" id="ssPw" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Statement password">${msg}<button type="button" class="ss-go" data-ssunlock>Open</button><button type="button" class="ghost small ss-open" data-ssskip>Skip this file</button>`;
    setTimeout(() => { const i = $('ssPw'); if (i) i.focus(); }, 50); }
  else if (S.step === 'busy') b.innerHTML = `<p class="sub">Reading ${S.files.length === 1 ? 'the statement' : `${S.files.length} statements`}…</p>`;
  else if (S.step === 'review') {
    const ok = S.files.filter(x => x.info), opt = x => `<option value="-1"${x.ai < 0 ? ' selected' : ''}>Choose the account</option>` + S.A.map((a, i) => `<option value="${i}"${i === x.ai ? ' selected' : ''}>${esc(ssLabel(a))}${a.last4 ? ' ••' + esc(a.last4) : ''}</option>`).join('');
    const row = (x, k) => { const I = x.info, w = ssFile(x);
      return `<div class="ss-item${x.on ? '' : ' off'}"><label class="ss-tick"><input type="checkbox" data-sson="${k}"${x.on ? ' checked' : ''}><span><b>${esc(I.kind === 'card' ? 'Credit card' : I.type || 'Bank')} statement${I.from && I.to ? ` · ${nice(I.from)} – ${nice(I.to)}` : ''}</b><small>${esc(x.file.name)}</small></span></label>
        <label class="ss-f">Account<select data-ssacc="${k}">${opt(x)}</select></label>
        <div class="ss-2"><label class="ss-f">Month<input type="month" data-ssmon="${k}" value="${esc(x.month)}"></label>${I.closing != null || I.minDue != null ? `<span class="ss-fig">${I.kind === 'card' ? `Statement ${ssMoney(I.closing)}${I.minDue != null ? ` · minimum ${ssMoney(I.minDue)}` : ''}` : `Closing ${ssMoney(I.closing)}`}</span>` : ''}</div>
        <label class="ss-f">File name<input type="text" data-ssname="${k}" value="${esc(x.name)}" autocomplete="off" spellcheck="false"></label>
        ${w.map(t => `<p class="ss-warn">${esc(t)}</p>`).join('')}</div>`; };
    const bad = S.files.filter(x => !x.info), on = ok.filter(x => x.on), blocked = on.some(x => x.ai < 0 || !x.month);
    b.innerHTML = `${ok.map(x => row(x, S.files.indexOf(x))).join('')}${bad.map(x => `<p class="ss-warn"><b>${esc(x.file.name)}</b>: ${esc(x.err)}</p>`).join('')}${msg}
      ${ok.length ? `<button type="button" class="ss-go" data-sssave ${!on.length || blocked ? 'disabled' : ''}>Save ${on.length === 1 ? 'statement' : `${on.length} statements`} to Files</button>` : `<button type="button" class="ss-go" data-ssagain>Choose other PDFs</button>`}`;
  } else if (S.step === 'done') {
    b.innerHTML = `<p class="ss-ok">✓ Saved ${S.saved.length === 1 ? esc(S.saved[0]) : `${S.saved.length} statements`}</p><p class="sub">They're in the place you picked in the share sheet. Pocket didn't keep copies or passwords. A folder like <b>${esc(S.folder)}</b> keeps them in order.</p>
      <button type="button" class="ss-go" data-ssagain>Save more</button>${ssMissingHTML(S.country)}`;
  }
}
// read every picked file; a locked one tries this batch's passwords first and asks only when none opens it
async function ssRun() {
  const S = ss;
  for (S.at = 0; S.at < S.files.length; S.at++) {
    const x = S.files[S.at]; if (x.info || x.err) continue;
    S.step = 'busy'; ssDraw();
    let done = false;
    for (const pw of [undefined, ...S.pws]) {
      try { x.info = await stmtRead(new Uint8Array(x.buf.slice(0)), pw); x.pw = pw; done = true; break; } // a copy: the reader hands its bytes to a worker
      catch (e) { if (!(e && e.name === 'PasswordException')) { x.err = "Couldn't open this PDF. It may be damaged or not a statement."; done = true; console.warn('save statement', e); break; } }
    }
    if (!done) { S.step = 'pw'; S.msg = S.pws.length ? "The password you typed doesn't open this one." : ''; ssDraw(); return; } // waits for ssUnlock
    if (x.info) {
      try { // the copy to save: unlocked, and checked to open without a password
        x.blob = x.pw ? await unlockPdf(x.file, x.pw) : new Blob([x.buf.slice(0)], { type: 'application/pdf' });
        if (x.pw) { const lib = await loadPdfjs(), t = lib.getDocument({ data: new Uint8Array(await x.blob.arrayBuffer()) }); await t.promise; t.destroy(); }
      } catch (e) { x.info = null; x.err = "Couldn't make an unlocked copy of this PDF."; console.warn('save statement', e); continue; }
      const m = ssMatch(x.info); x.ai = m ? S.A.indexOf(m) : -1; x.auto = true; x.sure = !!(m && x.info.last4 && m.last4 === x.info.last4);
      x.month = stmtMonth(x.info.kind, x.info.from, x.info.to, x.info.stmtDate); x.name = ssNameOf(x); x.on = true;
    }
  }
  S.pws = []; S.msg = ''; S.step = 'review';
  ssDraw();
}
function ssUnlock(pw) {
  const S = ss; if (!pw) return;
  S.pws.push(pw); S.msg = ''; ssRun();
}
async function ssSave() {
  const S = ss, on = S.files.filter(x => x.info && x.on), seen = {};
  const files = on.map(x => { let n = (x.name.trim() || ssNameOf(x)).replace(/[\/\\:*?"<>|]+/g, '_').replace(/(\.pdf)?$/i, '.pdf'); const k = n.toLowerCase(); seen[k] = (seen[k] || 0) + 1; if (seen[k] > 1) n = n.replace(/\.pdf$/i, `_${seen[k]}.pdf`); return new File([x.blob], n, { type: 'application/pdf' }); });
  try {
    if (navigator.canShare && navigator.canShare({ files })) await navigator.share({ files });
    else for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  } catch (e) {
    S.msg = e && e.name === 'AbortError' ? 'Not saved: the share sheet was closed. Tap Save again when you\'re ready.' : `Couldn't save${e && e.message ? ` (${e.message})` : ''}. Check there's free space on the iPhone and try again.`;
    ssDraw(); return;
  }
  const at = iso(new Date()); on.forEach((x, i) => (settings.stmtSaved ||= []).push({ acct: S.A[x.ai].id, month: x.month, name: files[i].name, at })); // which months were saved, never the files or passwords
  const A0 = S.A[on[0].ai]; S.saved = files.map(f => f.name);
  S.folder = `Statements/${A0.country === 'AE' ? 'UAE' : A0.country === 'IN' ? 'India' : A0.country}/${bankShort(A0.bank)}/${A0.type}`;
  S.step = 'done'; persist([], true); ssDraw();
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-savestmt],[data-sspick],[data-ssunlock],[data-ssskip],[data-sssave],[data-ssagain],#ssX'); if (!t) return;
  if (t.id === 'ssX') { $('ssDlg').close(); return; }
  if (t.dataset.savestmt) return ssOpen(t.dataset.savestmt);
  if (!ss) return;
  if (t.hasAttribute('data-sspick')) $('ssPick').click();
  else if (t.hasAttribute('data-ssunlock')) ssUnlock($('ssPw').value);
  else if (t.hasAttribute('data-ssskip')) { ss.files[ss.at].err = 'Skipped: locked, no password.'; ss.msg = ''; ssRun(); }
  else if (t.hasAttribute('data-sssave')) ssSave();
  else if (t.hasAttribute('data-ssagain')) { ss = { ...ss, files: [], pws: [], step: 'pick', msg: '' }; ssDraw(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'ssPw') { e.preventDefault(); ssUnlock(e.target.value); } });
document.addEventListener('change', e => {
  if (!ss) return; const d = e.target.dataset; let k = d.sson ?? d.ssacc ?? d.ssmon ?? d.ssname; if (k == null) return; const x = ss.files[+k];
  if (d.ssname != null) { x.name = e.target.value; x.named = true; return; }
  if (d.sson != null) x.on = e.target.checked;
  if (d.ssacc != null) { x.ai = +e.target.value; x.auto = false; }
  if (d.ssmon != null) x.month = e.target.value;
  if (!x.named) x.name = ssNameOf(x);
  ssDraw();
});
$('ssPick').addEventListener('change', async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length || !ss) return;
  ss.files = []; ss.pws = [];
  for (const f of fs) { const buf = await f.arrayBuffer(); ss.files.push({ file: f, buf, ...(new Uint8Array(buf.slice(0, 5)).join() === '37,80,68,70,45' ? {} : { err: "This isn't a PDF." }) }); } // copies in memory; the files in Files stay as they are
  ssRun();
});
$('ssDlg').addEventListener('close', () => { if ($('ssDlg').open) return; ss = null; $('ssBody').innerHTML = ''; }); // reopened at once: keep the new one
// After an upload: each statement just read, named by the same rule from its import record
function stmtFileName(imp) {
  const a = imp.acct ? (dom.accounts || []).find(x => x.id === imp.acct) : null, card = !a && /\bcard\b/i.test(imp.src || '');
  const bank = a ? a.bank : String(imp.src || '').replace(/\s*(credit\s+)?card\b.*$|\s*(current|savings)?\s*account\b.*$|\s*••.*$/i, '').trim();
  const type = a ? acctProduct(a.type) || 'Savings Account' : card ? 'Credit Card' : /savings/i.test(imp.src) ? 'Savings Account' : 'Current Account';
  const last4 = a ? a.last4 : (String(imp.src || '').match(/(\d{4})\s*$/) || [])[1] || '';
  const two = stmtAccounts(a ? 'IN' : 'AE').filter(x => bankShort(x.bank) === bankShort(bank) && x.type === type).length > 1;
  return stmtSaveName({ bank, type, last4, two, month: stmtMonth(card ? 'card' : 'account', imp.from, imp.to, card ? imp.to : '') });
}
async function pdfLines(buf, password) {
  const lib = await loadPdfjs();
  const doc = await lib.getDocument({ data: buf, password, isEvalSupported: false }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5], w: i.width }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of items) { const l = lines.find(l => Math.abs(l.y - it.y) < 3); if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] }); }
    lines.forEach(l => l.items.sort((a, b) => a.x - b.x));
    lines.sort((a, b) => b.y - a.y);
    pages.push(lines);
  }
  return pages;
}
const DATE_RE = /^(\d{2}) ([A-Z][a-z]{2}) (\d{4})$/;
const toIso = s => { const m = s.match(DATE_RE); return m ? `${m[3]}-${String(MON[m[2]] + 1).padStart(2, '0')}-${m[1]}` : ''; };
const num = s => { const m = String(s).replace(/,/g, '').match(/^(-?\d+(?:\.\d+)?)\s*(Cr|Dr)?$/i); if (!m) return null; let v = parseFloat(m[1]); if (m[2] && /dr/i.test(m[2])) v = -v; return v; };
function parseEnbdAccount(pages) {
  const all = pages.flat().map(l => l.items.map(i => i.s).join(' ')).join('\n');
  if (!/STATEMENT OF ACCOUNT FOR THE PERIOD OF/i.test(all)) return null;
  const acct = (all.match(/Account No\.?\s+(\d{6,})/) || [])[1] || '';
  const per = all.match(/PERIOD OF\s+(\d{2} [A-Z][a-z]{2} \d{4})\s+to\s+(\d{2} [A-Z][a-z]{2} \d{4})/);
  const type = titleCase((all.match(/Account Type\s+([A-Z ]+ACCOUNT)/) || [])[1] || 'Account');
  const rows = [];
  for (const lines of pages) {
    const hi = lines.findIndex(l => ['Debits', 'Credits', 'Balance'].every(w => l.items.some(i => i.s === w)));
    if (hi < 0) continue;
    const col = w => { const it = lines[hi].items.find(i => i.s === w); return it.x + it.w / 2; };
    const cx = { d: col('Debits'), c: col('Credits'), b: col('Balance') };
    const descX = (lines[hi].items.find(i => i.s === 'Description') || { x: 100 }).x - 80;
    let cur = null;
    for (const l of lines.slice(hi + 1)) {
      const first = l.items[0];
      if (/electronically generated|^signature$/i.test(first.s) || l.items.some(i => i.s === '/')) { cur = null; continue; }
      if (DATE_RE.test(first.s)) {
        cur = { date: toIso(first.s), desc: [], amount: 0, balance: null };
        rows.push(cur);
        for (const it of l.items.slice(1)) {
          const v = num(it.s), c = it.x + it.w / 2;
          if (v !== null && c > cx.d - 60) {
            const near = Object.entries(cx).sort((a, b) => Math.abs(a[1] - c) - Math.abs(b[1] - c))[0][0];
            if (near === 'b') cur.balance = v; else if (near === 'd') cur.amount = -Math.abs(v); else cur.amount = Math.abs(v);
          } else cur.desc.push(it.s);
        }
      } else if (cur && first.x > descX && first.x < cx.d - 40) {
        cur.desc.push(...l.items.filter(i => i.x < cx.d - 40).map(i => i.s));
      }
    }
  }
  rows.forEach(r => { r.desc = r.desc.join(' ').replace(/\s+/g, ' ').trim(); });
  let bad = 0;
  for (let i = 0; i < rows.length - 1; i++) if (rows[i].balance != null && rows[i + 1].balance != null && Math.abs(rows[i + 1].balance + rows[i].amount - rows[i].balance) > 0.01) bad++;
  const info = {
    name: titleCase((all.match(/^\s*([A-Z][A-Z .'-]{3,60}?)\s+Date\s+\d{2} [A-Z][a-z]{2} \d{4}/m) || [])[1] || ''),
    iban: (all.match(/\b(AE\d{21})\b/) || [])[1] || '', acctNo: acct,
    branch: titleCase((all.match(/Branch\s+([A-Z][A-Z ]+?BRANCH)/) || [])[1] || ''), type,
    currency: (all.match(/Currency\s+([A-Z]{3})\b/) || [])[1] || 'AED' };
  return { kind: 'account', bank: 'Emirates NBD', info, account: acct.slice(-4), type, from: per ? toIso(per[1]) : '', to: per ? toIso(per[2]) : '', rows, bad };
}
/* Emirates NBD "Statement Details" PDF, both versions of it:
   - newer: Date, Details, Debit, Credit, Balance; dates 02/11/2026; each row's text sits above and below its date line
   - 2023–2025: Date, Description, Debits, Credits, Balance; dates 03MAR23; the text runs below the date line and the
     amounts sit on the row's last line; pages end in CARRIED FORWARD and start with BROUGHT FORWARD
   A card payment carries the day you paid inside its text (02−11−2026 or 03-03-2023), and that day is used, so the row
   matches the same payment from the app export or an SMS. */
const info_ok = I => I && I.check ? Object.values(I.check).every(Boolean) : null; // the statement's own totals add up to its rows
function parseEnbdAccount2(pages) {
  const all = pages.flat().map(l => l.items.map(i => i.s).join(' ')).join('\n');
  if (!/Statement Details/i.test(all) || !/Statement period/i.test(all)) return null;
  const MONU = Object.fromEntries(Object.entries(MON).map(([k, v]) => [k.toUpperCase(), String(v + 1).padStart(2, '0')]));
  const dm = s => { let m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (m) return `${m[3]}-${m[2]}-${m[1]}`; m = String(s).match(/^(\d{2})([A-Z]{3})(\d{2})$/); return m && MONU[m[2]] ? `20${m[3]}-${MONU[m[2]]}-${m[1]}` : ''; };
  const per = all.match(/(\d{2})[−\/-](\d{2})[−\/-](\d{4})\s+to\s+(\d{2})[−\/-](\d{2})[−\/-](\d{4})/);
  const acct = (all.match(/Account (?:number|No\.?)\s+(\d{6,})/i) || [])[1] || '';
  const type = titleCase((all.match(/Account type\s+([A-Z ]+ACCOUNT)/) || [])[1] || 'Account');
  const rows = [], all2 = []; let open = null, carry = null; // carry: the last row of the page before, whose last line can run onto this page
  let pn = 0;
  for (const lines of pages) {
    pn++;
    const hi = lines.findIndex(l => [/^Debits?$/, /^Credits?$/, /^Balance$/].every(w => l.items.some(i => w.test(i.s))));
    if (hi < 0) continue;
    const col = w => { const it = lines[hi].items.find(i => w.test(i.s)); return it.x + it.w / 2; };
    const cx = { d: col(/^Debits?$/), c: col(/^Credits?$/), b: col(/^Balance$/) };
    const body = lines.slice(hi + 1), stop = body.findIndex(l => /correctness of the statement|electronically generated|Head O/i.test(l.items.map(i => i.s).join(' ')) || /[؀-ۿ]/.test(l.items[0].s));
    const B = stop < 0 ? body : body.slice(0, stop);
    // a row starts with a date in the Date column, the leftmost column; a date inside the text (03/03/2023 09:04) sits further right
    const dx = Math.min(...B.filter(l => dm(l.items[0].s)).map(l => l.items[0].x)), isHead = l => dm(l.items[0].s) && l.items[0].x <= dx + 20;
    const heads = B.filter(isHead), below = heads.some(l => /^\d{2}[A-Z]{3}\d{2}$/.test(l.items[0].s)); // 2023–2025: text below the date
    // a line's amounts go to its row: in the Debit, Credit or Balance column by where they sit
    const take = (r, l, items) => { for (const it of items) { const v = num(it.s.replace(/\s+(?=Cr|Dr)/i, ' ')), c = it.x + it.w / 2;
        if (v !== null && c > cx.d - 60) { const near = Object.entries(cx).sort((a, b) => Math.abs(a[1] - c) - Math.abs(b[1] - c))[0][0]; if (near === 'b') r.balance = v; else if (near === 'd') r.amount = -Math.abs(v); else r.amount = Math.abs(v); }
        else r.desc.push({ y: l.y, p: pn, s: it.s }); } };
    const pageRows = heads.map(l => { const r = { y: l.y, date: dm(l.items[0].s), desc: [], amount: 0, balance: null, fwd: /BROUGHT FORWARD/i.test(l.items.map(i => i.s).join(' ')) }; take(r, l, l.items.slice(1)); return r; });
    // every other text line belongs to its row: the date line above it (2023–2025) or the nearest one (newer)
    for (const l of B) {
      if (isHead(l) || !pageRows.length || (below && /^(CARRIED|BROUGHT) FORWARD/i.test(l.items.map(i => i.s).join(' ')))) continue;
      let r = below ? pageRows.filter(p => p.y >= l.y).pop() : pageRows.reduce((a, b) => Math.abs(b.y - l.y) < Math.abs(a.y - l.y) ? b : a);
      if (below && r && r.fwd && carry) r = carry; // the rest of last page's row, under this page's BROUGHT FORWARD
      if (!r) continue;
      if (below) take(r, l, l.items); // the 2023–2025 layout puts the amounts on a row's last line
      else if (Math.abs(r.y - l.y) < 16) r.desc.push(...l.items.filter(i => i.x < cx.d - 40).map(i => ({ y: l.y, p: pn, s: i.s })));
    }
    all2.push(...pageRows); carry = pageRows.filter(r => !r.fwd).pop() || carry;
  }
  for (const r of all2) {
      const text = r.desc.sort((a, b) => a.p - b.p || b.y - a.y).map(d => d.s).join(' ').replace(/\s+/g, ' ').trim(); // reading order: page by page, top to bottom
      if (/BROUGHT FORWARD/i.test(text)) { if (open == null) open = r.balance; continue; }
      const paid = text.match(/\b(\d{2})[−-]\s?(\d{2})[−-]\s?(\d{4})\b/); // the day paid, written inside the text
      const d = paid ? `${paid[3]}-${paid[2]}-${paid[1]}` : r.date;
      rows.push({ date: d <= r.date && d >= iso(new Date(pd(r.date) - 10 * 864e5)) ? d : r.date, desc: text.replace(/−/g, '-'), amount: r.amount, balance: r.balance });
  }
  let bad = 0;
  for (let i = 1; i < rows.length; i++) if (rows[i].balance != null && rows[i - 1].balance != null && Math.abs(rows[i - 1].balance + rows[i].amount - rows[i].balance) > 0.01) bad++;
  rows.reverse(); // newest first, like the older layout
  const info = { name: titleCase((all.match(/Statement Date:[^\n]*\n\s*([A-Z][A-Z .'-]{3,60})\s*$/m) || [])[1] || ''), iban: (all.match(/\b(AE\d{21})\b/) || [])[1] || '', acctNo: acct,
    branch: titleCase((all.match(/Branch\s+([A-Z][A-Z ]+?BRANCH)/) || [])[1] || ''), type, currency: (all.match(/Currency\s+([A-Z]{3})\b/) || [])[1] || 'AED' };
  return { kind: 'account', bank: 'Emirates NBD', info, account: acct.slice(-4), type, from: per ? `${per[3]}-${per[2]}-${per[1]}` : '', to: per ? `${per[6]}-${per[5]}-${per[4]}` : '', rows, bad };
}
function parseEnbdCard(pages) {
  const lines = pages.map(ls => ls.map(l => ({ y: l.y, items: l.items, text: l.items.map(i => i.s).join(' ') })));
  const all = lines.flat().map(l => l.text).join('\n');
  if (!/Credit Card Statement/i.test(all) || !/Minimum Payment Due/i.test(all)) return null;
  const DMY = /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const dmy = s => { const m = s.match(DMY); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
  const money = s => { const m = String(s).replace(/,/g, '').match(/^(\d+(?:\.\d+)?)(CR)?$/i); return m ? (m[2] ? -1 : 1) * parseFloat(m[1]) : null; };
  const last4 = (all.match(/\d{4} X{4} X{4} (\d{4})/) || [])[1] || '';
  const typ = ((lines[0].find(l => /^Card Type:/.test(l.text)) || {}).text || '').replace(/^Card Type:\s*/, '').trim();
  const per = all.match(/(\d{2})-([A-Z][a-z]{2})-(\d{2}) to (\d{2})-([A-Z][a-z]{2})-(\d{2})/);
  const pIso = (d, mo, y) => `20${y}-${String(MON[mo] + 1).padStart(2, '0')}-${d}`;
  const info = { last4, type: typ, from: per ? pIso(per[1], per[2], per[3]) : '', to: per ? pIso(per[4], per[5], per[6]) : '' };
  // header facts
  const p1 = lines[0];
  const hi = p1.findIndex(l => /Credit Limit/.test(l.text) && /Minimum Payment Due/.test(l.text));
  if (hi >= 0) {
    const vals = p1.slice(hi + 1).find(l => l.items.length >= 5 && l.items.every(i => /^[\d,./]+$/.test(i.s)));
    if (vals) { const v = vals.items.map(i => i.s); info.limit = money(v[0]); info.available = money(v[1]); info.stmtDate = dmy(v[2]); info.due = dmy(v[3]); info.minDue = money(v[4]); }
  }
  // summary
  for (const ls of lines) {
    const si = ls.findIndex(l => /Previous Statement/.test(l.text) && /Current Balance/.test(l.text));
    if (si < 0) continue;
    const vals = ls.slice(si + 1).find(l => l.items.length >= 6 && l.items.every(i => /^[\d,.]+$/.test(i.s)));
    if (vals) { const v = vals.items.map(i => money(i.s)); Object.assign(info, { prev: v[0], purchases: v[1], charges: v[2], credits: v[3], totalDue: v[4], current: v[5] }); }
  }
  const rate = all.match(/\n?\s*[\d,]+\s+[\d,]+\s+(\d+(?:\.\d+)?)%\s+\d+\s+[\d.,]+/);
  info.rate = rate ? parseFloat(rate[1]) : null;
  // transactions + EMIs
  const rows = [], emis = [];
  for (const ls of lines) {
    const hdr = ls.findIndex(l => /^Transaction Date/.test(l.text) && /Amount/.test(l.text));
    if (hdr < 0) continue;
    const body = ls.slice(hdr + 1);
    body.forEach((l, i) => {
      const it = l.items; if (!it.length || !DMY.test(it[0].s) || it[0].x > 90) return;
      const amt = money(it[it.length - 1].s); if (amt === null) return;
      if (it[1] && DMY.test(it[1].s)) {
        const desc = it.slice(2, -1).map(x => x.s).join(' ').replace(/\s+/g, ' ').trim();
        rows.push({ date: dmy(it[0].s), posted: dmy(it[1].s), desc, amount: -amt });
      } else if (/INSTAL+MENT/i.test(l.text)) {
        const k = l.text.match(/\((\d+)\/(\d+)\)/);
        const near = body.slice(i + 1, i + 4).map(x => x.text).join(' ');
        const orig = (near.match(/([A-Za-z ]+?)\s+([\d,]+\.\d{2})/) || []);
        const rem = (near.match(/Remaining Princip\w* Balance\s+([\d,]+\.\d{2})/i) || [])[1];
        const nm = (near.match(/^\s*([A-Za-z][\w.&'\-]*(?: [A-Za-z][\w.&'\-]*)*)\s+[\d,]+\.\d{2}/) || [])[1]; // "Shop.com 1200.00", "ABC-SHOP 999.00": dots and dashes kept
        emis.push({ start: dmy(it[0].s), k: k ? +k[1] : null, n: k ? +k[2] : null, amt, kind: (nm || orig[1] || 'Instalment plan').trim(), original: orig[2] ? money(orig[2]) : null, remaining: rem ? money(rem) : null });
        rows.push({ date: info.stmtDate || info.to, posted: info.stmtDate || info.to, desc: `INSTALLMENT PLAN EMI ${k ? k[0] : ''} ${(orig[1] || '').trim()}`.trim(), amount: -amt, emi: true });
      }
    });
  }
  // the bank's "Interest/Other Charges" is every interest, fee and VAT line (processing fee, VAT on it, misc fees) –
  // the same fees rule Pocket files them by (KW charges); everything else debited is "Purchase / Cash Advance"
  const fee = r => FEE_RE.test(String(r.desc).toUpperCase());
  const sumDeb = rows.filter(r => r.amount < 0 && !fee(r)).reduce((a, r) => a - r.amount, 0);
  const sumCr = rows.filter(r => r.amount > 0).reduce((a, r) => a + r.amount, 0);
  const sumFin = rows.filter(r => r.amount < 0 && fee(r)).reduce((a, r) => a - r.amount, 0);
  info.check = info.totalDue != null ? {
    purchases: Math.abs(sumDeb - info.purchases) < 0.02, credits: Math.abs(sumCr - info.credits) < 0.02, charges: Math.abs(sumFin - info.charges) < 0.02,
    total: Math.abs(info.prev + info.purchases + info.charges - info.credits - info.totalDue) < 0.02,
  } : null;
  return { kind: 'card', bank: 'Emirates NBD', info, rows, emis };
}
// the old way a card row was named, kept only to recognise rows that still carry it
/* One short, clean name for a shop or service, from any bank's text (statement, export or SMS):
   no city or country, no company words (LLC, FZ, Trading), no endings the bank cut off (Restaur → Restaurant),
   no payment-processor prefixes (TAP*, SQ*), and the usual name for big brands (YouTube, Google One, Keeta). */
const CUTS = { RESTAUR: 'RESTAURANT', RESTAURA: 'RESTAURANT', RESTAURAN: 'RESTAURANT', REST: 'RESTAURANT', RESTRNT: 'RESTAURANT', MINIMA: 'MINIMART', MINIMAR: 'MINIMART', SUPERMAR: 'SUPERMARKET', SUPERMARK: 'SUPERMARKET', SUPERMARKE: 'SUPERMARKET', CAFETERI: 'CAFETERIA', CAFET: 'CAFETERIA', PHARMAC: 'PHARMACY', PHARM: 'PHARMACY', GROCER: 'GROCERY', BAKER: 'BAKERY', SERV: 'SERVICES', SERVI: 'SERVICES', INVESTMEN: 'INVESTMENT', SAL: 'SALOON', SALO: 'SALOON', SALOO: 'SALOON', TRAD: 'TRADING', TRADI: 'TRADING', POLY: 'POLYCLINIC', BRAN: '', BROADB: 'BROADBAND', BROADBA: 'BROADBAND', OPTIC: 'OPTICAL' };
const BRANDS = [[/YOUTUBE/, 'YouTube'], [/GOOGLE\s*\*?\s*ONE/, 'Google One'], [/^GOOGLE\b/, 'Google'], [/^(TAP\s?\*\s?)?KEETA/, 'Keeta'], [/^TABB(Y\b|\*)/, 'Tabby'], [/^TAMARA\b/, 'Tamara'], [/^POSTPAY\b/, 'Postpay'], [/^NOON\s+FOOD/, 'Noon Food'], [/^NOON\b/, 'Noon'], [/^AMAZON|^AMZN/, 'Amazon'], [/^TALABAT/, 'Talabat'], [/^CAREEM/, 'Careem'], [/^UBER\b/, 'Uber'], [/^NETFLIX/, 'Netflix'], [/^SPOTIFY/, 'Spotify'], [/^APPLE\.COM|^APPLE\b/, 'Apple'], [/^Z\s?M\s?C\s+PHARMACY/, 'ZMC Pharmacy'], [/^ZMC\s+HEALTH/, 'ZMC Health Clinic'], [/^(ETISALAT\b|E&)/, 'e&'], [/^DU\b/, 'du'], [/^SMART DUBAI|^DIGITAL DUBAI/, 'Digital Dubai'], [/^LANDMARK/, 'Landmark'], [/^KFC\b|KUWAIT FOOD/, 'KFC'], [/BHA ?RAT CONNECT\s+BROADB/, 'Broadband Bill'], [/BHA ?RAT CONNECT\s+ELECTR/, 'Electricity Bill'], [/BHA ?RAT CONNECT\s+FASTAG/, 'FASTag Recharge'], [/BHA ?RAT CONNECT/, 'Utility Bill'], [/^SPOTIFY/, 'Spotify']];
const CAPS = new Set(['KFC', 'ADNOC', 'ENOC', 'ZMC', 'DEWA', 'RTA', 'IKEA', 'BMW', 'USA', 'UAE', 'ATM', 'EMI', 'HP', 'LG', 'DHL']);
const MIXED = { AUTOPAY: 'AutoPay' }; // words with their own casing
// One rule, for every bank and every name cleaner: a payment-channel word glued to the front of a name ("AUTOPAY GOOGLE PLAY",
// "POS KFC", "UPI/…") comes off with its separator. Pocket's own label "AutoPay · biller" keeps the channel only when the biller is too short to name.
const CHANNEL = /^(?:AUTOPAY|BILLPAY|(?:ECOM|POS|NACH|ACH|NEFT|IMPS|RTGS|UPI|MB|IB|BIL)\b)(?!\s*·)[\s:\/|-]*(?=[A-Z0-9])/i; // the long words also come off when glued (AUTOPAYBHARAT)
function stripChannel(s) {
  s = String(s || '');
  const own = s.match(/^AUTOPAY\s*·\s*(.+)$/i); if (own) return (own[1].match(/[A-Z]/gi) || []).length >= 4 ? own[1] : s; // "AutoPay · Zed" stays: too short to name anyone
  const t = s.replace(CHANNEL, ''); return /[A-Z]/i.test(t) ? t : s;
}
// The bank's own wording around a payment that isn't the payment (Indian Bank ends every row with "/BRANCH : ATM SERVICE BRANCH").
// Every reader (names, categories, keys) reads the text through this first.
// a statement's page note ("*All dates are in DD-MM-YY format") that a reader caught on the last row of a page is not part of the row
function bankText(desc) { return String(desc || '').replace(/\s+/g, ' ').replace(/\s*\*\s*All dates are in\b.*$/i, '').replace(/\s*\/\s*BRANCH\s*:[^/]*\/?\s*$/i, '').replace(/^BRANCH\s*:\s*[A-Z .]+\//i, '').trim(); }
// One reader for every bank: clean text, then the country's own rules (India's banks write UPI/NEFT/IMPS, the rest
// read like the UAE's). Anything that knows only "which country" asks this, never a reader directly.
const readBank = (desc, amount, country) => country === 'IN' ? window.__core.dDescribe(desc, amount) : describe(desc, amount);
function shortName(raw) {
  let s = String(raw || '').toUpperCase().replace(/[−–]/g, '-').replace(/\s+/g, ' ').trim();
  s = s.replace(/\s+\S*:AE\b.*$/, '').replace(/:AE\b.*$/, '').replace(/\s+\d{6}\b.*$/, '').replace(/\s+\d{2}-\d{2}-.*$/, '').replace(/\s+[\d.]+,AED.*$/, '').trim();
  s = s.replace(/\s+\d+(?:\.\d+)?\s+[A-Z]{3}$/, ''); // "6.53 USD" of a foreign spend
  s = s.replace(/\s+(?:DUBAI|AJMAN|SHARJAH|ABU DHABI|AL AIN|RAS AL KHAIMAH|FUJAIRAH|UMM AL QUWAIN)\s+(?:ARE|AE|UAE)$/, '').replace(/\s+[\d-]{7,}(?:\s+[A-Z]{3})?$/, '').replace(/\s+(?:ARE|USA|GBR|IRL|NLD|SGP|LUX|IND)$/, '');
  s = stripChannel(s);
  for (const [re, n] of BRANDS) if (re.test(s)) return n;
  s = s.replace(/^(?:TAP|SQ|SP|PYPL|PAYPAL|SUMUP|ZTL|IZ)\s?\*\s?/, '').replace(/^\*+\s*/, '');
  s = s.replace(/\s+SUPER M$/, ' SUPERMARKET');
  const w = s.split(' '); if (CUTS[w[w.length - 1]] !== undefined) { w[w.length - 1] = CUTS[w[w.length - 1]]; if (!w[w.length - 1]) w.pop(); }
  else if (w.length > 2 && w[w.length - 1].length <= 2 && !/^(AL|EL|DE|LA|\d+)$/.test(w[w.length - 1])) w.pop(); // a letter or two cut off at the end
  s = w.join(' ');
  for (let i = 0; i < 2; i++) s = s.replace(/\s+(?:L\.?L\.?C|FZ ?LLC|FZE|FZCO|FZ|CO|LL|LTD|LIMITED|GENERAL TRADING|TRADING|INVESTMENTS?|RETAIL INVESTMENT|BR OF .+|DB DELIVERY.*)$/, '');
  return s.split(' ').filter(Boolean).map(x => CAPS.has(x) ? x : MIXED[x] || x.charAt(0) + x.slice(1).toLowerCase()).join(' ') || titleCase(raw);
}
const cardLabel = desc => shortName(desc);
async function importCard(st, file, box) {
  const I = st.info; I.last4 = cardNo(I.last4); const src = `Emirates NBD card ••${I.last4}`; // an old ending is the same card
  let c = cardOf(I.last4);
  if (!c) { c = { id: 'c' + I.last4, last4: I.last4, name: '', limit: null, balance: null, stmt: null, minDue: null, due: '', rate: 3.25, shield: false }; settings.cards.push(c); }
  const newer = !c.info || (I.stmtDate || '') >= (c.info.stmtDate || '');
  if (newer) {
    c.info = I; c.name = `${I.type || 'Credit card'} ••${I.last4}`.replace(/^U By Emaar/, 'U By Emaar');
    c.limit = I.limit; c.stmt = I.totalDue; c.minDue = I.minDue; c.due = I.due; if (I.rate) c.rate = I.rate;
    c.emiMonthly = st.emis.reduce((a, e) => a + e.amt, 0); c.manualBal = false;
  }
  const months = new Set(tx.filter(t => t.fromExport && t.onCard && t.card === I.last4 && t.date >= I.from && t.date <= I.to).map(t => t.date.slice(0, 7)));
  for (const t of tx) if (t.fromExport && t.onCard && t.card === I.last4 && t.date >= I.from && t.date <= I.to) archive('tx', t, '', 'App export of dates this card statement covers');
  tx = tx.filter(t => !(t.fromExport && t.onCard && t.card === I.last4 && t.date >= I.from && t.date <= I.to));
  const have = new Set(tx.map(t => t.id)); let added = 0; const seen = {};
  for (const r of st.rows) {
    const base = [src, r.date, r.posted, r.amount, r.desc].join('|'); seen[base] = (seen[base] || 0) + 1;
    const id = hashId(base + '|' + seen[base]);
    if (have.has(id)) continue;
    const D = r.desc.toUpperCase();
    let cat, label = cardLabel(r.desc), note = '';
    // a payment to the card, a refund from a shop, interest, or an instalment: one short name each
    if (r.amount > 0 && window.__same.cardPayIn.test(D)) { cat = 'ccpay'; label = 'Card payment'; }
    else if (r.amount > 0) { cat = 'refund'; label = shortName(r.desc); note = 'Refund'; }
    else if (/FINANCE CHARGE/.test(D)) { cat = 'charges'; label = 'Interest'; }
    else if (r.emi) { cat = 'loan'; label = `Card EMI ${(r.desc.match(/\((\d+\/\d+)\)/) || [, ''])[1]}`.trim(); note = (r.desc.match(/\)\s*(.+)$/) || [, ''])[1]; }
    else { const d = describe(r.desc, r.amount); cat = d.cat === 'transfer' ? 'other' : d.cat; }
    const key = r.emi ? 'CARD EMI' : label.toUpperCase();
    { const fx = r.desc.match(/\s([\d,]+\.\d{2})\s+([A-Z]{3})(?:\s*\(|$)/); if (fx && fx[2] !== 'AED' && !note) note = `${fx[2]} ${fx[1]}`; } // a foreign spend keeps what it cost in its own money
    tx.push({ id, date: r.date, desc: r.desc, amount: r.amount, balance: null, src, onCard: true, label, note, card: I.last4, key, cat: settings.rules[key] || cat });
    have.add(id); added++; months.add(r.date.slice(0, 7));
  }
  for (const e of st.emis) {
    const pid = `emi-${I.last4}-${e.start}`;
    const p = settings.plans.find(x => x.id === pid) || cardPlanOf(I.last4, e.n || 1, e.amt, mIdx(e.start));
    const plan = { id: pid, prov: 'Card EMI (Emirates NBD)', name: e.kind || 'Instalment plan', of: e.original || null, amt: e.amt, n: e.n || 1, paid: e.k || 0, first: e.start, freq: '1m', fee: 0, viaCard: I.last4, remaining: e.remaining };
    // the statement furthest into the plan wins, in whatever order statements are added
    if (!p) settings.plans.push(plan); else if (plan.paid >= p.paid) { Object.assign(p, { paid: plan.paid, amt: plan.amt, remaining: plan.remaining }); if (p.auto) { Object.assign(p, { name: plan.name, of: plan.of || p.of }); delete p.auto; } }
  }
  sortTx();
  settings.imports = settings.imports.filter(i => !(i.src === src && i.from === I.from && i.to === I.to));
  settings.imports = settings.imports.filter(i => !(i.src === src && i.from === I.from && i.to === I.to));
  settings.imports.unshift({ src, from: I.from, to: I.to, n: st.rows.length, at: iso(new Date()), ok: info_ok(st.info) });
  persist([...months], true);
  const ck = I.check, okAll = ck && ck.purchases && ck.credits && ck.charges && ck.total;
  box.className = 'alert ' + (okAll ? 'ok' : 'warn');
  box.innerHTML = `<b>${esc(file.name)}</b>${esc(c.name)}, ${nice(I.from)} – ${nice(I.to)}: ${st.rows.length} lines read, ${added} new. Statement balance ${MH(I.totalDue, 'AED')}, minimum ${MH(I.minDue, 'AED')} due ${I.due ? nice(I.due) : '–'}.`
    + (okAll ? '<br>Every total on the statement matches the transactions.' : '<br><span class="neg">Some totals didn\'t match the transactions – please compare with the PDF.</span>');
  if (months.size) { const m = [...months].sort().pop(); txMonth = m; }
  renderAll();
}
// Card EMI plans from the statement lines Pocket holds, any bank: how far each plan has got, plans no statement set up
// (lines added before plans were read), and plans paid off early – a FORECLOSURE line after the last instalment.
const mIdx = d => +String(d).slice(0, 4) * 12 + +String(d).slice(5, 7);
function cardPlanOf(card, n, amt, base) { // the same plan: one card, as many instalments, the same instalment (the last may differ by cents), started then
  return (settings.plans || []).find(p => p.viaCard === card && p.n === n && Math.abs(p.amt - amt) < 0.1 && Math.abs(mIdx(p.first) - base) <= 2);
}
function syncCardPlans() {
  const runs = [], ends = [];
  for (const t of tx) {
    if (!t.onCard || !t.card) continue; const D = String(t.desc || '');
    if (t.amount < 0 && window.__same.planPayoff.test(D.toUpperCase())) { ends.push(t); continue; }
    const m = D.match(/^INSTAL+MENT PLAN EMI \((\d+)\/(\d+)\)\s*(.*)$/i); if (!m) continue;
    const k = +m[1], n = +m[2], a = -t.amount, base = mIdx(t.date) - k;
    let r = runs.find(x => x.card === t.card && x.n === n && Math.abs(x.amt - a) < 0.1 && Math.abs(x.base - base) <= 1);
    if (!r) runs.push(r = { card: t.card, n, amt: a, base, name: m[3].trim(), k: 0, last: '', first: t.date, k0: k });
    if (k > r.k) { r.k = k; r.last = t.date; } if (k < r.k0 || (k === r.k0 && t.date < r.first)) { r.k0 = k; r.first = t.date; }
    if (k < n) r.amt = a; // the last instalment may be a few cents off; the others set the amount
  }
  let ch = 0; const open = [];
  for (const r of runs) {
    let p = cardPlanOf(r.card, r.n, r.amt, r.base);
    if (!p) {
      const conv = tx.find(t => t.onCard && t.card === r.card && t.amount > 0 && window.__same.cardToPlan.test(String(t.desc).toUpperCase()) && Math.abs(mIdx(t.date) - r.base) <= 1 && t.amount <= r.amt * r.n * 1.01 && t.amount >= r.amt * r.n * 0.8);
      const y = Math.floor((r.base - 1) / 12), first = conv ? conv.date : `${y}-${String(r.base - y * 12).padStart(2, '0')}-${r.first.slice(8)}`; // started the month before its first instalment
      const id0 = `emi-${r.card}-${first}`, id = settings.plans.some(x => x.id === id0) ? `${id0}-${Math.round(r.amt * 100)}` : id0; // two plans started the same day
      { p = { id, prov: 'Card EMI', name: r.name.length >= 3 ? r.name : 'Instalment plan', of: conv ? conv.amount : null, amt: r.amt, n: r.n, paid: 0, first, freq: '1m', fee: 0, viaCard: r.card, remaining: null, auto: true }; settings.plans.push(p); ch++; }
    }
    if (r.k > p.paid) { p.paid = r.k; p.remaining = null; ch++; } // a later line than its last statement: the old balance no longer holds
    if (!p.closed && p.paid < p.n) open.push({ p, last: r.last });
  }
  // paid off early: the payoff is about what was left – pair each payoff line with the plan whose remaining instalments it fits best
  for (const f of ends) {
    if ((settings.plans || []).some(p => p.closedBy === f.id)) continue;
    let best = null, bd = 1;
    for (const o of open) { if (o.p.viaCard !== f.card || o.p.closed || f.date < o.last || pd(f.date) - pd(o.last) > 45 * 864e5) continue;
      const q = (o.p.n - o.p.paid) * o.p.amt / -f.amount; if (q < 0.95 || q > 1.2) continue; const d = Math.abs(q - 1); if (d < bd) { bd = d; best = o.p; } }
    if (best) { best.closed = f.date; best.closedBy = f.id; ch++; }
  }
  if (ch) settingsDirty = true;
  return ch;
}
// Where each instalment of a card plan was seen: "6 Dec statement", from the statement's own line (any bank)
function planSeen(p) {
  const o = {}; if (!p.viaCard) return o;
  for (const t of tx) {
    if (!t.onCard || t.card !== p.viaCard) continue; const m = String(t.desc || '').match(/^INSTAL+MENT PLAN EMI \((\d+)\/(\d+)\)/i);
    if (!m || +m[2] !== p.n || Math.abs(-t.amount - p.amt) >= (+m[1] === p.n ? 1 : 0.1) || Math.abs(mIdx(t.date) - +m[1] - mIdx(p.first)) > 2) continue;
    o[+m[1] - 1] = `${nice(t.date)} statement`;
  }
  return o;
}
const hashId = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return 't' + (h >>> 0).toString(36); };

/* ---------- Emirates NBD app card export (.xlsx) ---------- */
async function unzipText(buf, wanted) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const n = dv.getUint16(eocd + 10, true), out = {};
  let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < n; k++) {
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (!wanted.some(w => w.test(name))) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), data = buf.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = data;
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    out[name] = new TextDecoder().decode(bytes);
  }
  return out;
}
function xlsxRows(files) {
  const P = s => new DOMParser().parseFromString(s, 'application/xml');
  const ssx = files['xl/sharedStrings.xml'];
  const ss = ssx ? [...P(ssx).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const sheet = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0];
  if (!sheet) return [];
  const rows = [];
  for (const r of P(files[sheet]).getElementsByTagName('row')) {
    const row = [];
    for (const c of r.getElementsByTagName('c')) {
      let idx = 0; for (const ch of (c.getAttribute('r') || '').replace(/\d+/g, '')) idx = idx * 26 + ch.charCodeAt(0) - 64;
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], is = c.getElementsByTagName('is')[0];
      row[Math.max(0, idx - 1)] = t === 's' ? (v ? ss[+v.textContent] ?? '' : '') : t === 'inlineStr' ? (is ? is.textContent : '') : v ? v.textContent : '';
    }
    rows.push(Array.from(row, x => x ?? ''));
  }
  return rows;
}
function exportDate(v) {
  const s = String(v ?? '').trim(); let m;
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + parseFloat(s) * 864e5).toISOString().slice(0, 10);
  if ((m = s.match(/^([A-Z][a-z]{2})[a-z]* (\d{1,2}),? (\d{4})$/)) && MON[m[1]] != null) return `${m[3]}-${String(MON[m[1]] + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[ -]([A-Z][a-z]{2})[a-z]*[ -](\d{4})$/)) && MON[m[2]] != null) return `${m[3]}-${String(MON[m[2]] + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return `${m[1]}-${m[2]}-${m[3]}`;
  return '';
}
function parseCardExport(rows) {
  const hi = rows.findIndex(r => r.some(c => /^date$/i.test(String(c).trim())) && r.some(c => /debit\s*\/\s*credit/i.test(String(c))));
  if (hi < 0) return null;
  const H = rows[hi].map(c => String(c).trim().toLowerCase()), ci = re => H.findIndex(h => re.test(h));
  const cD = ci(/^date$/), cT = ci(/details|description/), cA = ci(/^amount$/), cC = ci(/currency/), cS = ci(/debit\s*\/\s*credit/), cSt = ci(/status/);
  const last4 = ((rows.slice(0, hi).flat().join(' ').match(/Card (?:Number|No\.?):?\s*([\dX*•x ]{8,})/i) || [])[1] || '').trim().replace(/\D+$/, '').slice(-4);
  const out = []; let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const date = exportDate(r[cD]); if (!date) continue;
    const st = String(cSt >= 0 ? r[cSt] : '').trim().toUpperCase();
    const amt = parseFloat(String(r[cA] ?? '').replace(/,/g, ''));
    if (/CANCEL|DECLIN|REVERS|FAIL|REJECT/.test(st) || !(amt > 0)) { skipped++; continue; }
    out.push({ date, desc: String(r[cT] ?? '').trim(), amount: /credit/i.test(r[cS]) ? amt : -amt, status: st, cur: String(cC >= 0 ? r[cC] : 'AED') || 'AED' });
  }
  return { last4, rows: out, skipped };
}
/* ---------- Emirates NBD app account export (.xlsx): Date, Details, Description, Amount, Currency, Balance, Debit/Credit, Status ---------- */
function parseAccountExport(rows) {
  const hi = rows.findIndex(r => r.some(c => /^date$/i.test(String(c).trim())) && r.some(c => /^balance$/i.test(String(c).trim())) && r.some(c => /debit\s*\/\s*credit/i.test(String(c))));
  if (hi < 0) return null;
  const H = rows[hi].map(c => String(c).trim().toLowerCase()), ci = re => H.findIndex(h => re.test(h));
  const cD = ci(/^date$/), cDet = ci(/^details$/), cDesc = ci(/^description$/), cA = ci(/^amount$/), cC = ci(/^currency$/), cB = ci(/^balance$/), cS = ci(/debit\s*\/\s*credit/), cSt = ci(/^status$/);
  const head = rows.slice(0, hi).flat().join(' ');
  const acct = ((head.match(/Account (?:No|Number)\.?:?\s*([\dX*•x]{6,})/i) || [])[1] || '').replace(/\D+$/, '');
  const list = []; let skipped = 0;
  for (const r of rows.slice(hi + 1)) {
    const date = exportDate(r[cD]); if (!date) continue;
    const st = String(cSt >= 0 ? r[cSt] : '').trim().toUpperCase(), amt = parseFloat(String(r[cA] ?? '').replace(/,/g, '')), bal = parseFloat(String(r[cB] ?? '').replace(/,/g, ''));
    if (/CANCEL|DECLIN|REVERS|FAIL|REJECT/.test(st) || !(amt > 0)) { skipped++; continue; }
    const desc = [cDesc >= 0 ? r[cDesc] : '', cDet >= 0 ? r[cDet] : ''].map(x => String(x ?? '').trim()).filter(Boolean)[0] || '';
    list.push({ date, desc, details: String(cDet >= 0 ? r[cDet] : '').trim(), amt, cur: String(cC >= 0 ? r[cC] : 'AED').trim().toUpperCase() || 'AED', credit: /credit/i.test(r[cS]), balance: isNaN(bal) ? null : bal, pending: /AUTHORI[SZ]ED|PENDING|HOLD/.test(st) });
  }
  // The file lists newest first, and the balance is after each row. Money sent in another currency (INR) shows its
  // INR amount, so the dirhams that actually left the account come from the balance step.
  for (let i = 0; i < list.length; i++) {
    const r = list[i], older = list[i + 1];
    let aed = r.cur === 'AED' ? r.amt : null;
    if (aed == null && older && older.balance != null && r.balance != null) aed = Math.round(Math.abs(older.balance - r.balance) * 100) / 100;
    r.amount = aed == null ? null : (r.credit ? aed : -aed);
  }
  return { acct, rows: list, skipped };
}
/* The same bank movement can carry a different date in the app export and the PDF statement (posting vs value
   date), so match on the bank reference, or on amount and running balance within a few days. */
const { ref: txRef, sameMove } = window.__same; // one rule for every bank: see same.js
// One account, one name: "••XX01" (a masked export) and "••9001" (a statement) are the same account.
const acctTail = s => (String(s).match(/••\s*([0-9X*]+)\s*$/i) || [])[1] || '';
const sameTail = (a, b) => { const x = acctTail(a).toUpperCase(), y = acctTail(b).toUpperCase(); if (!x || !y) return false; const n = Math.min(x.length, y.length); let hit = 0; for (let i = 1; i <= n; i++) { const p = x[x.length - i], q = y[y.length - i]; if (p === 'X' || p === '*' || q === 'X' || q === '*') continue; if (p !== q) return false; hit++; } return hit >= 2; };
const acctSrcs = () => [...new Set(tx.filter(t => !t.onCard && t.src !== 'Manual' && t.balance != null).map(t => t.src))];
// the clearest name wins (fewest masked digits); every row and record of the other name moves to it
function unifyAcctSrcs() {
  const S = acctSrcs(); let n = 0;
  for (const a of S) for (const b of S) { if (a === b || !sameTail(a, b)) continue;
    const masked = x => (acctTail(x).match(/[X*]/gi) || []).length; if (masked(a) <= masked(b)) continue; // move a into b
    for (const t of tx) if (t.src === a) { t.src = b; dirtyMonths.add(t.date.slice(0, 7)); n++; }
    for (const i of settings.imports || []) if (i.src === a || i.src === a + ' (app export)') i.src = i.src.replace(a, b);
    if (settings.acctInfo && settings.acctInfo[a] && !settings.acctInfo[b]) settings.acctInfo[b] = settings.acctInfo[a];
  }
  if (n) settingsDirty = true;
  return n;
}
async function importAccountExport(ex, file, box) {
  const srcs = [...new Set(tx.filter(t => !t.onCard && t.balance != null && t.src !== 'Manual').map(t => t.src))];
  const tail = ex.acct.slice(-2);
  const mine = `Emirates NBD Current Account ••${ex.acct.slice(-4) || 'acct'}`;
  const src = srcs.find(x => sameTail(x, mine)) || srcs.find(x => tail && x.endsWith(tail)) || (srcs.length === 1 ? srcs[0] : mine);
  const k = (d, a, b) => `${d}|${Math.round(a * 100)}|${b == null ? '' : Math.round(b * 100)}`;
  const stmtRows = tx.filter(t => t.src === src && !t.fromExport && !t.onCard);
  const have = new Set(stmtRows.map(t => k(t.date, t.amount, t.balance)));
  // a file only replaces its own dates: any month, any order, older months are kept
  const xd = ex.rows.map(r => r.date).sort(), xFrom = xd[0] || '', xTo = xd[xd.length - 1] || '', inX = t => t.date >= xFrom && t.date <= xTo;
  const months = new Set(tx.filter(t => t.fromExport && t.src === src && inX(t)).map(t => t.date.slice(0, 7)));
  for (const t of tx) if (t.fromExport && t.src === src && inX(t) && !ex.rows.some(r => r.amount != null && Math.round(r.amount * 100) === Math.round(t.amount * 100) && r.date === t.date)) archive('tx', t, '', 'Not in the newer app export of these dates');
  for (const t of tx) if (t.fromExport && t.src === src && inX(t)) t.gone ||= 'Replaced by the newer export';
  tx = tx.filter(t => !(t.fromExport && t.src === src && inX(t)));
  let added = 0, dup = 0, nofx = 0, sentHome = 0, m2; const seen = {};
  for (const r of ex.rows) {
    if (r.amount == null) { nofx++; continue; }
    if (have.has(k(r.date, r.amount, r.balance)) || stmtRows.some(t => sameMove(t, r))) { dup++; continue; }
    const base = ['A', src, r.date, r.amount, r.balance, r.desc].join('|'); seen[base] = (seen[base] || 0) + 1;
    const d = describe(r.desc, r.amount);
    let label = d.label, note = d.note, cat = settings.rules[d.key] || d.cat;
    if (r.cur === 'INR' && r.amount < 0) { label = 'Sent home (India)'; note = `INR ${r.amt.toLocaleString('en-IN')} at about ${(r.amt / -r.amount).toFixed(2)} per AED`; cat = 'remit'; sentHome++; }
    else if (/^salary$/i.test(r.details) && r.amount > 0) { label = 'Salary'; cat = 'salary'; }
    else {
      const D = r.desc.toUpperCase(), det = r.details.trim(), c4 = window.__same.cardPayOut.test(D) && window.__same.cardRef(D);
      const generic = /^(salary|fastpay transfer|account credited|account debited|transfer)$/i.test(det) || isMyName(det);
      if (c4) { label = `Payment to credit card ••${c4}`; d.card = c4; cat = settings.rules[d.key] || 'ccpay'; }
      else if (/ACCOUNT CREDITED/i.test(det) && (m2 = D.match(/AED\s+[\d.,]+\s+([A-Z]+(?: [A-Z]+)?)/))) { label = `From ${titleCase(m2[1])}`; note = note || (/FAMILY SUPPORT/.test(D) ? 'Family support' : ''); }
      else if (det && !generic && label.length > 28) label = r.amount < 0 && cat === 'transfer' ? `To ${titleCase(det)}` : titleCase(det);
      else if (det && !generic && cat === 'transfer' && r.amount < 0 && /^Bank transfer/.test(label)) label = `To ${titleCase(det)}`;
    }
    tx.push({ id: hashId(base + '|' + seen[base]), date: r.date, desc: r.desc, amount: r.amount, balance: r.balance, src, fromExport: true, ...(r.pending ? { pending: true } : {}), label, note, card: d.card, key: d.key, cat });
    added++; months.add(r.date.slice(0, 7));
  }
  sortTx();
  const ds = ex.rows.map(r => r.date).sort(), from = ds[0] || '', to = ds[ds.length - 1] || '';
  settings.imports = settings.imports.filter(i => !(i.src === src + ' (app export)' && i.from >= from && i.to <= to));
  settings.imports.unshift({ src: src + ' (app export)', from, to, n: ex.rows.length, at: iso(new Date()), export: true });
  if (!settings.acctImpAt || to >= iso(new Date(Date.now() - 20 * 864e5))) settings.acctImpAt = Date.now();
  persist([...months], true);
  box.className = 'alert ok';
  box.innerHTML = `<b>${esc(file.name)}</b>${esc(src)}, ${from ? nice(from) + ' – ' + nice(to) : ''}: ${added} transactions added.`
    + (dup ? `<br>${dup} were already saved from a statement, so they were skipped.` : '')
    + (sentHome ? `<br>${sentHome} transfer${sentHome === 1 ? '' : 's'} home in rupees counted at the dirhams that left your account.` : '')
    + (nofx ? `<br>${nofx} in another currency couldn't be converted and were left out.` : '')
    + (ex.skipped ? `<br>${ex.skipped} cancelled or failed ignored.` : '')
    + '';
  if (months.size) { const m = [...months].sort().pop(); txMonth = m; }
  renderAll();
}
async function importCardExport(ex, file, box) {
  const last4 = cardNo(ex.last4) || (settings.cards.length === 1 ? settings.cards[0].last4 : '');
  if (!last4) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Couldn't tell which card this is. Add a card statement PDF first.`; return; }
  const src = `Emirates NBD card ••${last4}`;
  newCard(last4);
  const covered = settings.imports.filter(i => i.src === src && !i.export && i.from && i.to);
  const inStmt = d => covered.some(i => d >= i.from && d <= i.to);
  const xd = ex.rows.map(r => r.date).sort(), xFrom = xd[0] || '', xTo = xd[xd.length - 1] || '', inX = t => t.date >= xFrom && t.date <= xTo;
  const ms = new Set(tx.filter(t => t.fromExport && t.onCard && t.card === last4 && inX(t)).map(t => t.date.slice(0, 7)));
  for (const t of tx) if (t.fromExport && t.onCard && t.card === last4 && inX(t) && !ex.rows.some(r => Math.round(r.amount * 100) === Math.round(t.amount * 100) && r.date === t.date)) archive('tx', t, '', 'Not in the newer app export of these dates');
  for (const t of tx) if (t.fromExport && t.onCard && t.card === last4 && inX(t)) t.gone ||= 'Replaced by the newer export';
  tx = tx.filter(t => !(t.fromExport && t.onCard && t.card === last4 && inX(t)));
  let added = 0, onStmt = 0, pend = 0, foreign = 0; const seen = {};
  for (const r of ex.rows) {
    if (inStmt(r.date)) { onStmt++; continue; } // the statement has these days; an old export row of them is kept aside as replaced
    const base = ['X', last4, r.date, r.amount, r.desc].join('|'); seen[base] = (seen[base] || 0) + 1;
    const d = describe(r.desc, r.amount), label = cardLabel(r.desc), key = label.toUpperCase(), pending = /AUTHORI[SZ]ED|PENDING|REFUNDED/.test(r.status);
    const cat = r.amount > 0 ? (/REFUND/.test(r.status) ? 'refund' : 'ccpay') : (d.cat === 'transfer' ? 'other' : d.cat);
    if (r.cur && r.cur !== 'AED') foreign++;
    tx.push({ id: hashId(base + '|' + seen[base]), date: r.date, desc: r.desc, amount: r.amount, balance: null, src, onCard: true, fromExport: true, pending, label, note: pending ? (r.amount > 0 ? 'Refund pending' : 'Pending') : (r.cur !== 'AED' ? r.cur : ''), card: last4, key, cat: settings.rules[key] || cat });
    added++; ms.add(r.date.slice(0, 7)); if (pending) pend++;
  }
  sortTx();
  const ds = ex.rows.map(r => r.date).sort(), from = ds[0] || '', to = ds[ds.length - 1] || '';
  settings.imports = settings.imports.filter(i => !((i.src === src + ' (app export)' || (i.src === src && i.export)) && i.from >= from && i.to <= to));
  settings.imports.unshift({ src: src + ' (app export)', from, to, n: ex.rows.length, at: iso(new Date()), export: true });
  persist([...ms], true);
  box.className = 'alert ok';
  box.innerHTML = `<b>${esc(file.name)}</b>Card ••${esc(last4)}, ${from ? nice(from) + ' – ' + nice(to) : ''}: ${added} transactions added${pend ? `, ${pend} still pending` : ''}.`
    + (onStmt ? `<br>${onStmt} skipped because a card statement you added already has them.` : '')
    + (ex.skipped ? `<br>${ex.skipped} cancelled or reversed ignored.` : '')
    + (foreign ? `<br>${foreign} were in another currency and are shown at their original amount.` : '')
    + '';
  if (ms.size) { const m = [...ms].sort().pop(); txMonth = m; }
  renderAll();
}

/* ---------- import ---------- */
async function importFile(file, password) {
  const log = $('importLog');
  const box = document.createElement('div'); box.className = 'alert warn'; box.innerHTML = `<b>${esc(file.name)}</b>Reading…`; log.prepend(box);
  let pages;
  const buf0 = new Uint8Array(await file.arrayBuffer());
  if (buf0[0] === 0x50 && buf0[1] === 0x4b) {
    let ex = null, rows = null;
    try { rows = xlsxRows(await unzipText(buf0, [/^xl\/sharedStrings\.xml$/, /^xl\/worksheets\/sheet\d+\.xml$/])); }
    catch (e) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Couldn't read this Excel file. Download it again from the Emirates NBD app.`; return; }
    const ax = parseAccountExport(rows);
    if (ax && ax.rows.length) return importAccountExport(ax, file, box);
    ex = parseCardExport(rows);
    if (!ex || !ex.rows.length) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>This Excel file isn't an account or card transactions export from the Emirates NBD app (it needs Date, Amount and Debit/Credit columns).`; return; }
    return importCardExport(ex, file, box);
  }
  try { pages = await pdfLines(buf0, password); }
  catch (e) {
    if (e && e.name === 'PasswordException') { if (window.upPill.locked(file)) box.remove(); else { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>This PDF is password-protected. Add it with the upload button to enter the password.`; } return; }
    box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Couldn't open this PDF. Is it a statement downloaded from online banking?`; return;
  }
  const cs = parseEnbdCard(pages);
  if (cs) { if (!cs.rows.length) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>No transactions found in this card statement.`; return; } return importCard(cs, file, box); }
  const st = parseEnbdAccount(pages) || parseEnbdAccount2(pages);
  if (!st) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>This statement layout isn't supported yet. Send one to Claude in chat and the app will learn it.`; return; }
  if (!st.rows.length) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>No transactions found in this statement.`; return; }
  const named = `${st.bank} ${st.type} ••${st.account}`, src = acctSrcs().find(x => x === named) || named; // a masked name already here is renamed to this clearer one by unifyAcctSrcs
  if (st.info) { settings.acctInfo = settings.acctInfo || {}; const pv = settings.acctInfo[src]; if (!pv || (st.to || '') >= (pv.to || '')) settings.acctInfo[src] = { ...st.info, to: st.to, ...(pv && pv.card4 ? { card4: pv.card4 } : {}) }; } // a newer statement keeps the card number you typed
  const have = new Set(tx.map(t => t.id)); let added = 0; const months = new Set();
  for (const r of st.rows) {
    const id = hashId([src, r.date, r.amount, r.balance, r.desc].join('|'));
    if (have.has(id)) continue;
    const d = describe(r.desc, r.amount);
    const rule = settings.rules[d.key];
    // the same payment already here from the app export: the statement fixes date, amount and balance, and keeps its name, category and note
    const was = tx.find(t => t.fromExport && !t.onCard && t.src === src && sameMove(t, r));
    const keep = was ? { label: was.label, note: was.note || d.note, card: was.card || d.card, key: was.key, cat: was.cat, date: was.date } : { label: d.label, note: d.note, card: d.card, key: d.key, cat: rule || d.cat };
    tx.push({ id, desc: r.desc, amount: r.amount, balance: r.balance, src, date: r.date, ...keep });
    have.add(id); added++; months.add(r.date.slice(0, 7));
    for (const t of tx) if (t.fromExport && !t.onCard && t.src === src && sameMove(t, r)) archive('tx', t, id, 'Same payment in the export and the statement');
    tx = tx.filter(t => !(t.fromExport && !t.onCard && t.src === src && sameMove(t, r) && (months.add(t.date.slice(0, 7)), true)));
    if (d.card) d.card = cardNo(d.card);
    if (d.card) newCard(d.card, `Emirates NBD card ••${d.card}`, 3.49);
  }
  sortTx();
  settings.imports = settings.imports.filter(i => !(i.src === src && i.from === st.from && i.to === st.to));
  settings.imports = settings.imports.filter(i => !(i.src === src && i.from === st.from && i.to === st.to));
  settings.imports.unshift({ src, from: st.from, to: st.to, n: st.rows.length, at: iso(new Date()), ok: st.bad === undefined ? null : !st.bad });
  settings.acctImpAt = Date.now();
  persist([...months], true);
  const check = st.bad ? `<br><span class="neg">${st.bad} balance step${st.bad > 1 ? 's' : ''} didn't add up – please check those rows.</span>` : '<br>Running balance checks out on every row.';
  box.className = 'alert ok'; box.innerHTML = `<b>${esc(file.name)}</b>${esc(src)}, ${st.from ? nice(st.from) + ' – ' + nice(st.to) : ''}: ${st.rows.length} transactions read, ${added} new${added < st.rows.length ? ` (${st.rows.length - added} already saved)` : ''}.${check}`;
  if (months.size) { const m = [...months].sort().pop(); txMonth = m; }
  renderAll();
}

/* ---------- reconcile: after every import, make sure one bank movement is counted once ----------
   Account rows from a PDF and from the app export are the same movement when the bank reference in the remarks
   matches (or, with no reference, the amount and running balance match) within a few days. Card rows match on
   amount, merchant and date. A hand-typed entry that the bank file now has is merged into the bank's row.
   Then the running balance is walked to spot a row that doesn't follow from the one before. */
/* ---------- One purchase, counted once ----------
   A purchase can reach Pocket four ways: typed in (hand), the bank's SMS (sms), a shortcut such as Apple Pay (sc),
   and the bank's own statement or app export. Each record remembers which kinds it already stands for, so a second
   report of the same purchase is folded in, while a genuinely second purchase of the same amount is still added. */
const kindOf = t => t.kind || (t.sms ? 'sms' : String(t.id).startsWith('sc') ? 'sc' : 'hand');
const isWild = t => kindOf(t) === 'sc' && t.paid === 'cash' && !t.payChosen; // a shortcut that didn't say how it was paid
function slotsOf(b) { if (!b.mm) { b.mm = {}; if (b.mergedManual) b.mm[String(b.mergedManual).startsWith('m') ? 'hand' : 'sms'] = b.mergedManual; } return b.mm; }
const kindsOf = t => t.src === 'Manual' ? new Set([kindOf(t), ...(t.ks || [])]) : new Set(Object.keys(slotsOf(t)));
// e: { amount, date, paid, card, kinds:Set, wild } – the entry arriving (or a pending entry being settled)
function sideFits(e, t) {
  if (t.src !== 'Manual') {
    if (e.wild) return true;
    if (e.paid === 'card') return !!t.onCard && (!e.card || !t.card || e.card === t.card);
    if (e.paid === 'acct') return !t.onCard;
    return false; // cash and Tabby never appear on an Emirates NBD file
  }
  if (t.sep || t.paid === 'tabby' || e.paid === 'tabby') return false;
  if (e.wild || isWild(t)) return true;
  return t.paid === e.paid && (e.paid !== 'card' || !e.card || !t.card || e.card === t.card);
}
function dateFits(e, t) {
  const dd = (pd(e.date) - pd(t.date)) / 864e5; // arriving minus existing
  if (t.src !== 'Manual') { if (e.kinds.has('hand') && e.kinds.size === 1) return Math.abs(dd) <= 3; return dd >= -1 && dd <= 7; } // an SMS or shortcut can't come days before the bank's purchase date
  return Math.abs(dd) <= 3;
}
function findSame(e, pool = tx, skip) {
  let best = null, bs = 1e9;
  for (const t of pool) {
    if (t === skip || (skip && skip.has && skip.has(t.id))) continue;
    if ((e.notWith && e.notWith.includes(t.id)) || (t.notWith && t.notWith.includes(e.id))) continue; // you said these are different purchases
    if (Math.round(t.amount * 100) !== Math.round(e.amount * 100) || !sideFits(e, t) || !dateFits(e, t) || !window.__same.canBe(e, t)) continue;
    const ks = kindsOf(t); if ([...e.kinds].some(k => ks.has(k))) continue;
    const score = (t.src === 'Manual' ? 100 : 0) + (window.__same.named(e, t) ? 0 : 10) + Math.abs(pd(t.date) - pd(e.date)) / 864e5; // the bank's own row first, then the one with your name, then the nearest date
    if (score < bs) { bs = score; best = t; }
  }
  return best;
}
// Fold an arriving report e (with its own id, desc and kind set) into the record t that already stands for the purchase
function absorb(t, e) {
  (t.abs ||= []).push({ id: e.id, kinds: [...e.kinds], amount: e.amount, date: e.date, desc: e.desc, paid: e.paid, card: e.card || '', at: e.at || Date.now() });
  if (t.src !== 'Manual') {
    for (const k of e.kinds) slotsOf(t)[k] = e.id;
    t.mergedManual ||= e.id;
    if (e.kinds.has('hand') && e.desc) t.note = e.desc; else if (!t.note && e.desc && !e.kinds.has('sms')) t.note = e.desc;
    return;
  }
  t.kind = kindOf(t); t.ks = [...new Set([...(t.ks || []), ...e.kinds])];
  if (e.kinds.has('hand') && e.desc) { t.desc = t.label = e.desc; t.key = e.desc.toUpperCase(); }
  if (isWild(t) && !e.wild) { t.paid = e.paid; t.card = e.card || ''; t.payChosen = true; }
  if (e.date < t.date) t.date = e.date;
  if (e.kinds.has('sms')) t.sms = true;
}
// Nothing is ever lost: a row Pocket folds into another (a second copy of one payment from another file, an SMS or a
// typed entry the statement now shows) is kept here, whole, with the row it was matched to. Totals count it once;
// "Put back" returns it. kind: tx | dtx | wtx.
function archive(kind, row, into, why) {
  const F = (settings.folded ||= []);
  if (row && into) relink(row.id, into);
  if (!row || F.some(f => f.row.id === row.id && f.kind === kind)) return;
  F.push({ kind, row: JSON.parse(JSON.stringify(row)), into: into || '', why: why || 'Same payment', at: Date.now() });
  settingsDirty = true;
}
/* ONE rule for everything that points at a payment: when a row is folded into another, every link to it moves to the
   row that now stands for the payment. Loans (the payment, pay-backs, ones you said no to), budget lines, links between
   your accounts. Anything new that stores a payment's id belongs in this list, and then merging can never orphan it. */
function relink(from, to) {
  if (!from || !to || from === to) return;
  const sw = id => (id === from ? to : id); let n = 0;
  const each = (o, k) => { if (o && o[k] === from) { o[k] = to; n++; } };
  for (const l of settings.loans || []) { each(l, 'tx'); for (const p of l.back || []) each(p, 'id'); if ((l.skip || []).includes(from)) { l.skip = [...new Set(l.skip.map(sw))]; n++; } }
  for (const B of Object.values(settings.budgets || {})) for (const g of (B && B.groups) || []) if ((g.ids || []).includes(from)) { g.ids = [...new Set(g.ids.map(sw))]; n++; }
  // a rename made for this one payment ("Only this one") follows it too, unless the row it went into has its own
  if (!(settings.names || []).some(r => r.id === to)) for (const r of settings.names || []) each(r, 'id');
  const L = settings.links; if (L) { if (L[from]) { if (!L[to]) L[to] = L[from]; delete L[from]; n++; } for (const v of Object.values(L)) each(v, 'ref'); }
  // family allocations and family expenses paid from a real row follow the row too (they live with the India data)
  const F = dom.family; let dn = 0; if (F) { for (const a of F.allocs || []) if (a.row === from) { a.row = to; dn++; } for (const e of F.entries || []) if (e.row === from) { e.row = to; dn++; } }
  if (dn) dpersist([], true);
  if (n) { settingsDirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 800); }
}
// Older data: a row folded before this rule (or folded without saying where) left its links pointing at nothing.
// Each such link is followed to the row that took the payment: the one the fold names, else the statement row on the same
// account with the same amount closest in date (within a week). Runs with every check, for every user; a no-op once healed.
function healLinks() {
  const F = settings.folded || []; if (!F.length) return;
  const live = { tx: new Map(tx.map(t => [t.id, t])), dtx: new Map(dtx.map(t => [t.id, t])), wtx: new Map((settings.wtx || []).map(t => [t.id, t])) };
  const isLive = id => live.tx.has(id) || live.dtx.has(id) || live.wtx.has(id);
  const refs = new Set();
  for (const l of settings.loans || []) { refs.add(l.tx); for (const p of l.back || []) refs.add(p.id); }
  for (const B of Object.values(settings.budgets || {})) for (const g of (B && B.groups) || []) for (const id of g.ids || []) refs.add(id);
  for (const [id, v] of Object.entries(settings.links || {})) { refs.add(id); refs.add(v && v.ref); }
  for (const r of settings.names || []) if (r.id) refs.add(r.id);
  const cents = v => Math.round((+v || 0) * 100);
  for (const f of F) {
    const id = f.row.id; if (!refs.has(id) || isLive(id)) continue;
    let to = f.into && isLive(f.into) ? f.into : '';
    if (!to) {
      const r = f.row, L = [...(live[f.kind] || live.tx).values()];
      const same = t => !t.manual && t.src !== 'Manual' && cents(t.amount) === cents(r.amount) && Math.abs(pd(t.date) - pd(r.date)) <= 7 * 864e5
        && (f.kind === 'dtx' ? t.acct === r.acct : f.kind === 'wtx' ? t.item === r.item : (r.paid === 'card' ? t.onCard : r.paid === 'acct' ? !t.onCard : true));
      const best = L.filter(same).sort((a, b) => Math.abs(pd(a.date) - pd(r.date)) - Math.abs(pd(b.date) - pd(r.date)))[0];
      if (best) { to = best.id; f.into = to; }
    }
    if (to) relink(id, to);
  }
}
/* The safety net: no payment ever just disappears. After every change, a row that was here last time and is gone now,
   and isn't already kept aside, is kept aside (Statements › Kept aside, with Put back). Matching, deleting, any bug: all
   end up there. Only erasing all data, removing an account with its rows, or undoing an import start a fresh count. */
let lastRows = null, lastSet = null;
/* ---------- Card numbers over time ----------
   A card keeps its history when its number changes (renewed, replaced or reissued): settings.cardNums maps each old
   ending to the one that replaced it, for every card. cardNo() gives a number's current ending. cardNumbers() runs on
   every render: it notices any card's changed ending however it was edited (any form, another device), records it,
   and moves that card's rows and statements to the new ending, keeping the old one on the row (card0, src0), so nothing
   is lost and a late statement or message with the old ending still joins the same card. */
let liveEnds = new Set(); // every card's ending today: an ending some card still has is never read as an old one
const cardNo = n => { const A = settings.cardNums || {}; let x = String(n || ''), k = 0; while (A[x] && !liveEnds.has(x) && k++ < 20) x = A[x]; return x; };
function cardNumbers() {
  const A = (settings.cardNums ||= {}), seen = (settings.cardSeen ||= {});
  let sett = false; const months = new Set();
  const note = (was, now) => { if (!four(was) || !four(now) || was === now) return; delete A[now]; A[was] = now; sett = true; }; // a number used again is current again
  // every card's ending, whichever place keeps it: credit cards, the Tabby Card, accounts' cards, other banks' cards
  const ends = [...settings.cards.map(c => ['cc:' + c.id, c.last4]), ['tabby', (dom.wallet || {}).tbL4], ['tabbycash', (dom.wallet || {}).tbCash4],
    ...(dom.accounts || []).map(a => ['in:' + a.id, a.card4]), ...bankList().map(b => ['wb:' + b.id, b.type === 'card' ? b.last4 : b.card4]),
    ...Object.entries(settings.acctInfo || {}).map(([s, i]) => ['ae:' + s, (i || {}).card4])];
  liveEnds = new Set(ends.map(e => e[1]).filter(four));
  for (const [k, n] of ends) { if (!four(n)) continue; if (seen[k] && seen[k] !== n && !liveEnds.has(seen[k])) note(seen[k], n); seen[k] = n; } // seen is bookkeeping: saved with the next real change, never a save of its own
  if (Object.keys(A).length) {
    const swap = (s, o, n) => String(s).replace(new RegExp('••' + o + '$'), '••' + n);
    for (const t of tx) if (t.card && A[t.card] && !liveEnds.has(t.card)) { const n = cardNo(t.card); if (t.card0 == null) t.card0 = t.card; if (t.src && t.src0 == null) t.src0 = t.src; t.src = swap(t.src || '', t.card, n); t.card = n; months.add(t.date.slice(0, 7)); }
    for (const i of settings.imports) { const m = /••(\d{4})$/.exec(i.src || ''); if (m && A[m[1]] && !liveEnds.has(m[1]) && / card /.test(i.src)) { i.src = swap(i.src, m[1], cardNo(m[1])); sett = true; } }
  }
  if (sett || months.size) persist([...months], sett);
}
function keepEveryRow() {
  const now = new Map(), add = (kind, L) => { for (const t of L || []) if (t && t.id) now.set(kind + '|' + t.id, t); };
  add('tx', tx); add('dtx', dtx); add('wtx', settings.wtx); add('tabby', (settings.tabby || {}).tx);
  if (lastRows && lastSet === settings) for (const [k, t] of lastRows) if (!now.has(k)) archive(k.slice(0, k.indexOf('|')), t, '', t.gone || 'Removed');
  if (settings.folded && settings.folded.some(f => now.has(f.kind + '|' + f.row.id))) { settings.folded = settings.folded.filter(f => !now.has(f.kind + '|' + f.row.id)); settingsDirty = true; } // back in Pocket (put back or imported again): no longer aside
  lastRows = now; lastSet = settings; // new settings = another person's or a restored copy of the data: a fresh count
}
const rebaseRows = () => { lastRows = null; };
function putBackRow(id) {
  const F = settings.folded || [], i = F.findIndex(f => f.row.id === id); if (i < 0) return;
  const f = F[i], row = { ...f.row, apart: [...new Set([...(f.row.apart || []), f.into].filter(Boolean))] }; delete row.gone;
  F.splice(i, 1);
  const live = { dtx, wtx: settings.wtx, tabby: (settings.tabby || {}).tx }[f.kind] || tx;
  if ((live || []).some(t => t.id === row.id)) { settingsDirty = true; flush(); renderAll(); return; } // already back in Pocket: never twice
  if (f.kind === 'dtx') { dtx.push(row); dDirtyMonths.add(row.date.slice(0, 7)); }
  else if (f.kind === 'wtx') (settings.wtx ||= []).push(row);
  else if (f.kind === 'tabby') ((settings.tabby ||= { stmts: {}, tx: [] }).tx ||= []).push(row);
  else { tx.push(row); dirtyMonths.add(row.date.slice(0, 7)); sortTx(); }
  settingsDirty = true; dataChanged(); flush(); renderAll();
}
// two rows you said are different payments are never matched again
const apart = (a, b) => (a.apart || []).includes(b.id) || (b.apart || []).includes(a.id);
function reconcile() {
  unifyAcctSrcs(); repairSigns(); repairRawNames(); repairPlanNames(); syncCardPlans(); // shared repairs, every time data is checked
  const R = { merged: [], manual: [], breaks: [] }, drop = new Set(), into = new Map(), months = new Set();
  const ids0 = new Set([...tx.map(t => t.id), ...dtx.map(t => t.id)]), snap0 = JSON.stringify({ tx, dtx, f: settings.folded || [] });
  const norm = d => String(d || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
  const near = (a, b, n) => Math.abs(pd(a.date) - pd(b.date)) <= n * 864e5;
  const cents = v => Math.round(v * 100);
  // 1. Account: same reference / balance, different source file or date
  const acct = tx.filter(t => !t.onCard && t.src !== 'Manual');
  for (let i = 0; i < acct.length; i++) for (let j = i + 1; j < acct.length; j++) {
    const a = acct[i], b = acct[j];
    if (drop.has(a.id) || drop.has(b.id) || a.src !== b.src || apart(a, b)) continue;
    const ra = txRef(a.desc), rb = txRef(b.desc);
    // the app export gives one balance for a whole day, so two export rows also need the bank's own reference
    const same = a.fromExport && b.fromExport ? (ra && ra === rb && cents(a.amount) === cents(b.amount) && near(a, b, 4)) : sameMove(a, b);
    if (!same) continue;
    const gone = a.fromExport && !b.fromExport ? a : b.fromExport && !a.fromExport ? b : (a.date > b.date ? a : b);
    drop.add(gone.id); into.set(gone.id, [gone === a ? b.id : a.id, 'Same payment in two files']); R.merged.push(gone);
  }
  // 1b. An "authorised" export row that a later statement shows as posted (same amount, posted on or after it)
  for (const a of acct) {
    if (!isHeld(a) || drop.has(a.id)) continue;
    const b = acct.find(t => !t.fromExport && t.balance != null && !drop.has(t.id) && cents(t.amount) === cents(a.amount) && t.date >= a.date && near(t, a, 4));
    if (b && !apart(a, b)) { drop.add(a.id); into.set(a.id, [b.id, 'Authorised, then posted']); R.merged.push(a); }
  }
  // 2. Card: a statement row and an export row for the same purchase
  const card = tx.filter(t => t.onCard);
  // a statement added after the export already lists every posted purchase in its dates (same rule as when an export is added)
  const covered = (settings.imports || []).filter(i => !i.export && i.from && i.to);
  for (const a of card) {
    if (!a.fromExport || a.pending || drop.has(a.id)) continue;
    if (a.apart) continue;
    if (covered.some(i => i.src === a.src && a.date >= i.from && a.date <= i.to) && card.some(t => !t.fromExport && t.card === a.card)) {
      const b = card.find(t => !t.fromExport && t.card === a.card && cents(t.amount) === cents(a.amount) && near(t, a, 4));
      drop.add(a.id); into.set(a.id, [b ? b.id : '', 'App export of dates a card statement covers']); R.merged.push(a);
    }
  }
  for (const a of card) {
    if (!a.fromExport || drop.has(a.id)) continue;
    const b = card.find(t => !t.fromExport && !drop.has(t.id) && t.card === a.card && cents(t.amount) === cents(a.amount) && near(t, a, 3) && norm(t.desc).slice(0, 5) === norm(a.desc).slice(0, 5));
    if (b && !apart(a, b)) { drop.add(a.id); into.set(a.id, [b.id, 'Same purchase in the export and the statement']); R.merged.push(a); }
  }
  // 3. Entries waiting for the bank: once the statement or app export shows the purchase, the bank's row stands for it
  const pend = tx.filter(t => t.src === 'Manual' && (t.paid !== 'cash' || isWild(t)) && t.paid !== 'tabby').sort((a, b) => a.date.localeCompare(b.date));
  const bankRows = tx.filter(t => t.src !== 'Manual');
  for (const m of pend) {
    const e = { id: m.id, cat: m.cat, notWith: m.notWith, amount: m.amount, date: m.date, paid: m.paid, card: m.card, kinds: kindsOf(m), wild: isWild(m), desc: kindOf(m) === 'hand' || (m.ks || []).includes('hand') ? m.desc : (kindOf(m) === 'sms' ? '' : m.desc), at: m.at };
    let b = findSame(e, bankRows, drop);
    if (!b && (e.paid === 'card' || e.paid === 'acct')) { const o = findSame({ ...e, paid: e.paid === 'card' ? 'acct' : 'card', card: '' }, bankRows, drop); if (o && Math.abs(pd(o.date) - pd(e.date)) <= 864e5) b = o; }
    if (!b) continue;
    absorb(b, e); drop.add(m.id); into.set(m.id, [b.id, 'Your entry, now on the statement']); R.manual.push(m); months.add(b.date.slice(0, 7));
  }
  // 3b. Before the statement: the same purchase typed in and also caught by SMS or a shortcut is kept once
  const left = pend.filter(m => !drop.has(m.id) && !m.sep);
  for (const x of left) {
    if (drop.has(x.id)) continue;
    for (;;) {
      const e = { id: x.id, cat: x.cat, notWith: x.notWith, amount: x.amount, date: x.date, paid: x.paid, card: x.card, kinds: kindsOf(x), wild: isWild(x) };
      const y = findSame(e, left.filter(t => t !== x), drop); if (!y) break;
      // keep the typed one (your name for it), else the SMS (it knows the account and date), else the shortcut
      const rank = t => { const k = kindsOf(t); return k.has('hand') ? 3 : k.has('sms') ? 2 : 1; };
      const keep = rank(x) >= rank(y) ? x : y, gone = keep === x ? y : x;
      months.add(keep.date.slice(0, 7));
      absorb(keep, { id: gone.id, amount: gone.amount, date: gone.date, paid: gone.paid, card: gone.card, kinds: kindsOf(gone), wild: isWild(gone), desc: kindsOf(gone).has('hand') ? gone.desc : '', at: gone.at });
      drop.add(gone.id); into.set(gone.id, [keep.id, 'Same entry twice (typed / SMS / shortcut)']); R.manual.push(gone);
      if (gone === x) break;
    }
  }
  // 3c. Inside a statement's days the statement is the truth (__same.cover): a second SMS about a payment the
  // statement row already took is folded into that row too
  { const side = t => (t.src === 'Manual' ? t.paid === 'card' : t.onCard) ? 'card' : 'acct';
    const rest = tx.filter(t => t.src === 'Manual' && !drop.has(t.id) && (t.paid === 'acct' || t.paid === 'card'));
    for (const { m, b } of window.__same.cover(rest, tx.filter(t => t.src !== 'Manual'), side)) {
      absorb(b, { id: m.id, amount: m.amount, date: m.date, paid: m.paid, card: m.card, kinds: kindsOf(m), wild: isWild(m), desc: kindsOf(m).has('hand') ? m.desc : '', at: m.at });
      drop.add(m.id); into.set(m.id, [b.id, 'Your entry, now on the statement']); R.manual.push(m); months.add(b.date.slice(0, 7));
    } }
  if (drop.size) { for (const t of tx) if (drop.has(t.id)) { months.add(t.date.slice(0, 7)); archive('tx', t, ...(into.get(t.id) || [])); } tx = tx.filter(t => !drop.has(t.id)); }
  // 4. Running balance: each row's balance should be the previous one plus its amount
  sortTx();
  for (const src of new Set(tx.filter(t => !t.onCard && t.balance != null).map(t => t.src))) {
    // Card purchases can carry their purchase date but post days later, so dates aren't in balance order:
    // each row just needs an earlier row (or one up to a week later) whose balance is this row's balance minus its amount.
    const rows = tx.filter(t => t.src === src && !t.onCard && t.balance != null);
    const oldest = rows.reduce((a, t) => (t.date < a ? t.date : a), '9999');
    const byBal = new Map(); for (const t of rows) { const k = cents(t.balance); if (!byBal.has(k)) byBal.set(k, []); byBal.get(k).push(t); }
    for (const t of rows) {
      if (t.date <= oldest) continue;
      const prev = (byBal.get(cents(t.balance - t.amount)) || []).some(p => p !== t && pd(p.date) - pd(t.date) <= 7 * 864e5);
      if (!prev) R.breaks.push({ src, row: t, before: Math.round((t.balance - t.amount) * 100) / 100 });
    }
  }
  // 5. Every other country's bank accounts (India today): the same movement from two files is kept once, by the shared rule
  R.dmerged = []; R.dbreaks = [];
  const dRows = dtx.filter(t => !t.manual && t.acct && t.acct !== 'cash');
  const dGone = new Set(), dMonths = new Set();
  for (const p of window.__same.fold(dRows.filter(t => !t.apart), t => t.acct)) {
    if (p.keep.imp && p.keep.imp === p.gone.imp) continue; // two rows of one file are two movements
    archive('dtx', p.gone, p.keep.id, 'Same payment in two files'); dGone.add(p.gone.id); R.dmerged.push(p.gone); dMonths.add(p.gone.date.slice(0, 7)); dMonths.add(p.keep.date.slice(0, 7));
  }
  // the same rule as UAE: inside a statement's days, every SMS / typed entry belongs to its statement row
  for (const { m, b } of window.__same.cover(dtx.filter(t => t.manual && t.acct && t.acct !== 'cash' && !dGone.has(t.id)), dRows.filter(t => !dGone.has(t.id)), t => t.acct)) {
    const k = m.sms ? 'sms' : String(m.id).startsWith('sc') ? 'sc' : 'hand', mm = (b.mm ||= {});
    mm[mm[k] ? k + ':' + m.id : k] = m.id; if (k === 'hand' && m.label) b.note = m.label;
    if (apart(m, b)) continue;
    archive('dtx', m, b.id, 'Your entry, now on the statement'); dGone.add(m.id); R.dmerged.push(m); dMonths.add(m.date.slice(0, 7)); dMonths.add(b.date.slice(0, 7));
  }
  if (dGone.size) { dtx = dtx.filter(t => !dGone.has(t.id)); dpersist([...dMonths], true); }
  for (const a of new Set(dtx.filter(t => !t.manual && t.balance != null).map(t => t.acct)))
    for (const b of window.__same.breaks(dtx.filter(t => t.acct === a && !t.manual && t.balance != null))) R.dbreaks.push({ acct: a, ...b });
  { const have = new Set([...tx.map(t => t.id), ...dtx.map(t => t.id), ...(settings.folded || []).map(f => f.row.id)]);
    const lost = [...ids0].filter(id => !have.has(id));
    if (lost.length) { const o = JSON.parse(snap0); tx = o.tx; dtx = o.dtx; settings.folded = o.f; console.warn('reconcile undone: rows would be lost', lost); R.lost = lost.length; return R; } }
  healLinks(); // every link still points at a row that's here
  balanceIssues = [...R.breaks.map(b => ({ where: b.src, row: b.row, before: b.before })), ...R.dbreaks.map(b => ({ where: b.acct, row: b.row, before: b.before, india: true }))];
  if (months.size) persist([...months], true);
  return R;
}
let balanceIssues = [];
function reconcileNote(R) {
  const L = [];
  if (R.merged.length) L.push(`<span class="neg">${R.merged.length} transaction${R.merged.length > 1 ? 's were' : ' was'} in two files and counted twice</span> – kept once: ` + R.merged.slice(0, 4).map(t => `${esc(t.label || t.desc)} ${fmtH(Math.abs(t.amount))} (${nice(t.date)})`).join(', ') + (R.merged.length > 4 ? ` and ${R.merged.length - 4} more` : ''));
  if (R.manual.length) L.push(`${R.manual.length} entr${R.manual.length > 1 ? 'ies' : 'y'} you added by hand now appear${R.manual.length > 1 ? '' : 's'} in the bank file, so ${R.manual.length > 1 ? 'they were' : 'it was'} merged: ` + R.manual.slice(0, 4).map(t => `${esc(t.desc)} ${fmtH(Math.abs(t.amount))}`).join(', '));
  if (R.breaks.length) L.push(`<span class="neg">Running balance doesn't add up in ${R.breaks.length} place${R.breaks.length > 1 ? 's' : ''}</span>: ` + R.breaks.sort((a, b) => b.row.date.localeCompare(a.row.date)).slice(0, 3).map(b => `before ${esc(b.row.label || b.row.desc)} on ${nice(b.row.date)} the balance should have been ${fmtH(b.before)}, but no transaction ends there`).join('; ') + '. A statement or export for those dates may be missing.');
  return L.length ? '<br><b style="display:inline;margin:0">Check:</b> ' + L.join('<br>') : '<br>Checked against your other files: no transaction counted twice, and the running balance adds up.';
}
importFile = (orig => async function (file, password) {
  const n0 = $('importLog').children.length;
  await orig(file, password);
  const box = $('importLog').firstElementChild;
  if (!box || $('importLog').children.length === n0 || !box.classList.contains('ok')) return;
  const R = reconcile();
  box.insertAdjacentHTML('beforeend', reconcileNote(R));
  renderAll();
})(importFile);
const drop = $('drop');
drop.addEventListener('click', () => $('pick').click());
drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('pick').click(); } });
$('pick').addEventListener('change', async e => { const fs = [...e.target.files]; e.target.value = ''; autoBackup('upload'); const tgt = window.__upTarget && window.__upTarget.isConnected ? window.__upTarget : $('enbdPill'); window.__upTarget = null; await window.upPill.run(tgt, fs, (f, pw) => importFile(f, pw), 'importLog'); });
['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('on'); }));
['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('on'); }));
drop.addEventListener('drop', async e => { await window.upPill.run($('enbdPill'), [...e.dataTransfer.files].filter(f => /\.(pdf|xlsx)$/i.test(f.name)), (f, pw) => importFile(f, pw), 'importLog'); });

/* ---------- helpers ---------- */
const months = () => [...new Set(tx.map(t => t.date.slice(0, 7)))].sort().reverse();
let txMonth = '';
function sumBy(list) { const o = {}; for (const t of list) o[t.cat] = (o[t.cat] || 0) + t.amount; return o; }
/* ---------- One schedule for everything that repeats ----------
   Plans, subscriptions, fixed bills, loans and deposits, card statements: a repeat is a first date and every N days,
   weeks, months or years, a number of times (n) or until a date. Months always count from the first date's own day, so a
   date never drifts, and a day the month doesn't have is its last day (31 Jan → 28 Feb → 31 Mar). */
const sched = (() => {
  const nth = (r, i) => {
    const d0 = pd(r.first), k = i * (+r.every || 1), u = r.unit || 'm';
    if (u === 'd' || u === 'w') { const d = new Date(d0); d.setDate(d.getDate() + k * (u === 'w' ? 7 : 1)); return iso(d); }
    const y = d0.getFullYear(), m = d0.getMonth() + k * (u === 'y' ? 12 : 1);
    return iso(new Date(y, m, Math.min(d0.getDate(), new Date(y, m + 1, 0).getDate())));
  };
  const ok = (r, i, ds) => (r.n == null || i < r.n) && (!r.until || ds <= r.until);
  // a first guess of the index near a date, so long-running repeats don't step from their start
  const near = (r, ds) => { const a = pd(r.first), b = pd(ds), u = r.unit || 'm', e = +r.every || 1;
    const k = u === 'd' ? (b - a) / 864e5 / e : u === 'w' ? (b - a) / 864e5 / 7 / e : ((b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth()) / (u === 'y' ? 12 : 1) / e;
    return Math.max(0, Math.floor(k) - 1); };
  // dates from `from` to `to` (both included), with their index
  function between(r, from, to) {
    const out = []; if (!r || !r.first) return out;
    for (let i = from > r.first ? near(r, from) : 0; ; i++) { const ds = nth(r, i); if (ds > to || !ok(r, i, ds)) break; if (ds >= from) out.push([ds, i]); }
    return out;
  }
  // the first date on or after a day ('' when the repeat has ended)
  function next(r, from) { for (let i = from > r.first ? near(r, from) : 0; ; i++) { const ds = nth(r, i); if (!ok(r, i, ds)) return ''; if (ds >= from) return ds; } }
  // a repeat saved as a day count (older subscriptions) is read as what it really is
  const ofDays = days => { const d = +days || 30; return Math.abs(d - 7) < 1 ? { every: 1, unit: 'w' } : Math.abs(d - 14) < 1 ? { every: 2, unit: 'w' } : d >= 28 && d <= 31.5 ? { every: 1, unit: 'm' }
    : d >= 88 && d <= 93 ? { every: 3, unit: 'm' } : d >= 180 && d <= 185 ? { every: 6, unit: 'm' } : d >= 360 && d <= 367 ? { every: 1, unit: 'y' } : { every: Math.round(d), unit: 'd' }; };
  return { nth, between, next, ofDays, inMonth: (r, ym) => between(r, ym + '-01', ym + '-31') };
})();
const planRule = p => ({ first: p.first, every: p.freq === '2w' ? 2 : 1, unit: p.freq === '2w' ? 'w' : 'm', n: p.n });
function planDates(p) { return Array.from({ length: p.n }, (_, i) => sched.nth(planRule(p), i)); }
const planLeft = p => p.closed ? 0 : Math.max(0, p.n - p.paid); // closed: paid off early
const planNext = p => !p.closed && p.paid < p.n ? planDates(p)[p.paid] : '';
/* ---------- Instalments settled by real payments (one rule for every plan you added: Tamara, Tabby, any pay-later or loan) ----------
   A payment settles an instalment when it carries the provider's name, the instalment's exact amount and a date from
   10 days before to 20 days after the due date. One payment settles one instalment. When that is certain Pocket links it
   by itself; when it isn't (two plans could take it, or less than the amount was paid) it asks once, Yes or No.
   A refund of a linked payment, or the payment being removed, undoes the link. Links live on the plan:
   p.links = { instalment index: { ids: [payment ids], by: 'auto' | 'you', n: 1 when it moved p.paid } }, p.no = payments you said No to.
   Nothing is deleted; "Mark next paid" by hand still works the same. */
const PLAN_EARLY = 10, PLAN_LATE = 20;
let planAsks = [];
const planWord = p => String(p.prov || '').replace(/\(.*?\)/g, '').trim().split(/\s+/)[0].toUpperCase();
const planRowText = t => [t.desc, t.label, t.label0, t.shop, t.mer].filter(Boolean).join(' ').toUpperCase();
const planPaidOf = (p, i, byId) => ((p.links || {})[i]?.ids || []).reduce((a, id) => a + Math.abs((byId.get(id) || {}).amount || 0), 0);
function settlePlans() {
  planAsks = [];
  const plans = (settings.plans || []).filter(p => !p.viaCard && p.n > 0 && p.amt > 0 && planWord(p).length >= 3);
  if (!plans.length) return false;
  const rows = [...tx, ...dtx, ...(settings.wtx || [])], byId = new Map(rows.map(t => [t.id, t])), c = v => Math.round(Math.abs(v) * 100);
  // the payments that carry each provider's name, found once
  const byWord = new Map(); for (const w of new Set(plans.map(planWord))) { const re = new RegExp(`(^|[^A-Z])${w}([^A-Z]|$)`); byWord.set(w, rows.filter(t => re.test(planRowText(t)))); }
  const t0 = today(), used = new Set(); let changed = false;
  const settled = (p, i) => planPaidOf(p, i, byId) >= p.amt - 0.005;
  const count = p => { while (p.paid < p.n && settled(p, p.paid)) { p.links[p.paid].n = 1; p.paid++; changed = true; } };
  // 1. links that no longer stand: the payment is gone, or money came back from the same provider – the same amount,
  //    within 60 days – which undoes the newest matching payment before it
  const gone = new Set();
  for (const p of plans) { const w = planWord(p);
    const linked = Object.values(p.links || {}).flatMap(L => L.ids).map(id => byId.get(id)).filter(Boolean);
    for (const r of byWord.get(w).filter(r => r.amount > 0 && !used.has(r.id)).sort((a, b) => a.date.localeCompare(b.date))) {
      const t = linked.filter(t => !gone.has(t.id) && c(t.amount) === c(r.amount) && t.date <= r.date && (pd(r.date) - pd(t.date)) / 864e5 <= 60).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (t) { gone.add(t.id); used.add(r.id); used.add(t.id); } // a refunded payment settles nothing
    }
    for (const [i, L] of Object.entries(p.links || {})) {
      const keep = L.ids.filter(id => byId.has(id) && !gone.has(id));
      keep.forEach(id => used.add(id));
      if (keep.length === L.ids.length) continue;
      changed = true;
      if (keep.length) L.ids = keep; else delete p.links[i];
      if (L.n && +i === p.paid - 1 && !settled(p, +i)) { p.paid--; delete L.n; } // the instalment is due again
    }
  }
  // 2. every instalment due so far (or within the early window), oldest first, across all plans
  const want = [];
  for (const p of plans) { const D = planDates(p); for (let i = 0; i < p.n; i++) { if ((pd(D[i]) - t0) / 864e5 > PLAN_EARLY) break; if (!settled(p, i)) want.push({ p, i, due: D[i] }); } }
  want.sort((a, b) => a.due.localeCompare(b.due));
  const inWin = (t, due) => { const d = (pd(t.date) - pd(due)) / 864e5; return d >= -PLAN_EARLY && d <= PLAN_LATE; };
  const rival = (x, t) => want.some(y => y !== x && y.p !== x.p && planWord(y.p) === planWord(x.p) && c(y.p.amt) === c(t.amount) && inWin(t, y.due) && !settled(y.p, y.i));
  for (const x of want) {
    const { p, i, due } = x, w = planWord(p), no = new Set(p.no || []), left = p.amt - planPaidOf(p, i, byId);
    const free = byWord.get(w).filter(t => t.amount < 0 && !used.has(t.id) && !no.has(t.id) && inWin(t, due)).sort((a, b) => Math.abs(pd(a.date) - pd(due)) - Math.abs(pd(b.date) - pd(due)));
    const exact = free.find(t => c(t.amount) === c(left));
    if (exact) {
      used.add(exact.id);
      if (rival(x, exact)) { if (i >= p.paid) planAsks.push({ p, i, t: exact }); continue; }
      const L = ((p.links ||= {})[i] ||= { ids: [], by: 'auto' }); L.ids.push(exact.id); changed = true; count(p);
      continue;
    }
    if (i < p.paid) continue; // marked paid by hand and no payment found: it stays paid
    // less than the instalment, from the same provider, that no plan expects in full: ask whether it's a part payment
    const part = free.find(t => c(t.amount) < c(left) && !want.some(y => planWord(y.p) === w && c(y.p.amt) === c(t.amount)));
    if (part) { used.add(part.id); planAsks.push({ p, i, t: part, part: true }); }
  }
  return changed;
}
// "Paid AED x on 6 Jan?" with Yes / No – the only row in Coming up that asks anything
const planAskRow = (a, full) => `<span class="rem-t"><b>${full ? esc(a.p.prov) + ' – ' : ''}${esc(a.p.name)}</b><span>Paid ${ui.money(Math.abs(a.t.amount), 'AED')}${a.part ? ` of ${fmt(a.p.amt)}` : ''} on ${nice(a.t.date)}?</span></span><span class="rem-acts"><button type="button" class="ghost small" data-planyes="${esc(a.p.id)}|${a.i}|${esc(a.t.id)}">Yes</button><button type="button" class="link small" data-planno="${esc(a.p.id)}|${a.i}|${esc(a.t.id)}">No</button></span>`;
document.addEventListener('click', e => { const b = e.target.closest('[data-planyes],[data-planno]'); if (!b) return; const [p, i, t] = (b.dataset.planyes || b.dataset.planno).split('|'); planAnswer(p, i, t, !!b.dataset.planyes); });
// your answer to "Paid … ?": Yes links it (a part payment leaves the rest due), No never asks about that payment again
function planAnswer(pid, i, tid, yes) {
  const p = (settings.plans || []).find(x => x.id === pid); if (!p) return;
  if (yes) { const L = ((p.links ||= {})[i] ||= { ids: [], by: 'you' }); L.by = 'you'; if (!L.ids.includes(tid)) L.ids.push(tid); }
  else (p.no ||= []).push(tid);
  hNote = `${yes ? 'Paid' : 'Not paid'} · ${p.prov} – ${p.name} (${+i + 1}/${p.n})`;
  persist([], true); renderAll();
}
// which instalment a payment settled, for its sheet and the Paid list
function planOfPayment(id) {
  for (const p of settings.plans || []) for (const [i, L] of Object.entries(p.links || {})) if (L.ids.includes(id)) return { p, i: +i, L };
  return null;
}
// instalments settled by a payment in the last n days, newest first
function planPaidRecent(days) {
  const rows = new Map([...tx, ...dtx, ...(settings.wtx || [])].map(t => [t.id, t])), cut = iso(new Date(Date.now() - days * 864e5)), out = [];
  for (const p of settings.plans || []) for (const [i, L] of Object.entries(p.links || {})) {
    const ts = L.ids.map(id => rows.get(id)).filter(Boolean); if (!ts.length) continue;
    const last = ts.map(t => t.date).sort().pop(); if (last < cut) continue;
    out.push({ p, i: +i, L, ts, date: last, amt: ts.reduce((a, t) => a + Math.abs(t.amount), 0), full: ts.reduce((a, t) => a + Math.abs(t.amount), 0) >= p.amt - 0.005 });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
const minPay = b => b > 0 ? Math.min(b, Math.max(b * 0.05, 100)) : 0;
const planMonthly = p => planLeft(p) ? p.amt * (p.freq === '2w' ? 26 / 12 : 1) : 0;
function cardStats(m) {
  const list = tx.filter(t => t.onCard && (!m || t.date.slice(0, 7) === m));
  const by = {}; for (const t of list) if (t.amount < 0) by[t.cat] = (by[t.cat] || 0) - t.amount;
  return { list, by, spent: list.filter(t => t.amount < 0).reduce((a, t) => a - t.amount, 0) };
}
/* ---------- One card bill, worked out in one place; every screen reads it ----------
   A payment to a card shows on both sides: the account it left and the card it reached (each from a statement,
   an app export or an SMS). Both sides are rows Pocket keeps; the shared rule (same.js cardPays) pairs them so each
   payment counts once, and a payment seen on one side only still counts. Nothing is stored: it is worked out each time. */
const r2 = v => Math.round(v * 100) / 100;
// Which side of card c a row is a payment on: 'card' (money reached the card), 'acct' (money left an account for it), or ''
function payLeg(t, c) {
  if (t.cat !== 'ccpay' || !c.last4) return '';
  if (t.amount > 0 && (t.onCard || (t.src === 'Manual' && t.paid === 'card'))) return (t.card || '') === c.last4 || (!t.card && settings.cards.length === 1) ? 'card' : '';
  if (t.amount < 0 && !t.onCard) return (t.card || window.__same.cardRef(t.desc || '')) === c.last4 ? 'acct' : '';
  return '';
}
// when the bank's SMS for a record came in (one wording for every sheet): the phone's own time, or said plainly when unknown
const smsWhen = t => !t.sms ? '' : t.atGuess ? 'SMS time not known (the shortcut didn’t say)' : t.at ? `SMS came in ${nice(iso(new Date(t.at)))}, ${new Date(t.at).toTimeString().slice(0, 5)}` : '';
// the other side of a card payment (the pairing below, the same one every card figure uses), or null
function payOther(t) {
  if (t.cat !== 'ccpay') return null;
  const rowsOf = e => e ? [e.bank && e.bank.row, ...(e.hand || []).map(h => h.row)].filter(Boolean) : [];
  for (const c of settings.cards || []) for (const p of cardPayments(c)) {
    const K = rowsOf(p.card), A = rowsOf(p.acct);
    if (K.includes(t) && A.length) return A[0]; if (A.includes(t) && K.length) return K[0];
  }
  return null;
}
document.addEventListener('click', e => { const b = e.target.closest('#txdPair'); if (!b) return; $('txDlg').close('cancel'); const f = document.createElement('span'); f.dataset.txid = b.dataset.to; document.body.append(f); f.click(); f.remove(); });
// Every payment to card c, each once: [{ amount, date, card, acct }] (card/acct: what each side shows)
// the pairing (same.js cardPays) is the slowest count in Pocket and every card figure asks for it several times a draw, so its
// answer is kept for exactly the payments it was given: any change to those rows (added, removed, amount, date, side) asks again
const payMemo = new Map();
function cardPayments(c) {
  const rows = [];
  for (const t of tx) { const side = payLeg(t, c); if (side) rows.push({ side, amount: Math.abs(t.amount), date: t.date, desc: t.desc, hand: t.src === 'Manual', row: t }); }
  const key = (c.last4 || '') + '#' + rows.map(r => `${r.side}${r.amount}${r.date}${r.hand ? 'h' : ''}${r.desc}`).join('|');
  const hit = payMemo.get(key); if (hit && hit.rows.every((r, i) => r.row === rows[i].row)) return hit.out;
  const out = window.__same.cardPays(rows); if (payMemo.size > 20) payMemo.clear(); payMemo.set(key, { rows, out }); return out;
}
// Where a card's outstanding figure comes from, and when: the bank's SMS or app, or the statement plus spends since
function cardSource(c) {
  if (liveOk(c)) return `ENBD ${c.live.fromSms ? 'SMS' : 'app'} · ${nice(c.live.asOf)}${c.live.at ? ' ' + new Date(c.live.at).toTimeString().slice(0, 5) : ''}`;
  return c.info && c.info.stmtDate ? `Statement ${nice(c.info.stmtDate)} + spends` : 'Not matched yet';
}
const paidAfter = (c, d) => r2(cardPayments(c).filter(p => p.date > d).reduce((a, p) => a + p.amount, 0));
// The bill: the card's current statement figures (a newer statement updates them; you can edit them) and what's paid since.
// Separate values, never mixed: statement balance, statement minimum, paid since the statement, minimum left, and what's
// left to pay with no interest (the statement balance less payments).
function cardBill(c) {
  const I = c.info || {}, stmtDate = I.stmtDate || '';
  const total = c.stmt ?? I.totalDue ?? 0, min = c.minDue ?? I.minDue ?? 0, due = c.due || I.due || '';
  const pays = stmtDate ? cardPayments(c).filter(p => p.date > stmtDate) : [];
  const paid = r2(pays.reduce((a, p) => a + p.amount, 0));
  return { stmtDate, total, min, due, pays, paid, minLeft: r2(Math.max(0, min - paid)), toAvoid: r2(Math.max(0, total - paid)) };
}
const liveOk = c => {
  if (!c.live || c.live.outstanding == null) return false;
  if (c.info && c.live.asOf && c.live.asOf <= (c.info.stmtDate || '')) return false;
  // a figure read from an SMS is only used until a statement or app export brings newer card rows
  if (c.live.fromSms) { const last = tx.filter(t => t.onCard && ownsCard(c, t.card) && t.src !== 'Manual').reduce((a, t) => (t.date > a ? t.date : a), ''); if (last && last > c.live.asOf) return false; }
  return true;
};
const nextStmt = c => c.info && c.info.stmtDate ? sched.nth({ first: c.info.stmtDate }, 1) : '';
/* What the card owes today: the statement balance, less payments made from the account since then, plus card
   spending since then (from the app export, pending holds included, refunds taken off). A balance typed in by hand
   after the statement wins. */
function cardNow(c) {
  const I = c.info || {}, L = liveOk(c) ? c.live : null, lim = I.limit || c.limit || null;
  // A refund still marked pending isn't given back by the bank yet, so it doesn't count until it settles
  // payments come from the one payment count; spending is every other card row (a payment reaching the card isn't spending)
  const since = d => ({ paid: paidAfter(c, d), spent: tx.filter(t => t.onCard && ownsCard(c, t.card) && t.date > d && !(t.amount > 0 && t.pending) && !payLeg(t, c)).reduce((a, t) => a - t.amount, 0) });
  // Card spends you added by hand or from an SMS that the bank figure doesn't include yet (they disappear once merged with a statement row)
  const pend = (afterDate, afterAt) => tx.filter(t => t.src === 'Manual' && t.paid === 'card' && rowCard(t) === c && !payLeg(t, c)
    && (afterAt && t.at ? t.at > afterAt : t.date > afterDate)).reduce((a, t) => a - t.amount, 0);
  if (L) {
    const k = L.asOf ? since(L.asOf) : { paid: 0, spent: 0 }; k.spent += pend(L.asOf || '', L.at || 0);
    const dlt = Math.round((k.spent - k.paid) * 100) / 100;
    const out = Math.round((L.outstanding + dlt) * 100) / 100;
    return { out, avail: L.available != null ? Math.round((L.available - dlt) * 100) / 100 : lim ? lim - out : null, limit: lim, est: dlt !== 0, ...k };
  }
  const base = I.current ?? I.totalDue ?? c.balance ?? 0;
  if (!I.stmtDate) return { out: base, avail: I.available ?? (lim ? lim - base : null), limit: lim, est: false };
  const spent = since(I.stmtDate).spent + pend(I.stmtDate, 0);
  const paid = paidAfter(c, I.stmtDate), out = r2(base - paid + spent);
  const avail = lim ? r2(lim - out) : I.available != null ? r2(I.available + base - out) : null;
  return { out, avail, limit: lim, est: true, spent, paid };
}
// What the card owes in total, as the ENBD app shows it: card spending plus instalment plans still to come
function cardTotal(c) {
  const n = cardNow(c), lim = n.limit || c.limit || (c.info && c.info.limit) || null;
  const inclPlans = liveOk(c) || (c.info && c.info.current != null); // both already include the plans still to come
  const out = Math.round(((n.out || 0) + (inclPlans ? 0 : emiLeft(c))) * 100) / 100;
  return { out, limit: lim, avail: lim ? Math.round((lim - out) * 100) / 100 : n.avail };
}
// Pending hand/SMS entries on the Emirates NBD account that the bank balance doesn't include yet
// The Emirates NBD account moves on from its newest trusted figure: the statement or app export, or the
// "Available balance" in the bank's latest SMS when that is newer. Entries after that figure are added on top.
// Money the bank has already taken but that the balance column doesn't include yet ("AUTHORIZED" rows in the ENBD
// app export have no balance). They settle into a later export with a balance.
// Only rows the bank marks AUTHORIZED, and only recent ones: an old completed row that just has no balance (it happens)
// is already inside the later balances.
const isHeld = (t, newest) => !t.onCard && t.fromExport && t.pending && t.src !== 'Manual' && t.balance == null && t.amount != null && (!newest || pd(t.date) >= pd(newest) - 10 * 864e5);
// The Emirates NBD account moves on from its newest trusted figure: the statement/app export (its last balance, less
// what's authorised but not yet in it), or the "Available balance" in the bank's latest SMS when that is newer.
function acctAnchor() {
  const top = (acctLatest().find(x => x.src !== 'Manual') || {}).row; // the end of the balance chain
  const src = top ? top.src : '', srcBal = top ? top.balance : 0, lastRow = top ? top.date : '';
  const held = tx.filter(t => isHeld(t, lastRow) && t.src === src);
  const fileVal = srcBal + held.reduce((a, t) => a + t.amount, 0);
  // a statement or export is known up to the last day it covers, not its last row's date (shared rule: newest figure wins)
  const covered = (settings.imports || []).filter(i => i.src === src || i.src === src + ' (app export)').reduce((a, i) => (i.to > a ? i.to : a), '');
  const fileDate = held.reduce((a, t) => (t.date > a ? t.date : a), covered > lastRow ? covered : lastRow), fileAt = settings.acctImpAt || 0;
  const L = settings.acctLive;
  if (L && L.bal != null && window.__same.newer({ asOf: L.date, at: L.at }, { asOf: fileDate, at: fileAt })) return { sms: true, val: L.bal, srcBal, date: L.date, at: L.at };
  return { sms: false, val: fileVal, srcBal, date: fileDate, at: fileAt };
}
function acctPending() {
  const A = acctAnchor();
  const after = tx.filter(t => t.src === 'Manual' && t.paid === 'acct' && (A.sms ? (t.at ? t.at > A.at : t.date > A.date) : ((t.at && A.at && t.at > A.at) || t.date > A.date))).reduce((a, t) => a + t.amount, 0);
  return Math.round((A.val - A.srcBal + after) * 100) / 100;
}
function liveCalc(c) {
  const I = c.info || {}, L = c.live, B = cardBill(c), ps = B.paid;
  const out = { ps, minLeft: B.minLeft, toAvoid: B.toAvoid, bill: B };
  if (liveOk(c)) {
    out.outstanding = L.outstanding; out.available = L.available;
    if (I.current != null) out.newSpend = Math.round((L.outstanding - (I.current - ps)) * 100) / 100;
    out.cardBal = Math.round((L.outstanding - emiLeft(c)) * 100) / 100;
    out.expectedCharge = (I.charges || 0) || Math.round((out.cardBal * (c.rate || 3.25) / 100));
    if (L.available != null) out.room = L.available - out.expectedCharge;
  }
  else if (c.info && c.info.stmtDate) { const n = cardNow(c); out.newSpend = Math.round(n.spent * 100) / 100; out.estOut = n.out; }
  return out;
}
function refreshCards() {
  for (const c of settings.cards) {
    if (c.manualBal) continue;
    if (liveOk(c) || c.info) c.balance = Math.max(0, Math.round((cardTotal(c).out - emiLeft(c)) * 100) / 100); // card spending; plans are added separately
  }
}
/* Which account a UAE row belongs to, one rule for every page and figure: cash you typed in, a credit card, or the bank account.
   A card is found by its last 4 – its own, or an add-on card's (a second card number on the same card account: c.addOns).
   A card row with no card number belongs to the card when you have only one; with a number no card has, it belongs to no
   card yet ('card:?' + number) and Notifications asks whether it is a new card or an add-on. */
const isCash = t => t.src === 'Manual' && (!t.paid || t.paid === 'cash');
let ovCard = (() => { try { return localStorage.getItem('sc.ovcard') || ''; } catch (e) { return ''; } })(); // the card the Emirates NBD page shows
const ovCardRec = () => settings.cards.find(c => c.last4 === ovCard) || settings.cards[0] || null, ovCardId = () => (c => c ? 'card:' + c.last4 : 'card:?')(ovCardRec());
const cardOf = l4 => { if (!l4) return null; const n = cardNo(l4); return settings.cards.find(c => c.last4 === n || (c.addOns || []).includes(n)) || null; }; // a replaced card's old number finds it too
const ownsCard = (c, l4) => !!c && !!l4 && cardOf(l4) === c;
const isCardRow = t => !isCash(t) && (t.paid === 'card' || !!t.onCard);
const rowCard = t => !isCardRow(t) ? null : t.card ? cardOf(t.card) : settings.cards.length === 1 ? settings.cards[0] : null;
const accountOf = t => isCash(t) ? 'cash:AE' : !isCardRow(t) ? 'enbd-acct' : (c => c ? 'card:' + c.last4 : 'card:?' + (t.card || ''))(rowCard(t));
// card numbers seen on UAE card rows that belong to no card (newest first): a new card, or an add-on card, waiting for you
const unknownCards = () => { const m = new Map(); for (const t of tx) if (isCardRow(t) && t.card && !cardOf(t.card)) { const x = m.get(t.card) || { last4: t.card, n: 0, last: '' }; x.n++; if (t.date > x.last) x.last = t.date; m.set(t.card, x); } return [...m.values()].sort((a, b) => b.last.localeCompare(a.last)); };
// the one way a card record is made (statements, app exports, SMS, Notifications), so every card has the same fields
const newCard = (last4, name, rate = 3.25) => { if (!last4 || cardOf(last4)) return cardOf(last4); const c = { id: 'c' + last4, last4, name: name || `Credit card ••${last4}`, limit: null, balance: null, stmt: null, minDue: null, due: '', rate, shield: false }; settings.cards.push(c); return c; };
// the bank account's own month: only its rows (cash and card rows are other places), so it matches its statement
function monthStats(m) {
  const list = tx.filter(t => t.date.slice(0, 7) === m && accountOf(t) === 'enbd-acct');
  const by = sumBy(list);
  const g = grp => Object.entries(by).filter(([c]) => (CAT[c] || CAT.other).group === grp).reduce((a, [, v]) => a + v, 0);
  // opening/closing balance per account, from the statement's running balance (rows are kept newest first)
  let opening = null, closing = null;
  for (const src of new Set(list.filter(t => t.balance != null).map(t => t.src))) {
    const rows = list.filter(t => t.src === src && t.balance != null);
    if (!rows.length) continue;
    const oldest = rows[rows.length - 1];
    opening = (opening || 0) + Math.round((oldest.balance - oldest.amount) * 100) / 100;
    closing = (closing || 0) + rows[0].balance;
  }
  const salary = list.filter(t => t.cat === 'salary').reduce((a, t) => a + t.amount, 0);
  const out = -list.filter(t => t.amount < 0).reduce((a, t) => a + t.amount, 0);
  return { list, by, income: g('in'), spend: -g('spend'), remit: -g('remit'), debt: -g('debt'), fees: -g('fees'), opening, closing, salary, out };
}

/* ---------- overview ---------- */
// the Emirates NBD page is the shared account page (renderEnbdTop); here only the empty state
function renderOverview() { $('ovEmpty').classList.toggle('hide', months().length > 0); }
/* ---------- bank-style overview (accounts, cards, chart, recent) ---------- */
const ICO = {
  wallet: '<svg class="i" viewBox="0 0 24 24"><use href="#i-wallet"/></svg>',
  card: '<svg class="i" viewBox="0 0 24 24"><use href="#i-card"/></svg>',
  chev: '<svg class="i" style="width:18px;height:18px" viewBox="0 0 24 24"><use href="#i-chev"/></svg>',
  copy: '<svg class="i" viewBox="0 0 24 24"><use href="#i-copy"/></svg>',
  inn: '<svg class="i" viewBox="0 0 24 24"><use href="#i-in"/></svg>',
  out: '<svg class="i" viewBox="0 0 24 24"><use href="#i-out"/></svg>',
};
const fmtIban = s => String(s || '').replace(/(.{4})/g, '$1 ').trim();
// big balance on a bank page: the same shape as every other big figure (number, then the currency small)
// a big balance: the code first, like every amount, with the decimals soft ("AED 120.68")
// one day heading for every list: Today, Yesterday, else "24 Dec" (with the year when it isn't this year)
// one way to show an account, card or IBAN number on a page: only its last four (the full number stays in Account details)
const maskNo = n => { const d = String(n || '').replace(/\s/g, ''); return d ? '•••• ' + d.slice(-4) : ''; };
function dayLabel(d) { const t0 = iso(new Date()), t1 = iso(new Date(Date.now() - 864e5)); return d === t0 ? 'Today' : d === t1 ? 'Yesterday' : nice(d); } // nice() adds the year only when it isn't this year
const moneyH = (v, cur = 'AED') => { if (ui.hidden()) return `<span class="cur">${cur}</span> ••••`; const [i, d] = ui.num(v, cur).split('.'); return `${v < 0 ? '−' : ''}<span class="cur">${cur}</span> ${i}<span class="dec">.${d}</span>`; };
/* one trend chart for every page (build 231): Insight, Budget, Family and Savings draw their months with it.
   o: { labels, a (the line: what went out, came in or was spent; one line, on its own scale),
        level (optional: a dashed flat line, e.g. the plan), sel (index picked, or -1), cur, label (for VoiceOver),
        aName (what the line is), tap (optional data-attribute name: each month becomes a button carrying its index) }
   The scale fits the real numbers, not zero, so a change reads; a month with nothing shows 0, never a guess.
   Amounts follow Hide Amounts. The line takes the page colour (the glow's). */
let trendN = 0;
function trend(o) {
  const n = o.labels.length; if (n < 2) return '';
  const a = o.a.map(v => +v || 0), sel = o.sel ?? -1, id = 'tr' + (++trendN);
  const all = [...a, ...(o.level ? [o.level] : [])], mx = Math.max(...all), mn = Math.min(...all);
  const lo = mn < 0 ? mn * 1.1 : mn > 0 && mx > 0 ? mn * 0.7 : 0, hi = Math.max(lo + 1, mx * 1.08);
  const W = 340, top = 34, bot = 138, H = 172, X = i => 18 + i * (W - 36) / (n - 1), Y = v => bot - (bot - top) * (v - lo) / (hi - lo);
  const curve = vs => { const P = vs.map((v, i) => [X(i), Y(v)]); let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, n - 1)];
      d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`; }
    return d; };
  const da = curve(a), money = v => ui.money(v, o.cur, { dec: 0 });
  const sx = sel >= 0 ? X(sel) : 0, sy = sel >= 0 ? Y(a[sel]) : 0, tip = sel >= 0 ? money(a[sel]) : '', tw = Math.max(56, tip.length * 7.4 + 18), tx = Math.min(Math.max(sx, tw / 2 + 2), W - tw / 2 - 2);
  const svg = `<svg class="tr-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || '')}: ${esc(o.labels.map((l, i) => `${l} ${money(a[i])}`).join(', '))}">
    <defs><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pc)" stop-opacity=".34"/><stop offset="1" stop-color="var(--pc)" stop-opacity="0"/></linearGradient>
      <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--pc)" stop-opacity=".04"/><stop offset="1" stop-color="var(--pc)" stop-opacity=".5"/></linearGradient>
      <filter id="${id}g" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="4"/></filter></defs>
    ${sel >= 0 ? `<rect x="${(sx - 16).toFixed(1)}" y="${sy.toFixed(1)}" width="32" height="${(H - sy).toFixed(1)}" rx="16" fill="url(#${id}h)"/>` : ''}
    ${o.level ? `<line x1="8" x2="${W - 8}" y1="${Y(o.level).toFixed(1)}" y2="${Y(o.level).toFixed(1)}" stroke="var(--pc)" stroke-dasharray="4 5" opacity=".6"/>` : ''}
    <path d="${da} L${X(n - 1).toFixed(1)},${bot + 10} L${X(0).toFixed(1)},${bot + 10}Z" fill="url(#${id}f)"/>
    <path d="${da}" fill="none" stroke="var(--pc)" stroke-width="6" opacity=".45" filter="url(#${id}g)"/>
    <path d="${da}" fill="none" stroke="color-mix(in srgb,var(--pc) 70%,var(--ink))" stroke-width="2.6" stroke-linecap="round"/>
    ${sel >= 0 ? `<rect x="${(sx - 16).toFixed(1)}" y="${H - 24}" width="32" height="24" rx="12" fill="var(--pc)"/>
      <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6.5" fill="#fff" stroke="var(--pc)" stroke-width="3"/>
      <rect x="${(tx - tw / 2).toFixed(1)}" y="${Math.max(0, sy - 40).toFixed(1)}" width="${tw.toFixed(1)}" height="26" rx="9" fill="var(--ink)"/>
      <text x="${tx.toFixed(1)}" y="${(Math.max(0, sy - 40) + 17.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--bg)">${esc(tip)}</text>` : ''}
    ${o.labels.map((l, i) => `<text x="${X(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="11.5" fill="${i === sel ? '#000' : 'currentColor'}" opacity="${i === sel ? 1 : .6}" font-weight="${i === sel ? 600 : 400}">${esc(l)}</text>`).join('')}</svg>`;
  const hits = o.tap ? o.labels.map((l, i) => `<button type="button" class="tr-hit" style="left:${((X(i) - (W - 36) / (n - 1) / 2) / W * 100).toFixed(2)}%;width:${((W - 36) / (n - 1) / W * 100).toFixed(2)}%" ${o.tap}="${i}" aria-label="${esc(`${l}: ${o.aName || ''} ${money(a[i])}`)}"${i === sel ? ' aria-current="true"' : ''}></button>`).join('') : '';
  return `<div class="trend">${svg}${hits}</div>`;
}
ui.trend = trend;
const cpBtn = (v, label) => v ? `<button class="cp" data-copy="${esc(v)}" aria-label="Copy ${esc(label)}">${ICO.copy}</button>` : '';
/* Newest first. Inside one day, rows of the same account follow the running balance (each row's balance minus
   its amount is the balance before it), so the latest balance is always the first row whatever order a file used. */
function sortTx() {
  const groups = {};
  tx.forEach((t, i) => { t._i = i; t._r = 0; if (!t.onCard && t.balance != null) (groups[t.src + '|' + t.date] = groups[t.src + '|' + t.date] || []).push(t); });
  const c2 = v => Math.round(v * 100);
  for (const g of Object.values(groups)) {
    if (g.length < 2) continue;
    const left = new Set(g), byPre = new Map();
    for (const t of g) { const k = c2(t.balance - t.amount); if (!byPre.has(k)) byPre.set(k, []); byPre.get(k).push(t); }
    const bals = new Set(g.map(t => c2(t.balance)));
    let r = 1, cur = g.find(t => !bals.has(c2(t.balance - t.amount))) || null;
    while (left.size) {
      if (!cur || !left.has(cur)) cur = [...left][[...left].length - 1];
      left.delete(cur); cur._r = r++;
      cur = (byPre.get(c2(cur.balance)) || []).find(t => left.has(t)) || null;
    }
  }
  tx.sort((a, b) => b.date.localeCompare(a.date) || ((b.at || 0) - (a.at || 0)) || (b._r - a._r) || (a._i - b._i));
  for (const t of tx) { delete t._i; delete t._r; }
}
// Plan names made long by older Pocket ("Balance conversion on card ••9002 (10,000)") become just the plan
function repairPlanNames() { let n = 0; for (const p of settings.plans || []) { const m = String(p.name || '').match(/^(.+?) on card(?: ••\d{4})?(?: \(([\d,.]+)\))?$/); if (m) { p.name = m[1]; if (m[2] && !p.of) p.of = +m[2].replace(/,/g, ''); n++; } } if (n) settingsDirty = true; }
// Rows saved with the bank's raw text as their name ("Card No.4987…", "Cc No.-4034…", "Rma Ref…") get a readable one once
// Rows saved before a payee's key was fixed (masked IBAN read as …0240, IPP keyed by its reference) get the payee's
// key, and every rename or category rule made on the old key moves to the new one, so it reaches every payment.
function repairKeys() {
  const moved = new Map();
  for (const t of tx) {
    if (!t.desc || t.src === 'Manual' || !/^(RMA \d|IPP\s)/i.test(t.desc)) continue;
    const d = describe(t.desc, t.amount); if (!d.key || d.key === t.key) continue;
    if (t.key) moved.set(t.key, (moved.get(t.key) || new Set()).add(d.key)); // one old key can stand for several accounts (…0030)
    t.key = d.key;
    const base = t.label0 !== undefined ? 'label0' : 'label'; // a real name the row already has stays; only the bank's own wording is replaced
    if (/^(bank transfer|ipp\s)/i.test(t[base] || '')) t[base] = d.label;
    if (/^IPP\s/i.test(t.desc) && /^(other|loan|)$/.test(t.cat || '') && !settings.rules[d.key]) t.cat = d.cat; // IPP was read as a loan before
    dirtyMonths.add(t.date.slice(0, 7));
  }
  if (!moved.size) return;
  // a rule follows its payee only when the old key stood for one account; an old key shared by several accounts keeps its rule as it was
  const one = new Map([...moved].filter(([, ks]) => ks.size === 1).map(([o, ks]) => [o, [...ks][0]]));
  for (const r of settings.names || []) if (r.c === 'AE' && r.ks) r.ks = [...new Set(r.ks.map(k => one.get(k) || k))];
  for (const [o, k] of one) if (settings.rules[o] && !settings.rules[k]) settings.rules[k] = settings.rules[o];
  settingsDirty = true;
}
// money in and out read the wrong way round: a statement whose Debit and Credit columns came in swapped (any bank) shows
// every row with the wrong sign while the running balance stays right. The balance decides: when the rows only add up
// with their signs flipped, flip that account's statement rows. Rows typed by hand or read from SMS are never touched.
function signsFlipped(rows) {
  let ok = 0, flip = 0, prev = null;
  for (const r of rows) { if (prev != null) { if (Math.abs(prev + r.amount - r.balance) < 0.015) ok++; else if (Math.abs(prev - r.amount - r.balance) < 0.015) flip++; } prev = r.balance; }
  return flip >= 3 && flip > 3 * ok;
}
function repairSigns() {
  for (const [list, key, dirty] of [[tx, 'src', dirtyMonths], [dtx, 'acct', dDirtyMonths]]) {
    const by = new Map();
    for (const t of list) if (t.balance != null && !t.manual && !t.sms && t[key]) (by.get(t[key]) || by.set(t[key], []).get(t[key])).push(t);
    for (const rows of by.values()) {
      rows.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.seq || 0) - (b.seq || 0));
      if (!signsFlipped(rows)) continue;
      for (const t of rows) { t.amount = -t.amount; t.reread = 1; dirty.add(t.date.slice(0, 7)); }
    }
  }
}
function repairRawNames() {
  repairKeys();
  // India rows: drop a caught page note and read the row again by today's rules (also after its sign was put right);
  // only the reader's own name is replaced (your renames live in the name book and still win), and a category you chose stays (dom.rules)
  if (window.__core.dDescribe) for (const t of dtx) { // India's reader loads a moment after the first draw; the next draw repairs
    if (t.manual || t.sms) continue;
    const d0 = bankText(t.desc), redo = t.reread || d0 !== t.desc || /^(INTEREST CREDIT|CREDIT INTEREST|REV PM|PMJJBY|PMSBY|ACH ?DR)/i.test(d0);
    if (!redo) continue;
    const d = window.__core.dDescribe(d0, t.amount), was = [t.desc, t.label, t.label0, t.key, t.cat].join('|'); t.desc = d0; delete t.reread;
    const base = t.label0 !== undefined ? 'label0' : 'label'; // label0 holds the reader's name when the name book shows another
    if (t[base] !== d.label) { t[base] = d.label; t.key = d.key; }
    if (!dom.rules[t.key]) t.cat = d.cat;
    if ([t.desc, t.label, t.label0, t.key, t.cat].join('|') !== was) dDirtyMonths.add(t.date.slice(0, 7)); // only a real change is saved
  }
  let n = 0;
  for (const t of tx) {
    // a card row's name (Card payment, Interest, Card EMI, the shop) comes from the one name book (names.js), not from here
    if (!t.desc || !/^(card no|cc no|rma ref)/i.test(String(t.label || ''))) continue;
    const d = describe(t.desc, t.amount); if (d.label === t.label) continue;
    t.label = d.label; t.key = d.key; if (!t.note) t.note = d.note; if (d.card) t.card = d.card;
    if (!t.cat || t.cat === 'other' || t.cat === 'transfer') t.cat = settings.rules[d.key] || d.cat;
    n++; dirtyMonths.add(t.date.slice(0, 7));
  }
  if (n) { settingsDirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 800); }
  return n;
}
function acctLatest() { // each account's balance now, from the end of its balance chain (shared rule)
  const out = [];
  for (const src of new Set(tx.filter(t => !t.onCard && t.balance != null).map(t => t.src))) { const e = window.__same.chainEnd(tx.filter(t => !t.onCard && t.src === src)); if (e) out.push({ src, d: e.date, b: e.balance, row: e }); }
  return out.sort((x, y) => y.d.localeCompare(x.d));
}
// The few card figures that matter between statements, for the Cards tile
function renderEnbdTop() {
  const box = $('enbdTop'), accts = acctLatest();
  if ((!accts.length && !settings.cards.length) || curBank !== 'enbd') { box.classList.add('hide'); return; }
  box.classList.remove('hide');
  const a = accts[0], info = (a && settings.acctInfo && settings.acctInfo[a.src]) || {};
  const cs = settings.cards.map(c => { const n = cardTotal(c); return { c, out: n.out, avail: n.avail, limit: n.limit }; });
  const cOut = cs.reduce((s, x) => s + (x.out || 0), 0); let cLim = cs.reduce((s, x) => s + (x.limit || 0), 0), cAv = cs.reduce((s, x) => s + (x.avail || 0), 0);
  if (!cLim && dom.wallet && dom.wallet.ccLimit) { cLim = dom.wallet.ccLimit; cAv = cLim - cOut; }
  const accLast = a ? (a.src.match(/(\d{4})$/) || [])[1] : '';
  const typeName = (t => /account/i.test(t) ? t : t + ' account')(titleCase(info.type || (a ? a.src.replace(/^Emirates NBD\s*/, '').replace(/\s*••\d+$/, '') : 'Account')));
  enbdInfoData = a ? { a, info, typeName } : null;
  const card = ovCardRec(), C2 = window.__core;
  const acc = ovMode === 'acc', id = acc ? 'enbd-acct' : ovCardId();
  document.getElementById('v-overview').dataset.ov = ovMode;
  const seg = `<div class="seg ov-seg" data-on="${ovMode}" role="tablist" aria-label="Show"><span class="tg-knob" aria-hidden="true"></span><button type="button" role="tab" data-ovmode="acc" aria-selected="${acc}">Current Account</button><button type="button" role="tab" data-ovmode="crd" aria-selected="${!acc}">Credit Card</button></div>`;
  const upd = C2.lastUpdDate(id);
  let hero;
  if (acc) hero = { label: 'Balance', icon: 'wallet', updated: upd ? 'Updated ' + nice(upd) : '', check: C2.balCheck('enbd-acct'),
    l1: a ? `Account ${accLast ? '•••• ' + accLast : ''}` : 'Add your account statement', l2: 'Emirates NBD', big: a ? moneyH(Math.round((a.b + acctPending()) * 100) / 100) : '–' };
  else {
    // the same three figures on every card: what is due and when, the minimum still to pay, and the last statement's charges
    const B = card ? cardBill(card) : null, I = (card && card.info) || {};
    const since = iso(new Date(Date.now() - 35 * 864e5));
    const chg = I.charges || tx.filter(t => t.onCard && t.amount < 0 && t.date >= since && /INTEREST|FINANCE CHARGE|LATE (PAYMENT )?FEE/i.test(t.desc)).reduce((x, t) => x - t.amount, 0);
    hero = { label: 'Owed', icon: 'card', updated: upd ? 'Updated ' + nice(upd) : '', frac: cLim ? (cLim - cAv) / cLim : null,
      l1: cLim ? `Available ${MH(cAv, 'AED')}` : 'Add your limit', l2: cLim ? `Limit ${MH(cLim, 'AED', 0)}` : 'Emirates NBD', big: cs.length ? moneyH(-cOut) : '–',
      tiles: [['Due', B && B.due ? (B.toAvoid > 0 ? nice(B.due) : 'Paid') : '–'], ['Minimum', B && B.min ? (B.minLeft > 0 ? MH(B.minLeft, 'AED') : 'Covered') : '–'], ['Charges', chg ? MH(chg, 'AED') : '–']] };
  }
  const isCardRow = t => t.onCard || (t.src === 'Manual' && t.paid === 'card');
  const recent = tx.filter(t => acc ? !isCardRow(t) && !(t.src === 'Manual' && t.paid !== 'acct') : isCardRow(t)).slice(0, 5); // the latest 5; See all opens Activity
  const menu = acc ? [{ icon: 'bank', label: 'Account details', sub: info.iban ? 'IBAN ' + maskNo(info.iban) : '', attr: 'data-enbdinfo' },
      { icon: 'trend', label: 'Pay-off', attr: 'data-go="payoff"' },
      { icon: 'pen', label: 'Usual salary', sub: settings.salary ? MH(settings.salary, 'AED', 0) : 'Not set', run: async () => { const v = await sheet({ title: 'Usual salary', fields: [{ id: 'sal', label: 'AED a month', big: true, step: 100, value: settings.salary ?? '' }], ok: 'Save' }); if (v) { settings.salary = v.sal === '' ? null : parseFloat(v.sal); persist([], true); renderOverview(); } } }]
    : [{ icon: 'trend', label: 'Pay-off', attr: 'data-go="payoff"' },
      card ? { icon: 'pen', label: 'Update from ENBD app', sub: cardSource(card).replace(/<[^>]+>/g, ''), attr: `data-cclive="${esc(card.last4 || '')}"` } : null].filter(Boolean);
  box.innerHTML = C2.acctPage({ page: 'overview', seg, face: C2.cardFace ? C2.cardFace({ id: acc ? 'ae' : 'cc' }) : '', hero,
    acts: [{ attr: `data-quick="uae" data-quickpay="${acc ? 'acct' : id}"` }, { attr: 'data-wup="enbd"' }, { attr: `data-ovsee="${ovMode}"` }, { attr: 'data-insopen="overview"' }],
    tx: { see: `data-ovsee="${ovMode}"`, html: recent.length ? txListHTML(recent) : '', empty: acc ? 'Add a statement to see transactions' : 'Add a card statement to see transactions' },
    st: { see: 'data-go="statements"', rows: C2.stmtRows(acc ? (a ? a.src : '') : id), empty: 'No statements yet' },
    menuTitle: acc ? 'Current account' : 'Credit card', menu });
}
/* Transactions, Tabby-style: grouped by day, a round category icon, who it was paid to, and the amount. */
const CI = { food: 'fork', groceries: 'bag', shopping: 'bag', subs: 'media', fun: 'media', mobile: 'phone', bills: 'globe', transport: 'car', fuel: 'car', health: 'plus', education: 'doc', rent: 'home', cash: 'wallet', transfer: 'send', remit: 'send', ccpay: 'card', bnpl: 'card', loan: 'loan', charges: 'flag', salary: 'in', received: 'in', refund: 'in' };
// One icon rule for every payment row: money in, a person, or the category's symbol
const PERSON = /^(To|From|Sent from|Paid from)\s+[A-Z]/; // only on a transfer: "To Go Cafe" is a shop
const txIcon = (cat, amount, label) => amount > 0 ? 'in' : /^(transfer|upi|family|other)$/.test(cat || 'other') && PERSON.test(String(label || '')) ? 'user' : CI[cat] || 'card';
// One wording for a due date on every card and bill: "Was due 7 Dec" once it has passed, "Due today", "7 Dec, in 3 days".
// paid: what was paid once it has passed (e.g. 'minimum paid') — then it is not late
function dueLabel(date, paid) {
  if (!date) return { t: '–', late: false };
  const d = Math.round((pd(date) - today()) / 864e5);
  return d < 0 ? (paid ? { t: `${nice(date)}, ${paid}`, late: false } : { t: `Was due ${nice(date)}`, late: true }) : d === 0 ? { t: 'Due today', late: false } : { t: `${nice(date)}, in ${d} day${d === 1 ? '' : 's'}`, late: false };
}
// a number chip: a small label over a figure, used instead of a sentence (Pay-off, Cards…)
const numChip = (l, v, cls = '') => `<span class="po-chip ${cls}"><small>${esc(l)}</small><b>${v}</b></span>`;
function txListHTML(list, opt = {}) {
  let lastD = '', y = String(new Date().getFullYear());
  return list.map(t => {
    const c = CAT[t.cat] || CAT.other, inn = t.amount > 0;
    const head = t.date !== lastD ? `<div class="tbx-d dayh">${esc(dayLabel(t.date))}</div>` : ''; lastD = t.date;
    const sub = [c.name, opt.both && t.onCard ? 'ENBD Credit Card' : '', t.pending && (t.onCard || isHeld(t, acctAnchor().date)) ? 'Pending' : ''].filter(Boolean).map(esc).join(' · '); // short: no notes on the list
    return head + ui.tx({ attr: `data-txid="${esc(t.id)}"`, cat: t.cat, color: catColor(t.cat), title: t.label || t.desc, sub, v: t.amount, cur: 'AED' });
  }).join('');
}
/* ---------- other UAE banks (typed in) ---------- */
const BANKS = { 'Mashreq': '#f26f21', 'HSBC': '#db0011', 'ADCB': '#b0122b', 'First Abu Dhabi Bank': '#1f2a6b', 'Abu Dhabi Islamic Bank': '#0f6aa6', 'Dubai Islamic Bank': '#0b5f45', 'Emirates Islamic': '#00807a', 'RAKBANK': '#c8102e', 'Commercial Bank of Dubai': '#0a4d8c', 'Wio': '#5b2be0', 'Liv': '#e8336d', 'Mashreq Neo': '#f26f21', 'Citibank': '#056dae', 'Standard Chartered': '#0473ea', 'National Bank of Fujairah': '#7a1f3d', 'Ajman Bank': '#8a6d1d' };
/* ---------- One card face for every card Pocket draws itself ----------
   Plain style, and any card that has no picture: one template, one grid, text sized as a share of the card's width,
   filled by the caller from live data: { bank, type, last4, net, lab, v, cur }. */
/* One bank identity for every card face and account tile: its logo, its symbol and its colour, found by name however it
   was typed ("ICICI Bank", "ICICI Bank Limited", "tabby card"). Your own logo files first, then the list of Indian banks;
   both made by tools/bank_registry.py (logos/in/banks.js) as white images trimmed to the ink, with each logo's width÷height
   and ink share measured the same way. A bank with no reliable logo has none: never a wrong one. */
const MARKS = window.POCKET_MARKS || { own: {}, net: {} };
const bankKey = n => String(n || '').toLowerCase().replace(/\b(limited|ltd|the|bank)\b/g, '').replace(/[^a-z]/g, ''); // "Mashreq" = "Mashreq Bank"
const IN_BY = (() => { const m = {}; for (const [slug, v] of Object.entries(window.POCKET_INBANKS || {})) m[bankKey(v[0])] = [slug, ...v]; return m; })();
const inBank = n => IN_BY[bankKey(n)] || null; // [slug, name, logo ratio, ink share, symbol ratio, colour, symbol ink share]
/* One size rule for every logo and network mark: what the eye reads as "size" is the ink, not the box. Height is chosen so
   box area × ink^0.75 is the same for all (a bold logo like SBI comes out smaller, a thin one larger), never taller than the
   9 cqw logo row or wider than 46 cqw. Measured on 90 logos, ink then varies about ±15 % instead of 3×. K: logos, networks. */
const LOGO_K = 95, NET_K = 47;
// one size rule for every logo: the same amount of ink on the card (from each logo's measured ink), never taller than
// the logo row (9) or wider than about half the card (46); rounded down so the width limit is never passed
const logoH = (ar, ink, K) => Math.floor(Math.min(9, 46 / ar, Math.sqrt(K / (ar * Math.max(ink, 0.05) ** 0.75))) * 100) / 100;
/* A bank's logo goes further: its LETTERS are the same height on every card (LETTER_H cqw), so a wordmark that is all
   letters (Tabby) and a logo that is mostly a symbol with small text (Emirates NBD) read as the same size. lt = the
   share of the logo's height its letters take (tools/bank_registry.py letter_share); a logo with no letters to measure
   keeps the ink rule. Still never taller than the logo row or wider than about half the card. */
const LETTER_H = 3.15;
const bankLogoH = (ar, ink, lt) => lt ? Math.floor(Math.min(9, 46 / ar, LETTER_H / lt) * 100) / 100 : logoH(ar, ink, LOGO_K);
function bankMark(name) {
  const n = String(name || '').toLowerCase(), own = Object.keys(MARKS.own).find(k => n.startsWith(k.toLowerCase())), b = inBank(name);
  const L = own ? MARKS.own[own] : b && b[2] ? [`logos/in/${b[0]}.png`, b[2], b[3], b[7]] : null;
  // the tile mark: the bank's symbol (like its app icon); a provider with no symbol (Tabby, Tamara) shows its logo instead
  const S = b && b[4] ? [`logos/in/${b[0]}-s.png`, b[4], b[6] || 0.4] : L;
  return { logo: L ? [L[0], bankLogoH(L[1], L[2], L[3]), L[1]] : null, sym: S ? [S[0], tileH(S[1], S[2]), S[1]] : null, color: b && b[5] || '' };
}
// how light a #rrggbb colour is, 0 (black) to 1 (white)
const lum = h => { const m = String(h || '').match(/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i); return m ? (0.2126 * parseInt(m[1], 16) + 0.7152 * parseInt(m[2], 16) + 0.0722 * parseInt(m[3], 16)) / 255 : 1; };
// one size rule for tile marks too: the same amount of ink in every 44 px tile, inside a 34 × 26 px area
const TILE_K = 300, tileH = (ar, ink) => Math.floor(Math.min(26, 34 / ar, Math.sqrt(TILE_K / (ar * Math.max(ink, 0.05) ** 0.75))));
const netMark = id => { const L = MARKS.net[id]; return L ? [L[0], logoH(L[1], L[2], NET_K), L[1]] : null; };
const FACES = { 'Emirates NBD|Debit Card': 'navy', 'Emirates NBD|Credit Card': 'graphite', 'Tabby|Card': 'black', 'Tabby|Cash': 'mint', 'Indian Bank|Debit Card': 'indigo' };
function plainFace(f) {
  const tone = FACES[f.bank + '|' + f.type];
  // logos are ordinary images (white ink, made dark on light faces by CSS): a CSS mask on a moving card blinks on iPhone
  const mark = (L, cls) => `<img class="${cls}" src="${L[0]}" alt="" draggable="false" decoding="async" style="height:${L[1]}cqw;aspect-ratio:${L[2]}">`;
  // the bank's logo, never its name: a bank without a reliable logo shows none until one is added
  const lg = bankMark(f.bank).logo, top = lg ? mark(lg, 'pf-logo') : '<span></span>';
  const bal = f.v == null ? '<span></span>' : `<span class="pf-bal"><small>${esc(String(f.lab || '').toUpperCase())}</small><b>${ui.hero(Math.abs(f.v), f.cur || 'AED')}</b></span>`;
  return `<span class="pface pf-${tone || 'auto'}" style="--bc:${f.color || bankColor(f.bank)}"><span class="pf-top">${top}<span class="pf-no">${four(f.last4) ? '•••• ' + four(f.last4) : ''}</span></span><span class="pf-ty">${esc(String(f.type || '').toUpperCase())}</span><span class="pf-bot">${bal}${netMark(f.net) ? mark(netMark(f.net), 'pf-net') : ''}</span></span>`;
}
const bankColor = n => BANKS[n] || BANKS[Object.keys(BANKS).find(k => k.toLowerCase() === String(n).trim().toLowerCase())] || bankMark(n).color || '#3d3a36';
const bankList = () => (settings.banks ||= []);
// UAE banks you keep open (other countries have their own pages and currencies)
const uaeBanks = () => bankList().filter(b => (b.country || 'AE') === 'AE' && !(settings.world && settings.world.closed && settings.world.closed['bank:' + b.id]));
let curBank = (() => { try { return localStorage.getItem('sc.bank') || 'enbd'; } catch (e) { return 'enbd'; } })();
const bankName = b => `${b.bank}${b.type === 'card' ? ' credit card' : b.type === 'savings' ? ' savings' : ''}`;
function bankTotals() { let bal = 0, owed = 0; for (const b of uaeBanks()) { if (b.type === 'card') owed += Math.max(0, b.bal || 0); else bal += b.bal || 0; } return { bal, owed }; }
function bankDue(days) {
  const t0 = today(), end = new Date(t0); end.setDate(end.getDate() + days);
  return uaeBanks().filter(b => b.type === 'card' && b.due && b.bal > 0 && pd(b.due) <= end).map(b => ({ date: b.due, what: `${bankName(b)}${b.last4 ? ' ••' + b.last4 : ''} – ${b.min ? 'minimum' : 'payment'}`, amt: b.min || b.bal, late: pd(b.due) < t0 }));
}
function renderBanks() {
  const L = uaeBanks();
  if (curBank !== 'enbd' && !L.some(b => b.id === curBank)) curBank = 'enbd';
  const ov = document.getElementById('v-overview'); ov.dataset.bank = curBank === 'enbd' ? 'enbd' : 'other';
  // one bank per page: another bank opens from Accounts, so there is no switch between banks here
  if (curView === 'overview') $('title').textContent = $('navT').textContent = curBank === 'enbd' ? 'Emirates NBD' : (L.find(b => b.id === curBank) || {}).bank || 'Bank';
  const b = L.find(x => x.id === curBank), box = $('otherBank');
  box.classList.toggle('hide', !b); if (!b) return;
  const card = b.type === 'card', id = 'bank:' + b.id, upd = [window.__core.lastUpdDate(id), b.asOf || ''].sort().pop();
  const hero = card ? { label: 'Owed', icon: 'card', frac: b.limit ? (b.bal || 0) / b.limit : null, l1: b.limit ? `Available ${MH(b.limit - (b.bal || 0), 'AED')}` : 'Add your limit', l2: b.limit ? `Limit ${MH(b.limit, 'AED', 0)}` : esc(b.bank), big: moneyH(-(b.bal || 0)),
      tiles: [['Due', b.due ? nice(b.due) : '–'], ['Minimum', b.min ? MH(b.min, 'AED') : '–'], ['Charges', '–']] }
    : { label: 'Balance', icon: 'wallet', l1: b.last4 ? `Account •••• ${esc(b.last4)}` : 'Account', l2: esc(b.bank), big: moneyH(b.bal || 0) };
  hero.updated = upd ? 'Updated ' + nice(upd) : '';
  box.innerHTML = window.__core.acctPage({ page: 'overview', hero,
    face: plainFace({ bank: b.bank, type: card ? 'Credit Card' : 'Debit Card', last4: card ? b.last4 : b.card4 || b.last4, net: (settings.cardNet || {})['wb:' + b.id] }),
    acts: [{ attr: 'data-quick="uae"' }, { attr: `data-wup="csv" data-item="${esc(id)}"` }, { attr: `data-actopen="uae|${esc(id)}"` }, { attr: 'data-insopen="overview"' }],
    tx: { see: `data-actopen="uae|${esc(id)}"`, html: '', empty: 'Add a statement from this bank to see its transactions' },
    st: { see: 'data-go="statements"', rows: window.__core.stmtRows(id), empty: 'No statements yet' },
    menuTitle: b.bank, menu: [{ icon: 'pen', label: 'Update figures', sub: 'Balance, limit and due date you typed', attr: `data-editbank="${esc(b.id)}"` }] });
}
let editBank = null;
// ONE sheet to add or update a bank or card in any country (India accounts use their statement form)
let bankC = 'AE';
// Card numbers, one rule for every account and card: an account keeps its card's last 4 digits (card4) beside its own
// (last4), so a message that names either one finds the account. One field, one matcher, used by every form and reader.
const four = v => String(v || '').replace(/\D/g, '').slice(-4);
const holds = (x, l4) => !!(l4 = four(l4)) && !!x && (four(x.last4) === l4 || four(x.card4) === l4);
const cardField = (id, v = '') => `<label for="${id}">Debit card, last 4</label><input id="${id}" inputmode="numeric" maxlength="4" pattern="\\d{4}" placeholder="e.g. 1234" value="${esc(four(v))}">`;
document.querySelectorAll('[data-cardfield]').forEach(el => { el.innerHTML = cardField(el.dataset.cardfield); });
/* A bank in a country you added: an account (its row on Accounts on top) or a credit card (its card face on top) */
async function openBank(b, c) {
  editBank = b ? b.id : null; bankC = (b && b.country) || c || 'AE';
  const cn = countryName(bankC), cur = window.__core.worldCurOf ? window.__core.worldCurOf(bankC) : 'AED';
  const n = x => { const t = String(x ?? '').replace(/[^\d.-]/g, ''); return t === '' ? null : +parseFloat(t).toFixed(2); };
  const nm = v => Object.keys(BANKS).find(k => k.toLowerCase() === String(v.bank || '').trim().toLowerCase()) || String(v.bank || '').trim();
  const card = v => v.type === 'card';
  const v = await sheet({ title: b ? `Update ${b.bank}` : `Add a bank in ${cn}`, text: 'Type the figures from the bank’s app', ok: b ? 'Save' : 'Add bank',
    top: v => card(v)
      ? formTop.card({ bank: nm(v) || 'Your bank', kind: 'Credit card', last4: four(v.last4), line: n(v.limit) != null ? `Limit ${MH(n(v.limit), cur)}` : '' })
      : formTop.account({ tile: tile(nm(v) || 'Bank', v.type || 'current'), name: nm(v) || 'Your bank', sub: `${v.type === 'savings' ? 'Savings' : 'Current'} account${four(v.last4) ? ' ••' + four(v.last4) : ''}`, value: n(v.bal) != null ? MH(n(v.bal), cur) : '' }),
    fields: [{ id: 'bank', label: 'Bank', value: b ? b.bank : '', placeholder: 'Choose', attrs: 'data-bankpick="uae" readonly' },
      { id: 'type', label: 'Type', value: b ? b.type : 'current', options: [['current', 'Current'], ['savings', 'Savings'], ['card', 'Credit card']] },
      { id: 'last4', label: 'Last 4 digits', mode: 'digits', value: b ? b.last4 || '' : '' },
      { id: 'bal', label: `Balance · ${cur}`, mode: 'amount', value: b ? b.bal ?? '' : '', when: v => !card(v) },
      { id: 'card4', label: 'Debit card, last 4', mode: 'digits', value: b ? four(b.card4) : '', when: v => !card(v) },
      { id: 'owed', label: `Owed now · ${cur}`, mode: 'amount', value: b && b.type === 'card' ? b.bal ?? '' : '', when: card },
      { id: 'limit', label: `Credit limit · ${cur}`, mode: 'amount', value: b ? b.limit ?? '' : '', when: card },
      { id: 'due', label: 'Payment due', type: 'date', quick: false, value: b ? b.due || '' : '', when: card },
      { id: 'min', label: 'Minimum to pay', mode: 'amount', value: b ? b.min ?? '' : '', when: card }],
    say: v => card(v) ? 'Pocket reads this card’s SMS and statements.' : 'Pocket reads this account’s SMS and statements.',
    check: v => !String(v.bank).trim() ? 'Which bank?' : /emirates nbd|^enbd$/i.test(String(v.bank).trim()) ? 'Emirates NBD is already in Pocket – add its statements instead.' : '',
    foot: b ? '<button type="button" class="pk-link" id="bnDel">Remove this bank</button>' : '' });
  if (!v) return;
  const k = { id: editBank || 'bk' + Date.now().toString(36), bank: nm(v), type: v.type, last4: four(v.last4), bal: n(card(v) ? v.owed : v.bal), asOf: iso(new Date()), balAt: Date.now(), country: bankC, cur };
  if (card(v)) Object.assign(k, { limit: n(v.limit), due: v.due || '', min: n(v.min) }); else if (four(v.card4)) k.card4 = four(v.card4);
  settings.banks = editBank ? bankList().map(x => x.id === editBank ? k : x) : bankList().concat(k);
  curBank = k.id; try { localStorage.setItem('sc.bank', curBank); } catch (er) {}
  persist([], true); show(bankC === 'AE' ? 'overview' : 'accounts'); renderAll();
}
document.addEventListener('click', e => { if (e.target.id !== 'bnDel' || !editBank) return; const id = editBank; $('pkSheet').close('cancel');
  ask('Remove this bank from Pocket?', 'Remove', true).then(ok => { if (!ok) return; settings.banks = bankList().filter(x => x.id !== id); curBank = 'enbd'; persist([], true); renderAll(); }); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-addbank]')) { openBank(null); return; }
  const eb = e.target.closest('[data-editbank]'); if (eb) { openBank(bankList().find(x => x.id === eb.dataset.editbank)); return; }
  // From Home: open a bank page on the right side
  const og = e.target.closest('[data-ovgo]');
  if (og) { curBank = og.dataset.ovbank || 'enbd'; ovMode = og.dataset.ovgo === 'crd' ? 'crd' : 'acc'; if (og.dataset.ovcard != null) ovCard = og.dataset.ovcard; try { localStorage.setItem('sc.ovmode', ovMode); localStorage.setItem('sc.bank', curBank); localStorage.setItem('sc.ovcard', ovCard); } catch (er) {} show('overview'); renderBanks(); renderEnbdTop(); }
});
// Notifications › "Card ••1234 isn't set up": you say what it is; its payments then count on that card (nothing on them changes)
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-nfact^="cardask|"]'); if (!a) return;
  const l4 = a.dataset.nfact.split('|')[1], u = unknownCards().find(x => x.last4 === l4); if (!u) return;
  const v = await sheet({ title: `Card ending ${l4}`, text: `${u.n} payment${u.n === 1 ? '' : 's'} carry this card number. An add-on card shares its main card's limit and bill; a new card has its own.`, ok: 'Save',
    fields: [{ id: 'is', label: 'This card is', value: settings.cards[0] ? 'add:' + settings.cards[0].last4 : 'new', options: [...settings.cards.map(c => ['add:' + c.last4, `An add-on to the card ending ${c.last4}`]), ['new', 'A card of its own']] }] });
  if (!v) return;
  if (v.is === 'new') newCard(l4); else { const c = settings.cards.find(x => 'add:' + x.last4 === v.is); if (!c) return; (c.addOns ||= []).includes(l4) || c.addOns.push(l4); }
  persist([], true); renderAll();
});
let enbdInfoData = null;
$('aiEdit').addEventListener('click', async () => { // Emirates NBD's own account has no form: its one typed detail is the card number
  const src = $('aiEdit').dataset.enbd; if ($('aiEdit').dataset.acct || !src) return;
  const I = ((settings.acctInfo ||= {})[src] ||= {});
  const v = await sheet({ title: 'Debit card', text: 'Last 4 digits on the card', fields: [{ id: 'c4', label: 'Debit card, last 4', value: four(I.card4) }], ok: 'Save' });
  if (!v) return; if (four(v.c4)) I.card4 = four(v.c4); else delete I.card4; persist([], true); renderAll();
});
document.addEventListener('click', e => {
  if (!e.target.closest('[data-enbdinfo]') || !enbdInfoData) return;
  const { a, info, typeName } = enbdInfoData, last = (a.src.match(/(\d{4})$/) || [])[1];
  $('aiT').textContent = `Emirates NBD${last ? ' ••' + last : ''}`;
  $('aiList').innerHTML = [['Account holder name', info.name, info.name], ['Account type', typeName], ['IBAN', info.iban && fmtIban(info.iban), info.iban], ['Account number', info.acctNo, info.acctNo], ['Branch', info.branch], ['Debit card', info.card4 && '•••• ' + info.card4], ['Currency', info.currency || 'AED'], ['Balance', MH(a.b, 'AED') + ' (' + nice(a.d) + ')'], ['Last statement up to', info.to && nice(info.to)]]
    .filter(r => r[1]).map(([l, v, c]) => `<div><span>${esc(l)}</span><span>${esc(v)}${c ? cpBtn(c, l) : ''}</span></div>`).join('')
    + (info.name ? '' : '<p class="sub" style="font-size:13px;margin:8px 0 0">Add your latest account statement again to fill in the name, IBAN and branch.</p>');
  const all = [['Name', info.name], ['IBAN', info.iban], ['Account number', info.acctNo], ['Bank', 'Emirates NBD'], ['Branch', info.branch]].filter(r => r[1]).map(([l, v]) => `${l}: ${v}`).join('\n');
  $('aiCopyAll').dataset.copy = all; $('aiCopyAll').classList.toggle('hide', !info.iban); $('aiEdit').removeAttribute('data-acct'); $('aiEdit').dataset.enbd = a.src; $('aiEdit').classList.remove('hide'); // no data-acct: that opens the India form
  $('acctInfoDlg').showModal();
});
let ovMode = (() => { try { return localStorage.getItem('sc.ovmode') === 'crd' ? 'crd' : 'acc'; } catch (e) { return 'acc'; } })();
// Country flag button: swipe it sideways (or tap) to switch UAE / India
document.querySelectorAll('.reg-ib').forEach(b => {
  let x0 = null, dx = 0; const f = b.querySelector('span');
  b.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; dx = 0; f.style.transition = 'none'; }, { passive: true });
  b.addEventListener('touchmove', e => { if (x0 == null) return; dx = e.touches[0].clientX - x0; f.style.transform = `translateX(${Math.max(-14, Math.min(14, dx / 2))}px)`; }, { passive: true });
  b.addEventListener('touchend', () => {
    if (x0 == null) return; x0 = null; f.style.transition = 'transform .25s, opacity .2s';
    if (Math.abs(dx) > 18) { f.style.transform = `translateX(${dx > 0 ? 22 : -22}px)`; f.style.opacity = '0'; setTimeout(() => { b.click(); f.style.transition = 'none'; f.style.transform = ''; f.style.opacity = ''; }, 160); }
    else f.style.transform = '';
  });
});
// Account / Card switch: slide the knob first, then swap the page under it
function setOvMode(to) {
  if (to === ovMode) return;
  ovMode = to; try { localStorage.setItem('sc.ovmode', ovMode); } catch (er) {}
  const seg = document.querySelector('#enbdTop .ov-seg');
  if (seg) { seg.dataset.on = to; seg.querySelectorAll('[data-ovmode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ovmode === to))); }
  $('enbdTop').classList.add('ov-swap', to === 'crd' ? 'to-l' : 'to-r');
  setTimeout(() => { renderEnbdTop(); $('enbdTop').classList.remove('ov-swap', 'to-l', 'to-r'); }, 230);
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-ovmode]');
  if (m) { setOvMode(m.dataset.ovmode); return; }
  const see = e.target.closest('[data-ovsee]');
  if (see) { const v = see.dataset.ovsee; window.__core.openActivity('uae', v === 'crd' ? ovCardId() : v === 'acc' ? 'enbd-acct' : ''); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]'); if (!b) return; e.preventDefault(); e.stopPropagation();
  try { await navigator.clipboard.writeText(b.dataset.copy); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1500); window.liquidCopy && window.liquidCopy(b, b.dataset.copy); } catch (er) {}
}, true);
function upcomingList(days) {
  const t0 = today(), end = new Date(t0); end.setDate(end.getDate() + days);
  const out = []; refreshCards();
  // one line per card: what's still to pay of the minimum (none once it's paid)
  for (const c of settings.cards) if (c.due && c.balance > 0) {
    const d = pd(c.due), B = cardBill(c), left = B.min ? B.minLeft : Math.max(0, minPay(c.balance) - B.paid);
    // past the due date and still unpaid: it stays, late, until it's paid, marked done or a new statement brings a new date
    if (d <= end && left > 0) out.push({ date: c.due, what: `${cardName(c)} – minimum${B.paid ? ' left' : ''} (statement ${fmtH(B.total || c.balance)})`, amt: left });
  }
  const byId = new Map([...tx, ...dtx, ...(settings.wtx || [])].map(t => [t.id, t]));
  for (const p of settings.plans) planDates(p).forEach((ds, i) => { if (i < p.paid) return; const d = pd(ds); if (d > end) return;
    const got = p.viaCard ? 0 : planPaidOf(p, i, byId); // part paid: the rest stays due
    out.push({ date: ds, what: `${p.prov} – ${p.name} (${i + 1}/${p.n})${p.viaCard ? ' – added to your card bill' : ''}`, prov: p.prov, name: p.name, of: `${i + 1} of ${p.n}`, plan: p.id, i, onDone: () => { if (p.paid === i) p.paid = i + 1; }, amt: Math.round((p.amt - got) * 100) / 100, part: got, late: !p.viaCard && d < t0, info: !!p.viaCard }); });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------- transactions ---------- */
let txCat = '', txQ = '';
/* Provider + product: one name and one icon for every account, card, plan and wallet, on every page.
   The name is the provider (short) and the product: "ENBD Current account", "Tabby Pay later", "Cash in hand".
   The icon's colour is the provider's, its symbol the product's. A bank Pocket doesn't know gets a colour from its name. */
const PROVIDERS = [[/^(emirates nbd|enbd)\b(\s+bank)?/i, 'ENBD', '#14306b', '#fff'], [/^tabby\b/i, 'Tabby', '#0b0b0b', '#fff', '#0b0b0b', '#fff'], [/^tamara\b/i, 'Tamara', '#e8508f', '#fff'],
  [/^postpay\b/i, 'Postpay', '#1b1b1f', '#fff'], [/^cashew\b/i, 'Cashew', '#f4e7d0', '#3a2a12'], [/^spotii\b/i, 'Spotii', '#ff4f5a', '#fff']];
// Pocket's own words are in sentence case (one rule for the whole app): names of banks and brands keep their own
const PRODUCTS = { current: ['Current account', 'bank'], savings: ['Savings account', 'bank'], account: ['Account', 'bank'], card: ['Credit card', 'card'], emi: ['Card EMIs', 'cal'],
  paylater: ['Pay later', 'bag'], wallet: ['Cash', 'wallet'], cash: ['Cash in hand', 'cash'], loan: ['Loan', 'loan'], deposit: ['Fixed deposits', 'bank'] };
const HUES = ['#1d3557', '#2a6f97', '#6a4c93', '#8c2f39', '#2d6a4f', '#7f5539', '#3d405b', '#005f73'];
function provider(name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim(), p = PROVIDERS.find(([re]) => re.test(n));
  if (p) return { name: p[1], bg: p[2], fg: p[3], known: true, card: p[4] ? { bg: p[4], fg: p[5] } : null }; // card: the provider's card colours when its card looks different (Tabby Card is black)
  const b = inBank(n); if (b && b[5]) return { name: n, bg: b[5], fg: '#fff', known: true }; // the bank's colour; its name as you know it
  let h = 0; for (const ch of n.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { name: n || 'Bank', bg: HUES[h % HUES.length], fg: '#fff' };
}
// kind: a PRODUCTS key; product: the account's own type when it has one ("Salary Account"); Tabby's card is just "Card"
// beside its logo tile a row names only the product ("Current account"): the tile already shows the bank
// a product on screen is in sentence case: "Savings Account" → "Savings account"; capitals like NRE or EMIs stay
const sentence = p => String(p).split(' ').map((w, i) => i && !/^[A-Z0-9]+s?$/.test(w) ? w.toLowerCase() : w).join(' ');
function placeShort(kind, product) { if (kind === 'cash') return PRODUCTS.cash[0]; return sentence(product || (PRODUCTS[kind] || PRODUCTS.account)[0]); }
function placeName(prov, kind, product) {
  if (kind === 'cash') return PRODUCTS.cash[0];
  const P = provider(prov).name; return `${P} ${sentence(product || (P === 'Tabby' && kind === 'card' ? 'Card' : (PRODUCTS[kind] || PRODUCTS.account)[0]))}`;
}
function tile(prov, kind) {
  const P = kind === 'cash' ? null : provider(prov), c = kind === 'cash' ? { bg: '#2d8a57', fg: '#fff' } : kind === 'card' && P.card ? P.card : P, sym = (PRODUCTS[kind] || PRODUCTS.account)[1];
  const bm = kind === 'cash' ? null : bankMark(prov).sym; // a bank's own symbol, like its banking app's icon
  // marks are drawn white; on a light brand colour they turn dark, like the brand's own icon
  if (bm) return `<span class="ptile" style="background:${c.bg};color:${c.fg}"><img class="pt-sym${lum(c.fg) < 0.5 ? ' dark' : ''}" src="${bm[0]}" alt="" decoding="async" style="height:${bm[1]}px;aspect-ratio:${bm[2]}"></span>`;
  return `<span class="ptile" style="background:${c.bg};color:${c.fg}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${sym}"/></svg></span>`;
}
// a product type typed on an account ("Savings", "NRE", "Salary") as its product name
const acctProduct = t => { const x = String(t || '').trim().replace(/\s*account$/i, ''); return x ? x.split(/\s+/).map(w => w.length <= 3 ? w.toUpperCase() : titleCase(w)).join(' ') + ' Account' : ''; }; // "nre" → "NRE Account"
const cardName = c => (!c.name || /^(credit card|(emirates nbd|enbd) (credit )?card)(\s*••\s*\d{4})?$/i.test(c.name.trim())) ? `${placeName(c.bank || 'Emirates NBD', 'card')}${c.last4 ? ' ••' + c.last4 : ''}` : c.name; // a name you gave the card stays
// a row's source as stored ("Emirates NBD card ••9002", "Emirates NBD Current Account ••9001") in the shared name
function srcName(src) {
  const s = String(src || ''), l4 = (s.match(/••\s*(\d{4})/) || [])[1], card = /\bcard\b/i.test(s);
  const prov = s.replace(/\s*(credit\s+)?card\b.*$|\s*(current|savings)?\s*account\b.*$|\s*••.*$/i, '').trim();
  return placeName(prov || 'Bank', card ? 'card' : /savings/i.test(s) ? 'savings' : 'current') + (l4 ? ' ••' + l4 : '');
}
const catOptions = sel => CATS.map(([id, name]) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(name)}</option>`).join('');
function renderTx() {
  const ms = months();
  if (!ms.includes(txMonth) && txMonth !== 'all') txMonth = ms[0] || 'all';
  $('txMonth').innerHTML = `<option value="all">All months</option>` + ms.map(m => `<option value="${m}"${m === txMonth ? ' selected' : ''}>${monthLabel(m)}</option>`).join('');
  $('txCat').innerHTML = `<option value="">All categories</option>` + catOptions(txCat);
  const q = txQ.toUpperCase();
  const cardSide = t => t.onCard || (t.src === 'Manual' && t.paid === 'card'), acctSide = t => !t.onCard && !(t.src === 'Manual' && t.paid && t.paid !== 'acct');
  const list = tx.filter(t => (txSide === 'all' || (txSide === 'crd' ? cardSide(t) : acctSide(t))) && (txMonth === 'all' || t.date.startsWith(txMonth)) && (!txCat || t.cat === txCat) && (!q || (t.desc + ' ' + t.label + ' ' + t.note).toUpperCase().includes(q)));
  document.querySelectorAll('[data-txside]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.txside === txSide)));
  const inn = list.filter(t => t.amount > 0).reduce((a, t) => a + t.amount, 0), out = list.filter(t => t.amount < 0).reduce((a, t) => a - t.amount, 0);
  $('txInfo').textContent = `${list.length} transactions · in ${MH(inn, 'AED')} · out ${MH(out, 'AED')}. Tap one to change its category.`;
  $('txBody').innerHTML = list.length ? txListHTML(list.slice(0, txShow), { both: txSide === 'all' }) + (list.length > txShow ? `<button class="ghost small" data-txmore style="margin-top:10px">Show ${Math.min(200, list.length - txShow)} more</button>` : '')
    : '<p class="empty">No transactions match.</p>';
}
let txSide = 'all', txShow = 200;
document.addEventListener('click', e => {
  const sd = e.target.closest('[data-txside]'); if (sd) { txSide = sd.dataset.txside; txShow = 200; renderTx(); return; }
  if (e.target.closest('[data-txmore]')) { txShow += 200; renderTx(); return; }
  const r = e.target.closest('[data-txid]'); if (!r) return;
  const t = tx.find(x => x.id === r.dataset.txid); if (!t) return;
  txEdit = t.id; $('txDlg').dataset.tid = t.id; $('txDlg').dataset.c = 'AE';
  $('txdT').textContent = t.label || t.desc;
  // one short line: when, how much, where (and pending while the statement hasn't come)
  const held = t.src === 'Manual' && t.paid !== 'cash' && t.paid !== 'tabby';
  $('txdSub').textContent = `${nice(t.date)} · ${t.amount > 0 ? '+' : '−'}${MH(Math.abs(t.amount), 'AED')} · ${t.onCard ? placeName('Emirates NBD', 'card') : t.src === 'Manual' ? ({ card: placeName('Emirates NBD', 'card'), acct: placeName('Emirates NBD', 'current'), tabby: placeName('Tabby', 'card') }[t.paid] || placeName('', 'cash')) : placeName('Emirates NBD', 'current')}${held ? ' · pending' : ''}`;
  { const P = planOfPayment(t.id); $('txdRaw').textContent = [t.desc !== t.label ? t.desc : '', P ? `Pays ${P.p.prov} – ${P.p.name}, ${P.i + 1} of ${P.p.n}` : '', smsWhen(t), t.smsT ? `From the message: ${t.smsT}` : ''].filter(Boolean).join(' · '); }
  // a card payment's other side (the account it left, or the card it reached): the same money, shown as two linked rows
  { const o = payOther(t); $('txdPair').classList.toggle('hide', !o); if (o) { $('txdPair').dataset.to = o.id; $('txdPair').textContent = `Same money · ${o.amount < 0 ? 'paid from your account' : 'received on the card'} ${nice(o.date)} ›`; } }
  $('txdCat').innerHTML = catOptions(t.cat);
  $('txdDel').classList.toggle('hide', t.src !== 'Manual');
  $('txDlg').showModal();
});
let txEdit = null;
$('txDlg').addEventListener('close', () => {
  const v = $('txDlg').returnValue, t = tx.find(x => x.id === txEdit); if (!t) return;
  if (v === 'del') { t.gone = 'You deleted it'; tx = tx.filter(x => x !== t); persist([t.date.slice(0, 7)]); renderAll(); return; } // kept aside by the safety net
  if (v !== 'save' || $('txdCat').value === t.cat) return;
  settings.rules[t.key] = $('txdCat').value;
  const ms = new Set();
  for (const x of tx) if (x.key === t.key && (x.amount > 0) === (t.amount > 0)) { x.cat = $('txdCat').value; ms.add(x.date.slice(0, 7)); }
  persist([...ms], true); renderAll();
});
$('txMonth').addEventListener('change', e => { txMonth = e.target.value; renderTx(); });
$('txCat').addEventListener('change', e => { txCat = e.target.value; renderTx(); });
$('txSearch').addEventListener('input', e => { txQ = e.target.value; renderTx(); });
$('mCat').innerHTML = catOptions('food');
$('mDate').value = iso(new Date());
$('mAdd').addEventListener('click', () => {
  const amt = parseFloat($('mAmt').value), desc = $('mDesc').value.trim(), date = $('mDate').value;
  if (!(amt > 0) || !desc || !date) return;
  const amount = $('mIn').checked ? amt : -amt;
  tx.push({ id: 'm' + Date.now().toString(36), date, desc, amount, balance: null, src: 'Manual', label: desc, note: '', card: '', key: desc.toUpperCase(), cat: $('mCat').value });
  sortTx();
  persist([date.slice(0, 7)]); $('mAmt').value = ''; $('mDesc').value = ''; renderAll();
});

/* ---------- cards ---------- */
const FEES = [
  ['Interest', 'Up to 3.49% a month (41.88% a year) on any balance you don\'t clear by the due date, charged from the transaction date. Rate can rise by 0.5% a month if you\'re late twice in six months.'],
  ['Late payment fee', 'AED 241.50 each month the minimum payment isn\'t received by the due date.'],
  ['Minimum payment', '5% of the balance or AED 100, whichever is higher. Paying only this keeps interest running on the rest.'],
  ['Over-limit fee', 'AED 292.95 in any billing cycle where your balance goes over the limit.'],
  ['Cash advance', '3.15% or AED 103.95 (whichever is higher), plus interest from day one. Avoid using the card at ATMs.'],
  ['Foreign currency', '1.99% on purchases in other currencies, or in AED with a foreign shop online.'],
  ['Credit Shield (insurance)', 'About 0.99–1.04% of your outstanding balance every month if enrolled. Easy to miss – check your statement.'],
  ['Instalment plans', 'Interest-bearing plans up to 3.46% a month (reducing). 0% plans: AED 51.45 processing fee. Closing a plan early: 1.05% of what\'s left.'],
  ['Due date', '25 days after the statement date. Pay the full statement balance by then and you pay no interest.'],
];
const openEdit = new Set();
function liveHtml(c) {
  const k = liveCalc(c), L = liveOk(c) ? c.live : {};
  return `<div style="border-top:1px solid var(--line);margin-top:6px;padding-top:12px">
    <h3>Right now</h3>
    <div class="form" style="margin-bottom:8px">
      <div><label>Outstanding balance</label><input data-live="outstanding" type="number" step="0.01" value="${L.outstanding ?? ''}" placeholder="e.g. 14882.99"></div>
      <div><label>Available limit</label><input data-live="available" type="number" step="0.01" value="${L.available ?? ''}" placeholder="e.g. 117.01"></div>
      ${L.asOf ? `<p class="sub" style="align-self:center;margin:0">Updated ${nice(L.asOf)}</p>` : ''}
    </div>
    <div class="facts">
      <div><div class="l">Payments since statement</div><div class="n pos">${fmtH(k.ps)}</div></div>
      <div><div class="l">Minimum payment due</div><div class="n ${k.minLeft > 0 ? 'neg' : 'pos'}">${fmtH(k.minLeft)}</div></div>
      <div><div class="l">Balance to avoid charges</div><div class="n">${fmtH(k.toAvoid)}</div></div>
      <div><div class="l">Payment due date</div><div class="n">${c.info.due ? nice(c.info.due) : '–'}</div></div>
      ${k.outstanding != null ? `<div><div class="l">Outstanding now</div><div class="n">${fmtH(k.outstanding)}</div></div>
      <div><div class="l">Available</div><div class="n ${k.available < 500 ? 'neg' : ''}">${fmtH(k.available)}</div></div>
      ${k.newSpend != null ? `<div><div class="l">New spending since statement</div><div class="n">${fmtH(k.newSpend)}</div></div>` : ''}
      <div><div class="l">Card balance excl. instalment plan</div><div class="n">${fmtH(k.cardBal)}</div></div>` : ''}
    </div>
    ${k.room != null && k.room < 0 ? `<div class="alert" style="margin:4px 0 0"><b>Likely over the limit on ${nice(nextStmt(c))}</b>About ${MH(k.expectedCharge, 'AED', 0)} interest will be added at the next statement, but only ${MH(k.available, 'AED')} of your limit is left. Pay at least ${MH(Math.ceil((k.expectedCharge - k.available) / 50) * 50 + 100, 'AED', 0)} before ${nice(nextStmt(c))} and avoid using the card, or a AED 292.95 over-limit fee may be added.</div>` : ''}
  </div>`;
}
function cardInfoHtml(c) {
  const I = c.info, B = cardBill(c), ps = B.paid;
  const over = I.limit && I.current > I.limit;
  return `<div class="facts" style="margin-top:0">
    <div><div class="l">Statement ${nice(I.stmtDate)}</div><div class="n">${fmtH(I.totalDue)}</div></div>
    <div><div class="l">Minimum due ${I.due ? nice(I.due) : ''}</div><div class="n">${fmtH(B.min)}</div></div>
    <div><div class="l">Paid since statement</div><div class="n ${!B.minLeft ? 'pos' : ''}">${fmtH(ps)}</div></div>
    <div><div class="l">Interest charged</div><div class="n neg">${fmtH(I.charges)}</div></div>
    <div><div class="l">Total owed on statement incl. EMI</div><div class="n">${fmtH(I.current)}</div></div>
    <div><div class="l">Limit / available on statement</div><div class="n ${over || I.available <= 0 ? 'neg' : ''}">${fmtH0(I.limit)} / ${fmtH0(I.available)}</div></div>
  </div>
  ${liveHtml(c)}
  <p class="sub">${!B.minLeft ? '✓ Minimum paid' : `Pay ${MH(B.minLeft, 'AED')} more by ${nice(B.due)}`}</p>`;
}
const emiLeft = c => settings.plans.filter(p => p.viaCard === c.last4 && planLeft(p)).reduce((a, p) => a + (p.remaining ?? planLeft(p) * p.amt), 0);
function cardCalc(c) {
  const bal = c.balance || 0, r = (c.rate || 3.49) / 100;
  const interest = bal * r, shield = c.shield ? bal * 0.0104 : 0;
  let b = bal, mths = 0, paid = 0;
  while (b > 0.5 && mths < 600) { b += b * r; const p = minPay(b); b -= p; paid += p; mths++; }
  return { interest, shield, minOnlyMonths: mths, minOnlyInterest: Math.max(0, paid - bal), util: c.limit ? (bal + emiLeft(c)) / c.limit : null };
}
function renderCards() {
  const ms = new Set();
  $('cardList').innerHTML = settings.cards.length ? settings.cards.map(c => {
    const k = cardCalc(c);
    // One clear picture, the same as the ENBD app: total outstanding (card spending + instalment plans) and what's available
    const emi = emiLeft(c), I = c.info || {}, lc = liveCalc(c);
    const T = cardTotal(c), total = T.out, lim = T.limit;
    const avail = T.avail, pct = lim ? Math.min(100, Math.max(0, total / lim * 100)) : 0;
    const dueD = I.due || c.due || '', dl = dueD ? Math.round((pd(dueD) - today()) / 864e5) : null;
    const minLeft = lc.minLeft, toAvoid = lc.toAvoid;
    const billTxt = !I.stmtDate ? (c.minDue && c.due ? `<b class="${dl != null && dl < 0 ? 'neg' : ''}">Pay at least ${MH(Math.max(0, c.minDue - (lc.ps || 0)), 'AED')}</b> · due ${nice(c.due)}` : 'Add a card statement to see your bill')
      : '<b class="pos">✓ Statement paid</b>';
    const srcTxt = cardSource(c);
    return `<div class="card cc2" data-card="${esc(c.id)}">
      <div class="cc2-top"><span>${esc(cardName(c))}${c.last4 && !cardName(c).includes(c.last4) ? ' ••' + esc(c.last4) : ''}</span>${lim ? `<span>${Math.round(pct)}% used</span>` : ''}</div>
      <div class="cc2-l">Outstanding</div>
      <div class="cc2-n">${ui.hero(total, 'AED')}</div>
      ${lim ? `<div class="cc2-bar"><b style="width:${pct.toFixed(1)}%"></b></div><div class="cc2-row"><span>Available <b>${MH(avail, 'AED')}</b></span><span>of ${fmtH0(lim)}</span></div>` : ''}
      <div class="cc2-src"><span>${srcTxt}</span><button type="button" class="ghost small" data-cclive="${esc(c.last4 || '')}">Update from ENBD app</button></div>
      ${emi ? `<div class="cc2-split"><span>Card spending <b>${MH(Math.round((total - emi) * 100) / 100, 'AED')}</b></span><span>Instalment plans <b>${MH(emi, 'AED')}</b></span></div>` : ''}
      <h3 class="acc-sub">This month’s bill${I.stmtDate ? ` <button type="button" class="info-i" data-billinfo="${esc(c.id)}" aria-label="How this bill is worked out"><svg class="i" viewBox="0 0 24 24"><use href="#i-info"/></svg></button>` : ''}</h3>
      ${I.stmtDate && toAvoid > 0 ? `<div class="po-chips">${numChip('Minimum', MH(minLeft, 'AED'), minLeft > 0 && dl != null && dl < 0 ? 'neg' : '')}${dueD ? numChip(dl < 0 ? 'Overdue since' : 'Due', nice(dueD) + (dl > 0 ? ` · ${dl}d` : dl === 0 ? ' · today' : ''), minLeft > 0 && dl != null && dl < 0 ? 'neg' : '') : ''}${numChip('No interest', MH(toAvoid, 'AED'))}</div>` : `<p class="cc2-bill">${billTxt}</p>`}
      <details class="cc2-more"><summary>More details</summary>
      ${c.info ? cardInfoHtml(c) : ''}
      <details class="edit" data-ed="${esc(c.id)}"${openEdit.has(c.id) ? ' open' : ''}><summary>Edit card details</summary><div class="form">
        <div><label>Card name</label><input data-f="name" value="${esc(c.name)}"></div>
        <div><label>Credit limit</label><input data-f="limit" type="number" step="0.01" value="${c.limit ?? ''}"></div>
        <div><label>Card balance now${c.manualBal ? '' : liveOk(c) ? ` (from ENBD ${c.live.fromSms ? 'SMS' : 'app'}, excl. EMI)` : c.info ? ' (estimated)' : ''}</label><input data-f="balance" type="number" step="0.01" value="${c.balance ?? ''}"></div>
        <div><label>Last statement balance</label><input data-f="stmt" type="number" step="0.01" value="${c.stmt ?? ''}"></div>
        <div><label>Minimum due</label><input data-f="minDue" type="number" step="0.01" value="${c.minDue ?? ''}"></div>
        <div><label>Payment due date</label><input data-f="due" type="date" value="${esc(c.due || '')}"></div>
        <div><label>Interest % per month</label><input data-f="rate" type="number" step="0.01" value="${c.rate ?? 3.49}"></div>
        <div><label style="display:flex;gap:8px;align-items:center;min-height:44px"><input data-f="shield" type="checkbox"${c.shield ? ' checked' : ''}> Credit Shield on</label></div>
      </div><button class="ghost small" data-delcard="${esc(c.id)}">Remove card</button></details>
      ${c.balance > 0 ? `<div class="facts">
        <div><div class="l">Interest if not cleared</div><div class="n neg">${fmtH(k.interest)}/mo</div></div>
        ${c.shield ? `<div><div class="l">Credit Shield cost</div><div class="n neg">${fmtH(k.shield)}/mo</div></div>` : ''}
        <div><div class="l">Limit used${emiLeft(c) ? ' (incl. EMI)' : ''}</div><div class="n ${k.util > 0.3 ? 'neg' : ''}">${k.util == null ? '–' : Math.round(k.util * 100) + '%'}</div></div>
        <div><div class="l">Minimum payments only</div><div class="n">${k.minOnlyMonths >= 600 ? '50+ years' : Math.floor(k.minOnlyMonths / 12) + 'y ' + (k.minOnlyMonths % 12) + 'm'}</div></div>
        <div><div class="l">Interest that way</div><div class="n neg">${fmtH0(k.minOnlyInterest)}</div></div>
      </div>${k.util > 0.3 ? '<p class="sub">Using more than 30% of your limit can lower your Al Etihad Credit Bureau score.</p>' : ''}` : ''}
      </details>
    </div>`;
  }).join('') : '<div class="card"><p class="empty">No cards yet</p></div>';
  refreshCards();
  // a fee the bank gave back is not a fee you paid: each refund cancels the same fee (same name and amount, within 62 days),
  // and both leave the list; a zero row is nothing
  const charges0 = tx.filter(t => t.cat === 'charges' && Math.abs(t.amount) >= 0.005).sort((x, y) => x.date.localeCompare(y.date)), back = new Set();
  for (const r of charges0.filter(t => t.amount > 0)) { const f = charges0.find(t => t.amount < 0 && !back.has(t) && t.label === r.label && Math.abs(t.amount + r.amount) < 0.005 && Math.abs(pd(r.date) - pd(t.date)) <= 62 * 864e5); if (f) { back.add(f); back.add(r); } }
  const charges = charges0.filter(t => !back.has(t)).reverse();
  // one block per kind of fee: what it is, once; its total; the latest 5, the rest behind "All n"
  const byFee = new Map(); for (const t of charges) { const k = t.label || 'Fee'; (byFee.get(k) || byFee.set(k, []).get(k)).push(t); }
  const feeRow = t => `<div class="item"><span class="when">${nice(t.date)}</span><span style="flex:1"></span><span class="a neg">${fmtH(-t.amount)}</span></div>`;
  $('chargeList').innerHTML = charges.length ? [...byFee].map(([k, L]) => `<div class="fee-g"><div class="item"><span style="flex:1"><b>${esc(k)}</b> · ${L.length}×<span class="raw">${esc(explainCharge(L[0].desc))}</span></span><span class="a neg">${fmtH(L.reduce((a, t) => a - t.amount, 0))}</span></div>${L.slice(0, 5).map(feeRow).join('')}${L.length > 5 ? `<details><summary class="ghost small">All ${L.length}</summary>${L.slice(5).map(feeRow).join('')}</details>` : ''}</div>`).join('')
    : '<p class="empty">✓ No fees or interest</p>';
  const a = [];
  for (const c of settings.cards) if (c.balance > 0 && cardBill(c).minLeft > 0) a.push(['warn', `Minimum only: about ${MH(cardCalc(c).interest, 'AED')} interest a month`, '']);
  $('cardAlerts').innerHTML = a.map(([k, h, b]) => `<div class="alert ${k}"><b>${esc(h)}</b>${b ? esc(b) : ''}</div>`).join('');
}
function explainCharge(d) {
  const D = d.toUpperCase();
  if (/LATE/.test(D)) return 'Late payment fee – the minimum wasn\'t paid by the due date.';
  if (/OVER ?LIMIT/.test(D)) return 'Over-limit fee – balance went above the credit limit.';
  if (/FINANCE|INTEREST/.test(D)) return 'Interest – charged because the full statement balance wasn\'t paid by the due date.';
  if (/SHIELD|INSURANCE/.test(D)) return 'Credit Shield insurance premium – ask the bank to cancel it if you don\'t need it.';
  if (/ANNUAL/.test(D)) return 'Annual card fee – ask for a waiver or a no-fee card.';
  if (/CASH/.test(D)) return 'Cash advance fee.';
  if (/MAINTENANCE|MINIMUM BALANCE/.test(D)) return 'Account maintenance fee – usually waived when salary is credited.';
  return 'Bank fee.';
}
// ⓘ beside a card's bill: how it is worked out, from the same one bill every screen uses (hidden until asked)
$('cardList').addEventListener('click', e => {
  const b = e.target.closest('[data-billinfo]'); if (!b) return;
  const c = settings.cards.find(x => x.id === b.dataset.billinfo); if (!c) return;
  const B = cardBill(c), n = B.pays.length;
  sheet({ title: 'This month’s bill', ok: 'Done', cancel: null, lines: [
    [`Statement · ${nice(B.stmtDate)}`, MH(B.total, 'AED')],
    ['Minimum on statement', MH(B.min, 'AED')],
    [n === 1 ? `Paid since · ${nice(B.pays[0].date)}` : n ? `Paid since · ${n} payments` : 'Paid since', n ? MH(-B.paid, 'AED') : MH(0, 'AED')],
    ['Minimum due', MH(B.minLeft, 'AED')],
    ['To pay with no interest', MH(B.toAvoid, 'AED')],
  ] });
});
$('cardList').addEventListener('change', e => {
  const lv = e.target.closest('[data-live]'), lbox = e.target.closest('[data-card]');
  if (lv && lbox) {
    const c = settings.cards.find(x => x.id === lbox.dataset.card); if (!c) return;
    c.live = Object.assign({}, c.live || {}); c.live[lv.dataset.live] = lv.value === '' ? null : parseFloat(lv.value); c.live.asOf = iso(new Date()); c.live.at = Date.now(); delete c.live.fromSms;
    c.manualBal = false; persist([], true); setTimeout(renderAll, 0); return;
  }
  const inp = e.target.closest('[data-f]'), box = e.target.closest('[data-card]'); if (!inp || !box) return;
  const c = settings.cards.find(x => x.id === box.dataset.card); if (!c) return;
  const f = inp.dataset.f;
  c[f] = f === 'shield' ? inp.checked : (inp.type === 'number' ? (inp.value === '' ? null : parseFloat(inp.value)) : inp.value);
  if (f === 'balance') c.manualBal = inp.value !== '';
  persist([], true);
  setTimeout(() => {
    const ae = document.activeElement, f2 = ae && ae.dataset ? ae.dataset.f : null, box2 = ae && ae.closest ? ae.closest('[data-card]') : null, cid = box2 ? box2.dataset.card : null;
    renderAll();
    if (f2 && cid) { const el = document.querySelector(`[data-card="${CSS.escape(cid)}"] [data-f="${f2}"]`); if (el) el.focus(); }
  }, 0);
});
$('cardList').addEventListener('click', e => { const b = e.target.closest('[data-delcard]'); if (!b) return; settings.cards = settings.cards.filter(c => c.id !== b.dataset.delcard); persist([], true); renderAll(); });

/* ---------- payoff ---------- */
const acctMonths = () => [...new Set(tx.filter(t => !t.onCard).map(t => t.date.slice(0, 7)))].sort().reverse();
function avgMonth() {
  const ms = acctMonths().slice(0, 3); if (!ms.length) return null;
  const st = ms.map(monthStats);
  const avg = k => st.reduce((a, s) => a + s[k], 0) / st.length;
  return { income: avg('income'), spend: avg('spend'), remit: avg('remit'), fees: avg('fees'), n: ms.length };
}
function simulate(cards, budget, method, minOnly) {
  const bs = cards.map(c => ({ name: cardName(c), b: c.balance, r: (c.rate || 3.49) / 100 }));
  const rows = []; let interest = 0, m = 0;
  while (bs.some(x => x.b > 0.5) && m < 360) {
    m++;
    for (const x of bs) if (x.b > 0) { const i = x.b * x.r; x.b += i; interest += i; }
    let pot = minOnly ? Infinity : budget;
    const pays = bs.map(x => { const p = Math.min(x.b, minPay(x.b), pot); pot -= p; return p; });
    if (!minOnly && pot > 0) {
      const order = bs.map((x, i) => i).filter(i => bs[i].b - pays[i] > 0).sort((a, b) => method === 'snowball' ? (bs[a].b - bs[b].b) : (bs[b].r - bs[a].r || bs[a].b - bs[b].b));
      for (const i of order) { const extra = Math.min(pot, bs[i].b - pays[i]); pays[i] += extra; pot -= extra; if (pot <= 0) break; }
    }
    bs.forEach((x, i) => { x.b = Math.max(0, x.b - pays[i]); });
    rows.push({ m, pays, bals: bs.map(x => x.b) });
  }
  return { months: m, interest, rows, done: !bs.some(x => x.b > 0.5) };
}
function renderPayoff() {
  refreshCards();
  // Plans start from today's card balance (the same figure as every other page), less instalments, which are paid separately
  const cards = settings.cards.map(c => ({ ...c, balance: Math.max(0, Math.round((cardTotal(c).out - emiLeft(c)) * 100) / 100) })).filter(c => c.balance > 0);
  const a = avgMonth(), instal = settings.plans.reduce((s, p) => s + planMonthly(p), 0);
  const mins = cards.reduce((s, c) => s + minPay(c.balance), 0);
  const cardSpend = settings.cards.reduce((s, c) => s + (c.info ? Math.max(0, (c.info.purchases || 0) - (c.emiMonthly || 0)) : 0), 0);
  let raw = null, suggested = null;
  if (a) { raw = a.income - a.spend - a.remit - a.fees - instal - cardSpend; suggested = Math.max(0, Math.floor(raw)); } // the same figure the line under it shows
  if (settings.budget == null && suggested != null) $('poBudget').placeholder = String(Math.max(suggested, Math.ceil(mins)));
  if (document.activeElement !== $('poBudget')) $('poBudget').value = settings.budget ?? '';
  $('poMethod').value = settings.method || 'avalanche';
  const budget = settings.budget ?? Math.max(suggested || 0, Math.ceil(mins));
  // numbers, not sentences: what's free, the minimum, and the gap if there is one
  $('poHint').innerHTML = a ? `<div class="po-chips">${numChip('Free a month', MH(raw, 'AED', 0), raw < 0 ? 'neg' : '')}${numChip('Minimum', MH(mins, 'AED', 0))}${raw < mins ? numChip('Short by', MH(Math.max(mins, 500) - raw, 'AED', 0), 'neg') : ''}</div>` : 'Add an account statement first.';
  const res = $('poResult');
  if (!cards.length) { res.innerHTML = '<p class="empty">Add a card to see a plan</p>'; $('poTable').innerHTML = ''; $('poHead').innerHTML = ''; renderTips(a, budget, mins); return; }
  if (budget < mins) { res.innerHTML = `<div class="alert"><b>Below the minimum (${MH(mins, 'AED', 0)})</b>A late fee each month</div>`; $('poTable').innerHTML = ''; $('poHead').innerHTML = ''; renderTips(a, budget, mins); return; }
  const plan = simulate(cards, budget, settings.method, false), slow = simulate(cards, budget, settings.method, true);
  const end = new Date(); end.setMonth(end.getMonth() + plan.months);
  res.innerHTML = `<div class="kpis">
    <div class="kpi"><div class="l">Card-free by</div><div class="n">${plan.done ? MNAME[end.getMonth()] + ' ' + end.getFullYear() : '30y+'}</div></div>
    <div class="kpi"><div class="l">Interest you'll pay</div><div class="n neg">${ui.hero(plan.interest, 'AED', { dec: 0 })}</div></div>
    <div class="kpi"><div class="l">Saved vs minimums only</div><div class="n pos">${ui.hero(Math.max(0, slow.interest - plan.interest), 'AED', { dec: 0 })}</div></div></div>
    <div class="po-chips" style="margin-top:10px">${numChip('Owed today', ui.money(settings.cards.reduce((x, c) => x + cardTotal(c).out, 0), 'AED', { dec: 0 }))}${settings.cards.some(c => emiLeft(c) > 0) ? numChip('of it EMIs', ui.money(settings.cards.reduce((x, c) => x + emiLeft(c), 0), 'AED', { dec: 0 })) : ''}${numChip('Minimums only', slow.done ? Math.floor(slow.months / 12) + 'y ' + (slow.months % 12) + 'm' : '30y+', 'neg')}</div>`;
  $('poHead').innerHTML = `<tr><th>Month</th>${cards.map(c => `<th class="num">Pay ${esc(cardName(c))}</th><th class="num">Left</th>`).join('')}</tr>`;
  const now = new Date();
  $('poTable').innerHTML = plan.rows.slice(0, 24).map(r => { const d = new Date(now.getFullYear(), now.getMonth() + r.m, 1); return `<tr><td>${MNAME[d.getMonth()]} ${d.getFullYear()}</td>${r.pays.map((p, i) => `<td class="num">${fmtH0(p)}</td><td class="num">${fmtH0(r.bals[i])}</td>`).join('')}</tr>`; }).join('');
  renderTips(a, budget, mins);
}
function renderTips(a, budget, mins) {
  const tips = [];
  const ms = acctMonths().slice(0, 3); const st = ms.map(monthStats);
  const cat = id => st.length ? st.reduce((s, x) => s - (x.by[id] || 0), 0) / st.length : 0;
  if (a && a.income && a.remit / a.income > 0.3) tips.push(['Send home after the card bill', `${MH(a.remit, 'AED', 0)} a month · ${Math.round(a.remit / a.income * 100)}% of pay`]);
  // every figure here says its period: the last statement's interest, and a month's average over the last 3 months on the card
  const lastInt = tx.filter(t => t.onCard && t.amount < 0 && /^interest$/i.test(t.label || '')).sort((x, y) => y.date.localeCompare(x.date))[0];
  const m3 = [1, 2, 3].map(k => iso(new Date(today().getFullYear(), today().getMonth() - k, 1)).slice(0, 7)).map(cardStats), avg = id => m3.reduce((s, x) => s + (x.by[id] || 0), 0) / 3;
  if (lastInt) tips.push(['Interest is your most expensive bill', `${MH(-lastInt.amount, 'AED')} last statement (${nice(lastInt.date)}) · about ${MH(-lastInt.amount * 12, 'AED', 0)} a year at this rate`]);
  if (avg('bnpl') > 0) tips.push(['Pay Tabby/Tamara from debit', `${MH(avg('bnpl'), 'AED', 0)} a month on the card · use debit`]);
  if (avg('food') > 0) tips.push(['Daily food on the card', `${MH(avg('food'), 'AED', 0)} a month on the card · use debit or cash`]);
  if (cat('food') > 300) tips.push(['Food spending', `${MH(cat('food'), 'AED', 0)} a month · half frees ${MH(cat('food') / 2, 'AED', 0)}`]);
  if (cat('transfer') > 300) tips.push(['Transfers to friends', `${MH(cat('transfer'), 'AED', 0)} a month`]);
  if (settings.plans.filter(p => planLeft(p)).length >= 2) tips.push(['Pause new Tabby / Tamara', 'Until a card is cleared']);
  tips.push(['Set up a direct debit', 'No late fees']); // no one bank's fees for every card
  tips.push(['Pay before the statement date too', 'Mid-month payments cut interest']);
  tips.push(['Ask for a Balance Conversion', 'Often cheaper than card interest']);
  tips.push(['Don\'t take cash on the card', 'Fee + interest from day one']);
  if (settings.cards.some(c => c.shield)) tips.push(['Check Credit Shield', 'About 1% of the balance a month']);
  $('tips').innerHTML = tips.map(([h, b]) => `<div class="item" style="display:block"><b>${esc(h)}</b><div class="sub">${esc(b)}</div></div>`).join('');
}
$('poBudget').addEventListener('change', e => { settings.budget = e.target.value === '' ? null : parseFloat(e.target.value); persist([], true); renderPayoff(); });
$('poMethod').addEventListener('change', e => { settings.method = e.target.value; persist([], true); renderPayoff(); });

/* ---------- imports list ---------- */
// Matched copies: every row folded into another, still here, with a way back
function renderFolded() {
  let box = $('foldedBox');
  if (!box) { const sec = $('v-statements'); if (!sec) return; box = document.createElement('div'); box.id = 'foldedBox'; sec.appendChild(box); }
  const F = (settings.folded || []).slice().sort((a, b) => (b.row.date || '').localeCompare(a.row.date || ''));
  if (!F.length) { box.innerHTML = ''; return; }
  const all = [...tx, ...dtx, ...(settings.wtx || [])], into = new Map(F.map(f => [f.row.id, f.into]));
  // the row it went into may itself have been folded later (a second copy of the statement): follow it to the row that stands now
  const name = id => { for (let i = 0; i < 10 && id; i++) { const t = all.find(x => x.id === id); if (t) return `${esc(t.label || t.desc)} · ${nice(t.date)}`; id = into.get(id); } return 'the statement'; };
  const cur = f => f.row.cur || (f.kind === 'dtx' ? 'INR' : 'AED'), nm = r => r.label || r.desc || r.mer || 'Payment', amt = r => r.amount ?? (r.refund ? r.amt : -r.amt); // Tabby rows keep mer/amt
  const keptRow = f => `<div class="item"><span style="flex:1;min-width:0"><b>${esc(nm(f.row))}</b> ${ui.money(amt(f.row), cur(f))}<span class="raw">${nice(f.row.date)} · ${esc(f.why)}${f.into ? ' · matched to ' + name(f.into) : ''}</span></span><button type="button" class="ghost small" data-putback="${esc(f.row.id)}">Put back</button></div>`; // the latest 5 show; the rest open with All
  box.innerHTML = `<h3 class="gh">Kept aside</h3><div class="hcard"><p class="sub" style="margin:0 0 8px">${F.length} payment${F.length === 1 ? '' : 's'}: copies of ones already in Pocket, or removed. Nothing is ever lost; put any back.</p>` +
    F.slice(0, 5).map(keptRow).join('') + (F.length > 5 ? `<details><summary class="ghost small">All ${F.length}</summary>${F.slice(5, 200).map(keptRow).join('')}</details>` : '') + '</div>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-putback]'); if (!b) return;
  if (await ask('Put this payment back?', 'Put back', false, 'It will count as a separate payment and won’t be matched to the same row again.')) putBackRow(b.dataset.putback);
});
function renderImports() {
  safely('folded', renderFolded);
  $('imports').innerHTML = settings.imports.length ? settings.imports.map(i => `<div class="item"><span style="flex:1">${esc(i.src)}<span class="raw">${i.from ? nice(i.from) + ' – ' + nice(i.to) : ''}</span></span><span class="a">${i.n != null ? i.n + (i.n === 1 ? " row" : " rows") : ""}</span></div>`).join('') : '<p class="empty">Nothing added yet.</p>';
}
$('wipe').addEventListener('click', async () => {
  const ms = months(); tx = []; settings = blank(); rebaseRows();
  if (mode === 'cloud') { const col = db.collection('data/users/' + uid); try { await Promise.all(ms.map(m => col.doc('tx-' + m).delete()).concat(col.doc('settings').delete())); } catch (e) { fault('delete from account', e, 'removing the deleted months from your account'); } setSave('Everything deleted'); }
  else { lsSave(); }
  renderAll();
});

/* ---------- tabs ---------- */
const DVIEWS = ['d-home', 'd-activity', 'd-deposits', 'd-loans']; // 'd-insights' is an old link: it opens the one Insight page
const SETV = ['set-history', 'set-app', 'set-look', 'set-notify', 'set-lang', 'set-format', 'set-privacy', 'set-help', 'set-contact', 'set-shortcuts', 'set-about'];
const ROOTS = ['hub', 'accounts', 'd-budget', 'activity']; // the bottom bar's pages
const VIEWS = ['hub', 'accounts', 'emis', 'activity', 'insight', 'profile', 'me', ...SETV, 'tabby', 'overview', 'transactions', 'cards', 'payoff', 'statements', 'reminders', ...DVIEWS];
const TITLES = { insight: 'Insight', hub: 'Pocket', accounts: 'Accounts', emis: 'EMIs', activity: 'Activity', 'set-history': 'History', 'set-app': 'Backup', 'set-look': 'Appearance', 'set-notify': 'Notifications', 'set-lang': 'Language', 'set-format': 'Currency & Format', 'set-privacy': 'Privacy', 'set-help': 'Help Center', 'set-contact': 'Contact Us', 'set-shortcuts': 'Shortcuts', 'set-about': 'About', profile: 'Settings', me: 'Profile', settings: 'Settings', tabby: 'Tabby', overview: 'Emirates NBD', transactions: 'Activity', cards: 'Cards', plans: 'Instalments', payoff: 'Pay-off', statements: 'Statements', reminders: 'Reminders', 'd-home': 'INDIA', 'd-activity': 'Activity', 'd-insights': 'Insights', 'd-deposits': 'Deposits', 'd-loans': 'Loans', 'd-import': 'Statements' };
const SUBS = ['reminders'];
const HUBTABS = ['hub', 'accounts', 'emis', 'activity'];
const HUBX = []; // pages added by other modules that belong with Home
/* One way for any module to add a page: its section, its title, whether it belongs with Home, and how it paints
   (on opening it and on every redraw while it's open). */
const PAGES = {};
// a page named after what it shows (an account page: its provider), kept in the top bar while it is open
const setTitle = (v, t) => { TITLES[v] = t; if (curView === v) $('title').textContent = $('navT').textContent = t; };
/* Every field in Pocket: no iPhone AutoFill bar (contacts, addresses, passwords) and no autocorrect or spell check — set once
   here for every field on the page and every field drawn later. A field that says what it wants keeps it: sign-in asks for
   AutoFill on purpose (Keychain fills your Pocket sign-in). */
function calmField(el) {
  if (!el.hasAttribute('autocomplete')) el.setAttribute('autocomplete', 'off');
  if (!el.hasAttribute('autocorrect')) el.setAttribute('autocorrect', 'off');
  if (!el.hasAttribute('spellcheck')) el.setAttribute('spellcheck', 'false');
}
const calmAll = root => { if (root.matches && root.matches('input,textarea')) calmField(root); if (root.querySelectorAll) root.querySelectorAll('input,textarea').forEach(calmField); };
calmAll(document);
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) calmAll(n); }).observe(document.documentElement, { childList: true, subtree: true });

/* A page's own buttons in the top bar (Cards & documents' edit and add, a budget's ⋯, Insight): each page says what it has, by owner;
   only the open page's buttons are drawn, in one fixed order, so no page ever shows another page's buttons. */
const navActsBy = {}, ACT_ORDER = ['page', 'more', 'insight'];
function navActs(view, owner, html) { const o = (navActsBy[view] ||= {}); if (html) o[owner] = html; else delete o[owner]; if (view === curView) paintActs(); }
function paintActs() { const s = $('navActs'); if (!s) return; const o = navActsBy[curView] || {}, h = ACT_ORDER.map(k => o[k] || '').join(''); if (s.dataset.h !== h) { s.innerHTML = h; s.dataset.h = h; } }
function addView(id, title, home, paint) {
  if ($('v-' + id)) throw new Error('A page with the id "' + id + '" already exists'); // two pages on one id would draw over each other
  if (!VIEWS.includes(id)) VIEWS.push(id);
  TITLES[id] = title; if (home) HUBX.push(id); if (paint) PAGES[id] = paint;
  const s = document.createElement('section'); s.id = 'v-' + id; s.setAttribute('role', 'tabpanel'); s.hidden = true;
  $('v-hub').parentElement.appendChild(s); return s;
}
const secOf = v => [...HUBTABS, ...HUBX, 'profile', 'me', ...SETV, 'tabby', 'statements', 'reminders'].includes(v) ? 'hub' : v.startsWith('d-') ? 'dom' : 'intl';
let lastTab = 'overview', lastDTab = 'd-home', curView = 'hub';
const navStack = [];
function show(v, back) {
  if (v === 'import' || v === 'd-import') v = 'statements';
  if (v === 'plans') v = 'emis';
  if (v === 'd-insights' && window.__core.openInsight) { window.__core.openInsight('d-home'); return; } // one Insight page
  if ((v === 'transactions' || v === 'd-activity') && window.__core.openActivity) { window.__core.openActivity(v === 'transactions' ? 'uae' : 'india', ''); return; }
  if (!VIEWS.includes(v)) v = 'hub';
  if ($('v-' + curView) && !$('v-' + curView).hidden) scrollMem[curView] = window.scrollY; // where you were, for Back
  if (!back && v !== curView && $('v-' + curView) && !$('v-' + curView).hidden) { navStack.push(curView); if (navStack.length > 40) navStack.shift(); }
  if (ROOTS.includes(v)) navStack.length = 0;
  for (const x of VIEWS) $('v-' + x).hidden = x !== v;
  const sec = secOf(v); document.body.dataset.sec = sec; document.body.dataset.view = v; curView = v;
  // the bottom-bar tab stays lit on every page under it: the tab you came from
  const lit = ROOTS.includes(v) ? v : navStack.find(x => ROOTS.includes(x)) || 'hub';
  document.querySelectorAll('#htabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === lit)));
  $('title').textContent = $('navT').textContent = TITLES[v];
  const sub = SUBS.includes(v);
  const prev = navStack[navStack.length - 1] || 'hub';
  $('back').classList.toggle('hide', v === 'hub'); // every page but Home has a way back (his rule, 24 Dec)
  $('backT').textContent = 'Back'; $('back').setAttribute('aria-label', 'Back to ' + (prev === 'hub' ? 'Home' : TITLES[prev] || 'previous page'));
  requestAnimationFrame(placeLens);
  if ((v === 'profile' || v === 'me') && window.__auth) window.__auth.paint();
  if (!sub) { if (sec === 'intl') lastTab = v; if (sec === 'dom') lastDTab = v; }
  if (HUBTABS.includes(v) && window.__core && window.__core.renderHub) window.__core.renderHub();
  if (v === 'statements' && window.__core && window.__core.renderStatements) window.__core.renderStatements();
  if (window.__core && window.__core.insightPaint) window.__core.insightPaint(v);
  if (stale.delete(v)) (pageDraws()[v] || []).forEach(([n, f]) => safely(n, f));
  if (PAGES[v]) safely(v, PAGES[v]);
  for (const f of showHooks) safely('show ' + v, () => f(v)); // other files' pages draw when shown, not on an address change
  paintActs();
  // Back returns to where you were on that page; anything else opens at the top
  const y = back ? scrollMem[v] : 0; window.scrollTo(0, 0); if (y) requestAnimationFrame(() => window.scrollTo(0, y));
  // the address follows the page in one place: a page opens a step the phone's own Back can return to; a bottom-bar tab replaces it
  if (!popping && location.hash !== '#' + v) try { if (ROOTS.includes(v) || back) history.replaceState({ v }, '', '#' + v); else { history.pushState({ v }, '', '#' + v); depth++; } } catch (er) {}
}
const scrollMem = {}, showHooks = []; let popping = false, depth = 0;
// which drawing each page needs; a stale page is drawn the moment it is shown
const stale = new Set();
const pageDraws = () => { const X = window.__core, india = X.renderDom ? [['india', X.renderDom]] : [];
  return { 'set-history': [['history', renderHistory]], overview: [['banks', renderBanks], ['overview', renderOverview], ['enbd', renderEnbdTop]], transactions: [['tx', renderTx]],
    cards: [['cards', renderCards]], payoff: [['payoff', renderPayoff]], statements: [['imports', renderImports]], 'set-app': [['backup', renderBackupInfo]],
    tabby: X.renderTabby ? [['tabby', X.renderTabby]] : [], 'd-home': india, 'd-deposits': india, 'd-loans': india }; };
// the phone's Back (gesture, button) and Pocket's Back are one: both step back through the same pages
addEventListener('popstate', () => {
  const v = location.hash.slice(1) || 'hub'; depth = Math.max(0, depth - 1);
  while (navStack.length && navStack[navStack.length - 1] !== v) navStack.pop(); navStack.pop();
  popping = true; try { show(v, true); } finally { popping = false; }
});
/* ---------- Pocket look (build 199): what the shared styles can't do alone, done once for every page ----------
   page colour  ice blue; a page about one card or bank takes that brand's own colour (Tabby green, the bank's colour)
   decimals     every money figure shows its cents faded (64.00), wherever any page writes it
   lists        a list that goes on ("N more") fades its last row */
// shortcut: Cards takes the first card's bank (every card today is one bank's); give each card its own page colour when cards from two banks can sit side by side
const PAGE_COLOR = { tabby: () => '#3ecf8e', cards: () => settings.cards.length && provider(settings.cards[0].bank || 'Emirates NBD').bg,
  'd-home': () => { const a = (dom.accounts || []).find(x => x.id === (window.__core.dSelAcct ? window.__core.dSelAcct() : '')); return a && provider(a.bank).bg; } };
PAGE_COLOR['d-deposits'] = PAGE_COLOR['d-loans'] = PAGE_COLOR['d-home'];
function pageColor(v) {
  let c = PAGE_COLOR[v] && PAGE_COLOR[v]();
  if (c && /^#0[0-9a-f]0[0-9a-f]0[0-9a-f]$/i.test(c)) c = null; // a black brand says nothing: ice
  document.body.style.setProperty('--pc', c ? `color-mix(in srgb, ${c} 60%, #fff)` : '#8fc8f5');
  document.body.style.setProperty('--pc2', c || '#3f86c4');
}
const MONEY_RE = /(\d)(\.\d{2})(?!\d)/g;
function decorate(root) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), L = [];
  while (w.nextNode()) { const t = w.currentNode; if (/\d\.\d{2}(?!\d)/.test(t.nodeValue)) L.push(t); }
  for (const t of L) {
    const p = t.parentElement; if (!p || p.closest('input,textarea,select,option,script,style,svg,.dec,.amtw,.pf-no,[contenteditable]')) continue;
    // the text stays one piece (one span), so a flex or grid row never splits "14" from ".00"
    const w = document.createElement('span'); w.className = 'amtw'; let i = 0, m; MONEY_RE.lastIndex = 0;
    while ((m = MONEY_RE.exec(t.nodeValue))) { w.append(t.nodeValue.slice(i, m.index + 1)); const d = document.createElement('span'); d.className = 'dec'; d.textContent = m[2]; w.append(d); i = m.index + m[0].length; }
    w.append(t.nodeValue.slice(i)); t.replaceWith(w);
  }
  root.querySelectorAll('.bu-list:has(.bu-more)').forEach(l => { const r = l.querySelectorAll(':scope > .bu-pay'); r.forEach((x, i) => x.classList.toggle('fade-row', i === r.length - 1)); });
}
let lookQ = 0;
const lookNow = () => { lookQ = 0; const s = $('v-' + curView); decorate(s); pageColor(curView); };
new MutationObserver(() => { if (!lookQ) lookQ = requestAnimationFrame(lookNow); }).observe(document.body, { childList: true, subtree: true, characterData: true });
function placeLens() {
  for (const nav of document.querySelectorAll('.tabbar')) {
    const b = nav.querySelector('button[aria-selected=true]'), l = nav.querySelector('.lens'); if (!l) continue;
    if (!b) { l.style.opacity = 0; continue; }
    l.style.opacity = 1; l.style.width = b.offsetWidth + 'px'; l.style.transform = `translateX(${b.offsetLeft}px)`;
  }
}
addEventListener('resize', placeLens);
/* Liquid Glass tab bar: press and slide the lens across the tabs; let go on a tab to open it. */
for (const nav of document.querySelectorAll('.tabbar')) {
  const lens = nav.querySelector('.lens'); let start = null, drag = false, over = null;
  const tabs = () => [...nav.querySelectorAll('button[role=tab]')];
  const at = x => tabs().reduce((best, b) => { const r = b.getBoundingClientRect(), d = Math.abs(x - (r.left + r.width / 2)); return !best || d < best.d ? { b, d } : best; }, null)?.b;
  nav.addEventListener('pointerdown', e => { if (e.target.closest('.fab') || !lens) return; start = e.clientX; drag = false; nav.classList.add('pressing'); });
  nav.addEventListener('pointermove', e => {
    if (start == null) return;
    if (!drag && Math.abs(e.clientX - start) > 6) { drag = true; try { nav.setPointerCapture(e.pointerId); } catch (er) {} nav.classList.add('dragging'); }
    if (!drag) return;
    const nr = nav.getBoundingClientRect(), w = lens.offsetWidth || 60;
    const x = Math.max(5, Math.min(nr.width - w - 5, e.clientX - nr.left - w / 2));
    lens.style.opacity = 1; lens.style.transform = `translateX(${x}px)`;
    const b = at(e.clientX); if (b !== over) { over && over.classList.remove('over'); over = b; b && b.classList.add('over'); if (b && navigator.vibrate) navigator.vibrate(5); }
  });
  const end = e => {
    if (start == null) return; start = null; nav.classList.remove('pressing', 'dragging');
    if (drag) { drag = false; const b = over || at(e.clientX); over && over.classList.remove('over'); over = null;
      if (b) b.click();
    }
    requestAnimationFrame(placeLens);
  };
  nav.addEventListener('pointerup', end); nav.addEventListener('pointercancel', end);
}
$('back').addEventListener('click', () => { if (depth > 0) { history.back(); return; } let to = navStack.pop(); while (to === curView) to = navStack.pop(); to = to || 'hub'; show(to, true); });
// one 'scrolled' state for every bar that stays at the top: the top bar and the region switches under it
// and the scroll edge reaches the bottom of the lowest bar that is stuck (index.html, body::after)
function setEdge() { const n = $('nav').getBoundingClientRect().bottom; let b = n;
  for (const e of document.querySelectorAll('.acc-top,.act-top')) { if (!e.offsetParent) continue; const r = e.getBoundingClientRect(); if (r.top <= n + 1 && r.bottom > b) b = r.bottom; }
  document.documentElement.style.setProperty('--edge', Math.round(b) + 'px'); }
let edgeQ = 0;
addEventListener('scroll', () => { const on = scrollY > 24; $('nav').classList.toggle('scrolled', on); document.documentElement.classList.toggle('scrolled', on);
  if (!edgeQ) edgeQ = requestAnimationFrame(() => { edgeQ = 0; setEdge(); }); }, { passive: true });
addEventListener('resize', setEdge, { passive: true });
let lastFold = null;
$('toast').addEventListener('click', ev => {
  $('toast').classList.remove('on');
  // an Undo (or take-back) tap is handled here alone: the page-opening [data-go] handler must not then open Reminders
  if ($('toast').dataset.go === 'undo') { ev.stopPropagation(); $('toast').dataset.go = 'reminders'; const f = undoFn; undoFn = null; if (f) f(); return; }
  if ($('toast').dataset.go !== 'fold' || !lastFold) return;
  ev.stopPropagation(); $('toast').dataset.go = 'reminders';
  const { t: tid, e } = lastFold; lastFold = null; const t = tx.find(x => x.id === tid);
  if (t) { // take the report back out of the record it was folded into
    t.abs = (t.abs || []).filter(a => a.id !== e.id);
    if (t.src !== 'Manual') { for (const k of e.kinds) if (slotsOf(t)[k] === e.id) delete slotsOf(t)[k]; if (t.mergedManual === e.id) delete t.mergedManual; }
    else t.ks = (t.ks || []).filter(k => !e.kinds.includes(k));
  }
  const d = describe(String(e.note).toUpperCase(), e.amount);
  tx.push({ kind: e.kinds[0], sep: true, notWith: [tid], id: e.id, at: Date.now(), date: e.date, desc: e.note, amount: e.amount, balance: null, src: 'Manual', paid: e.paid, ...(e.kinds.includes('sms') ? { sms: true } : {}), label: e.note, note: '', card: e.card, key: String(e.note).toUpperCase(), cat: d.cat === 'transfer' ? 'other' : d.cat });
  sortTx(); persist([e.date.slice(0, 7)], true); renderAll();
});
document.addEventListener('contextmenu', e => { if (e.target.closest('img')) e.preventDefault(); });
$('cardList').addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.ed) d.open ? openEdit.add(d.dataset.ed) : openEdit.delete(d.dataset.ed); }, true);
$('htabs').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; const to = b.dataset.v; show(to); });
document.addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g && g.id === 'toast' && /^(fold|iundo|undo|plandraft:.*)$/.test(g.dataset.go)) return; if (g) { show(g.dataset.go); } });
window.addEventListener('hashchange', () => { if (location.hash === '#add') { show('hub'); openQuick(); return; } if (location.hash.slice(1) !== curView) show(location.hash.slice(1)); }); // Back already showed it (popstate)

/* ---------- bank picker: a searchable list sheet (iPhone doesn't show datalist lists) ---------- */
{
  let target = null, region = 'uae';
  const POP = { uae: ['Mashreq', 'First Abu Dhabi Bank', 'Abu Dhabi Commercial Bank', 'Dubai Islamic Bank', 'Emirates Islamic', 'RAKBANK', 'Wio Bank', 'HSBC', 'Citibank', 'Standard Chartered'],
    india: ['State Bank of India', 'Indian Bank', 'Indian Overseas Bank', 'Canara Bank', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'Bank of Baroda', 'Punjab National Bank', 'Union Bank of India', 'City Union Bank', 'Karur Vysya Bank', 'Tamilnad Mercantile Bank'] };
  const all = () => { const B = window.POCKET_BANKS || {}; return [...new Set([...(POP[region] || []), ...(B[region] || []), ...(region === 'india' ? Object.values(window.POCKET_INBANKS || {}).map(v => v[0]) : []), ...(region === 'uae' ? Object.keys(BANKS).filter(n => !['ADCB', 'Wio'].includes(n)) : [])])]; };
  function paint() {
    const q = $('bpQ').value.trim(), ql = q.toLowerCase(), cur = target ? target.value : '';
    const L = all(), hit = q ? L.filter(n => n.toLowerCase().includes(ql)) : L;
    const pop = q ? [] : POP[region].filter(n => L.includes(n));
    const row = n => `<button type="button" class="bp-row${n === cur ? ' on' : ''}" data-bp="${esc(n)}"><span class="bi">${esc(n.replace(/[^A-Za-z ]/g, '').split(/\s+/).filter(w => w && !/^(of|and|the|bank)$/i.test(w)).map(w => w[0]).join('').slice(0, 3).toUpperCase() || '•')}</span><span>${esc(n)}</span>${n === cur ? '<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>`;
    const rest = q ? hit : hit.filter(n => !pop.includes(n)).sort((a, b) => a.localeCompare(b));
    $('bpList').innerHTML = (pop.length ? `<h3 class="acc-sub">Popular</h3>${pop.map(row).join('')}<h3 class="acc-sub">All banks</h3>` : '') + rest.map(row).join('')
      + (q && !L.some(n => n.toLowerCase() === ql) ? `<button type="button" class="bp-row bp-own" data-bp="${esc(q)}"><span class="bi">+</span><span>Use “${esc(q)}”</span></button>` : '')
      + (!q || hit.length ? '' : '');
  }
  function open(inp) {
    target = inp; region = inp.dataset.bankpick === 'india' ? 'india' : 'uae';
    $('bpTitle').textContent = region === 'india' ? 'Bank in India' : 'Bank in the UAE';
    $('bpQ').value = ''; paint(); $('bankPickDlg').showModal(); $('bpList').scrollTop = 0;
  }
  document.addEventListener('click', e => { const i = e.target.closest('input[data-bankpick]'); if (i) { e.preventDefault(); open(i); } });
  document.addEventListener('focusin', e => { const i = e.target.closest('input[data-bankpick]'); if (i && !$('bankPickDlg').open) { i.blur(); open(i); } });
  $('bpQ').addEventListener('input', paint);
  $('bpClose').addEventListener('click', () => $('bankPickDlg').close());
  $('bpList').addEventListener('click', e => { const b = e.target.closest('[data-bp]'); if (!b || !target) return; target.value = b.dataset.bp; target.dispatchEvent(new Event('input', { bubbles: true })); target.dispatchEvent(new Event('change', { bubbles: true })); $('bankPickDlg').close(); });
}
/* ---------- reminders ---------- */
let dl = null, toastShown = false;
const remDays = () => settings.remindDays || 1;
const inDue = d => (window.__core && window.__core.dUpcoming ? window.__core.dUpcoming(d) : []).map(x => ({ ...x, cur: 'INR' }));
const amtTxt = x => x.cur === 'INR' ? MH(x.amt, 'INR', 0) : MH(x.amt, 'AED'); // the one money style (was its own ₹ style)
/* ---------- One reminder list ----------
   Each part of Pocket adds what it knows is coming with addReminders(source, days => [{ date, what, amt, cur, late, income }]).
   This is the only list the Reminders page, Notifications, badges, the due toast and the Calendar file read.
   Done and Later are kept per reminder (settings.remState), so they work the same for every source. */
const REM = [];
/* ---------- What paid it ----------
   Every payment from every place (bank, cards, Tabby Card, wallets, India) in one shape, and one matcher that finds
   the payment for something expected: same currency, the same price within 1%, a shared name word, near its date.
   Anything with a due date (subscriptions, bills, rent, recharges) asks paidBy instead of keeping its own rules. */
function payRows() {
  const out = [], name = t => t.label || t.desc || '';
  for (const t of tx) if (t.amount < 0 && !t.pending) out.push({ t, cur: 'AED', src: 'tx', name: name(t) });
  for (const t of dtx) if (t.amount < 0) out.push({ t, cur: 'INR', src: 'dtx', name: name(t) });
  for (const t of (settings.tabby && settings.tabby.tx) || []) if (!t.refund && +t.amt > 0) out.push({ t: { id: t.id, date: t.date, amount: -t.amt, label: t.mer, desc: t.mer, cat: t.cat }, cur: 'AED', src: 'tabby', name: t.mer || '' });
  // shortcut: a wallet row's currency is read from its place (…:IN is India); store a currency on wallet rows if other countries need it
  for (const t of settings.wtx || []) if (t.amount < 0) out.push({ t, cur: t.cur || (/:IN$/.test(t.item || '') ? 'INR' : 'AED'), src: 'wtx', name: name(t) });
  return out;
}
const PAY_SKIP = new Set(['PLAN', 'PRO', 'PLUS', 'PREMIUM', 'SUBSCRIPTION', 'MONTHLY', 'YEARLY', 'ANNUAL', 'RENEWAL', 'PAYMENT', 'BILL', 'THE', 'AND', 'FOR', 'COM', 'WWW', 'APP', 'CARD', 'POS', 'PURCHASE']);
const payWords = s => new Set(String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').split(' ').filter(w => w.length > 2 && !PAY_SKIP.has(w)));
// o = { name, amt, cur, date, days }: the payments that could be it, nearest date first
function paidBy(o, rows = payRows()) {
  const W = payWords(o.name), at = pd(o.date), win = (o.days ?? 10) * 864e5, tol = Math.max(0.5, o.amt * 0.01);
  return rows.filter(x => x.cur === o.cur && Math.abs(-x.t.amount - o.amt) <= tol && Math.abs(pd(x.t.date) - at) <= win && [...payWords(x.name)].some(w => W.has(w)))
    .sort((a, b) => Math.abs(pd(a.t.date) - at) - Math.abs(pd(b.t.date) - at));
}
{ const r = [{ t: { id: 'a', date: '2026-12-23', amount: -79.99 }, cur: 'AED', name: 'Claude.ai' }, { t: { id: 'b', date: '2026-12-23', amount: -79.99 }, cur: 'AED', name: 'Netflix' }, { t: { id: 'c', date: '2026-11-01', amount: -79.99 }, cur: 'AED', name: 'Claude' }];
  const h = paidBy({ name: 'Claude Pro Plan', amt: 79.99, cur: 'AED', date: '2026-12-29' }, r); console.assert(h.length === 1 && h[0].t.id === 'a', 'paidBy'); }
const addReminders =(src, fn) => { if (!REM.some(r => r[0] === src)) REM.push([src, fn]); };
// the same reminder keeps its key when amounts change or are hidden: numbers and •• don't count
const remKey = x => x.src + ':' + hashId(x.date + String(x.what).replace(/[\d•.,]+/g, ''));
// each source's kind of payment, so every reminder gets its category's icon tile, never a letter
const REM_CAT = { sims: 'mobile', subs: 'subs', cards: 'ccpay', banks: 'bills', tabby: 'bnpl', passes: 'gov', watch: 'received', india: 'bills' };
function reminders(days = 45) {
  const out = [], seen = new Set(), st = settings.remState || {}, t = iso(today());
  for (const [src, fn] of REM) {
    let L = []; try { L = fn(days) || []; } catch (e) { console.warn('reminders', src, e); }
    for (const x of L) {
      if (x.paid || x.info) continue;
      const r = { ...x, src, cat: x.cat || (x.income ? 'received' : REM_CAT[src] || 'bills') }; r.key = remKey(r); if (seen.has(r.key)) continue; seen.add(r.key);
      if (!r.income && r.late == null && x.date && x.date < t) r.late = true; // one rule for every source: a date gone by and still to do is overdue
      const s = st[r.key]; if (s && (s.done || (s.later && s.later > t))) continue;
      out.push(r);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
// Done: paid or handled, gone for good. Later: back tomorrow. Marks for dates long past are dropped.
function remMark(key, how) {
  const x = reminders(400).find(r => r.key === key); if (!x) return;
  const S = (settings.remState ||= {}), cut = iso(new Date(Date.now() - 60 * 864e5)), tm = new Date(today()); tm.setDate(tm.getDate() + 1);
  for (const k of Object.keys(S)) if (S[k].d < cut) delete S[k];
  S[key] = how === 'done' ? { done: 1, d: x.date } : { later: iso(tm), d: x.date };
  // Done means paid, everywhere: the feature that made the reminder records it its own way (a plan instalment, a
  // subscription's month), so EMIs, Subscriptions, Coming up and Notifications all show the same thing
  if (how === 'done' && typeof x.onDone === 'function') x.onDone();
  hNote = `${how === 'done' ? 'Done' : 'Later'} · ${x.what}`; recordChange(); persist([], true); renderAll();
}
addReminders('cards', upcomingList); addReminders('banks', bankDue); addReminders('india', inDue);
// Coming up = money you'll pay: not salary or money coming to you, not an expiry date with nothing to pay
const toPay = () => reminders(45).filter(x => !x.income && +x.amt > 0);
const daysTo = x => Math.round((pd(x.date) - today()) / 864e5);
const dueSoon = () => toPay().filter(x => x.late || daysTo(x) <= remDays());
// Done / Later on any reminder: one handler for every source
document.addEventListener('click', e => { const b = e.target.closest('[data-remdone],[data-remlater]'); if (b) remMark(b.dataset.remdone || b.dataset.remlater, b.dataset.remdone ? 'done' : 'later'); });
function renderReminders() {
  const u = toPay();
  const groups = [['Overdue', x => x.late], ['Next 7 days', x => !x.late && daysTo(x) <= 7], ['Later', x => !x.late && daysTo(x) > 7]];
  const asks = planAsks.length ? `<h3 class="gh">Check</h3><div class="card list">${planAsks.map(a => `<div class="item rem-i">${planAskRow(a, true)}</div>`).join('')}</div>` : '';
  const paid = planPaidRecent(30), paidL = paid.length ? `<h3 class="gh">Paid</h3><div class="card list">${paid.map(x => `<div class="item rem-i"><span class="rem-t"><b>${esc(x.p.prov)} – ${esc(x.p.name)} (${x.i + 1}/${x.p.n})</b><span>${x.full ? 'Paid' : 'Part paid'} ${nice(x.date)} · ${esc(x.ts.map(t => t.src ? srcName(t.src) : 'Cash').filter((v, k, a) => a.indexOf(v) === k).join(', '))}</span></span><span class="rem-amt">${ui.money(x.amt, 'AED')}</span></div>`).join('')}</div>` : '';
  $('remList').innerHTML = asks + (u.length ? groups.map(([h, f]) => { const g = u.filter(f); return g.length ? `<h3 class="gh">${h}</h3><div class="card list">${g.map(x => `<div class="item rem-i"><span class="rem-t"><b>${x.cur === 'INR' ? '🇮🇳 ' : ''}${esc(x.what)}</b><span><span class="${x.late ? 'neg' : ''}">${x.late ? 'Overdue' : daysTo(x) === 0 ? 'Today' : nice(x.date)}</span>${x.amt == null ? '' : ` · <span class="${x.income ? 'pos' : ''}">${x.income ? '+' : ''}${ui.money(x.amt, x.cur || 'AED')}</span>`}</span></span><span class="rem-acts"><button type="button" class="rem-ic" data-remdone="${esc(x.key)}" aria-label="Done: ${esc(x.what)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-check"/></svg></button><button type="button" class="rem-ic" data-remlater="${esc(x.key)}" aria-label="Later: ${esc(x.what)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-clock"/></svg></button></span></div>`).join('')}</div>` : ''; }).join('')
    : '<h3 class="gh">Due soon</h3><div class="card"><p class="empty">Nothing to pay in the next 45 days.</p></div>') + paidL;
  $('remDays').value = String(remDays());
  const n = dueSoon().length;
  $('badge').textContent = n; $('badge').classList.toggle('hide', !n); $('hubBadge').classList.toggle('hide', !n);
  $('remCal').disabled = !u.some(x => !x.late);
}
// shortcut: lines are not folded at 75 bytes as RFC 5545 asks; iOS Calendar accepts them. Fold if another calendar app rejects the file.
function icsFile(items, days) {
  const e = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const alarm = (trig, what) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${e(what)}`, `TRIGGER:${trig}`, 'END:VALARM'];
  const ev = items.map(x => { const d = x.date.replace(/-/g, ''), what = x.income ? `${x.what} – ${amtTxt(x)}` : `Pay ${amtTxt(x)} – ${x.what}`;
    return ['BEGIN:VEVENT', `UID:${hashId(x.date + x.what)}@salary-cards`, `DTSTAMP:${stamp}`, `DTSTART:${d}T100000`, `DTEND:${d}T101500`, `SUMMARY:${e(what)}`, ...alarm(`-P${days}D`, what), ...alarm('-PT1H', what), 'END:VEVENT'].join('\r\n'); });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pocket//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
{ const t = icsFile([{ date: '2026-12-25', what: 'a, b;', amt: 10 }], 3); console.assert(t.includes('DTSTART:20261225T100000') && t.includes('SUMMARY:Pay AED 10.00 – a\\, b\\;\r\nBEGIN:VALARM') && t.includes('TRIGGER:-P3D'), 'ics file check failed'); }
$('remDays').addEventListener('change', e => { settings.remindDays = +e.target.value; persist([], true); renderReminders(); });
const remUid = x => hashId(x.date + x.what);
const markAdded = items => { const A = (settings.remAdded ||= {}); const cut = iso(new Date(Date.now() - 60 * 864e5)); for (const k of Object.keys(A)) if (A[k] < cut) delete A[k]; for (const x of items) A[remUid(x)] = x.date; persist([], true); };
const notAdded = () => toPay().filter(x => !x.late && !x.income && !(settings.remAdded || {})[remUid(x)]);
async function addToCalendar(items) {
  const name = 'pocket-reminders.ics', data = icsFile(items, remDays());
  if (!dl) { const r = await saveFile(name, data, 'text/calendar'); if (r === 'cancelled') return false; markAdded(items); return true; }
  try { await dl.save({ filename: name, data }); markAdded(items); return true; } catch (er) { return false; }
}
$('remCal').addEventListener('click', async () => {
  const items = toPay().filter(x => !x.late);
  markAdded(items);
  const note = $('remNote');
  if (!dl) { const r = await saveFile('pocket-reminders.ics', icsFile(items, remDays()), 'text/calendar'); if (r !== 'cancelled') note.textContent = `${items.length} reminder${items.length === 1 ? '' : 's'} ready. Open the file and tap Add All to put them in Calendar.`; return; }
  try { await dl.save({ filename: 'pocket-reminders.ics', data: icsFile(items, remDays()) }); note.textContent = `${items.length} reminder${items.length === 1 ? '' : 's'} ready. Open the file and tap Add All to put them in Calendar.`; }
  catch (er) { note.textContent = 'The calendar file wasn\'t saved. Tap the button again and allow the download.'; }
});
function openToast() {
  if (toastShown) return;
  try { if (localStorage.getItem('sc.duetoast') === '0') return; } catch (e) {}
  const s = dueSoon(); if (!s.length) return;
  toastShown = true;
  $('toastT').textContent = s.length === 1 ? s[0].what : `${s.length} payments due soon`;
  const sa = s.filter(x => x.cur !== 'INR' && !x.income).reduce((a, x) => a + x.amt, 0), si = s.filter(x => x.cur === 'INR' && !x.income).reduce((a, x) => a + x.amt, 0);
  $('toastB').textContent = s.length === 1 ? `${s[0].late ? 'Overdue' : 'Due ' + nice(s[0].date)} · ${amtTxt(s[0])}` : `Next ${s[0].late ? 'overdue' : 'on ' + nice(s[0].date)} · ${[sa ? MH(sa, 'AED') : '', si ? MH(si, 'INR', 0) : ''].filter(Boolean).join(' + ')} in total`;
  setTimeout(() => $('toast').classList.add('on'), 400);
  setTimeout(() => $('toast').classList.remove('on'), 7000);
}
window.claude?.use?.('downloads').then(d => { dl = d; }).catch(() => {});
/* ---------- backup (iPhone build) ---------- */
async function saveFile(name, text, type) {
  const file = new File([text], name, { type });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; } }
  catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'saved';
}
// the card numbers (encrypted, as the vault keeps them) go in the backup too, so a restore brings every card back whole
async function backupText() {
  const ids = [...(settings.passes || []), ...(settings.passGone || [])].filter(p => p.sealed).map(p => p.id);
  let vault = null; if (ids.length && window.__vault) { try { vault = await window.__vault.export(ids); } catch (e) { fault('adding card numbers to the backup', e); } }
  return JSON.stringify({ app: 'salary-cards', v: 2, at: new Date().toISOString(), tx, settings, dom, dtx, ...(vault ? { vault } : {}) });
}
// Password-protected backups: AES-GCM with a key derived from the password (PBKDF2, 310,000 rounds).
// base64 in slices: spreading a whole backup into one call overflows the stack (it did for 1.5 MB of data)
const b64e = u => { const a = new Uint8Array(u); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
// Cloud copies are gzip-compressed (about a sixth of the size, same content); restore reads both kinds.
async function packBackup(text) {
  if (typeof CompressionStream !== 'function') return text;
  const z = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  return JSON.stringify({ app: 'pocket', z: 'gzip', data: b64e(z) });
}
const unpackBackup = o => new Response(new Blob([b64d(o.data)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
async function pwKey(pw, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function sealWith(key, salt, text) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)); return JSON.stringify({ app: 'pocket', enc: 'aes-gcm-pbkdf2-310k', salt: b64e(salt), iv: b64e(iv), data: b64e(ct) }); }
async function sealBackup(text, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return sealWith(await pwKey(pw, salt), salt, text); }
/* The iCloud Drive copy is sealed with a password you set once. Each phone keeps only a key made from it (it can't be read
   back as the password), so the nightly copy is locked without asking each night; Restore asks for the password. The
   account keeps whether one is set (settings.icloudSealed), so a phone without the key skips the copy rather than putting
   an unlocked one in its place. */
const IC_KEY = 'salaryCards.icloudKey';
const icKey = () => devGet(IC_KEY).catch(() => null);
async function icloudSealSet(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); await devPut(IC_KEY, { key: await pwKey(pw, salt), salt: Array.from(salt) }); settings.icloudSealed = true; persist([], true); }
// the copy to put in iCloud Drive: sealed text, the plain text (no password ever set), or false (set, but not on this phone)
async function icloudCopy(text) { const k = await icKey(); if (k && k.key) return sealWith(k.key, new Uint8Array(k.salt), text); return settings.icloudSealed ? false : text; }
async function openBackup(o, pw) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(o.iv) }, await pwKey(pw, b64d(o.salt)), b64d(o.data)); return new TextDecoder().decode(pt); }
function bkMsg(kind, html) { $('bkLog').innerHTML = `<div class="alert ${kind}">${html}</div>`; }
async function restore(text) {
  let o;
  try { o = JSON.parse(String(text).trim()); } catch (e) { bkMsg('', '<b>That isn’t a Pocket backup</b>Copy the whole text again and paste it.'); return; }
  for (let layer = 0; layer < 3 && o && (o.z === 'gzip' || o.enc); layer++) { // packed, sealed, or a packed copy sealed (iCloud Drive)
    if (o.z === 'gzip') { try { o = JSON.parse(await unpackBackup(o)); } catch (e) { bkMsg('', '<b>That backup couldn’t be opened</b>It looks damaged. Try another day’s copy.'); return; } continue; }
    const pw = $('bkPw').value || ((await sheet({ title: 'Backup password', fields: [{ id: 'pw', label: 'Password', type: 'password' }], ok: 'Open' })) || {}).pw;
    if (!pw) { bkMsg('', '<b>Password needed</b>Type the backup password in the Backup password box, then restore again.'); return; }
    try { o = JSON.parse(await openBackup(o, pw)); } catch (e) { bkMsg('', '<b>Wrong password</b>Pocket couldn’t open this backup with that password.'); return; }
  }
  if (!o || !Array.isArray(o.tx) || typeof o.settings !== 'object') { bkMsg('', '<b>That isn’t a Pocket backup</b>The text is missing transactions or settings.'); return; }
  if (mode === 'demo') { window.__guest?.blocked?.(); return; }
  const n = tx.length + dtx.length;
  if (n && !(await ask(`Replace your ${n} transactions with the backup?`, 'Replace', true))) return;
  // every month before and after is saved again, so months the backup doesn't have are emptied in your account too
  const months = new Set(tx.map(t => t.date.slice(0, 7))), dmonths = new Set(dtx.map(t => t.date.slice(0, 7)));
  tx = o.tx.map(x => ({ ...x })); settings = Object.assign(blank(), o.settings);
  if (o.dom) { dom = Object.assign(dblank(), o.dom); dtx = (o.dtx || []).map(x => ({ ...x })); }
  sortTx(); dtx.sort((a, b) => b.date.localeCompare(a.date) || (b.seq || 0) - (a.seq || 0));
  for (const t of tx) months.add(t.date.slice(0, 7)); for (const t of dtx) dmonths.add(t.date.slice(0, 7));
  hNote = 'Restored a backup'; let vnote = '';
  if (o.vault && window.__vault) { try { const v = await window.__vault.import(o.vault); if (v === 'other') vnote = ' Card numbers from this backup were made with another wallet password, so they weren’t added.'; } catch (e) { fault('restoring card numbers', e); } }
  persist([...months], true); dpersist([...dmonths], !!o.dom); clearTimeout(saveTimer); await flush();
  renderAll();
  bkMsg('ok', `<b>Restored</b>${o.tx.length} UAE transactions${o.dom ? `, ${dtx.length} Indian bank transactions, ${dom.accounts.length} Indian account${dom.accounts.length === 1 ? '' : 's'}` : ' (your Indian bank data was kept – this backup had none)'}.${esc(vnote)}`);
  $('bkText').value = '';
}
$('bkSave').addEventListener('click', async () => {
  const name = `pocket-backup-${iso(new Date())}.json`;
  const pw = $('bkPw').value;
  if (pw && pw.length < 8) { bkMsg('', '<b>Use a longer password</b>At least 8 characters, so the backup is hard to guess.'); return; }
  const text = await backupText(), r = await saveFile(name, pw ? await sealBackup(text, pw) : text, 'application/json');
  if (r === 'cancelled') return;
  settings.lastBackup = iso(new Date()); persist([], true); renderBackupInfo();
  bkMsg('ok', (pw ? '' : '<b>Saved without a password.</b> Anyone with the file can read it. ') + (r === 'shared' ? '<b>Backup ready</b>Choose “Save to Files” to keep it in iCloud Drive or on the iPhone.' : `<b>Backup saved</b>${esc(name)}`));
});
$('bkOpen').addEventListener('click', () => $('bkPick').click());
$('bkPick').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(await f.text()); });
$('bkPaste').addEventListener('click', () => restore($('bkText').value));
/* ---------- Automatic backups ---------- */
let abBusy = false;
async function autoBackup(why) {
  const B = window.__auth && window.__auth.backups; if (!B || !B.ready() || abBusy) return;
  const day = iso(new Date()), hm = new Date().toTimeString().slice(0, 5);
  if (why !== 'now' && why !== 'upload') { try { if (localStorage.getItem('sc.bkday') === day) return; } catch (e) {} }
  abBusy = true; // set before the wait, so a second backup can't start alongside
  let plain; try { plain = await backupText(); } catch (e) { abBusy = false; throw e; } // captured now, before anything changes
  try {
    const text = await packBackup(plain);
    const r = await B.save(text, why === 'upload' ? `${day} ${hm} before upload` : why === 'now' ? `${day} ${hm}` : day, await icloudCopy(text));
    if (r && r.ok) { try { localStorage.setItem('sc.bkday', day); } catch (e) {} paintAb(r.list); }
  } catch (e) { $('abLog').innerHTML = `<div class="alert">Backup didn’t save (${esc(e.code || e.message || 'error')}). It will try again later.</div>`; }
  abBusy = false;
}
// whether the iCloud Drive copy is locked, said plainly, with the way to lock it
async function paintIcSeal() {
  const el = $('abIcSeal'); if (!el) return; const k = await icKey();
  el.textContent = k && k.key ? 'Locked with your password. Restore asks for it.' : settings.icloudSealed ? 'Locked, but this phone doesn’t have the password yet, so it doesn’t send the copy. Set it here too.' : 'Not locked: anyone with your link can read the copy. Set a password to lock it.';
  $('abIcPw').textContent = k && k.key ? 'Change the password' : 'Set a password';
}
$('abIcPw').addEventListener('click', async () => {
  const v = await sheet({ title: 'Password for the iCloud copy', text: 'Restore will ask for it. Pocket can’t show it to you again, so keep it somewhere safe.', ok: 'Lock the copy',
    fields: [{ id: 'a', label: 'Password', type: 'password' }, { id: 'b', label: 'Again', type: 'password' }] });
  if (!v) return;
  if ((v.a || '').length < 8) { $('abLog').innerHTML = '<div class="alert">Use at least 8 characters.</div>'; return; }
  if (v.a !== v.b) { $('abLog').innerHTML = '<div class="alert">The two passwords aren’t the same.</div>'; return; }
  await icloudSealSet(v.a); await paintIcSeal(); await autoBackup('now'); // the copy in iCloud Drive is replaced by a locked one tonight
});
function paintAb(list) {
  paintIcSeal();
  if (!list) return;
  const last = list[0];
  $('abInfo').textContent = last ? `On · last ${nice(last.d.slice(0, 10))}${last.d.length > 10 ? ' ' + last.d.slice(11, 16) : ''} · ${list.length} kept` : 'On · none yet';
  if ($('setBkV')) $('setBkV').textContent = last ? `Last ${nice(last.d.slice(0, 10))}` : 'Automatic, every day';
  $('abDays').innerHTML = list.map(x => `<div class="mrow"><span class="mt"><b>${nice(x.d.slice(0, 10))}${x.d.length > 10 ? ' · ' + esc(x.d.slice(11)) : ''}</b></span><button type="button" class="ghost small" data-abget="${esc(x.d)}">Restore</button></div>`).join('') || '<p class="sub">No backups yet.</p>';
}
$('abNow').addEventListener('click', async () => { $('abNow').disabled = true; await autoBackup('now'); $('abNow').disabled = false; window.fxOk && window.fxOk($('abNow'), 'Saved'); });
$('abList').addEventListener('click', async () => { const B = window.__auth && window.__auth.backups; if (!B) return; paintAb(await B.list()); $('abDays').classList.toggle('hide'); });
$('abUrl').addEventListener('click', async e => { const B = window.__auth && window.__auth.backups; const u = B && await B.icloudUrl(); if (!u) { $('abLog').innerHTML = '<div class="alert">Sign in first.</div>'; return; } try { await navigator.clipboard.writeText(u); window.fxOk && window.fxOk(e.target, 'Copied'); } catch (er) { $('abLog').innerHTML = `<div class="alert"><b>Copy this link</b>${esc(u)}</div>`; } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-abget]'); if (!b) return;
  const B = window.__auth && window.__auth.backups; if (!B) return;
  if (!(await ask(`Go back to ${b.dataset.abget}?`, 'Go back', false, 'Today’s data is saved first, so you can undo.'))) return;
  await autoBackup('now');
  const text = await B.get(b.dataset.abget); if (!text) { $('abLog').innerHTML = '<div class="alert">That backup couldn’t be opened.</div>'; return; }
  await restore(text); paintAb(await B.list());
});
// once a day when Pocket opens or comes back, and every 3 hours while open
setTimeout(() => autoBackup('daily'), 9000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => autoBackup('daily'), 3000); });
setInterval(() => autoBackup('daily'), 3 * 3600e3);
setTimeout(async () => { const B = window.__auth && window.__auth.backups; if (B && B.ready()) paintAb(await B.list()); }, 10000);
function renderBackupInfo() {
  const lb = settings.lastBackup;
  if ($('pvData')) $('pvData').textContent = mode === 'cloud' ? 'On · every device' : 'This iPhone only';
  $('backupInfo').textContent = (mode === 'cloud' ? 'Your data syncs to your account. A backup file is an extra copy you control. ' : 'Your data is saved on this device. ') + (lb ? `Last backup: ${nice(lb)}.` : 'No backup file yet.');
}
function paintHide() { const on = document.documentElement.classList.contains('hideamt'); document.querySelectorAll('[data-hidesw]').forEach(x => { x.checked = on; }); for (const u of document.querySelectorAll('#hideAmt use, [data-eye] use')) u.setAttribute('href', on ? '#i-eyeoff' : '#i-eye'); }
function toggleHide() { const on = document.documentElement.classList.toggle('hideamt'); try { localStorage.setItem('sc.hide', on ? '1' : '0'); } catch (e) {} renderAll(); paintHide(); }
$('hideAmt').addEventListener('click', toggleHide);
{ const L = (window.__i18n || {}).lang || 'en';
  document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === L));
  if ($('setLangV')) { $('setLangV').textContent = ((window.__i18n || {}).LANGS || {})[L] || 'English'; $('setLangV').setAttribute('data-noi18n', ''); }
  $('langList').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (!b || b.dataset.lang === L) return; try { localStorage.setItem('sc.lang', b.dataset.lang); } catch (er) {} location.reload(); }); }
document.addEventListener('change', e => { const x = e.target.closest('[data-hidesw]'); if (x && x.checked !== document.documentElement.classList.contains('hideamt')) toggleHide(); });
$('nfToast').checked = (() => { try { return localStorage.getItem('sc.duetoast') !== '0'; } catch (e) { return true; } })();
$('nfToast').addEventListener('change', () => { try { localStorage.setItem('sc.duetoast', $('nfToast').checked ? '1' : '0'); } catch (e) {} });
document.addEventListener('click', e => { const b = e.target.closest('[data-eye]'); if (!b) return; e.preventDefault(); e.stopPropagation(); toggleHide(); }, true);
window.__paintHide = paintHide;
paintHide();
$('hubSearch').addEventListener('submit', e => { e.preventDefault(); const q = $('hubQ').value.trim(); if (window.__core.openActivity) { window.__core.openActivity('all', '', { q }); $('hubQ').value = ''; return; } $('actQ').value = q; show('activity'); $('hubQ').blur(); });
/* ---------- quick add (Back Tap shortcut opens …/?add=1&amt=25&note=Lunch&where=uae) ---------- */
let qkWhere = 'uae';
let qkPay = 'cash';
// Only accounts you've added and kept open
const wOpen = id => { const w = settings.world; return !(w && w.closed && w.closed[id]); };
const payOpts = w => w === 'india' ? dom.accounts.filter(a => wOpen('in:' + a.id)).map(a => [a.id, a.nick || placeName(a.bank, 'savings', acctProduct(a.type))]).concat(wOpen('cash:IN') ? [['cash', placeName('', 'cash')]] : [])
  : w !== 'uae' && window.__core.worldPayOpts ? window.__core.worldPayOpts(w)
  : [['cash', placeName('', 'cash')]].filter(() => wOpen('cash:AE')).concat(settings.cards.filter(c => wOpen('card:' + (c.last4 || ''))).map(c => ['card:' + c.last4, placeName('Emirates NBD', 'card') + (settings.cards.length > 1 ? ' · ending ' + c.last4 : '')]), wOpen('bnpl:AE:Tabby') && ((settings.tabby && (settings.tabby.tx || []).length) || (dom.wallet || {}).tbLimit != null || (dom.wallet || {}).tbAvail != null) ? [['tabby', placeName('Tabby', 'card')]] : [], tx.some(t => !t.onCard && t.src !== 'Manual') && wOpen('enbd-acct') ? [['acct', placeName('Emirates NBD', 'current')]] : [], window.__core.worldPayOpts ? window.__core.worldPayOpts('AE').filter(o => o[0].startsWith('bank:')) : []);
// a payment place saved before each card had its own value ('card') is the first card
const payVal = v => v === 'card' && settings.cards[0] ? 'card:' + settings.cards[0].last4 : v;
const whereList = () => { const C2 = window.__core, L = C2.worldCountries ? C2.worldCountries() : ['AE', 'IN']; return (L.length ? L : C2.myCountries ? C2.myCountries().slice(0, 1) : ['AE']).map(c => c === 'AE' ? 'uae' : c === 'IN' ? 'india' : c); };
const whereLabel = w => { const C2 = window.__core, c = w === 'uae' ? 'AE' : w === 'india' ? 'IN' : w; return `${C2.worldFlag ? C2.worldFlag(c) : ''} ${countryName(c)}`; };
const payKey = w => 'sc.qkpay.' + w;
function paintPay() {
  const rank = id => /^cash/.test(id) ? 0 : /^card/.test(id) ? 2 : /tabby|tamara/i.test(id) ? 3 : 1, o = payOpts(qkWhere).map((x, i) => [x, i]).sort((a, b) => rank(a[0][0]) - rank(b[0][0]) || a[1] - b[1]).map(x => x[0]);
  if (!o.some(x => x[0] === qkPay)) { let r = ''; try { r = payVal(localStorage.getItem(payKey(qkWhere)) || ''); } catch (e) {} qkPay = o.some(x => x[0] === r) ? r : 'cash'; }
  $('qkPay').innerHTML = o.map(([id, n]) => `<button type="button" role="radio" data-pay="${esc(id)}" aria-checked="${id === qkPay}">${esc(n)}</button>`).join('');
  $('qkPayL').textContent = $('qkIn').checked ? 'Money went into' : 'Paid with';
  document.querySelectorAll('[data-qkdir]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.qkdir === 'in') === $('qkIn').checked)));
}
function paintWhere() {
  const L = whereList(); if (!L.includes(qkWhere)) qkWhere = L[0];
  const box = $('qkWhereBox'), sig = L.join('|');
  if (L.length < 2) { box.innerHTML = `<span class="acc-one">${whereLabel(L[0])}</span>`; box.dataset.sig = sig; }
  else if (box.dataset.sig !== sig || !box.querySelector('.gsw')) { box.dataset.sig = sig; box.innerHTML = window.__core.gsw ? window.__core.gsw(L.map(w => ({ v: w, label: whereLabel(w) })), qkWhere, 'data-where') : L.map(w => `<button type="button" data-where="${w}">${whereLabel(w)}</button>`).join(''); }
  else { const bs = [...box.querySelectorAll('[data-where]')], i = bs.findIndex(b => b.dataset.where === qkWhere); box.querySelector('.gsw').style.setProperty('--i', i); bs.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); }
  qkPay = ''; paintPay();
}
$('qkWhereBox').addEventListener('click', e => { const b = e.target.closest('[data-where]'); if (b) { qkWhere = b.dataset.where; paintWhere(); } });
$('qkPay').addEventListener('click', e => { const b = e.target.closest('[data-pay]'); if (b) { qkPay = b.dataset.pay; paintPay(); } });
$('qkIn').addEventListener('change', paintPay);
document.addEventListener('click', e => { const b = e.target.closest('[data-qkdir]'); if (!b) return; $('qkIn').checked = b.dataset.qkdir === 'in'; paintPay(); });
// type a name you've used before and the + sheet picks where it was paid from, any country
$('qkNote').addEventListener('change', () => {
  const C2 = window.__core, q = $('qkNote').value.trim().toLowerCase(); if (q.length < 3 || !C2.actItems) return;
  const x = C2.actItems().filter(y => String(y.t || '').toLowerCase().startsWith(q) && y.acct).sort((a, b) => b.d.localeCompare(a.d))[0]; if (!x) return;
  const A = C2.account ? C2.account(x.acct) : null, c = A ? A.country : x.acct.startsWith('cash:') ? x.acct.slice(5) : '', w = c === 'AE' ? 'uae' : c === 'IN' ? 'india' : c;
  const pay = { 'enbd-acct': 'acct', 'bnpl:AE:Tabby': 'tabby', 'cash:AE': 'cash', 'cash:IN': 'cash' }[x.acct] || (x.acct.startsWith('in:') ? x.acct.slice(3) : x.acct);
  if (whereList().includes(w) && w !== qkWhere) { qkWhere = w; paintWhere(); }
  if (payOpts(qkWhere).some(o => o[0] === pay)) { qkPay = pay; paintPay(); }
  $('qkIn').checked = x.a > 0; paintPay();
});
function quickSave(amt, note, where, inc, opt = {}) {
  amt = parseFloat(String(amt).replace(/[^\d.]/g, '')); note = String(note || '').trim();
  if (!(amt > 0)) return 'Type an amount.';
  if (!note) return 'Say what it was for.';
  const date = opt.date || iso(new Date()), id = opt.id;
  let pay = opt.pay || 'cash'; if (pay === 'card' && !opt.card) pay = payVal(pay); // an SMS says its own card number
  const chosen = pay; // remembered as the place you last used
  if (pay.startsWith('card:')) { opt = { ...opt, card: pay.slice(5) }; pay = 'card'; } // the card it was paid with
  if (where === 'uae' && pay.startsWith('bank:')) where = 'AE'; // a UAE bank you added: its own ledger, like any country's
  if (where !== 'india' && where !== 'uae') { const r = window.__core.worldAdd ? window.__core.worldAdd(amt, note, where, inc, pay === 'cash' ? 'cash:' + where : pay, { id, date }) : 'Not ready yet.'; if (r) return r; }
  else if (where === 'india') { const r = window.__core.addDom && window.__core.addDom(amt, note, inc, { id, date, acct: pay, sms: opt.sms, smsT: opt.smsT, at: opt.at, atGuess: opt.atGuess, via: opt.via, force: opt.force }); if (r) return r; }
  else if (pay === 'tabby') {
    // Tabby Card: straight onto the Tabby bill (a refund if it's money in)
    const d = describe(note.toUpperCase(), -amt);
    if (!settings.tabby) settings.tabby = { stmts: {}, tx: [] }; settings.tabby.tx ||= [];
    settings.tabby.tx.push({ id: id || 'tb' + Date.now().toString(36), date, mer: note, amt, cat: d.cat === 'transfer' ? 'other' : d.cat, refund: inc || undefined, at: opt.at || Date.now(), ...(opt.sms ? { sms: true, ...(opt.smsT ? { smsT: opt.smsT } : {}), ...(opt.atGuess ? { atGuess: 1 } : {}) } : {}) });
    persist([], true); renderAll();
  } else {
    // Cash, or an Emirates NBD card/account entry held until the statement shows it
    const amount = inc ? amt : -amt, d = describe(note.toUpperCase(), amount);
    const kind = opt.sms ? 'sms' : opt.via ? 'sc' : 'hand', eid = id || 'm' + Date.now().toString(36);
    // Already in Pocket? (the statement/export row, or the same purchase from SMS, a shortcut or typed in) – then fold it in, don't add it twice
    const e = { id: eid, cat: d.cat, amount, date, paid: pay, card: pay === 'card' ? (opt.card || '') : '', kinds: new Set([kind]), wild: kind === 'sc' && pay === 'cash' && !opt.payChosen, desc: kind === 'sms' ? '' : note, at: Date.now() };
    const same = !opt.force && findSame(e);
    if (same) {
      absorb(same, e); sortTx(); persist([same.date.slice(0, 7)], true); renderAll();
      lastFold = { t: same.id, e: { ...e, kinds: [...e.kinds], note, inc, cat: d.cat } };
      $('toastT').textContent = `Already in Pocket: ${MH(amt, 'AED')}`;
      $('toastB').textContent = `Matched with ${same.src === 'Manual' ? (kindsOf(same).has('sms') && kind !== 'sms' ? 'the bank SMS' : kindsOf(same).has('hand') ? 'what you typed' : 'your shortcut') : same.fromExport ? 'the ENBD app export' : 'the statement'} (${same.label || same.desc}, ${nice(same.date)}), counted once. Tap if it was a separate purchase.`;
      $('toast').dataset.go = 'fold'; $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); if ($('toast').dataset.go === 'fold') $('toast').dataset.go = 'reminders'; }, 7000);
      if (!opt.via) { try { localStorage.setItem(payKey(where), chosen); } catch (er) {} }
      return '';
    }
    tx.push({ kind, ...(opt.force ? { sep: true } : {}), id: eid, at: opt.at || Date.now(), date, desc: note, amount, balance: null, src: 'Manual', paid: pay, ...(opt.sms ? { sms: true, ...(opt.smsT ? { smsT: opt.smsT } : {}), ...(opt.atGuess ? { atGuess: 1 } : {}) } : {}), ...(opt.payChosen ? { payChosen: true } : {}), label: note, note: '', card: pay === 'card' ? (opt.card || '') : '', key: note.toUpperCase(), cat: d.cat === 'transfer' ? 'other' : d.cat });
    sortTx(); persist([date.slice(0, 7)]); renderAll();
  }
  if (!opt.via) { try { localStorage.setItem(payKey(where), chosen); } catch (e) {} }
  $('toastT').textContent = `${opt.via ? 'From your shortcut: ' : 'Added '}${where === 'india' ? '₹' : where === 'uae' ? 'AED ' : ((window.__core.worldCurOf && window.__core.worldCurOf(where)) || '') + ' '}${fmtH(amt)}`;
  $('toastB').textContent = `${note} · ${inc ? 'money in' : 'spent'} ${date === iso(new Date()) ? 'today' : nice(date)}`;
  $('toast').dataset.go = 'activity';
  $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); $('toast').dataset.go = 'reminders'; }, 4000);
  return '';
}
function openQuick(p) {
  qkWhere = p && p.where === 'india' ? 'india' : p && p.where && /^[A-Z]{2}$/.test(p.where) ? p.where : 'uae'; $('qkIn').checked = !!(p && p.inc && p.inc !== '0'); paintWhere(); if (p && p.pay) p = { ...p, pay: payVal(p.pay) }; if (p && p.pay && payOpts(qkWhere).some(x => x[0] === p.pay)) { qkPay = p.pay; paintPay(); }
  $('qkAmt').value = p && p.amt || ''; $('qkNote').value = p && p.note || ''; $('qkIn').checked = !!(p && p.inc && p.inc !== '0'); $('qkMsg').textContent = '';
  // opened from an account's own page: that account is fixed, so only the amount and what for are asked
  const lock = !!(p && p.lock && p.pay && qkPay === p.pay), acc = lock && payOpts(qkWhere).find(x => x[0] === qkPay);
  $('qkPayRow').hidden = $('qkWhereRow').hidden = lock;
  $('qkTop').innerHTML = acc ? formTop.account({ name: acc[1], sub: whereLabel(qkWhere).trim() }) : '';
  delete $('quickForm').dataset.busy; $('quickDlg').showModal(); setTimeout(() => ($('qkAmt').value ? $('qkNote') : $('qkAmt')).focus(), 60);
}
$('quickForm').addEventListener('submit', e => {
  if (e.submitter && e.submitter.value !== 'save') return;
  // one tap adds one payment: a second tap while "Added" plays is ignored (the lock lifts when the sheet opens again)
  if ($('quickForm').dataset.busy) { e.preventDefault(); return; }
  const err = quickSave($('qkAmt').value, $('qkNote').value, qkWhere, $('qkIn').checked, { pay: qkPay });
  if (err) { e.preventDefault(); $('qkMsg').textContent = err; return; }
  $('quickForm').dataset.busy = '1';
  if (window.fxOk && !matchMedia('(prefers-reduced-motion: reduce)').matches) { e.preventDefault(); window.fxOk($('qkSave'), 'Added', 700); setTimeout(() => $('quickDlg').close(), 520); }
});
// Called by auth.js once the app is unlocked (signed in, or sign-in switched off).
function processPending() {
  if ($('quickDlg').open || !$('auth').hidden || ['authwait', 'applock'].some(c => document.documentElement.classList.contains(c))) return;
  let p = null; try { p = JSON.parse(localStorage.getItem('sc.pending') || 'null'); localStorage.removeItem('sc.pending'); } catch (e) {}
  if (!p || Date.now() - (p.at || 0) > 10 * 60 * 1000) return;
  show('hub');
  if (p.amt && p.note) { const err = quickSave(p.amt, p.note, p.where === 'india' ? 'india' : 'uae', p.inc && p.inc !== '0'); if (err) openQuick(p); }
  else openQuick(p);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(processPending, 200); });
addEventListener('pageshow', () => setTimeout(processPending, 300));
/* ---------- Voice: "40 dirhams taxi, card" fills the + sheet ---------- */
// The first amount in a line of text: "1,250" and "1,250.50" are thousands (1250, 1250.5); "12,5" or "12,50" is a decimal comma.
function amtIn(s) {
  const m = String(s || '').match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?(?!\d)|\d+(?:[.,]\d+)?/); if (!m) return null;
  const t = m[0], v = parseFloat(/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.'));
  return isFinite(v) ? { t, v } : null;
}
function parseSpoken(t) {
  const s = ' ' + t.toLowerCase().replace(/(\d),(?=\d)|,/g, (m, d) => d ? m : ' ') + ' '; // commas inside a number stay
  const num = amtIn(s), amt = num ? num.v : null;
  const india = /\b(rupees?|rs|inr|india)\b/.test(s);
  const inc = /\b(received|got paid|salary|income|refund|money in)\b/.test(s);
  const pay = /\btabby\b/.test(s) ? 'tabby' : /\b(credit card|card)\b/.test(s) ? 'card' : /\b(account|debit)\b/.test(s) ? 'acct' : /\bcash\b/.test(s) ? 'cash' : null;
  const note = (num ? t.replace(num.t, ' ') : t).replace(/\b(aed|dirhams?|dhs?|rupees?|rs|inr|on|with|by|using|paid|spent|for|from|my|the|tabby card|tabby|credit card|debit card|card|cash|account|in india|india|received|money in)\b/gi, ' ').replace(/[,.;:!?]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { amt, india, inc, pay, note: note ? note[0].toUpperCase() + note.slice(1) : '' };
}
let rec = null;
$('qkMic').addEventListener('click', () => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (rec) { rec.stop(); return; }
  if (!SR) { $('qkNote').focus(); $('qkHeard').textContent = 'Tap the microphone on your keyboard and say it, e.g. “40 dirhams taxi, card”.'; return; }
  rec = new SR(); rec.lang = 'en-AE'; rec.interimResults = true; rec.maxAlternatives = 1;
  $('qkMic').classList.add('on'); $('qkHeard').textContent = 'Listening… say e.g. “40 dirhams taxi, card”';
  let last = '';
  rec.onresult = ev => { last = [...ev.results].map(r => r[0].transcript).join(' '); $('qkHeard').textContent = '“' + last + '”'; };
  rec.onerror = ev => { $('qkHeard').textContent = ev.error === 'not-allowed' ? 'Allow the microphone for Pocket in iPhone Settings, or use the keyboard mic.' : 'Didn’t catch that – try again.'; };
  rec.onend = () => {
    $('qkMic').classList.remove('on'); rec = null; if (!last) return;
    const p = parseSpoken(last);
    if (p.amt) $('qkAmt').value = p.amt;
    if (p.note) $('qkNote').value = p.note;
    if (p.india !== (qkWhere === 'india')) { qkWhere = p.india ? 'india' : 'uae'; paintWhere(); }
    $('qkIn').checked = p.inc;
    if (p.pay && payOpts(qkWhere).some(x => x[0] === payVal(p.pay))) qkPay = payVal(p.pay);
    paintPay();
    $('qkHeard').innerHTML = `Heard “${esc(last)}”. Check and tap <b>Add</b>.`;
  };
  try { rec.start(); } catch (e) { $('qkMic').classList.remove('on'); rec = null; }
});
$('quickDlg').addEventListener('close', () => { $('qkHeard').textContent = ''; if (rec) { try { rec.abort(); } catch (e) {} } });
/* ---------- bank SMS → transactions ---------- */
// Reads a bank text message (Emirates NBD, Indian Bank and most others). Returns null for OTPs, declines, offers and balance-only messages.
// A pay-later app saying a purchase went through ("Your AED 749.00 purchase at Amazon.ae is confirmed").
// Pocket keeps it as a plan waiting for you: you add the number of payments and the amount, then it's counted.
function parsePlanSms(raw) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim(); if (!t) return null;
  if (/\b(OTP|one[- ]time password|verification code|declined|unsuccessful|failed|cancel+ed|refund(?:ed)?|reminder|overdue|due (?:on|today|tomorrow)|you spent|payment (?:received|of .{0,20} received)|thank you for your payment)\b/i.test(t)) return null;
  if (!/\b(purchase|order|payment plan)\b/i.test(t) || !/\b(confirmed|successful|placed|approved|completed)\b/i.test(t)) return null;
  const C2 = window.__core, mine = (C2.worldItems ? C2.worldItems() : []).filter(x => x.cat === 'bnpl'), all = C2.worldBnplNames ? C2.worldBnplNames() : ['Tabby', 'Tamara'];
  const has = n => new RegExp('\\b' + String(n).replace(/\s*\(.*\)$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(t);
  const it = mine.find(x => has(x.name)); let name = it ? it.name : all.find(has) || (/tabby\.ai/i.test(t) ? 'Tabby' : /tamara\.co/i.test(t) ? 'Tamara' : '');
  if (!name) return null; name = name.replace(/\s*\(.*\)$/, '');
  const m = t.match(/\b(AED|SAR|KWD|QAR|BHD|OMR|EGP|JOD|INR|USD|EUR|GBP|AUD|CAD|Rs\.?|₹)\s?([\d,]+(?:\.\d{1,2})?)/i); if (!m) return null;
  const amt = parseFloat(m[2].replace(/,/g, '')); if (!(amt > 0)) return null;
  const cur = m[1].toUpperCase().replace(/^RS\.?$|^₹$/, 'INR');
  const CC = { AED: 'AE', SAR: 'SA', KWD: 'KW', QAR: 'QA', BHD: 'BH', OMR: 'OM', EGP: 'EG', JOD: 'JO', INR: 'IN', USD: 'US', EUR: 'DE', GBP: 'GB', AUD: 'AU', CAD: 'CA' };
  const country = it ? it.country : CC[cur] || 'AE';
  const mm = t.match(/\b(?:at|from|with)\s+([A-Za-z0-9][\w.&' -]{1,40}?)(?=\s+(?:is|was|has|for|of|on)\b|[,!]|\.\s|\.$|$)/);
  let mer = mm ? mm[1].trim() : ''; if (mer.toLowerCase() === name.toLowerCase() || /^(us|your)$/i.test(mer)) mer = '';
  return { plan: true, lender: it ? it.id : `bnpl:${country}:${name}`, lname: name, country, cur, amt, mer: mer || 'Purchase' };
}
function parseSms(raw) {
  const t = String(raw || '').replace(/\s+/g, ' ').trim(); if (!t) return null;
  if (/\b(OTP|one[- ]time password|verification code|do not share|never share|declined|unsuccessful|failed|not processed|reversed? request)\b/i.test(t)) return null;
  if (/\b(T&C|T&Cs|offer|apply now|click|https?:\/\/|win|enjoy|limited time|pre-?approved|eligible for)\b/i.test(t)) return null; // promotions
  // Only your bank's messages: they always name the account or card ("A/c XX1234", "Card ending 1234", "a/c *1234").
  // App, wallet, telecom and reward messages ("Rs. 300 credited") don't, so they're skipped.
  const ACCT = /[xX*•]{2,}\s?\d{2,4}\b|\b(?:a\/c|acct|account|card)\s*(?:no\.?\s*)?(?:ending(?:\s+with|\s+in)?\s*)?[xX*•.]*\s*\d{3,4}\b|\bending(?:\s+with|\s+in)?\s*\d{4}\b/i;
  const tabby = /\btabby card\b/i.test(t); // "You spent AED 17.00 at … Your available Tabby Card limit is now AED 136.81"
  if (!tabby && !ACCT.test(t)) return null;
  if (/\b(wallet|reward points?|points|voucher|coupon|gift card|recharge|data pack|scratch card|lucky|congratulations)\b/i.test(t)) return null;
  const AMT = /(AED|INR|USD|EUR|GBP|SAR|QAR|KWD|OMR|BHD|PKR|LKR|BDT|NPR|PHP|EGP|SGD|MYR|CAD|AUD|Rs\.?|₹)\s?([\d,]+(?:\.\d{1,2})?)|([\d,]+(?:\.\d{1,2})?)\s?(AED|INR|USD|EUR|GBP|SAR|QAR)\b/i;
  const m = t.match(AMT); if (!m) return null;
  let cur = (m[1] || m[4] || '').toUpperCase().replace(/^RS\.?$|^₹$/, 'INR'); const amt = parseFloat((m[2] || m[3]).replace(/,/g, ''));
  if (!(amt > 0)) return null;
  const OUT = /\b(debited|spent|purchase|used|withdrawn|withdrawal|paid|payment of|sent|transferred to|debit(?:ed)? (?:for|of)|transfer of|charged|deducted|POS)\b/i;
  const IN = /\b(credited|received|deposited|refund(?:ed)?|reversal|cashback|salary|credit of)\b/i;
  const io = t.search(OUT), ii = t.search(IN);
  if (io < 0 && ii < 0) return null; // balance updates, offers and so on
  // A payment made INTO a card ("Payment of AED 100.00 towards your Credit Card … was received", "thank you for your payment")
  // lowers what you owe: it's money in for the card, even though the words "payment of" come first.
  const cardPaid = /\b(payment|repayment)\b.{0,60}?\btowards\s+your\s+credit\s+card\b.{0,80}?\breceived\b|\bpayment\s+received\b.{0,60}?\bcredit\s+card\b|\bthank\s+you\s+for\s+your\s+payment\b/i.test(t);
  const inc = cardPaid || (ii >= 0 && (io < 0 || ii < io));
  const l4 = (t.match(/(?:ending(?: with)?|ending in|a\/c(?: no\.?)?|acct|account|card)\s*(?:no\.?\s*)?[x*X•.]*\s*(\d{3,4})\b/i) || t.match(/[xX*•]{2,}(\d{2,4})\b/) || [])[1] || '';
  const card = /credit card|cr\.? limit|available limit|avl\.? limit/i.test(t) ? 'credit' : /debit card|\bcard\b/i.test(t) ? 'debit' : '';
  // Who was paid: the first "at / to / towards / from / by …" that names someone (not an amount like "by Rs.345.00")
  let who = '', cityAfter = false; // "at Digital Dubai, Dubai": the town comes after the comma, so the name keeps its own words
  for (const mm of t.matchAll(/\b(?:at|to|towards|from|by)\s+(?:VPA\s+)?([A-Za-z0-9@&.'\- ]{2,40}?)(?=\s+(?:on|at|for|via|using|ref|txn|upi|avl|available|is|was|has|have|been|with|\d{1,2}[-/]|\.)|[.,;]|$)/gi)) {
    const w = mm[1].trim(); if (!w || /^(rs\.?|inr|aed|usd|₹)\b|^[\d.,]+$|^(mandate|your|a\/c|account|card)\b/i.test(w)) continue; who = w; cityAfter = t[mm.index + mm[0].length] === ','; break;
  }
  // Standing instructions: "towards mandate for AutoPay Bha…" names the biller after "AutoPay"
  const ap = t.match(/\bmandate\s+for\s+(?:auto\s?pay\s+)?([A-Za-z0-9&.'\- ]{2,30}?)(?=\s+on\b|[.,;]|$)/i);
  if (ap) who = 'AutoPay · ' + ap[1].trim();
  who = who.replace(/\s+from\s+(a\/c|acc|account|your).*$/i, '').replace(/^(NEFT|IMPS|RTGS|UPI)\s+from\s+/i, '').replace(cityAfter ? /$^/ : /\s+(DUBAI|ABU DHABI|SHARJAH|AE|ARE|UAE|IN|IND)$/i, '').trim();
  if (/^(your|a\/c|account|card)\b/i.test(who)) who = '';
  const dm = t.match(/\b(\d{1,2})[-/ ](\d{1,2}|[A-Za-z]{3})[-/ ](\d{2,4})\b/); let date = '';
  if (dm) { const mon = isNaN(dm[2]) ? 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(dm[2].toLowerCase()) / 3 + 1 : +dm[2]; let y = +dm[3]; if (y < 100) y += 2000; const d = new Date(y, mon - 1, +dm[1]); if (mon >= 1 && mon <= 12 && !isNaN(d) && Math.abs(d - new Date()) < 400 * 864e5) date = iso(d); }
  const india = cur === 'INR' || /indian bank|\bUPI\b|\bIMPS\b|\bNEFT\b|\bVPA\b/i.test(t);
  if (!cur) cur = india ? 'INR' : 'AED';
  if (cur !== 'AED' && cur !== 'INR') return null; // foreign-currency card spends show up on the statement in AED
  // "Avl Bal Rs.448.00" / "Available balance AED 4,787.42" – the account balance right after this payment (not a card's available limit)
  const bm = t.match(/\b(?:avl\.?|available|avail\.?|a\/c|current|closing|ledger)\s*(?:bal(?:ance)?|bal\.)\s*(?:is|:|-)?\s*(?:Rs\.?|INR|AED|₹)\s?(-?[\d,]+(?:\.\d{1,2})?)(\s*DR\b)?/i); // "Avl Bal- Rs. 39,740.00 CR"
  const bal = bm ? parseFloat(bm[1].replace(/,/g, '')) * (bm[2] ? -1 : 1) : null;
  if (!who && /\bsalary\b/i.test(t)) who = 'Salary';
  // Indian banks write the other side inside the text: "/Tfr/H RAVI KU/Mobile", "credit of A/c XX1234", "by NEFT from X"
  if (!who) { const m = t.match(/\/(?:Tfr|TRF|UPI|IMPS|NEFT)\/([A-Za-z][A-Za-z .&]{2,40}?)\//i) || t.match(/\b(?:to|towards)\s+([A-Z][A-Za-z .&]{2,30}?)\s+(?:on|via|ref|thru|through|UPI)\b/) || t.match(/\b(?:from|by)\s+([A-Z][A-Za-z .&]{2,30}?)\s+(?:on|via|ref|thru|through|-)/);
    if (m && !/^(a\/c|acc|account|your|mobile|net ?banking|upi|neft|imps)\b/i.test(m[1].trim())) who = (inc ? 'From ' : 'To ') + m[1].trim(); }
  if (!who && /credit of a\/c|thru mobile banking|mobile banking/i.test(t)) who = inc ? 'Transfer in' : 'Transfer';
  if (cardPaid) who = 'Card payment';
  if (/telegraphic transfer|\bTT\b|remittance/i.test(t) && (!who || /^issuance/i.test(who))) who = 'Telegraphic transfer';
  if (!inc && /\bdirect ?remit\b/i.test(t)) who = 'DirectRemit'; // "deducted … for issuance of DirectRemit": money sent home
  // "Avl Cr. Limit is AED 62.04" / "Available limit is AED 62.04" – what's left to spend on the credit card
  const lm = t.match(/\b(?:avl\.?|available|avail\.?)\s+(?:[A-Za-z.]+\s+){0,3}?limit\s+(?:is\s+)?(?:now\s+)?(?::\s*)?(?:AED|Rs\.?|INR|₹)?\s?([\d,]+(?:\.\d{1,2})?)/i);
  const avail = lm ? parseFloat(lm[1].replace(/,/g, '')) : null;
  return { tabby, tbAvail: tabby && isFinite(avail) ? avail : null, amt, inc, cur, where: cur === 'INR' ? 'india' : cur === 'AED' || !window.__core.worldCountryOfCur ? 'uae' : (window.__core.worldCountryOfCur(cur) || 'uae'), last4: tabby ? '' : l4, card: tabby ? '' : card, who: who || (inc ? 'Money in' : 'Card / bank payment'), date, bal: isFinite(bal) ? bal : null, avail: !tabby && isFinite(avail) ? avail : null };
}
window.__parseSms = parseSms;
// The bank SMS log lives in your synced data, so iPhone and Mac show the same list (60 newest).
// A log kept on this phone by an older Pocket is taken in once.
function smsLogGet() {
  if (!Array.isArray(settings.smsLog)) { let L = []; try { L = JSON.parse(localStorage.getItem('sc.smslog') || '[]'); } catch (e) {} settings.smsLog = L; }
  return settings.smsLog.slice();
}
function smsLogSet(L) { settings.smsLog = (L || []).slice(0, 60); settingsDirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 800); }
// ONE list of bank SMS for the Bank SMS page and Notifications.
// An SMS shows only while it needs you or waits for its statement; once a statement has the same payment, it leaves the list.
function smsItems(withSkipped) {
  let L = []; try { L = smsLogGet(); } catch (e) {}
  const now = Date.now(), DAY = 864e5, out = [];
  const absHas = (arr, id) => arr.some(t => (t.abs || []).some(a => a.id === id));
  L.forEach((x, i) => {
    if (!x.t || x.t === 'Connection test') return;
    const rid = 'rs' + hashId(x.t.replace(/\s+/g, ' ')), p = parseSms(x.t), pl = !p && parsePlanSms(x.t);
    let st;
    if (x.r === 'twin') st = 'done'; // second SMS about a payment already in
    else if (x.r === 'plan') st = (settings.planDrafts || []).some(d => d.id === rid) ? 'plan' : 'done';
    else if (x.r === 'skipped') st = smsKnown(x.t) ? 'retry' : 'skip';
    else if (x.r !== 'added') st = 'fail';
    else if (absHas(tx, rid) || absHas(dtx, rid)) st = 'done';                        // matched to a statement
    else if (tx.some(t => t.id === rid) || dtx.some(t => t.id === rid)) st = 'wait';  // still waiting for it
    else st = now - x.at < 3 * DAY ? 'added' : 'done';                                 // Tabby, or an older Pocket's entry
    if (st === 'done' || (st === 'skip' && !withSkipped)) return;
    // the same name Activity shows: "Indian Bank · Corner Bakery"
    const ent = tx.find(t => t.id === rid || (t.abs || []).some(a => a.id === rid)) || dtx.find(t => t.id === rid || Object.values(t.mm || {}).includes(rid));
    const where = !p ? '' : p.tabby ? placeName('Tabby', 'card') : p.where === 'india' ? ((a => a ? placeName(a.bank, 'savings', acctProduct(a.type)) : countryName('IN'))(dom.accounts.find(a => holds(a, p.last4)) || dom.accounts[0])) : (p.card === 'credit' || cardOf(p.last4)) ? placeName('Emirates NBD', 'card') : placeName('Emirates NBD', 'current');
    const name = ent ? ent.label || ent.desc : /card \/ bank payment|money in/i.test(p ? p.who : '') ? '' : p ? p.who : '';
    const head = p ? `${where}${name ? ' · ' + name : ''} · ${p.inc ? '+' : '−'}${MH(p.amt, p.cur)}` : pl ? `${pl.lname} plan · ${MH(pl.amt, pl.cur)}` : (x.t.length > 44 ? x.t.slice(0, 45).replace(/\s+\S*$/, '') : x.t); // its first whole words; the message itself is shown below
    out.push({ i, at: x.at, st, head, t: x.t });
  });
  return out;
}
const SMS_ST = { wait: ['•', 'Waiting for statement'], added: ['✓', 'Added'], plan: ['!', 'Plan to confirm'], retry: ['!', 'Not added yet'], fail: ['!', 'Not added'], skip: ['–', 'Skipped · not a bank payment'] };
function smsRow(x) {
  const [ic, lab] = SMS_ST[x.st], when = new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const act = x.st === 'plan' ? `<button type="button" class="ghost small" data-pdraft="rs${hashId(x.t.replace(/\s+/g, ' '))}">Confirm</button>` : x.st === 'retry' || x.st === 'fail' || x.st === 'skip' ? `<button type="button" class="ghost small" data-smsre="${x.i}">Add</button>` : '';
  return `<div class="nf-i sms-i"><span class="nf-ic ${x.st === 'wait' || x.st === 'added' ? 'ok' : x.st === 'skip' ? '' : 'bad'}">${ic}</span><span class="nf-t"><b>${esc(x.head)}</b><span>${lab} · ${when}</span></span>${act}</div>`;
}
function smsStatus() {
  let L = []; try { L = smsLogGet(); } catch (e) {}
  const p = window.__core.smsProblem && window.__core.smsProblem(), last = L.filter(x => x.t && x.t !== 'Connection test').sort((a, b) => (b.at || 0) - (a.at || 0))[0]; // the newest SMS, whatever order the log is in
  if (p) return ['bad', p.t];
  if (!last) return ['', 'Waiting for the first bank SMS'];
  return ['ok', `Working · last SMS ${new Date(last.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`];
}
let smsAll = false;
function paintSmsLog() {
  const box = $('smsLog'); if (!box) return;
  const [k, t] = smsStatus(); $('smsStat').className = 'sms-stat ' + k; $('smsStat').textContent = t;
  const L = smsItems(smsAll);
  box.innerHTML = L.length ? L.map(smsRow).join('') : '<p class="sub" style="margin:0">✓ Nothing waiting</p>';
  if ($('setSmsV')) $('setSmsV').textContent = t;
}
function smsToEntry(sms, opt) {
  const pl = parsePlanSms(sms);
  if (pl) { // kept as a plan waiting for you – nothing is counted until you confirm it
    const D = (settings.planDrafts ||= []), id = opt.id || 'pd' + Date.now().toString(36);
    if (!D.some(x => x.id === id) && !(settings.plans || []).some(x => x.from === id)) D.push({ ...pl, id, date: opt.date || iso(new Date()), at: opt.at || Date.now() });
    persist([], true); renderAll();
    $('toastT').textContent = `New ${pl.lname} plan: ${pl.cur} ${fmtH(pl.amt)}`; $('toastB').textContent = 'Tap to add the payments'; $('toast').dataset.go = 'plandraft:' + id;
    $('toast').classList.add('on'); setTimeout(() => { $('toast').classList.remove('on'); if ($('toast').dataset.go.startsWith('plandraft')) $('toast').dataset.go = 'reminders'; }, 7000);
    return 'plan';
  }
  const p = parseSms(sms); if (!p) return 'skip';
  opt = { ...opt, smsT: String(sms).slice(0, 400) }; // the record keeps the message that made it: where any payment came from can always be seen
  let pay = 'cash';
  if (p.where === 'india') {
    const a = dom.accounts.find(a => holds(a, p.last4)) || dom.accounts[0]; pay = a ? a.id : 'cash';
    const d = p.date || opt.date || iso(new Date());
    opt = { ...opt, setBal: a && p.bal != null && window.__same.newer({ asOf: d, at: Date.now() }, { asOf: a.asOf, at: a.balAt }) ? { a, bal: p.bal, d } : null };
  }
  else if (p.tabby) {
    pay = 'tabby';
    const d = p.date || opt.date || iso(new Date()), dd = x => Math.abs(new Date(x) - new Date(d)) / 864e5;
    const same = ((settings.tabby || {}).tx || []).find(t => !t.sms && Math.abs(t.amt - p.amt) < 0.005 && !t.refund === !p.inc && dd(t.date) <= 3);
    if (same) { same.sms = true; persist([], true); } // already typed in: counted once
    else { const r = quickSave(String(p.amt), p.who, 'uae', p.inc, { ...opt, pay, date: d, sms: true }); if (r) return r; }
    const W = (dom.wallet ||= {}), when = opt.at || Date.now();
    if (p.tbAvail != null && !opt.paste && window.__core.tabbyNow && (!W.tbAsOf || when >= Date.parse(W.tbAsOf) - 6e4)) {
      W.tbAvail = p.tbAvail; W.tbAsOf = new Date(when).toISOString(); W.tbOwedAt = window.__core.tabbyNow().owed;
      dpersist([], true); renderAll();
    }
    return '';
  }
  else if (p.where !== 'uae' && window.__core.worldBankFor) {
    pay = window.__core.worldBankFor(p.where, p.last4) || 'cash'; // a bank you added in that country
  }
  else {
    pay = p.card === 'credit' || cardOf(p.last4) ? 'card' : 'acct';
  }
  // one movement, one entry: a second SMS about the same payment (see __same.smsTwin) adds nothing
  const mv = smsMove(p, pay, sms, p.date || opt.date || iso(new Date()), opt.id), M = (settings.smsMoves ||= []);
  const twin = M.find(x => x.id !== mv.id && window.__same.smsTwin(x, mv));
  if (!M.some(x => x.id === mv.id)) { M.push(mv); if (M.length > 120) M.splice(0, M.length - 120); }
  if (!twin) { const r = quickSave(String(p.amt), p.who, p.where, p.inc, { ...opt, pay, card: pay === 'card' ? p.last4 : '', date: p.date || opt.date, sms: true }); if (r) return r; }
  else persist([], true);
  // The SMS balance already includes this payment: it becomes the account's figure, taken after the entry was saved
  if (opt.setBal) { const { a, bal, d } = opt.setBal; a.balance = bal; a.asOf = d; a.balAt = Date.now(); dpersist([], true); renderAll(); }
  // Emirates NBD account: "Available balance AED …" already includes this payment, so it becomes the account's figure
  if (p.where === 'uae' && pay === 'acct' && p.bal != null && !opt.paste) {
    const d = p.date || opt.date || iso(new Date()), L = settings.acctLive;
    if (!L || d >= L.date) { settings.acctLive = { bal: p.bal, date: d, at: Date.now(), l4: p.last4 || '' }; persist([], true); renderAll(); }
  }
  // The card's available limit in the SMS already includes this purchase: it becomes the card's figure, taken after the entry was saved
  if (p.where === 'uae' && pay === 'card' && p.avail != null && !opt.paste) {
    const c = p.last4 ? cardOf(p.last4) : settings.cards.length === 1 ? settings.cards[0] : null; // a number no card has: no card's limit is changed
    const d = p.date || opt.date || iso(new Date()), lim = c && ((c.info && c.info.limit) || c.limit);
    if (c && lim && !(c.live && c.live.asOf && d < c.live.asOf)) { c.live = { available: p.avail, outstanding: Math.round((lim - p.avail) * 100) / 100, asOf: d, at: Date.now(), fromSms: true }; persist([], true); renderAll(); }
  }
  return twin ? 'twin' : '';
}
// what an SMS says about the movement, for matching a second SMS about it
function smsMove(p, pay, text, date, id) {
  return { id, acct: p.where === 'india' ? 'in:' + pay : pay === 'card' ? 'card:' + (p.last4 || '') : p.where + ':' + pay, amount: p.inc ? p.amt : -p.amt, date, bal: p.bal ?? p.avail ?? null, time: window.__same.smsClock(text) };
}
// Pairs that came in before this rule: the confirmation SMS's entry goes, the balance SMS's entry stays.
function foldSmsTwins() {
  let L = []; try { L = smsLogGet(); } catch (e) { return 0; }
  const seen = [], acctOf = p => p.where === 'india' ? ((dom.accounts.find(a => holds(a, p.last4)) || dom.accounts[0] || {}).id || 'cash')
    : p.card === 'credit' || cardOf(p.last4) ? 'card' : 'acct';
  let n = 0; const M = (settings.smsMoves ||= []);
  for (const x of L.slice().reverse()) {
    if (x.r !== 'added' || !x.t) continue; const p = parseSms(x.t); if (!p || p.tabby) continue;
    const id = 'rs' + hashId(x.t.replace(/\s+/g, ' ')), mv = smsMove(p, acctOf(p), x.t, p.date || iso(new Date(x.at)), id);
    if (!M.some(y => y.id === id)) M.push(mv);
    const tw = seen.find(y => window.__same.smsTwin(y.mv, mv)); seen.push({ mv, x });
    if (!tw) continue;
    const drop = mv.bal == null ? mv : tw.mv.bal == null ? tw.mv : mv; // keep the balance SMS
    const inD = dtx.findIndex(t => t.id === drop.id), inT = tx.findIndex(t => t.id === drop.id);
    if (inD >= 0) { const m = dtx[inD].date.slice(0, 7); archive('dtx', dtx[inD], tw.mv.id === drop.id ? mv.id : tw.mv.id, 'Second SMS about one payment'); dtx.splice(inD, 1); dpersist([m], true); n++; }
    else if (inT >= 0) { const m = tx[inT].date.slice(0, 7); archive('tx', tx[inT], tw.mv.id === drop.id ? mv.id : tw.mv.id, 'Second SMS about one payment'); tx.splice(inT, 1); persist([m], true); n++; }
    else continue;
    (drop === mv ? x : tw.x).r = 'twin';
  }
  // once, for rows an older Pocket saved twice from one SMS read alone and again glued to another (same arrival
  // second, account, shop and amount): the later copy goes. Glued texts are split since (smsCut), so this never reruns.
  if (!settings.gluedFixed) for (const [list, keep, save] of [[tx, 'tx', persist], [dtx, 'dtx', dpersist]]) {
    const seenRows = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i]; if (!t.sms || !t.at) continue;
      const first = seenRows.find(y => y.at === t.at && y.amount === t.amount && y.desc === t.desc && (y.card || '') === (t.card || '') && (y.acct || '') === (t.acct || ''));
      if (!first) { seenRows.push(t); continue; }
      archive(keep, t, first.id, 'Second SMS about one payment'); list.splice(i--, 1); save([t.date.slice(0, 7)], true); n++;
    }
  }
  if (!settings.gluedFixed) { settings.gluedFixed = 1; persist([], true); }
  // a balance an older reader missed ("Avl Bal- Rs …"): the newest one per account becomes its figure
  for (const x of L) { if (!x.t || (x.r !== 'added' && x.r !== 'twin')) continue; const p = parseSms(x.t); if (!p || p.where !== 'india' || p.bal == null) continue;
    const a = dom.accounts.find(a => holds(a, p.last4)); const d = p.date || iso(new Date(x.at));
    if (a && window.__same.newer({ asOf: d, at: x.at }, { asOf: a.asOf, at: a.balAt }) && +a.balance !== p.bal) { a.balance = p.bal; a.asOf = d; a.balAt = Date.now(); dpersist([], true); n++; }
    break; }
  if (n) { try { smsLogSet(L); } catch (e) {} persist([], true); renderAll(); }
  return n;
}
window.__foldSms = foldSmsTwins;
// ONE door for every bank SMS (shortcut, queue, retry, "Add to Pocket again"): same id, same seen-list, same log line.
// A message is marked seen only once Pocket takes it; a skipped one is kept and read again by every newer reader.
const smsKnown = t => !!(parsePlanSms(t) || parseSms(t));
function smsLogPut(t, r, at) {
  try { const L = smsLogGet(), k = hashId(t.replace(/\s+/g, ' '));
    const i = L.findIndex(x => x.t && hashId(x.t.replace(/\s+/g, ' ')) === k), v = { at: i >= 0 ? L[i].at : at || Date.now(), t: t.slice(0, 600), r };
    if (i >= 0) L[i] = v; else L.unshift(v);
    smsLogSet(L.slice(0, 60)); } catch (e) {}
}
// an SMS that arrives while a statement preview is open waits on the phone (never lost if the app closes) and is taken in after
const SMS_HOLD = 'sc.smsq';
function drainSmsQueue() { let q = []; try { q = JSON.parse(localStorage.getItem(SMS_HOLD) || '[]'); localStorage.removeItem(SMS_HOLD); } catch (e) {} for (const x of q) takeSms(x.t, x.at, x.again, x.guess); }
// where one message ends and the next begins with no space: a capitalised word right after text, or a change of script
const SMS_GLUE = /(?<=\S)(?=[A-Z][a-z]{2,})|(?<=[\x21-\x7E])(?=[^\x00-\x7F₹•…’‘“”–—\s])|(?<=[^\x00-\x7F₹•…’‘“”–—\s])(?=[\x21-\x7E])/u;
function smsSplit(t) {
  const P = String(t).split(SMS_GLUE), out = [];
  for (let i = 0; i < P.length; i++) { if (!parseSms(P[i])) continue; let s = P[i]; while (i + 1 < P.length && !parseSms(P[i + 1]) && parseSms(s + P[i + 1])) s += P[++i]; out.push(...smsCut(s.trim())); }
  return out;
}
// two messages joined by a space or straight after a figure ("…AED 300.00A/c *8642 debited…") read as the first one
// with the second one's balance and payee: cut before the shortest ending that reads as a message of its own
function smsCut(t) {
  if (!parseSms(t)) return [t];
  const cuts = [...t.matchAll(/(?<=\s)(?=\S)|(?<=\d)(?=[A-Za-z])/g)].map(m => m.index).reverse();
  for (const k of cuts) {
    const head = t.slice(0, k).trim(), rest = t.slice(k).trim();
    if (head.length >= 30 && rest.length >= 30 && parseSms(rest) && parseSms(head)) return [...smsCut(head), rest];
  }
  return [t];
}
function takeSms(t, at, again, guess) {
  if (held) { try { const q = JSON.parse(localStorage.getItem(SMS_HOLD) || '[]'); q.push({ t, at, again, guess }); localStorage.setItem(SMS_HOLD, JSON.stringify(q)); fault.ok('sms hold'); } catch (e) { fault('sms hold', e, 'keeping a bank SMS until the statement is added'); } return null; }
  // two messages the phone ran together ("…T&CPurchase of AED 9.00 …"): each bank message in it is taken on its own
  // a glued text can also read as one message (the first) with the second one's balance: split it whenever it holds two
  { const P = smsSplit(t); if (P.length > 1 || (P.length && !parseSms(t))) { let r; for (const x of P) r = takeSms(x, at, again, guess); return r; } }
  const seen = (settings.smsSeen ||= []), S = (settings.smsSkipped ||= []), k = hashId(t.replace(/\s+/g, ' ')), id = 'rs' + k;
  const drop = () => { const i = S.findIndex(x => x.k === k); if (i >= 0) S.splice(i, 1); };
  const have = tx.some(x => x.id === id || (x.abs || []).some(a => a.id === id)) || dtx.some(x => x.id === id) || ((settings.tabby || {}).tx || []).some(x => x.id === id);
  // "again": a message an older Pocket skipped (and may have wrongly marked seen) – the seen-list can't vouch for it,
  // so it is checked against what is really in Pocket: the same SMS amount on the same day means it is already in.
  const p0 = again && parseSms(t), d0 = iso(new Date(at));
  const twin = p0 && (p0.tabby ? ((settings.tabby || {}).tx || []).some(x => x.sms && x.date === d0 && Math.abs(x.amt - p0.amt) < 0.005)
    : tx.some(x => x.src === 'Manual' && x.sms && x.date === d0 && Math.abs(Math.abs(x.amount) - p0.amt) < 0.005) || dtx.some(x => x.sms && x.date === d0 && Math.abs(Math.abs(x.amount || x.amt || 0) - p0.amt) < 0.005));
  if (have || twin || (!again && seen.includes(k))) { if (!seen.includes(k)) seen.push(k); drop(); return 'have'; }
  const r = smsToEntry(t, { id, date: iso(new Date(at)), via: true, at, ...(guess ? { atGuess: 1 } : {}) }); // guess: only when it reached Pocket is known
  if (r === 'skip') { if (!S.some(x => x.k === k)) { S.push({ k, t, at, ...(guess ? { guess: 1 } : {}) }); if (S.length > 80) S.splice(0, S.length - 80); } }
  else { seen.push(k); if (seen.length > 800) settings.smsSeen = seen.slice(-800); drop(); }
  smsLogPut(t, !r ? 'added' : r === 'skip' ? 'skipped' : String(r), at);
  return r;
}
function retrySkippedSms() {
  drainSmsQueue(); // anything that waited during a statement preview, first
  const S = (settings.smsSkipped ||= []);
  // older Pocket kept skipped messages only in this phone's log: take those in too
  try { for (const x of smsLogGet()) if (x.r === 'skipped' && x.t) { const k = hashId(x.t.replace(/\s+/g, ' ')); if (!S.some(y => y.k === k)) S.push({ k, t: x.t, at: x.at }); } } catch (e) {}
  let n = 0;
  for (const x of S.slice().sort((a, b) => a.at - b.at)) if (smsKnown(x.t)) { const r = takeSms(x.t, x.at, true, x.guess); if (r !== 'skip' && r !== 'have') n++; }
  try { foldSmsTwins(); } catch (e) { console.warn('sms twins', e); }
  persist([], true); paintSmsLog();
  return n;
}
window.__retrySms = retrySkippedSms; window.__hash = hashId;
function importInbox(e) {
  const id = 'sc' + e.id;
  if (tx.some(t => t.id === id) || dtx.some(t => t.id === id)) return true;
  let date = iso(new Date()); const w = e.when ? new Date(String(e.when)) : null; if (w && !isNaN(w)) date = iso(w);
  // Simple shortcuts: "india" / "inr" / "rs" / "₹" in the note means India; an amount typed in the note is used if none was sent.
  if (String(e.where || '').toLowerCase() === 'sms') {
    if (/^Pocket connection test$/.test(String(e.note || ''))) { const L = (() => { try { return smsLogGet(); } catch (er) { return []; } })(); L.unshift({ at: Date.now(), t: 'Connection test', r: 'added' }); try { smsLogSet(L.slice(0, 60)); } catch (er) {} paintSmsLog(); return true; }
    // The shortcut may send several messages at once (ones it kept while you were offline), separated by <<<SMS>>>.
    // Each message is taken once only, even if the shortcut sends it again.
    const parts = String(e.note || '').split(/\s*<<<SMS>>>\s*/).map(x => x.trim()).filter(Boolean);
    { const H = (settings.smsHealth ||= {}), now = Date.now(); H.last = now; H.queue = /<<<SMS>>>/.test(String(e.note || '')); if (parts.some(x => /\bAED\b/i.test(x))) H.aed = now; if (parts.some(x => /\b(Rs\.?|INR)\s?\d|₹/i.test(x))) H.inr = now; }
    const seen = (settings.smsSeen ||= []); let changed = false;
    // Each message may start with the time the iPhone received it ("@2026-12-17T21:03:10+04:00 …", added by the shortcut);
    // that time dates the entry. Without it, the time the batch arrived is used (all messages in one batch share it).
    const sent = w && !isNaN(w) ? +w : Date.now(); let old = 0;
    for (const part of parts) {
      const st = window.__same.stamp(part), t = st ? st.rest : part, at = st ? st.at : NaN;
      const ok = at > 0 && at <= Date.now() + 6e4 && at > Date.now() - 400 * 864e5; // never in the future or over a year back
      const r = takeSms(t, ok ? at : sent, false, !ok);
      if (r === 'have') old++;
      else if (!ok) settings.smsHealth.nostamp = Date.now(); // a new text the shortcut didn't date: Pocket says so (an old one resent from the queue isn't)
    }
    // how the shortcut's queue is doing: a batch that is mostly messages Pocket already has means it isn't being emptied
    { const H = settings.smsHealth; H.size = String(e.note || '').length; H.parts = parts.length; H.old = old; }
    try { foldSmsTwins(); } catch (er) { console.warn('sms twins', er); } // one payment told twice: kept once
    persist([], true);
    paintSmsLog(); return true;
  }
  let note = String(e.note || '').trim(), amt = String(e.amt || '');
  const indiaRe = /(^|\s)(india|inr|rs\.?|rupees?)(?=\s|$)|₹/i;
  let where = String(e.where || '').toLowerCase();
  where = where.startsWith('ind') ? 'india' : where.startsWith('uae') ? 'uae' : indiaRe.test(note) ? 'india' : 'uae';
  note = note.replace(indiaRe, ' ').replace(/(^|\s)(uae|aed)(?=\s|$)/i, ' ').replace(/\s+/g, ' ').trim();
  if (!(parseFloat(amt.replace(/[^\d.]/g, '')) > 0)) { const m = amtIn(note); if (m) { amt = String(m.v); note = note.replace(m.t, ' ').replace(/\s+/g, ' ').trim(); } }
  e = { ...e, note, amt };
  const inc = e.inc === true || /^(1|true|yes|in)$/i.test(String(e.inc || ''));
  const pay = String(e.pay || '').toLowerCase(), payOk = ['cash', 'card', 'acct', 'tabby'].includes(pay);
  const err = quickSave(e.amt, e.note, where, inc, { id, date, via: true, ...(payOk ? { pay, payChosen: true } : {}) });
  if (err) { console.warn('shortcut entry skipped:', err, e); }
  return true;
}
function paintShortcut(info) {
  const box = $('scBox'); if (!box) return;
  if (info && info.error) {
    const msg = info.error === 'signin' ? 'Sign in to Pocket first (Settings › Profile). These details belong to your account.'
      : /permission/i.test(info.error) ? 'Your Pocket account online isn’t allowing the shortcut key to be read (permission denied). Send me a screenshot of this and I’ll guide you through the fix in Firebase.'
      : 'Couldn’t load your shortcut details: ' + esc(info.error);
    box.innerHTML = `<p class="sub" style="margin:0">${msg}</p>`; if ($('smsBox')) $('smsBox').innerHTML = box.innerHTML; return;
  }
  if (!info) { box.innerHTML = '<p class="sub" style="margin:0">Sign in to get your shortcut details.</p>'; if ($('smsBox')) $('smsBox').innerHTML = box.innerHTML; return; }
  const url = `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${info.uid}/inbox`;
  const row = (label, val) => `<div class="sc-row"><span>${label}</span><code>${esc(val)}</code><button type="button" class="small ghost" data-copy="${esc(val)}">Copy</button></div>`;
  const body = `{"fields":{"k":{"stringValue":"${info.key}"},"amt":{"stringValue":"AMOUNT"},"note":{"stringValue":"NOTE"},"where":{"stringValue":"WHERE"}}}`;
  box.innerHTML = row('URL', url) + row('Text', body);
  const sb = $('smsBox'); if (sb) sb.innerHTML = row('URL', url) + row('Text', `{"fields":{"k":{"stringValue":"${info.key}"},"note":{"stringValue":"SMS"},"where":{"stringValue":"sms"}}}`);
}

/* Ready-made "Pocket SMS" shortcut file (unsigned; sign it on a Mac with: shortcuts sign -m anyone -i in -o out) */
function smsShortcutXml(info) {
  const url = `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${info.uid}/inbox`;
  const U = () => crypto.randomUUID().toUpperCase();
  const u1 = U(), u2 = U(), u3 = U(), u4 = U();
  const x = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const str = v => `<string>${x(v)}</string>`;
  const tok = (text, atts) => `<dict><key>Value</key><dict><key>string</key>${str(text)}<key>attachmentsByRange</key><dict>${atts}</dict></dict><key>WFSerializationType</key><string>WFTextTokenString</string></dict>`;
  const out = (uuid, name) => `<dict><key>OutputName</key>${str(name)}<key>OutputUUID</key>${str(uuid)}<key>Type</key><string>ActionOutput</string></dict>`;
  const OBJ = '\uFFFC';
  const pre = `{"fields":{"k":{"stringValue":"${info.key}"},"note":{"stringValue":"`, post = `"},"where":{"stringValue":"sms"}}}`;
  const act = (id, params) => `<dict><key>WFWorkflowActionIdentifier</key><string>${id}</string><key>WFWorkflowActionParameters</key><dict>${params}</dict></dict>`;
  const actions = [
    act('is.workflow.actions.text.replace', `<key>UUID</key>${str(u1)}<key>WFInput</key>${tok(OBJ, `<key>{0, 1}</key><dict><key>Type</key><string>ExtensionInput</string></dict>`)}<key>WFReplaceTextFind</key>${str('"')}<key>WFReplaceTextReplace</key>${str("'")}`),
    act('is.workflow.actions.text.replace', `<key>UUID</key>${str(u2)}<key>WFInput</key>${tok(OBJ, `<key>{0, 1}</key>${out(u1, 'Updated Text')}`)}<key>WFReplaceTextFind</key>${str('\\s+')}<key>WFReplaceTextReplace</key>${str(' ')}<key>WFReplaceTextRegularExpression</key><true/>`),
    act('is.workflow.actions.gettext', `<key>UUID</key>${str(u3)}<key>WFTextActionText</key>${tok(pre + OBJ + post, `<key>{${pre.length}, 1}</key>${out(u2, 'Updated Text')}`)}`),
    act('is.workflow.actions.downloadurl', `<key>UUID</key>${str(u4)}<key>WFURL</key>${str(url)}<key>WFHTTPMethod</key><string>POST</string><key>WFHTTPBodyType</key><string>File</string>`
      + `<key>WFRequestVariable</key><dict><key>Value</key>${out(u3, 'Text')}<key>WFSerializationType</key><string>WFTextTokenAttachment</string></dict>`
      + `<key>WFHTTPHeaders</key><dict><key>Value</key><dict><key>WFDictionaryFieldValueItems</key><array><dict><key>WFItemType</key><integer>0</integer><key>WFKey</key>${tok('Content-Type', '')}<key>WFValue</key>${tok('application/json', '')}</dict></array></dict><key>WFSerializationType</key><string>WFDictionaryFieldValue</string></dict>`)
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>WFWorkflowActions</key><array>${actions}</array>
<key>WFWorkflowClientVersion</key><string>2605.0.5</string>
<key>WFWorkflowMinimumClientVersion</key><integer>900</integer>
<key>WFWorkflowMinimumClientVersionString</key><string>900</string>
<key>WFWorkflowHasShortcutInputVariables</key><true/>
<key>WFWorkflowIcon</key><dict><key>WFWorkflowIconGlyphNumber</key><integer>59511</integer><key>WFWorkflowIconStartColor</key><integer>463140863</integer></dict>
<key>WFWorkflowImportQuestions</key><array/>
<key>WFWorkflowInputContentItemClasses</key><array><string>WFStringContentItem</string><string>WFGenericFileContentItem</string></array>
<key>WFWorkflowOutputContentItemClasses</key><array/>
<key>WFWorkflowTypes</key><array/>
<key>WFQuickActionSurfaces</key><array/>
</dict></plist>`;
}
const SMSQ = 'Pocket SMS queue.txt';
const smsSend = (info, url, n) => `${n}. Get File named "${SMSQ}" from the Shortcuts folder in iCloud Drive (don't show the file picker; if it's not there, stop).
${n + 1}. Make a Text action with exactly this text, where QUEUE is the text of that file:
{"fields":{"k":{"stringValue":"${info.key}"},"note":{"stringValue":"QUEUE"},"where":{"stringValue":"sms"}}}
${n + 2}. Get Contents of URL ${url} with method POST, header Content-Type set to application/json, and request body File set to the Text from step ${n + 1}.
${n + 3}. Save a Text containing a single space to "${SMSQ}" in the Shortcuts folder, overwriting the file (don't ask where to save).`;
function smsDescribe(info) {
  const url = `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${info.uid}/inbox`;
  return `Name it Pocket SMS. Run it automatically, immediately and without asking or notifying, when I receive a message that contains "AED", and also when I receive a message that contains "Rs". Then:
1. Take the content of that message and replace every double quote (") with a single quote (').
2. Replace every line break and run of spaces with a single space (regular expression \\s+ replaced with one space).
3. Append the cleaned message followed by " <<<SMS>>> " to the text file "${SMSQ}" in the Shortcuts folder in iCloud Drive, with "Make New Line" turned off. This keeps the message on the iPhone even with no internet.
${smsSend(info, url, 4)}
Don't show any result. If there's no internet, step 6 fails; that's fine – the message waits in the file and goes with the next one.`;
}
function smsFlushDescribe(info) {
  const url = `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${info.uid}/inbox`;
  return `Name it Pocket SMS catch-up. Run it automatically and immediately every day at 9:00 AM, 2:00 PM and 9:00 PM (three Time of Day automations running the same shortcut). Then:
${smsSend(info, url, 1)}
Don't show any result.`;
}
$('smsFlush').addEventListener('click', async () => {
  const info = window.__auth && window.__auth.getShortcut ? await window.__auth.getShortcut() : null;
  if (!info || info.error) { $('smsOut').textContent = 'Sign in first, then try again.'; return; }
  try { await navigator.clipboard.writeText(smsFlushDescribe(info)); window.fxOk && window.fxOk($('smsFlush'), 'Copied'); }
  catch (e) { $('smsTry').value = smsFlushDescribe(info); $('smsOut').textContent = 'Copy didn’t work here – the description is in the box above; select it and copy.'; }
});
$('smsDesc').addEventListener('click', async () => {
  const info = window.__auth && window.__auth.getShortcut ? await window.__auth.getShortcut() : null;
  if (!info || info.error) { $('smsOut').textContent = 'Sign in first, then try again.'; return; }
  try { await navigator.clipboard.writeText(smsDescribe(info)); window.fxOk && window.fxOk($('smsDesc'), 'Copied'); }
  catch (e) { $('smsTry').value = smsDescribe(info); $('smsOut').textContent = 'Copy didn’t work here – the description is in the box above; select it and copy.'; }
});
$('smsFile').addEventListener('click', async () => {
  const info = window.__auth && window.__auth.getShortcut ? await window.__auth.getShortcut() : null;
  if (!info || info.error) { $('smsOut').textContent = 'Sign in first, then try again.'; return; }
  const file = new File([smsShortcutXml(info)], 'Pocket SMS.shortcut', { type: 'application/octet-stream' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Pocket SMS shortcut' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});
$('smsTry').addEventListener('input', () => {
  const v = $('smsTry').value.trim(); if (!v) { $('smsOut').textContent = ''; $('smsAdd').classList.add('hide'); return; }
  const p = parseSms(v); $('smsAdd').classList.toggle('hide', !p);
  $('smsOut').innerHTML = !p ? 'Pocket would <b>skip</b> this one (not a spend or money in, or a one-time password).'
    : `Pocket reads: <b>${p.inc ? 'Money in' : 'Spent'} ${p.cur} ${fmtH(p.amt)}</b> · ${esc(p.who)} · ${countryName(p.where === 'india' ? 'IN' : 'AE')}${p.card ? ' · ' + p.card + ' card' : ''}${p.last4 ? ' ••' + esc(p.last4) : ''}${p.date ? ' · ' + nice(p.date) : ' · today'}${p.bal != null ? `<br>Balance after: <b>${p.cur} ${fmtH(p.bal)}</b>${p.where === 'india' ? ' – your account balance will be updated' : ' – shown for checking; the ENBD balance still comes from your statement'}` : ''}${p.avail != null ? `<br>Card available after: <b>${p.cur} ${fmtH(p.avail)}</b> – your card’s available amount will be updated` : ''}`;
});
paintShortcut(null);
$('hubAdd').addEventListener('click', () => openQuick(null));
document.addEventListener('click', e => { const b = e.target.closest('[data-quick]'); if (b) openQuick({ where: b.dataset.quick, pay: b.dataset.quickpay, lock: !!b.dataset.quickpay }); });
$('qkBackTap').addEventListener('click', () => { $('quickDlg').close(); $('btDlg').showModal(); if (window.__auth && window.__auth.getShortcut) window.__auth.getShortcut().then(paintShortcut); });
$('smsAll').addEventListener('change', e => { smsAll = e.target.checked; paintSmsLog(); });
const loadSc = async () => { if (!window.__auth || !window.__auth.getShortcut) return; $('smsBox').innerHTML = $('scBox').innerHTML = '<p class="sub" style="margin:0">Loading your details…</p>'; paintShortcut(await window.__auth.getShortcut()); };

/* Check connection: send exactly what the shortcut sends, without signing in, and show what the inbox says */
// the rules to paste in Firebase: the one copy is firestore.rules (tested in GitHub's test run before every deploy)
let RULES = ''; // loaded ahead (iPhone copies only straight after the tap, not after a download)
const pocketRules = async () => RULES || (RULES = await (await fetch('firestore.rules', { cache: 'no-cache' })).text());
setTimeout(() => pocketRules().catch(() => {}), 3000);
$('smsCheck').addEventListener('click', async () => {
  const out = $('smsCheckOut'), b = $('smsCheck');
  const info = window.__auth && window.__auth.getShortcut ? await window.__auth.getShortcut() : null;
  if (!info || info.error) { out.textContent = 'Sign in to Pocket first.'; return; }
  b.disabled = true; out.textContent = 'Checking…';
  const url = `https://firestore.googleapis.com/v1/projects/finance-tracker-c993d/databases/(default)/documents/users/${info.uid}/inbox`;
  const body = JSON.stringify({ fields: { k: { stringValue: info.key }, note: { stringValue: 'Pocket connection test' }, where: { stringValue: 'sms' } } });
  let code = 0, txt = '';
  try { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); code = r.status; txt = await r.text(); } catch (e) { txt = String(e && e.message || e); }
  b.disabled = false;
  if (code === 200) {
    out.innerHTML = '<b style="color:var(--good)">✓ Your inbox accepts SMS.</b> Pocket’s side is working. If bank texts still don’t arrive, the shortcut isn’t sending them: open <b>Pocket SMS</b> in Shortcuts and check the first <b>Replace Text</b> uses <b>Shortcut Input</b> (its message content).';
  } else if (code === 403 || /PERMISSION_DENIED/.test(txt)) {
    out.innerHTML = `<b style="color:var(--pink)">✗ Your inbox is refusing SMS (permission denied).</b> This is the reason nothing arrives. Fix it once:
      <ol class="steps" style="margin:8px 0">
        <li>Tap <b>Copy rules</b> below.</li>
        <li>Open <a href="https://console.firebase.google.com/project/finance-tracker-c993d/firestore/rules" target="_blank" rel="noopener">Firebase › Firestore › Rules</a> and sign in with the Google account you made the project with.</li>
        <li>Select everything in the rules box, paste, and tap <b>Publish</b>.</li>
        <li>Come back and tap <b>Check that SMS can reach Pocket</b> again.</li>
      </ol>
      <button type="button" id="smsRulesCopy" style="width:100%">Copy rules</button>`;
  } else {
    out.innerHTML = `<b style="color:var(--pink)">✗ The inbox didn’t accept it</b> (${code || 'no connection'}). ${esc(txt.slice(0, 300))}`;
  }
});
document.addEventListener('click', async e => {
  if (e.target.id !== 'smsRulesCopy' && !e.target.closest('[data-rulescopy]')) return;
  let rules = ''; try { rules = await pocketRules(); } catch (er) { $('smsOut').textContent = 'Couldn’t load the rules – check the connection and try again.'; return; }
  try { await navigator.clipboard.writeText(rules); window.fxOk && window.fxOk(e.target, 'Copied'); } catch (er) { $('smsTry').value = rules; $('smsOut').textContent = 'Copy didn’t work – the rules are in the box below; select all and copy.'; }
});
// Re-add an SMS from the log (e.g. after deleting its entry). If Pocket still has the purchase, it's matched, not doubled.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-smsre]'); if (!b) return;
  let L = []; try { L = smsLogGet(); } catch (er) {}
  const x = L[+b.dataset.smsre]; if (!x || !x.t) return;
  const r = takeSms(x.t, x.at, x.r === 'skipped'); persist([], true);
  if (!r || r === 'plan') { paintSmsLog(); window.__core.renderNotify && window.__core.renderNotify(); return; }
  b.textContent = r === 'have' ? 'Already in Pocket' : r === 'skip' ? 'Pocket skips this kind of message' : r;
  b.disabled = true;
});
// Add a pasted SMS by hand (e.g. one the shortcut missed). The same SMS can't be added twice.
$('smsAdd').addEventListener('click', () => {
  const v = $('smsTry').value.trim(); if (!v) return;
  const id = 'sp' + Array.from(v.replace(/\s+/g, ' ')).reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7).toString(36);
  if (tx.some(t => t.id === id) || dtx.some(t => t.id === id)) { $('smsOut').innerHTML = 'This SMS is already in Pocket.'; return; }
  const r = smsToEntry(v, { id, date: iso(new Date()), paste: true });
  if (r) { $('smsOut').textContent = r === 'skip' ? 'Pocket skips this kind of message.' : r; return; }
  try { const L = smsLogGet(); L.unshift({ at: Date.now(), t: v.slice(0, 160), r: 'added' }); smsLogSet(L.slice(0, 60)); } catch (er) {}
  paintSmsLog(); window.fxOk && window.fxOk($('smsAdd'), 'Added'); $('smsTry').value = ''; setTimeout(() => { $('smsAdd').classList.add('hide'); $('smsOut').textContent = 'Added. Check Activity and your card.'; }, 1200);
});
/* Match the ENBD app: the figures typed here become the card's live figures (statements newer than today replace them) */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cclive]'); if (!b) return;
  const c = settings.cards.find(c => c.last4 === b.dataset.cclive) || settings.cards[0]; if (!c) return;
  const num = v => { const n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return isFinite(n) && String(v).trim() !== '' ? n : null; };
  const lim = (c.info && c.info.limit) || c.limit || null;
  const v = await sheet({ title: 'Match the ENBD app', text: 'Type the two figures from the ENBD app › Cards', ok: 'Save',
    top: formTop.card({ bank: 'Emirates NBD', kind: 'Credit card', last4: c.last4, line: `Pocket shows ${MH(cardTotal(c).out, 'AED')} owed`, net: c.net || '' }),
    fields: [{ id: 'out', label: 'Outstanding · the big number', mode: 'amount', placeholder: '14,993.97' }, { id: 'av', label: 'Available', mode: 'amount', placeholder: '6.03' }],
    say: v => { const o = num(v.out), a = num(v.av); return o != null && a != null ? `Limit ${fmtH0(lim || o + a)}: ${fmtH(o)} owed + ${fmtH(a)} available.` : 'Type what the ENBD app shows, not Pocket’s number.'; },
    check: v => { const o = num(v.out), a = num(v.av);
      if (o == null && a == null) return 'Type at least the outstanding amount.';
      if (o != null && a != null && lim && Math.abs(o + a - lim) > 0.5) return `These don’t add up: ${fmtH(o)} + ${fmtH(a)} = ${fmtH(o + a)}, but your limit is ${fmtH0(lim)}. Check both numbers in the ENBD app.`; } });
  if (!v) return;
  const out = num(v.out), av = num(v.av);
  if (out != null && av != null && !lim) c.limit = Math.round((out + av) * 100) / 100; // learn the limit
  const O = out != null ? out : lim ? Math.round((lim - av) * 100) / 100 : null;
  c.live = { outstanding: O, available: lim && O != null ? Math.round((lim - O) * 100) / 100 : av, asOf: iso(new Date()), at: Date.now(), manual: true };
  persist([], true); renderAll();
});
$('openSms').addEventListener('click', () => { $('smsDlg').showModal(); loadSc(); paintSmsLog(); });
$('openBt').addEventListener('click', () => { $('btDlg').showModal(); loadSc(); });
// iCloud Backup's steps live with the backups: open them there
$('openIc').addEventListener('click', () => { show('set-app'); const d = $('abIcloud'); if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); } });
// About: five taps on the build show the admin tools (kept on this phone)
{ let taps = 0, t0 = 0; const dev = on => { $('devBox').classList.toggle('hide', !on); };
  try { dev(localStorage.getItem('sc.dev') === '1'); } catch (e) {}
  $('abVer').addEventListener('click', () => { const n = Date.now(); taps = n - t0 < 1500 ? taps + 1 : 1; t0 = n;
    if (taps >= 5) { taps = 0; const on = $('devBox').classList.contains('hide'); dev(on); try { localStorage.setItem('sc.dev', on ? '1' : '0'); } catch (e) {} } }); }
$('scNewKey').addEventListener('click', async e => {
  const b = e.currentTarget; if (!(await ask('Make a new key?', 'Make key', true, 'Paste the new text into your shortcut after.'))) return;
  b.disabled = true; b.textContent = 'Making a new key…';
  try { await window.__auth.newShortcutKey(); b.textContent = 'New key made – copy the text again'; }
  catch (er) { b.textContent = 'Couldn’t make a new key – try again'; console.error(er); }
  setTimeout(() => { b.disabled = false; b.textContent = 'Make a new key'; }, 4000);
});
/* ---------- appearance ---------- */
function applyAppearance() {
  const t = window.__pocketTheme(); // boot.js: the one theme rule
  document.querySelectorAll('[data-appear]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.appear === t)));
  if ($('setLookV')) $('setLookV').textContent = t === 'auto' ? `Automatic · ${document.documentElement.dataset.theme === 'dark' ? 'Dark' : 'Light'}` : { light: 'Light', dark: 'Dark' }[t] || 'Light';
  if ($('themeSw')) { const dark = document.documentElement.dataset.theme === 'dark'; $('themeSw').classList.toggle('dark', dark); $('themeSw').querySelectorAll('[data-th]').forEach(b => b.setAttribute('aria-checked', String((b.dataset.th === 'dark') === dark))); $('themeAuto').checked = t === 'auto'; }
}
$('themeSw').addEventListener('click', e => { const b = e.target.closest('[data-th]'); if (b) document.querySelector(`[data-appear="${b.dataset.th}"]`).click(); });

/* Home buttons: press shows a glass bubble under your finger; slide to another option and let go to choose it */
{
  const bar = $('hpill'), lens = bar.querySelector('.hp-lens');
  const btns = () => [...bar.querySelectorAll('button')];
  let drag = null;
  const at = x => { const r = bar.getBoundingClientRect(); return btns().reduce((best, b) => { const c = b.getBoundingClientRect(), d = Math.abs(c.left + c.width / 2 - x); return !best || d < best.d ? { b, d } : best; }, null).b; };
  const place = (b, x) => {
    const r = bar.getBoundingClientRect(), c = b.getBoundingClientRect();
    lens.style.width = c.width + 'px';
    const left = x == null ? c.left - r.left : Math.max(4, Math.min(r.width - c.width - 4, x - r.left - c.width / 2));
    bar.style.setProperty('--lx', left + 'px'); btns().forEach(o => o.classList.toggle('hp-on', o === b));
  };
  bar.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return;
    drag = { x0: e.clientX, moved: false, b }; place(b); bar.classList.add('press'); bar.classList.remove('rest');
  });
  let hush = false; // after a slide, the finger's own click is ignored; Pocket clicks the option you let go on
  bar.addEventListener('click', e => { if (hush && e.isTrusted) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('pointermove', e => {
    if (!drag) return; if (Math.abs(e.clientX - drag.x0) > 6) { drag.moved = true; bar.classList.add('drag'); }
    if (drag.moved) { drag.b = at(e.clientX); place(drag.b, e.clientX); }
  });
  const end = e => {
    if (!drag) return; const { b, moved } = drag; drag = null;
    bar.classList.remove('drag'); place(b); // snap into the chosen option
    if (moved && e.type === 'pointerup') { hush = true; setTimeout(() => { hush = false; }, 450); b.click(); } // a tap clicks by itself; a slide clicks the option you let go on
    setTimeout(() => { bar.classList.remove('press'); btns().forEach(o => o.classList.remove('hp-on')); }, 420);
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
}
$('themeAuto').addEventListener('change', () => { const dark = document.documentElement.dataset.theme === 'dark'; document.querySelector(`[data-appear="${$('themeAuto').checked ? 'auto' : dark ? 'dark' : 'light'}"]`).click(); });
$('appearSeg').addEventListener('click', e => { const b = e.target.closest('[data-appear]'); if (!b) return; try { localStorage.setItem('sc.appearance', b.dataset.appear); } catch (er) {} applyAppearance(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyAppearance);
applyAppearance();
/* The top of a form, by kind (forms redesign): a card shows its card face, an account its row as on Accounts,
   a plan or bill its figures. Forms of one kind share one top. */
const formTop = {
  card: c => `<div class="ft-card"><div class="ft-ch"><span><b>${esc(c.bank || '')}</b><small>${esc(c.kind || '')}</small></span><span class="ft-no">${c.last4 ? '•••• ' + esc(c.last4) : ''}</span></div><div class="ft-ch"><span>${c.line || ''}</span><i>${esc(c.net || '')}</i></div></div>`,
  account: a => `<div class="pk-g ft-acc">${a.tile || ''}<span><b>${esc(a.name)}</b><small>${esc(a.sub || '')}</small></span><span class="ft-v">${a.value || ''}</span></div>`,
  plan: (cells, frac) => `<div class="pk-g ft-plan"><div>${cells.map(([k, v]) => `<span><small>${esc(k)}</small><b>${esc(v)}</b></span>`).join('')}</div>${frac != null ? `<span class="ft-bar"><i style="width:${Math.max(0, Math.min(100, Math.round(frac * 100)))}%"></i></span>` : ''}</div>` };
// a country's name, in capitals everywhere it shows (UAE, INDIA, OMAN…): the one name every page uses
const countryName = (() => { let d = null; try { d = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
  return c => String(c === 'AE' ? 'UAE' : c === 'US' ? 'United States' : c === 'GB' ? 'United Kingdom' : (() => { try { return d ? d.of(c) : c; } catch (e) { return c; } })()).toUpperCase(); })();
window.__core = { prefs, numLoc, navActs, smsWhen, get phoneHadData() { return phoneHadData; }, setPaint: (v, f) => { PAGES[v] = f; }, /* a built-in page drawn by another file: drawn on open and after every change, like addView's */ sealBackup, openBackup, icloudCopy, icloudSealSet, sched, onChange, dataChanged, countryName, formTop, fault, ovCardId, accountOf, unknownCards, get dataVer() { return dataVer; }, get curBank() { return curBank; }, setTitle, stmtRows, onShow: f => showHooks.push(f), maskNo, dayLabel, signsFlipped, placeShort, archive: (k, r, i, w) => archive(k, r, i, w), stripChannel: x => stripChannel(x), readBank: (d, a, c) => readBank(d, a, c), four, holds, cardField, provider, placeName, tile, acctProduct, srcName, bankText: x => bankText(x), putBack: id => putBackRow(id), get folded() { return settings.folded || []; }, CATM, shortName: x => shortName(x), guessCat: d => guessCat(d), cardTotal: c => cardTotal(c), cardNow: c => cardNow(c), bankColor: n => bankColor(n), bankMark: n => bankMark(n), backup: { text: () => backupText(), pack: t => packBackup(t), seal: (t, p) => sealBackup(t, p), restore: t => restore(t) }, cardBill: c => cardBill(c), liveCalc: c => liveCalc(c), upcomingList: d => upcomingList(d), acctLatest: () => acctLatest(), get curView() { return curView; }, get ovMode() { return ovMode; }, stmtBegin: () => stmtBegin(), stmtEnd: (h, p) => stmtEnd(h, p), undoToast: (a, b, f) => undoToast(a, b, f), undoable: (a, b) => undoable(a, b), addReminders, remMark, reminders, payRows, paidBy, cardNo, addView, isCash, plainFace, four, undoChange: id => undoChange(id), infoI, get history() { return settings.history || []; }, smsLogGet: () => smsLogGet(), sheet, ask, smsItems, smsRow, smsStatus, openBank: (b, c) => openBank(b, c), MH, fmtH, tabbyReady: () => { const W = dom.wallet || {}; return W.tbLimit != null || W.tbAvail != null; }, CI, CATM, catRow, payOpts, quickSave, ui, VIEWS, TITLES, remDays, notAdded, addToCalendar, autoBackup, planDates, xlsxRows, unzipText, bankTotals, importInbox, paintShortcut, processPending, openQuick, persist, describe, CATS, CAT, moneyH, attachCloud, detachCloud, $, esc, fmt, fmt0, iso, pd, nice, monthLabel, MNAME, today, titleCase, hashId, dueLabel, pdfLines, refreshCards, emiLeft, planLeft, planNext, planMonthly, toPay, cardTotal, acctPending, daysTo, show, lsSave, setSave, dpersist, dblank,
  cardNow, get tx() { return tx; }, get settings() { return settings; }, get dom() { return dom; }, set dom(v) { dom = v; }, get dtx() { return dtx; }, set dtx(v) { dtx = v; },
  get mode() { return mode; }, demoStart, demoEnd, get balanceIssues() { return balanceIssues; }, rebaseRows: () => rebaseRows(), get db() { return db; }, get uid() { return uid; }, renderAll: () => renderAll(), amtIn: x => amtIn(x), parseSpoken: x => parseSpoken(x), get pend() { return { ...pend }; } };
Object.assign(window.__core, { stmtMissing, devGet, devPut, stmtSaveName, toPay, planSeen, unlockPdf, stmtFileName, imports: () => [...settings.imports, ...(dom.imports || [])], planAsks: () => planAsks, planAskRow, planPaidRecent }); // Coming up on Home (india.js) uses the same rows
function fixAcctLive() {
  try {
    if (settings.acctLive || localStorage.getItem('sc.fixacct')) return; localStorage.setItem('sc.fixacct', '1');
    const L = smsLogGet();
    for (const x of L) { // newest first
      if (x.r !== 'added' || !x.t) continue; const p = parseSms(x.t);
      if (!p || p.where !== 'uae' || p.bal == null || p.card === 'credit' || cardOf(p.last4)) continue;
      settings.acctLive = { bal: p.bal, date: p.date || iso(new Date(x.at)), at: x.at, l4: p.last4 || '' }; persist([], true); return;
    }
  } catch (e) { fault('account balance from SMS', e); }
}
function fixSmsLive() { fixAcctLive(); try { if (localStorage.getItem('sc.fix75')) return; let ch = false; for (const c of settings.cards) if (c.live && c.live.fromSms) { delete c.live; ch = true; } if (ch) persist([], true); localStorage.setItem('sc.fix75', '1'); } catch (e) {} }
// One page failing to draw must never blank the others: each part draws on its own.
// a part of a page that fails to draw keeps its old figures, so it says so (never a silent stale balance); the note clears on the next good draw
const drawErr = new Set(), failed = new Map(); // failed: work on your money that couldn't finish (what → words for you)
function drawNote() {
  let n = $('drawErr'); if (!drawErr.size && !failed.size) { if (n) n.remove(); return; }
  if (!n) { n = document.createElement('p'); n.id = 'drawErr'; n.className = 'draw-err'; n.setAttribute('role', 'status'); }
  n.textContent = [drawErr.size ? 'Part of this page couldn’t update, so some figures may be out of date.' : '', failed.size ? `Pocket couldn’t finish: ${[...failed.values()].join('; ')}.` : '', 'Close and reopen Pocket; if it stays, tell us from Profile › Contact us.'].filter(Boolean).join(' ');
  const v = $('v-' + curView); if (v && n.parentElement !== v) v.prepend(n);
}
/* The one record of errors Pocket caught: the last 30, kept on this phone (sc.faults), never sent anywhere. `said` = words
   for you when the error stopped work on your money; it shows in the page note until that work next succeeds (fault.ok). */
function fault(where, e, said) {
  console.error(where, e);
  try { const L = JSON.parse(localStorage.getItem('sc.faults') || '[]'); L.unshift({ at: Date.now(), where, name: (e && e.name) || '', msg: String((e && (e.message || e)) || '').slice(0, 300) }); localStorage.setItem('sc.faults', JSON.stringify(L.slice(0, 30))); } catch (er) { /* storage full or blocked: the console still has it */ }
  if (said) { failed.set(where, said); drawNote(); }
}
fault.ok = where => { if (failed.delete(where)) drawNote(); };
addEventListener('error', ev => fault('page', ev.error || ev.message));
addEventListener('unhandledrejection', ev => fault('page (async)', ev.reason));
const safely = (name, f) => { try { f(); drawErr.delete(name); } catch (e) { fault('draw ' + name, e); drawErr.add(name); } drawNote(); };
// Settings shows where each thing stands, not what it is
function paintSettingValues() {
  const set = (id, t) => { const el = $(id); if (el && t) el.textContent = t; };
  set('setSmsV', smsStatus()[1]);
  const bt = tx.filter(t => String(t.id).startsWith('sc')).concat(dtx.filter(t => String(t.id).startsWith('sc'))).sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  set('setBtV', bt ? `Last used ${nice(iso(new Date(bt.at || pd(bt.date))))}` : 'Not set up');
  set('setNtV', `${remDays()} day${remDays() === 1 ? '' : 's'} before`);
  let lk = null; try { lk = JSON.parse(localStorage.getItem('sc.lock') || 'null'); } catch (e) {}
  const after = +(localStorage.getItem('sc.lockafter') ?? 3e5), mins = Math.round(after / 6e4);
  set('setPvV', lk ? `${lk.cred ? 'Face ID' : 'PIN'} · ${after <= 0 ? 'always' : mins >= 60 ? Math.round(mins / 60) + ' h' : mins + ' min'}` : 'Off'); // Hide Amounts is its own switch
  const fm = ((dom.family || {}).people || []).filter(p => !p.archived); set('setFamV', fm.length ? `${fm.length} member${fm.length === 1 ? '' : 's'}` : 'Budget');
  const on = (smsStatus()[0] === 'ok' ? 1 : 0) + (bt ? 1 : 0); set('setScV', on ? `${on} on` : 'Set up'); // the iCloud copy is read by the shortcut, so Pocket can't tell
  const bn = ($('abVer').textContent.match(/build (\d+)/) || [])[1]; set('setAbV', bn ? 'Build ' + bn : '');
  // About › Developer: what this phone measured on the last open, and the last real error saving its copy
  try { const S = JSON.parse(localStorage.getItem('sc.splash') || 'null'); if (S) set('devSplash', `Logo at ${S.logo} pt · launch picture ${S.launch} pt${S.logo === S.launch ? ' ✓' : ''} · screen ${S.screen} · page ${S.page}${S.app ? '' : ' · in Safari'}`); } catch (e) {}
  try { const F = (JSON.parse(localStorage.getItem('sc.faults') || '[]')).find(x => x.where === 'saving the copy on this phone'); if (F) set('devSave', `Last error ${nice(iso(new Date(F.at)))}: ${F.name || 'error'} – ${F.msg}`.slice(0, 160)); } catch (e) {}
}
// ONE Pocket sheet for every question and small form (instead of iPhone's own pop-ups):
// sheet({ title, text, fields: [{ id, label, type, value, options }], ok, danger }) → values, or null when cancelled
/* The one form (forms redesign, 28 Dec): a title with × to close, then short rows (the label on the left, the value on
   the right) in groups, one big amount where there is one, a line that says what Save will do, one main button, and
   quiet extra actions (Remove…) at the end. Every sheet in Pocket is drawn here, so a change lands on all of them.
   o: { title, text, top (html above the rows), html, lines, fields, say (text, or v => text, kept up to date), ok, danger, cancel: null, foot (html) }
   a field: { id, label, value } plus one of: big (amount with − / +), rows (payment picker), checks (switch list),
   options ([value, label] pairs: up to 3 short ones are one-tap pills, up to 6 are chips, more a list), type 'date'
   (Today · Yesterday · a date; quick: false for a due date), more (folded under More details; dflt = its untouched value), type 'number' | 'password' | 'text' | 'month', mode 'digits' (card or PIN digits: number
   pad, no AutoFill) or 'amount' (a decimal pad that takes 1,234.50), suggest (names offered while typing); o.check(v) → a mistake in words, form stays open */
let pkPending = null; // the open form's "closed without an answer", for when another form takes its place
function sheet(o) {
  let d = $('pkSheet');
  if (!d) { d = document.createElement('dialog'); d.id = 'pkSheet'; d.className = 'sheet-dlg'; document.body.append(d); }
  // a field with `rows` is a payment picker: a search box over real payment rows (icon, name, date · account, amount), one tap picks
  const pick = x => `<input type="hidden" id="pk_${x.id}" value="${esc(x.value ?? '')}"><input type="search" class="pk-q" data-pkq="${x.id}" placeholder="Search name or amount" autocomplete="off" enterkeyhint="search"><div class="pk-rows" data-pkrows="${x.id}">${x.rows.map(r => ui.tx({ attr: `type="button" data-pkv="${esc(r.v)}" data-pkf="${x.id}" data-pks="${esc((r.title + ' ' + Math.abs(r.a)).toLowerCase())}" aria-pressed="${String(r.v) === String(x.value)}"`, cat: r.cat, color: catColor(r.cat), title: r.title, sub: r.sub, v: r.a, cur: r.cur })).join('')}</div>`;
  // a field with `big` is an amount with − and + (steps of `step`): the main number of a sheet
  const big = x => `<div class="pk-hero"><label for="pk_${x.id}">${esc(x.label)}</label><div class="pk-big"><button type="button" class="ghost" data-pkstep="-${x.step || 100}" data-pkf="${x.id}" aria-label="Less">−</button><input id="pk_${x.id}" inputmode="decimal" autocomplete="off" value="${esc(x.value ?? '')}" placeholder="0"><button type="button" class="ghost" data-pkstep="${x.step || 100}" data-pkf="${x.id}" aria-label="More">+</button></div></div>`;
  // a field with `checks` is a list of switches ([value, label] pairs, or [value, label, line under it]; `value` is the list switched on)
  const checks = x => `<div class="pk-g" id="pk_${x.id}" role="group" aria-label="${esc(x.label)}"><div class="pk-gh">${esc(x.label)}</div>${x.checks.map(([v, t, sub]) => `<label class="pk-r"><span>${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><input type="checkbox" role="switch" class="sw" data-pkc="${x.id}" value="${esc(v)}" ${(x.value || []).includes(v) ? 'checked' : ''}></label>`).join('')}</div>`;
  const opt = (x, L, cls) => `<input type="hidden" id="pk_${x.id}" value="${esc(x.value ?? '')}"><span class="${cls}" role="group" aria-label="${esc(x.label)}">${L.map(([v, t]) => `<button type="button" data-pkv="${esc(v)}" data-pkf="${x.id}" aria-pressed="${String(v) === String(x.value ?? '')}">${esc(t)}</button>`).join('')}</span>`;
  const short = x => x.options.length <= 3 && x.options.reduce((n, [, t]) => n + String(t).length, 0) <= 26;
  const kind = x => x.big ? 'big' : x.rows ? 'pick' : x.checks ? 'checks' : x.options ? (short(x) ? 'pills' : x.options.length <= 6 && x.options.every(([, t]) => String(t).length <= 22) ? 'chips' : 'list') : x.type === 'date' ? 'date' : 'input';
  const iso0 = n => { const t = new Date(); t.setDate(t.getDate() - n); return iso(t); };
  const row = x => {
    const k = kind(x), lab = `<label for="pk_${x.id}">${esc(x.label)}</label>`;
    if (k === 'pills') return `<div class="pk-r">${lab}${opt(x, x.options, 'pk-p')}</div>`;
    if (k === 'chips') return `<div class="pk-r pk-rc">${lab}${opt(x, x.options, 'pk-c')}</div>`;
    if (k === 'list') return `<div class="pk-r">${lab}<select id="pk_${x.id}">${x.options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(x.value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
    if (k === 'date' && x.quick === false) return `<div class="pk-r">${lab}<input id="pk_${x.id}" type="date" value="${esc(x.value ?? '')}"></div>`; // a due date: no Today / Yesterday
    if (k === 'date') { const q = [[iso0(0), 'Today'], [iso0(1), 'Yesterday']];
      return `<div class="pk-r">${lab}<span class="pk-p pk-day">${q.map(([v, t]) => `<button type="button" data-pkday="${v}" data-pkf="${x.id}" aria-pressed="${v === x.value}">${t}</button>`).join('')}<input id="pk_${x.id}" type="date" value="${esc(x.value ?? '')}" aria-label="${esc(x.label)}"></span></div>`; }
    const digits = x.mode === 'digits', num = x.type === 'number' || x.mode === 'amount';
    // a password here is a secret for Pocket (wallet, backup), not an account password: dots on screen, and never a password
    // field, which makes iPhone offer to create and save a password every time
    return `<div class="pk-r">${lab}<input id="pk_${x.id}" type="${digits || x.mode === 'amount' || x.type === 'password' ? 'text' : x.type || 'text'}"${x.type === 'password' ? ' class="secret"' : ''} ${num ? 'inputmode="decimal" step="any"' : digits ? 'inputmode="numeric" pattern="[0-9]*"' : ''} autocomplete="off" ${x.placeholder ? `placeholder="${esc(x.placeholder)}"` : ''} ${x.suggest ? `list="pk_${x.id}_l"` : ''} ${x.attrs || ''} enterkeyhint="next" value="${esc(x.value ?? '')}">${x.suggest ? `<datalist id="pk_${x.id}_l">${x.suggest.map(n => `<option value="${esc(n)}">`).join('')}</datalist>` : ''}</div>`;
  };
  let f = '', grp = '';
  const flush = () => { if (grp) f += `<div class="pk-g">${grp}</div>`; grp = ''; };
  // x.when(v): a row shown only while it applies (a credit limit for a card, not an account)
  const tag = (x, h) => x.when ? h.replace(/^<div class="/, `<div data-pkwhen="${x.id}" class="`) : h;
  // x.more: an optional row, folded under "More details" so a form shows what it needs first
  let more = '';
  for (const x of o.fields || []) { const k = kind(x); if (x.more && !['big', 'pick', 'checks'].includes(k)) { more += tag(x, row(x)); continue; }
    if (k === 'big') { flush(); f += big(x); } else if (k === 'pick') { flush(); f += `<div class="pk-pick"><label for="pk_${x.id}">${esc(x.label)}</label>${pick(x)}</div>`; } else if (k === 'checks') { flush(); f += checks(x); } else grp += tag(x, row(x)); }
  flush();
  if (more) f += `<details class="pk-more"${(o.fields || []).some(x => x.more && x.value != null && x.value !== '' && String(x.value) !== String(x.dflt ?? '')) ? ' open' : ''}><summary>More details</summary><div class="pk-g">${more}</div></details>`;
  const X = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const lines = o.lines && o.lines.length ? `<div class="pk-g">${o.lines.map(([a, b]) => `<div class="pk-r"><span>${esc(a)}</span><b>${esc(b || '')}</b></div>`).join('')}</div>` : '';
  d.innerHTML = `<form method="dialog" class="sheet-in pk-form"><div class="pk-hd"><div><h2>${esc(o.title)}</h2>${o.text ? `<p class="sub">${esc(o.text)}</p>` : ''}</div><button value="cancel" class="pk-x" formnovalidate aria-label="${esc(o.cancel || 'Close')}">${X}</button></div><div class="pk-top">${typeof o.top === 'function' ? '' : o.top || ''}</div>${o.html || ''}${lines}${f}
    <div class="pk-ft"><p class="pk-say" aria-live="polite"${o.say ? '' : ' hidden'}></p><button value="ok" class="pk-ok${o.danger ? ' danger' : ''}">${esc(o.ok || 'OK')}</button>${o.foot || ''}</div></form>`;
  const values = () => { const v = {}; for (const x of o.fields || []) v[x.id] = x.checks ? [...d.querySelectorAll(`[data-pkc="${x.id}"]:checked`)].map(i => i.value) : $('pk_' + x.id).value; return v; };
  // what follows the form as it changes: the summary line, a top drawn from the values (o.top(v)), rows that apply (x.when)
  const say = () => { const p = d.querySelector('.pk-say'); if (!p) return; const v = values(); p.classList.remove('bad'); const t = !o.say ? '' : typeof o.say === 'function' ? o.say(v) : o.say; p.textContent = t || ''; p.hidden = !t;
    if (typeof o.top === 'function') d.querySelector('.pk-top').innerHTML = o.top(v);
    for (const x of o.fields || []) if (x.when) { const r = d.querySelector(`[data-pkwhen="${x.id}"]`); if (r) r.hidden = !x.when(v); } };
  say(); if (typeof o.say === 'function' || o.check || typeof o.top === 'function' || (o.fields || []).some(x => x.when)) { d.oninput = say; d.onchange = say; d.onclick = say; }
  // o.check(v) → a mistake in words: it shows where the summary is and the form stays open
  d.querySelector('form').addEventListener('submit', ev => { if (!o.check || (ev.submitter && ev.submitter.value !== 'ok')) return;
    const err = o.check(values()); if (!err) return; ev.preventDefault(); const p = d.querySelector('.pk-say'); p.textContent = err; p.hidden = false; p.classList.add('bad'); });
  // one form at a time: a form opened while another is showing takes its place, and the one it replaces answers "closed"
  if (pkPending) pkPending();
  return new Promise(res => {
    const end = () => { pkPending = null; d.oninput = d.onchange = d.onclick = null; if (d.returnValue !== 'ok') return res(null); res(values()); };
    pkPending = () => { d.removeEventListener('close', end); pkPending = null; res(null); };
    d.addEventListener('close', end, { once: true });
    if (!d.open) d.showModal(); const first = d.querySelector('.pk-hero input, .pk-r input:not([type=hidden]):not([type=date]):not([readonly])'), h = d.querySelector('h2'); h.tabIndex = -1;
    setTimeout(() => (first || h).focus({ preventScroll: true }), 60); // a picker's search box waits for a tap, so the keyboard doesn't cover the list
  });
}
// Today / Yesterday beside a date: one tap sets it; a date picked by hand clears them
document.addEventListener('click', e => {
  const b = e.target.closest('#pkSheet [data-pkday]'); if (!b) return; e.preventDefault();
  const i = $('pk_' + b.dataset.pkf); i.value = b.dataset.pkday; i.dispatchEvent(new Event('input', { bubbles: true }));
  b.parentElement.querySelectorAll('[data-pkday]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});
document.addEventListener('input', e => { const i = e.target.closest('#pkSheet .pk-day input'); if (i) i.parentElement.querySelectorAll('[data-pkday]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.pkday === i.value))); });
document.addEventListener('click', e => {
  const r = e.target.closest('#pkSheet [data-pkv]'); if (!r) return; e.preventDefault();
  const i = $('pk_' + r.dataset.pkf); i.value = r.dataset.pkv; i.dispatchEvent(new Event('input', { bubbles: true }));
  r.parentElement.querySelectorAll('[data-pkv]').forEach(b => b.setAttribute('aria-pressed', String(b === r)));
});
document.addEventListener('click', e => {
  const b = e.target.closest('#pkSheet [data-pkstep]'); if (!b) return; e.preventDefault();
  const i = $('pk_' + b.dataset.pkf), v = (+String(i.value).replace(/[^\d.]/g, '') || 0) + +b.dataset.pkstep; i.value = String(Math.max(0, Math.round(v)));
});
document.addEventListener('input', e => {
  const q = e.target.closest('#pkSheet [data-pkq]'); if (!q) return; const t = q.value.trim().toLowerCase();
  document.querySelectorAll(`#pkSheet [data-pkf="${q.dataset.pkq}"]`).forEach(b => { b.hidden = !!t && !b.dataset.pks.includes(t); });
});
/* One ⓘ for every page (design rule): a small button that opens a short sheet of label–value lines.
   The lines travel in the button itself, so nothing is kept between renders. */
function infoI(title, lines, label) { return `<button type="button" class="info-i" data-info="${esc(JSON.stringify([title, lines.filter(Boolean)]))}" aria-label="${esc(label || 'About ' + title.toLowerCase())}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-info"/></svg></button>`; }
document.addEventListener('click', e => {
  const b = e.target.closest('[data-info]'); if (!b) return; e.preventDefault(); e.stopPropagation();
  try { const [title, lines] = JSON.parse(b.dataset.info); sheet({ title, lines: lines.map(l => Array.isArray(l) ? l : [l, '']), ok: 'Done', cancel: null }); } catch (er) { /* a broken payload opens nothing */ }
}, true);
async function ask(title, ok = 'OK', danger = false, text = '') { return !!(await sheet({ title, text, ok, danger })); }

/* ---------- One Undo for every change: a toast with Undo for a few seconds ----------
   Any Save, Delete or Swap in any sheet is remembered for a moment, so a slip can be taken back. */
document.addEventListener('click', e => {
  const b = e.target.closest('dialog:not(#pkSheet) button[value=save], dialog:not(#pkSheet) button[value=del], dialog:not(#pkSheet) button[value=flip]'); if (!b || held) return;
  const what = b.value === 'del' ? 'Deleted' : b.value === 'flip' ? 'Swapped' : 'Saved';
  setTimeout(() => undoable(what), 120);
}, true);
// Settings › History: the newest 30, more on tap
let histShow = 30;
function renderHistory() {
  const L = settings.history || [], box = $('histList'); if (!box) return;
  const when = t => { const d = new Date(t); return `${nice(iso(d))} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  box.innerHTML = L.length ? `<div class="card list">${L.slice(0, histShow).map(e => `<div class="item rem-i"><span class="rem-t"><b>${esc(e.t)}</b><span>${when(e.at)}</span></span>${e.undone ? '<span class="sub">Undone</span>' : e.gone ? '' : `<span class="rem-acts"><button type="button" class="ghost small" data-hundo="${esc(e.id)}">Undo</button></span>`}</div>`).join('')}</div>${L.length > histShow ? '<button type="button" class="ghost small" data-hmore style="width:100%;margin-top:10px">Show more</button>' : ''}`
    : '<div class="card"><p class="empty">No changes yet. Each change you make shows here, with Undo.</p></div>';
}
document.addEventListener('click', async e => {
  if (e.target.closest('[data-hmore]')) { histShow += 60; renderHistory(); return; }
  const b = e.target.closest('[data-hundo]'); if (!b) return;
  const x = (settings.history || []).find(h => h.id === b.dataset.hundo); if (!x || !(await ask(`Undo “${x.t}”?`, 'Undo'))) return;
  const m = undoChange(x.id); if (m) sheet({ title: m, ok: 'OK', cancel: null });
});
// the Undo toast for any change just made: it notes the change in the history now and undoes exactly that entry
function undoable(title, body = '') {
  const e = recordChange(); if (!e) return;
  undoToast(title, body, () => { const m = undoChange(e.id); if (m) sheet({ title: m, ok: 'OK', cancel: null }); });
}
let undoFn = null, undoTimer = null;
function undoToast(title, body, fn) {
  undoFn = fn; const t = $('toast'); t.dataset.go = 'undo';
  $('toastT').textContent = title; $('toastB').textContent = body ? body + ' · Tap to undo' : 'Tap to undo';
  t.classList.add('on'); clearTimeout(undoTimer); undoTimer = setTimeout(() => { t.classList.remove('on'); if (t.dataset.go === 'undo') { t.dataset.go = 'reminders'; undoFn = null; } }, 6000);
}

/* ---------- One statement door: every statement, any bank, any country, passes through here ----------
   Reading happens first; nothing is saved until you tap Add. Several files at once give one answer.
   Inside a statement's dates the statement wins; months outside it are never touched. */
let held = false;
const putBack = (cur, val) => { if (Array.isArray(cur)) { cur.length = 0; cur.push(...val); } else { for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, val); } };
function stmtBegin() {
  if (held) return null;
  held = true;
  return { snap: JSON.stringify({ tx, settings, dom, dtx }), ids: new Set([...tx, ...dtx, ...(settings.wtx || [])].map(t => t.id)) };
}
function stmtRestore(snap) {
  const o = JSON.parse(snap);
  const byM = L => { const m = {}; for (const t of L) (m[t.date.slice(0, 7)] ||= []).push(t); return m; };
  const diff = (a, b) => { const A = byM(a), B = byM(b); return new Set([...new Set([...Object.keys(A), ...Object.keys(B)])].filter(k => JSON.stringify(A[k] || []) !== JSON.stringify(B[k] || []))); };
  const mt = diff(tx, o.tx), md = diff(dtx, o.dtx);
  tx = o.tx; dtx = o.dtx; putBack(settings, o.settings); putBack(dom, o.dom); rebaseRows(); // undoing an import takes its rows back on purpose
  for (const m of mt) dirtyMonths.add(m); for (const m of md) dDirtyMonths.add(m); settingsDirty = true; dSettDirty = true; dataChanged();
}
// where a row lives, in words: works for any bank, card or country
function stmtWhere(t, kind) {
  if (kind === 'dtx') { const a = (dom.accounts || []).find(x => x.id === t.acct); return a ? placeName(a.bank, 'savings', acctProduct(a.type)) : 'Bank in India'; }
  if (kind === 'wtx') { const b = (settings.banks || []).find(x => 'bank:' + x.id === t.item); return b ? placeName(b.bank, b.type === 'card' ? 'card' : b.type === 'savings' ? 'savings' : 'current') + (b.last4 ? ' ••' + b.last4 : '') : 'Account'; }
  return t.src ? srcName(t.src) : 'Account';
}
async function stmtEnd(h, problems) {
  if (!h) return;
  const fresh = [];
  for (const [kind, L] of [['tx', tx], ['dtx', dtx], ['wtx', settings.wtx || []]]) for (const t of L) if (!h.ids.has(t.id)) fresh.push([kind, t]);
  const now = new Set([...tx, ...dtx, ...(settings.wtx || [])].map(t => t.id)); let merged = 0; for (const id of h.ids) if (!now.has(id)) merged++;
  const changed = JSON.stringify({ tx, settings, dom, dtx }) !== h.snap;
  const by = {}; for (const [k, t] of fresh) { const w = stmtWhere(t, k); (by[w] ||= []).push(t.date); }
  const mon = d => MNAME[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
  // a statement row that replaces the same payment from an export or SMS is already in Pocket, not new
  const net = Math.max(0, fresh.length - merged);
  const lines = Object.entries(by).map(([w, ds]) => { ds.sort(); return [w, `${ds.length} read · ${mon(ds[0])}${mon(ds[0]) !== mon(ds[ds.length - 1]) ? ' – ' + mon(ds[ds.length - 1]) : ''}`]; });
  lines.push(['New', String(net)]); if (merged) lines.push(['Already in Pocket', String(Math.min(merged, fresh.length) || merged)]);
  if (problems) lines.push([problems, '']);
  held = false; setTimeout(drainSmsQueue, 0);
  if (!fresh.length && !merged) {
    stmtRestore(h.snap); flush(); renderAll();
    await sheet(problems ? { title: 'Not added', text: problems, ok: 'Close', cancel: null } : { title: 'Already in Pocket', text: 'Every row in this statement is already here.', ok: 'Close', cancel: null });
    return;
  }
  const ok = await sheet({ title: net ? `Add ${net} new transaction${net === 1 ? '' : 's'}?` : 'Nothing new, use the statement?', lines, ok: net ? 'Add' : 'Use statement' });
  if (!ok) { stmtRestore(h.snap); flush(); renderAll(); return; }
  if (changed) { for (const t of tx) dirtyMonths.add(t.date.slice(0, 7)); for (const t of dtx) dDirtyMonths.add(t.date.slice(0, 7)); settingsDirty = true; dSettDirty = true; dataChanged(); }
  flush(); renderAll();
  undoToast('Statement added', `${net} new`, () => { stmtRestore(h.snap); flush(); renderAll(); });
}
/* Pocket's own changes to your data (repairs, merging the same payment from two files, instalments settled by real
   payments, the name book, family bills found) run here, once after your data changes: loaded, arrived from your other
   device, or changed by you. Drawing a page never runs them, so opening a page never changes or saves anything.
   Each step remembers the data generation it last ran on, so one that loads later (names.js, family.js) still runs once. */
let dataGen = 1, repairing = false;
const changeSteps = [];
function dataChanged() { if (!repairing) { dataGen++; dataVer++; } }
function onChange(name, f) { changeSteps.push({ name, f, gen: 0 }); }
function afterChange() {
  if (repairing || !changeSteps.some(s => s.gen !== dataGen)) return;
  repairing = true;
  try { for (const s of changeSteps) if (s.gen !== dataGen) { s.gen = dataGen; safely(s.name, s.f); dataVer++; } }
  finally { repairing = false; }
  if (hSettle && window.__core.applyNames) { hSettle = false; histSnap(); } // what Pocket did by itself on load is the starting point, not your change
  if (mergeChoices && !hSettle) { const c = mergeChoices; mergeChoices = null; logChoices(c); }
}
onChange('card numbers', cardNumbers);
onChange('kept rows', keepEveryRow);
onChange('sms', fixSmsLive);
onChange('reconcile', reconcile);
onChange('plans', () => { if (settlePlans()) persist([], true); }); // instalments paid by real payments (before History's starting point on load)
function renderAll() {
  dataVer++;
  afterChange();
  safely('settings', paintSettingValues);
  if (PAGES[curView] && !$('v-' + curView).hidden) safely(curView, PAGES[curView]);
  safely('cards', refreshCards);
  // a page that isn't on screen isn't drawn now: it is marked stale and drawn when you open it (show), so one change costs
  // one page, not fifteen. Home, the bell's count and the world/notification hooks always run: they feed what is on screen.
  for (const [n, f] of [['reminders', renderReminders]]) safely(n, f);
  for (const [v, L] of Object.entries(pageDraws())) { if ($('v-' + v) && !$('v-' + v).hidden) L.forEach(([n, f]) => safely(n, f)); else stale.add(v); }
  const X = window.__core;
  if (X.renderDom) safely('hub', X.renderHub);
  if (X.renderWorld) safely('world', X.renderWorld);
}
show(location.hash.slice(1));
renderAll();
initStore();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // A new version takes over as soon as it's downloaded: reload once, at a calm moment (no sheet open, nothing being typed)
  const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSW || reloaded) return;
    const go = () => { if (reloaded) return; if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { setTimeout(go, 3000); return; } reloaded = true; location.reload(); };
    go();
  });
  navigator.serviceWorker.register('sw.js').then(r => { const chk = () => r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) chk(); }); }).catch(() => {});
}
window.__app = { importFile, get tx() { return tx; }, get settings() { return settings; } };
}
