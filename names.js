// One list of names for every payment in Pocket (UAE and India).
// A name you give a payment is kept here once, and applied to every matching payment, past and future,
// before any page draws, so Activity, account pages, Subscriptions, Coming up, search and Excel all agree.
const C = window.__core;
const { $, esc, nice } = C;

const W = () => (C.settings.names ||= []);         // [{ c: 'AE' | 'IN', ks: [keys], a: amount (used with keys that say nothing), id: one payment only, name }]
const list = c => c === 'IN' ? C.dtx : C.tx;
// Keys that say nothing about who was paid ("RS", "SMS", "UPI"…) are matched together with the amount
const GENERIC = /^(RS\.?|INR|AED|SMS|UPI|NEFT|IMPS|RTGS|ATM|POS|TRANSFER|PAYMENT|DEBIT|CREDIT|MONEY IN|CARD \/ BANK PAYMENT|ACCOUNT DEBITED|ACCOUNT CREDITED)$/i;
const generic = k => !k || String(k).trim().length < 3 || GENERIC.test(String(k).trim());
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
  let log = []; try { log = JSON.parse(localStorage.getItem('sc.smslog') || '[]'); } catch (e) { return false; }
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

/* ---------- applied on every draw, before the pages ---------- */
let repaired = false;
C.applyNames = () => {
  if (!repaired) { repaired = true; if (repairCurrencyNames()) { C.persist([], true); C.dpersist([], true); } }
  for (const c of ['AE', 'IN']) for (const t of list(c)) {
    const r = ruleFor(t, c);
    if (r) { if (t.label0 === undefined) t.label0 = t.label ?? t.desc; t.label = r.name; }
    else if (t.label0 !== undefined) { t.label = t.label0; delete t.label0; }
    // a name Pocket made from the bank's text (not one you typed) is made again by the one cleaner
    if (!r) { const own = t.label && t.desc && t.label.toLowerCase().replace(/\s+/g, ' ') !== t.desc.toLowerCase().replace(/\s+/g, ' '); const n = tidy(own ? t.label : t.desc || t.label); if (n && n !== t.label) t.label = n; }
  }
  for (const t of (C.settings.tabby && C.settings.tabby.tx) || []) { const n = tidy(t.mer); if (n && n !== t.mer) t.mer = n; }
};
C.nameOf = t => t.label || t.desc;
// One name cleaner for every bank and every source (statement, SMS, typed): bank channel words glued to the name
// come off, and names written in capitals get proper casing. Short words like DEWA or ATM stay as they are.
const CHAN = /^(AUTOPAY|NACH|ACH|ECOM|POS|NEFT|IMPS|RTGS|UPI|MB|IB|BIL|BILLPAY)[\s\/:-]*(?=[A-Z])/;
const KEEP = /^(ATM|UPI|NEFT|IMPS|DEWA|SEWA|ADDC|ENOC|ADNOC|EPPCO|LIC|SBI|HDFC|ICICI|IOB|BSNL|JIO|DU|RTA|AED|INR|USD|VAT|TT|EMI|FD|RD|ID|UAE|LLC|FZ|FZE|KFC|IKEA)$/;
const tidy = s => {
  let n = String(s || '').replace(/\s+/g, ' ').trim(); if (!n) return n;
  const caps = n === n.toUpperCase() && /[A-Z]{3}/.test(n);
  if (caps) n = n.replace(CHAN, '').trim() || n;
  if (caps) n = n.toLowerCase().replace(/[a-z0-9][a-z0-9'.&]*/g, w => KEEP.test(w.toUpperCase()) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
  return n;
};
C.tidyName = tidy;

/* ---------- the rename sheet: one for the whole app ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.nm-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.nm-head h2{margin:0;min-width:0;overflow:hidden;text-overflow:ellipsis}
.nm-list{margin:8px 0 4px;border-radius:16px;background:var(--fill);padding:4px 14px}
.nm-r{display:flex;justify-content:space-between;gap:10px;padding:9px 0;border-top:1px solid var(--line);font-size:14px}.nm-r:first-child{border-top:0}
.nm-r span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute)}
.nm-opt{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}.nm-opt label{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--fill);font:500 15px var(--font);margin:0;text-align:left}.nm-opt label{justify-content:center;cursor:pointer}.nm-opt input{position:absolute;opacity:0;width:1px;height:1px}.nm-opt label:has(input:checked){background:var(--ink);color:var(--card)}.nm-opt label:has(input:focus-visible){outline:2px solid var(--ink);outline-offset:2px}
</style>`);
document.body.insertAdjacentHTML('beforeend', `<dialog id="nmDlg" class="sheet-dlg"><form method="dialog" class="sheet-in" id="nmForm">
  <h2>Rename</h2>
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
const amt = (t, c) => C.ui.money(t.amount, c === 'IN' ? 'INR' : 'AED', { sign: 'always' });
function paint() {
  const one = document.querySelector('[name=nmScope]:checked').value === 'one', L = matches(cur.t, cur.c, one);
  $('nmAllT').textContent = `All ${matches(cur.t, cur.c, false).length} matching`;
  $('nmList').innerHTML = L.slice(0, 6).map(x => `<div class="nm-r"><span>${nice(x.date)} · ${esc(x.label0 ?? x.label ?? x.desc)}</span><b>${amt(x, cur.c)}</b></div>`).join('') + (L.length > 6 ? `<div class="nm-r"><span>and ${L.length - 6} more</span><b></b></div>` : '');
  $('nmNote').textContent = one ? 'Only this payment changes.' : 'New payments like these get this name too.';
}
function openRename(t, c) {
  cur = { t, c };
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
