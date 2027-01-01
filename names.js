// One list of names for every payment in Pocket (UAE and India).
// A name you give a payment is kept here once, and applied to every matching payment, past and future,
// before any page draws, so Activity, account pages, Subscriptions, Coming up, search and Excel all agree.
const C = window.__core;
const { $, esc, nice } = C;

const W = () => (C.settings.names ||= []);         // [{ c: 'AE' | 'IN', ks: [keys], a: amount (used with keys that say nothing), id: one payment only, name }]
const list = c => c === 'IN' ? C.dtx : C.tx;
// Keys that say nothing about who was paid ("RS", "SMS", "UPI"…) are matched together with the amount
const GENERIC = /^(RS\.?|INR|AED|SMS|UPI|NEFT|IMPS|RTGS|ATM|POS|TRANSFER|PAYMENT|DEBIT|CREDIT|MONEY IN|CARD \/ BANK PAYMENT|ACCOUNT DEBITED|ACCOUNT CREDITED)$/i;
const generic = k => !k || String(k).trim().length < 3 || GENERIC.test(String(k).trim()) || /^AUTOPAY\s*·\s*\S{1,5}$/i.test(String(k).trim());
const near = (x, a) => Math.abs(Math.abs(x) - a) <= Math.max(1, a * 0.1);
const keysOf = r => r.ks || (r.k ? [r.k] : []);
const fits = (r, t, c) => r.c === c && (r.id ? r.id === t.id : keysOf(r).includes(t.key) && (!generic(t.key) || r.a == null || near(t.amount, r.a)));
const ruleFor = (t, c) => W().find(r => r.id && fits(r, t, c)) || W().find(r => !r.id && fits(r, t, c));
// Everything a rule would rename: used for the preview before saving
// the same payee (same key), plus every payment of the same repeat charge (a subscription can arrive under different bank wordings)
const matches = (t, c, onlyThis) => {
  if (onlyThis) return [t];
  const ids = new Set(C.subMembers ? C.subMembers(t, c) : []);
  return list(c).filter(x => (x.amount > 0) === (t.amount > 0) && (ids.has(x.id) || (x.key === t.key && (!generic(t.key) || near(x.amount, Math.abs(t.amount))))));
};

/* ---------- old entries named after the currency ("Rs") get their real name back from the SMS they came from ---------- */
function repairCurrencyNames() {
  const log = C.smsLogGet ? C.smsLogGet() : [];
  if (!log.length || !window.__parseSms) return false;
  let changed = false;
  for (const [c, L] of [['AE', C.tx], ['IN', C.dtx]]) for (const t of L) {
    if (!/^(RS\.?|INR|AED)$/i.test(String(t.label || t.desc || '').trim())) continue;
    for (const s of log) {
      const p = window.__parseSms(s.t || ''); if (!p || !p.who || /^(rs\.?|inr|aed)$/i.test(p.who)) continue;
      if (Math.abs(p.amt - Math.abs(t.amount)) > 0.005 || (p.date && p.date !== t.date) || (c === 'IN') !== (p.where === 'india')) continue;
      // the same charge on other days (same old name, same amount) is the same payee
      const oldKey = t.key;
      for (const x of L) if (x === t || (x.key === oldKey && Math.abs(Math.abs(x.amount) - Math.abs(t.amount)) < 0.005)) { x.desc = x.label = p.who; x.key = p.who.toUpperCase(); delete x.label0; }
      changed = true; break;
    }
  }
  return changed;
}

/* ---------- applied after your data changes (the one after-change step in app.js) ---------- */
C.applyNames = () => {
  // each time, not once: a once-only flag was used up when this ran before your data had loaded, and the repair only
  // touches rows still named after a currency, so running it again changes nothing
  if (window.__parseSms && C.smsLogGet && repairCurrencyNames()) { C.persist([], true); C.dpersist([], true); }
  const yours = new Set();
  for (const c of ['AE', 'IN']) for (const t of list(c)) {
    const r = ruleFor(t, c); if (r) yours.add(t);
    if (r) { if (t.label0 === undefined) t.label0 = t.label ?? t.desc; t.label = r.name; moveCat(t, c); }
    else if (t.label0 !== undefined) { t.label = t.label0; delete t.label0; }
    // a name Pocket made from the bank's text (not one you typed) comes from the one name book
    if (!r) book(t, c);
  }
  for (const t of (C.settings.tabby && C.settings.tabby.tx) || []) { const n = tidy(t.mer); if (n && n !== t.mer) t.mer = n; }
  sameSpelling([...C.tx, ...C.dtx, ...(C.settings.wtx || [])]);
  for (const t of C.settings.wtx || []) { const r = ruleFor(t, 'W'); if (r) { yours.add(t); if (t.label0 === undefined) t.label0 = t.label ?? t.desc; t.label = r.name; } else book(t, 'W'); } // every other country too
  sameShop([...C.tx, ...C.dtx, ...(C.settings.wtx || [])], yours);
};
C.onChange("names", C.applyNames); // after your data changes, never on a plain redraw
C.nameOf = t => t.label || t.desc;

/* ---------- The name book: one short, clean name for every payment, from any bank, any source ----------
   Same shop = same name; the same kind of service = one name (every taxi company is "Taxi", the company stays as
   the shop underneath); moves between your own money get fixed names (Card 9002 repayment, Tabby, Tamara);
   people are first name + initial; a shop-type word the category already says comes off; at most 18 letters. */
const TYPEW = /\s+(RESTAURANTS?|RESTURANTS?|RESTAURANT AND CAFETERIA|CAFETERIA|CAFTERIA|CAFETRIA|CAFTARIA|CAFETERIYA|CAFE|COFFEE SHOP|SUPERMARKET|HYPERMARKET|MINIMART|MINI MART|GROCERY|GROCERIES|PHARMACY|GENTS SALOON|LADIES SALOON|SALOON|SALON|BARBER SHOP|TRADING|SERVICES|L\.?L\.?C)$/i;
const TITLES = /^(MR|MRS|MS|MISS|DR|SMT|SHRI|SRI|MOHD\.?)\s+/i;
const ROOMW = /\bROOM\b|\bRENT\b|LANDLORD|BED ?SPACE/; // words that make a payment to a person rent
const noRoom = s => s.replace(/\b(ROOM|RENT|LANDLORD|BED ?SPACE)\b/g, ' ').replace(/\s+/g, ' ').trim();
const fit = (n, max = 20) => { const w = n.split(' '); let o = ''; for (const x of w) { if ((o + ' ' + x).trim().length > max && o) break; o = (o + ' ' + x).trim(); } return o.replace(/\s+(Al|El|The|Of|And|&|New)$/i, '') || o; };
const person = (s) => { const w = String(s).replace(TITLES, '').replace(TITLES, '').trim().split(/\s+/).filter(Boolean); if (!w.length) return ''; const f = tidy(w[0].toUpperCase()); const i = w.length > 1 && !/^[A-Z]$/i.test(w[0]) ? ' ' + w[1][0].toUpperCase() + '.' : ''; return f + i; };
function bookName(t, c) {
  const src = C.bankText(t.desc || t.label), D = src.toUpperCase(), L = String(t.label || ''), out = t.amount < 0;
  let m;
  // moves between your own money
  const paidTo = (window.__same.cardPayOut.test(D) && window.__same.cardRef(D)) || ((L.match(/^Payment to credit card ••(\d{4})/) || [])[1]); // shared card reader (same.js)
  // a card payment has two rows, one on each side (named by side, linked in each sheet): money leaving the account…
  if (paidTo && out) return { name: `Paid card ••${paidTo}`, cat: 'ccpay', fixed: 1 };
  if (t.amount > 0 && window.__same.cardToPlan.test(D)) return { name: 'Moved to Card EMI', cat: 'loan', fixed: 1 };
  if (out && t.onCard && window.__same.planPayoff.test(D)) return { name: 'Card EMI paid off early', cat: 'loan', fixed: 1 }; // what was left of a plan, back on the card: not a new spend // the plan's credit, not a refund (same.js)
  // …and the same money reaching the card (the statement row, or the bank's SMS saved on the card): never income
  if ((t.onCard || (t.src === 'Manual' && t.paid === 'card')) && t.amount > 0 && (paidTo || window.__same.cardPayIn.test(D) || /^Card payment$/i.test(L))) return { name: 'Payment received', cat: 'ccpay', fixed: 1 };
  if (out && t.link === 'tabby') { const l4 = ((C.dom && C.dom.wallet) || {}).tbL4; return { name: l4 ? `Paid card ••${l4}` : 'Paid Tabby Card', cat: 'ccpay', fixed: 1 }; } // matched to a Tabby Card statement by amount and date
  if (out && /TABB(Y|\*)/.test(D)) return { name: 'Tabby', cat: 'bnpl', sub: 'Tabby', fixed: 1 };
  if (out && /TAMARA/.test(D)) return { name: 'Tamara', cat: 'bnpl', sub: 'Tamara', fixed: 1 };
  if (/SALARY|PAYROLL/.test(D) && !out) return { name: 'Salary', cat: 'salary', fixed: 1 };
  if (/^Sent home/i.test(L) || /RMA REF:.*INR|\bDIRECT ?REMIT\b/.test(D)) return { name: 'Sent home', cat: 'remit', fixed: 1 };
  // India's own bank rows, worded once here (any Indian bank)
  if (!out && /^(CREDIT INTEREST|INTEREST CREDIT|INT\.? ?PD|INTEREST PAID)\b/.test(D)) return { name: 'Interest credited', cat: 'interest', fixed: 1 };
  if (/^(REV )?PMJJBY\b/.test(D)) return { name: /^REV/.test(D) ? 'PMJJBY insurance refund' : 'PMJJBY life insurance', cat: out ? 'insurance' : 'refund', fixed: 1 };
  if (/^(REV )?PMSBY\b/.test(D)) return { name: /^REV/.test(D) ? 'PMSBY insurance refund' : 'PMSBY accident insurance', cat: out ? 'insurance' : 'refund', fixed: 1 };
  if (/FINANCE CHARGE/.test(D) || /^Interest( \(finance charges\))?$/i.test(L)) return { name: 'Interest', cat: 'charges', fixed: 1 };
  if ((m = src.match(/(?:EMI|INSTAL+MENT PLAN)[^(]*\((\d+\/\d+)\)/i)) || (m = L.match(/^Card EMI (\d+\/\d+)/))) return { name: `Card EMI ${m[1]}`, cat: 'loan', fixed: 1 };
  if (/ANNUAL FEE/.test(D)) return { name: 'Annual fee', cat: 'charges', fixed: 1 };
  if (/LATE (PAYMENT )?(FEE|CHARGE)/.test(D)) return { name: 'Late fee', cat: 'charges', fixed: 1 };
  if (/CASH ADVANCE FEE|CASH WITHDRAWAL FEE/.test(D)) return { name: 'Cash advance fee', cat: 'charges', fixed: 1 };
  if (/^VAT\b|\bVAT ON\b/.test(D)) return { name: 'VAT', cat: 'charges', fixed: 1 };
  if (out && (/\bATM\b.*\b(CHGS?|CHARGES?|FEES?|INSUF)/.test(D) || /\b(CHGS?|CHARGES?|FEES?)\b.*\bATM\b/.test(D))) return { name: 'ATM charges', cat: 'charges', fixed: 1 };
  if (out && /\bATM\b|CASH WITHDRAWAL|\b(SWITCH|ATM) WDL\b/.test(D)) return { name: 'ATM withdrawal', cat: 'cash', fixed: 1 };
  if (!out && /CASH DEP|CDM/.test(D)) return { name: 'Cash deposit', cat: 'cash', fixed: 1 };
  // the same kind of service, one name; the company stays as the shop
  const raw = /^(card no|cc no|rma\b|ipp\b)/i.test(L) || !L ? src : L; // the bank's text, or the clean name already made from it
  const shop = C.shortName ? C.shortName(raw.replace(/^CARD NO\.?\s*\d{4,6}[*X]+\d{4}\s+/i, '')) : tidy(raw);
  if (/TAXI|CAREEM(?! ?FOOD)|\bUBER\b(?! ?EATS)|\bHALA\b|YANGO|\bBOLT\b/.test(D)) return { name: 'Taxi', cat: 'transport', shop, fixed: 1 };
  if (/BUS ON DEMAND|\bNOL\b|METRO|\bRTA\b/.test(D)) return { name: 'Bus & Metro', cat: 'transport', shop, fixed: 1 };
  if (/SALIK/.test(D)) return { name: 'Salik', cat: 'transport', fixed: 1 };
  if (!out && /^SDM\b|\bCDM\b|CASH DEP/.test(D)) return { name: 'Cash deposit', cat: 'cash', fixed: 1 };
  if (/^KFC\b|KUWAIT FOOD/.test(D)) return { name: 'KFC', cat: 'food', shop, fixed: 1 };
  // money between people, from any bank's wording: To / From first name + initial
  if ((m = D.match(/TRANSFER (FROM|TO)\s+([A-Z][A-Z .]+?)(?=\s+(?:AE\d|[A-Z]{2}\d{2}|MOBIL|BNK|ACC|IBAN|REF|\d)|$)/)) || (m = D.match(/^(?:UPI|IMPS|NEFT)\/(?:(DR|CR))\/\d+\/([A-Z][A-Z .]+?)(?:\/|$)/))) return { name: `${/FROM|CR/.test(m[1]) ? 'From' : 'To'} ${person(m[2])}`, cat: out ? 'transfer' : 'received', fixed: 1 };
  // people: To / From first name + initial; money from your own account abroad says where from
  if ((m = L.match(/^(To|From)\s+(.+)$/i))) {
    const who = m[2].replace(/\(([^)]*)\)\s*$/, '').trim();
    if (/EMIRATES NBD|ENBD/i.test(who)) return { name: `${m[1]} UAE`, fixed: 1 };
    if (out && ROOMW.test(D + ' ' + L.toUpperCase())) return { name: 'Rent', shop: `To ${person(noRoom(who.toUpperCase()))}`, cat: 'rent', fixed: 1 }; // paying a person for a room is rent
    return { name: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${person(who)}` };
  }
  if (/TELEGRAPHIC TR(F|ANSFER)/.test(D)) return { name: 'Bank transfer', cat: out ? 'transfer' : 'received', fixed: 1 }; // a bank-to-bank transfer; your own category (Rent, Family) still wins
  if (/^RMA \d/.test(D)) { const a = (C.readBank(src, t.amount, c).label.match(/…\d{4}$/) || [''])[0]; return { name: 'Bank transfer', shop: a ? 'Account ' + a : '', cat: out ? 'transfer' : 'received', fixed: 1 }; } // the account number as the bank reader reads it
  // a payment to or from a person with no "To / From" in the bank's text (many SMS): first name + initial too
  if (/^(transfer|received|family|rent)$/.test(t.cat || '') && /^[A-Z]{2,}( [A-Z]{2,}){1,3}$/.test(shop.toUpperCase().trim()) && !/^(TO|FROM) /.test(shop.toUpperCase()) && !TYPEW.test(' ' + shop.toUpperCase().trim())) {
    if (out && ROOMW.test(D + ' ' + L.toUpperCase())) return { name: 'Rent', shop: `To ${person(noRoom(shop.toUpperCase()))}`, cat: 'rent', fixed: 1 };
    if (!ROOMW.test(shop.toUpperCase())) return { name: `${out ? 'To' : 'From'} ${person(shop.toUpperCase())}` };
  }
  // shops: the clean shop name, without the shop-type word, short enough for any screen
  let n = shop.replace(TYPEW, '').replace(TYPEW, '');
  if (!n.trim()) n = shop;
  // money back from a shop is a refund, whatever the bank calls it
  return { name: fit(n), shop: n !== shop || fit(n) !== n ? shop : '', cat: !out && (t.onCard || /REFUND|REVERSAL/.test(D)) ? 'refund' : C.guessCat ? C.guessCat(src + ' ' + shop) : '', fixed: !out && t.onCard ? 1 : 0 };
}
// what the book says for this payment; your own renames and categories always win
const WEAK = /^(other|transfer|received|)$/;
// money moving between your own accounts (a card payment, an EMI) is never spending or income, even under a name you gave it
function moveCat(t, c) { const b = bookName({ ...t, label: t.label0 ?? t.label }, c); if (b.fixed && /^(loan|ccpay)$/.test(b.cat || '')) t.cat = b.cat; }
function book(t, c) {
  if (!t.desc && !t.label) return;
  if (t.label0 === undefined) t.label0 = t.label ?? t.desc;
  const b = bookName({ ...t, label: t.label0 }, c);
  if (b.name && b.name !== t.label) t.label = b.name;
  if (b.shop) t.shop = b.shop; else delete t.shop;
  const mine = ((c === 'IN' ? C.dom.rules : C.settings.rules) || {})[t.key];
  // an imported row filed as cash that the book says isn't cash got there by the old ATM reading of the branch text; your own entries keep theirs
  const stuck = t.cat === 'cash' && b.cat !== 'cash' && !t.manual && t.src !== 'Manual';
  if (stuck && !mine && !b.cat) t.cat = C.readBank(t.desc || '', t.amount, c).cat || t.cat;
  // money moving between your own accounts (a card repayment, an EMI moved or paid off) is never spending or a fee, so that fixed
  // reading wins even over a saved category; every other category you chose stays yours
  const move = b.fixed && /^(loan|ccpay)$/.test(b.cat || '');
  if (b.cat && (move || (!mine && (b.fixed || stuck || WEAK.test(t.cat || ''))))) t.cat = b.cat;
  if (b.sub) t.sub = b.sub;
  if (!t.note && t.desc) { const fx = String(t.desc).match(/\s([\d,]+\.\d{2})\s+([A-Z]{3})(?:\s*\(|$)/); if (fx && !['AED', 'INR'].includes(fx[2])) t.note = `${fx[2]} ${fx[1]}`; } // a foreign spend keeps its own amount
}
C.bookName = bookName;
{ // made-up names: a person paid for a room is rent; a plain two-word name on a transfer is a person
  const T = (desc, cat, amount = -500) => bookName({ desc, label: desc, cat, amount });
  setTimeout(() => { try {
    const a = T('To Sameer Room', 'transfer'), b = T('KARTHIK RAJAN', 'transfer'), c = T('TELEGRAPHIC TRF RMA 123', 'other');
    console.assert(a.name === 'Rent' && a.shop === 'To Sameer' && a.cat === 'rent', 'rent to a person', a);
    console.assert(b.name === 'To Karthik R.', 'plain person name', b);
    console.assert(c.name === 'Bank transfer' && c.cat === 'transfer', 'telegraphic transfer', c);
  } catch (e) { console.assert(false, 'name rules ' + e); } }, 0);
}
C.personName = s => person(String(s || '').toUpperCase()) || String(s || '');
function sameSpelling(rows) {
  const by = {}; for (const t of rows) { const k = String(t.label || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (k.length < 4) continue; (by[k] ||= {})[t.label] = (by[k][t.label] || 0) + 1; }
  const best = {}; for (const [k, v] of Object.entries(by)) best[k] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0];
  for (const t of rows) { const k = String(t.label || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (best[k] && best[k] !== t.label) t.label = best[k]; }
}
// One shop, one name: when one name is the start of another in the same category ("Sunrise" and
// "Sunrise Cafteria"), every payment takes the shorter name and the longer one stays as the shop underneath.
// Works for any bank, any country and any source; names you gave yourself are never touched.
function sameShop(rows, yours) {
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const skip = t => !t.label || yours.has(t) || /^(To|From|Card) /.test(t.label);
  const byCat = {};
  for (const t of rows) if (!skip(t)) { const M = (byCat[t.cat || 'other'] ||= new Map()), k = norm(t.label); if (k && !M.has(k)) M.set(k, t.label); }
  const to = new Map();
  for (const [cat, M] of Object.entries(byCat)) for (const k of [...M.keys()].sort((a, b) => a.length - b.length)) {
    const w = k.split(' ');
    for (let n = w.length - 1; n >= 1; n--) { const pre = w.slice(0, n).join(' '); if (pre.length >= 4 && M.has(pre)) { to.set(cat + '|' + k, to.get(cat + '|' + pre) || M.get(pre)); break; } }
  }
  if (!to.size) return;
  for (const t of rows) if (!skip(t)) { const s = to.get((t.cat || 'other') + '|' + norm(t.label)); if (s && s !== t.label) { if (!t.shop) t.shop = t.label; t.label = s; } }
}
C.sameShop = sameShop;
// One name cleaner for every bank and every source (statement, SMS, typed): bank channel words glued to the name
// come off, and names written in capitals get proper casing. Short words like DEWA or ATM stay as they are.
const KEEP = /^(ATM|UPI|NEFT|IMPS|DEWA|SEWA|ADDC|ENOC|ADNOC|EPPCO|LIC|SBI|HDFC|ICICI|IOB|BSNL|JIO|DU|RTA|AED|INR|USD|VAT|TT|EMI|FD|RD|ID|UAE|LLC|FZ|FZE|KFC|IKEA)$/;
const tidy = s => {
  let n = String(s || '').replace(/\s+/g, ' ').trim(); if (!n) return n;
  const caps = n === n.toUpperCase() && /[A-Z]{3}/.test(n);
  if (caps) n = C.stripChannel(n).trim() || n; // the one channel rule (index.html stripChannel)
  if (caps) n = n.toLowerCase().replace(/[a-z0-9][a-z0-9'.&]*/g, w => KEEP.test(w.toUpperCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
  return n;
};
C.tidyName = tidy;

/* ---------- the rename sheet: one for the whole app ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.nm-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.nm-acts{display:flex;gap:6px;flex-shrink:0}.nm-head h2{margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis}
.nm-list{margin:8px 0 4px;border-radius:16px;background:var(--fill);padding:4px 14px}
.nm-r{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid var(--line);font-size:14px}.nm-r:first-child{border-top:0}
.nm-r span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute)}
.nm-opt{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.nm-opt label{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--fill);font:500 15px var(--font);margin:0;text-align:left}.nm-opt label{justify-content:center;cursor:pointer}.nm-opt input{position:absolute;opacity:0;width:1px;height:1px}.nm-opt label:has(input:checked){background:var(--ink);color:var(--card)}.nm-opt label:has(input:focus-visible){outline:2px solid var(--ink);outline-offset:2px}
</style>`);
document.body.insertAdjacentHTML('beforeend', `<dialog id="nmDlg" class="sheet-dlg"><form method="dialog" class="sheet-in" id="nmForm">
  <h2>Rename</h2>
  <p class="sub" id="nmWhat" style="margin:-4px 0 10px"></p>
  <label for="nmIn">Name</label><input id="nmIn" autocomplete="off" maxlength="60">
  <div class="nm-opt" role="radiogroup" aria-label="Rename which">
    <label><input type="radio" name="nmScope" value="all" checked> <span id="nmAllT">All matching</span></label>
    <label><input type="radio" name="nmScope" value="one"> Only this one</label>
  </div>
  <div class="nm-list" id="nmList"></div>
  <p class="sub" style="font-size:13px;margin:0" id="nmNote">New payments like these get this name too.</p>
  <div class="row" style="margin-top:12px"><button value="save">Save</button><button value="cancel" class="ghost" formnovalidate>Cancel</button><button value="reset" class="ghost hide" id="nmReset" formnovalidate>Use the bank’s name</button></div>
</form></dialog>`);
let cur = null; // { t, c }
const amt = (t, c) => C.ui.money(t.amount, c === 'IN' ? 'INR' : 'AED', { sign: 'always', show: true }); // a sheet you opened on one payment shows its amounts, like every sheet
function paint() {
  const one = document.querySelector('[name=nmScope]:checked').value === 'one', L = matches(cur.t, cur.c, one);
  $('nmAllT').textContent = `All ${matches(cur.t, cur.c, false).length} matching`;
  $('nmList').innerHTML = L.slice(0, 6).map(x => `<div class="nm-r"><span>${nice(x.date)} · ${esc(x.label0 ?? x.label ?? x.desc)}</span><b>${amt(x, cur.c)}</b></div>`).join('') + (L.length > 6 ? `<div class="nm-r"><span>and ${L.length - 6} more</span><b></b></div>` : '');
  $('nmNote').textContent = one ? 'Only this payment changes.' : 'New payments like these get this name too.';
}
function openRename(t, c) {
  cur = { t, c };
  // which payment this is, in full: two payments can share a name (a UAE card spend and an Indian bank AutoPay, say)
  const it = C.actItems ? C.actItems().find(x => x.id === t.id) : null;
  $('nmWhat').textContent = `${nice(t.date)} · ${amt(t, c)}${it && it.w ? ' · ' + it.w : ''}`;
  $('nmIn').value = t.label || t.desc;
  document.querySelector('[name=nmScope][value=all]').checked = true;
  $('nmReset').classList.toggle('hide', !ruleFor(t, c));
  paint(); $('nmDlg').showModal(); setTimeout(() => { $('nmIn').focus(); $('nmIn').select(); }, 50);
}
C.openRename = openRename;
document.getElementById('nmForm').addEventListener('change', e => { if (e.target.name === 'nmScope') paint(); });
$('nmDlg').addEventListener('close', () => {
  const v = $('nmDlg').returnValue; if (!cur) return; const { t, c } = cur; cur = null;
  const rules = W(), one = document.querySelector('[name=nmScope]:checked').value === 'one';
  // drop the rules this payment answers to now, then add the new one
  const all = one ? [t] : matches(t, c, false);
  const drop = r => all.some(x => fits(r, x, c)) && (one ? r.id === t.id : true);
  if (v === 'reset') { C.settings.names = rules.filter(r => !fits(r, t, c)); }
  else if (v === 'save') {
    const name = $('nmIn').value.trim(); if (!name) return;
    C.settings.names = rules.filter(r => !drop(r));
    C.settings.names.push(one ? { c, id: t.id, name } : { c, ks: [...new Set(matches(t, c, false).map(x => x.key).filter(Boolean))], a: Math.abs(t.amount), name });
  } else return;
  C.persist([], true); C.renderAll();
});
// "Rename" in any payment sheet: the sheet says which payment it shows
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rename]'); if (!b) return;
  const dlg = b.closest('dialog'), id = dlg && dlg.dataset.tid, c = dlg && dlg.dataset.c;
  const t = id && list(c).find(x => x.id === id); if (!t) return;
  dlg.close('cancel'); openRename(t, c);
});
