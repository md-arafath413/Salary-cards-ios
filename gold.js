/* Pocket · Gold calculator (backlog task 19). The rules are his own gold purchase sheet's (claude/gold-calculator-rules.md):
   wastage in grams, as an amount or in percent, old gold exchange, and the wastage table. The rate is per gram of 22K
   (91.6) in the chosen country's currency, typed in, with the time it was typed. The tax is the country's, from a table
   that names its source and the date it was checked; a country not in the table uses the rate you set, shown as yours. */
const C = window.__core;
const { $, esc, fmt, iso, today } = C;

// tax on a jewellery purchase, by country: rate %, name, source, checked on
export const GOLD_TAX = {
  IN: { rate: 3, name: 'GST', src: 'CBIC', at: '2026-12-24' },
  AE: { rate: 5, name: 'VAT', src: 'UAE VAT guide', at: '2026-12-24' },
};
const P22 = 91.6; // the rate typed is for 22K
export const PURITY = [['24K', 99.9], ['22K', 91.6], ['18K', 75]];
const n = v => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const r2 = x => Math.round(x * 100) / 100;

/* The sheet's blocks. rate = per gram for the purity bought; tax in %. Every result is a plain number. */
export function goldPrice(mode, { weight, wastage, rate, tax }) {
  const w = n(weight), x = n(wastage), R = n(rate), gold = w * R;
  let price, mkAmt, mkG, mkPct;
  if (mode === 'grams') { price = (w + x) * R; mkAmt = x * R; mkG = x; mkPct = w ? x / w * 100 : 0; }
  else if (mode === 'amount') { price = gold + x; mkAmt = x; mkG = R ? price / R - w : 0; mkPct = gold ? x / gold * 100 : 0; }
  else { price = gold * (1 + x / 100); mkAmt = gold * x / 100; mkG = R ? price / R - w : 0; mkPct = x; }
  const t = price * n(tax) / 100;
  return { gold: r2(gold), making: r2(mkAmt), makingG: Math.round(mkG * 1000) / 1000, makingPct: r2(mkPct), price: r2(price), tax: r2(t), total: r2(price + t), sovereigns: Math.round(w / 8 * 1000) / 1000 };
}
// old gold given in: its value at its purity, less the shop's cut (in % or in grams)
export function goldExchange({ grams, purity, rate22, cut, cutIn }) {
  const g = n(grams), pr = n(rate22) / P22 * n(purity), value = g * pr;
  const final = cutIn === 'g' ? value - n(cut) * pr : value * (1 - n(cut) / 100);
  const cutG = cutIn === 'g' ? n(cut) : pr ? g - final / pr : 0, cutPct = cutIn === 'g' ? (g ? n(cut) / g * 100 : 0) : n(cut);
  return { purityRate: r2(pr), value: r2(value), final: r2(final), cutG: Math.round(cutG * 1000) / 1000, cutPct: r2(cutPct) };
}
// the wastage table: making charges for each percent the shops ask
export const WASTE = [18, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5];
export const wasteTable = (weight, rate) => WASTE.map(p => ({ p, grams: Math.round(n(weight) * p / 100 * 1000) / 1000, amt: r2(n(weight) * n(rate) * p / 100) }));

{ // the sheet's own numbers: 8 g at 260 a gram, 3% tax
  const a = goldPrice('grams', { weight: 8, wastage: 1, rate: 260, tax: 3 }); console.assert(a.price === 2340 && a.tax === 70.2 && a.makingPct === 12.5 && a.sovereigns === 1, 'gold grams');
  const b = goldPrice('amount', { weight: 8, wastage: 208, rate: 260, tax: 3 }); console.assert(b.price === 2288 && b.makingPct === 10 && b.makingG === 0.8, 'gold amount');
  const c = goldPrice('pct', { weight: 8, wastage: 10, rate: 260, tax: 3 }); console.assert(c.price === 2288 && c.making === 208, 'gold pct');
  const d = goldExchange({ grams: 10, purity: 91.6, rate22: 260, cut: 2, cutIn: '%' }); console.assert(d.value === 2600 && d.final === 2548, 'gold exchange');
}

/* ---------- the page ---------- */
const G = () => (C.settings.gold ||= { region: '', rate: {}, rateAt: {}, tax: {}, mode: 'pct', purity: 91.6, w: '', xs: {}, ex: { grams: '', purity: 91.6, cut: '', cutIn: '%' } });
const regions = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['IN', 'AE']) if (!L.includes(c)) L.push(c); return L; };
const curOf = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const taxOf = c => GOLD_TAX[c] ? { ...GOLD_TAX[c], own: false } : { rate: n(G().tax[c]), name: 'Tax', src: 'set by you', at: '', own: true };
const save = () => C.persist([], true);
const MODES = [['grams', 'Grams'], ['amount', 'Amount'], ['pct', 'Percent'], ['exchange', 'Exchange']];
const money = (v, cur) => `${cur} ${fmt(v)}`;

const view = C.addView('gold', 'Gold', true, paint);
function paint() {
  const S = G(), reg = S.region && regions().includes(S.region) ? S.region : regions().includes('IN') ? 'IN' : regions()[0], cur = curOf(reg);
  const rate22 = n(S.rate[reg]), T = taxOf(reg), buyRate = rate22 / P22 * n(S.purity || P22);
  const inp = (id, v, label, unit) => `<label class="gd-in"><span>${label}</span><span class="gd-f"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(v ?? '')}">${unit ? `<i>${unit}</i>` : ''}</span></label>`;
  const line = (k, v, strong) => `<div class="gd-l${strong ? ' gd-t' : ''}"><span>${k}</span><b>${v}</b></div>`;
  let body = '';
  if (S.mode === 'exchange') {
    const E = S.ex, X = goldExchange({ grams: E.grams, purity: E.purity, rate22, cut: E.cut, cutIn: E.cutIn });
    body = `<div class="card">${inp('gdExG', E.grams, 'Old gold', 'g')}
      <div class="gd-in"><span>Purity</span><div class="seg" role="radiogroup" aria-label="Old gold purity">${PURITY.map(([k, v]) => `<button type="button" role="radio" aria-checked="${n(E.purity) === v}" data-gdexp="${v}">${k}</button>`).join('')}</div></div>
      ${inp('gdExC', E.cut, 'Shop’s cut', E.cutIn === 'g' ? 'g' : '%')}
      <div class="seg" role="radiogroup" aria-label="Cut in"><button type="button" role="radio" aria-checked="${E.cutIn !== 'g'}" data-gdcut="%">In percent</button><button type="button" role="radio" aria-checked="${E.cutIn === 'g'}" data-gdcut="g">In grams</button></div></div>
      <div class="card">${line(`Rate at ${esc(String(E.purity))}`, money(X.purityRate, cur) + ' /g')}${line('Value', money(X.value, cur))}${line('Cut', `${X.cutPct}% · ${X.cutG} g`)}${line('You get', money(X.final, cur), true)}</div>`;
  } else {
    const xUnit = S.mode === 'grams' ? 'g' : S.mode === 'amount' ? cur : '%';
    const xv = (S.xs ||= {})[S.mode] ?? ''; // each way of giving wastage keeps its own number
    const R = goldPrice(S.mode, { weight: S.w, wastage: xv, rate: buyRate, tax: T.rate });
    body = `<div class="card">${inp('gdW', S.w, 'Weight', 'g')}${inp('gdX', xv, 'Wastage', xUnit)}
      <div class="gd-in"><span>Purity</span><div class="seg" role="radiogroup" aria-label="Purity">${PURITY.map(([k, v]) => `<button type="button" role="radio" aria-checked="${n(S.purity || P22) === v}" data-gdpur="${v}">${k}</button>`).join('')}</div></div></div>
      <div class="card">${line(`Gold ${n(S.w)} g × ${fmt(buyRate)}`, money(R.gold, cur))}${line(`Making ${R.makingPct}% · ${R.makingG} g`, money(R.making, cur))}${line('Price', money(R.price, cur))}
      ${line(`${esc(T.name)} ${T.rate}% · ${esc(T.src)}${T.at ? ' · as of ' + C.nice(T.at) : ''}`, money(R.tax, cur))}${line('Total', money(R.total, cur), true)}${line('Sovereigns', String(R.sovereigns))}</div>
      <details class="card gd-wt"><summary>Wastage table</summary>${wasteTable(S.w, buyRate).map(x => line(`${x.p}%`, `${x.grams} g · ${money(x.amt, cur)}`)).join('')}</details>`;
  }
  view.innerHTML = `<div class="card gd-rate">
      <div class="gd-in"><span>Country</span><select id="gdReg" aria-label="Country">${regions().map(c => `<option value="${c}"${c === reg ? ' selected' : ''}>${C.countryLabel ? C.countryLabel(c) : c} · ${curOf(c)}</option>`).join('')}</select></div>
      ${inp('gdRate', S.rate[reg] ? String(S.rate[reg]) : '', `Rate today, per gram (22K)`, cur)}
      <p class="sub">${S.rateAt[reg] ? 'Typed ' + C.nice(S.rateAt[reg].slice(0, 10)) : 'Type today’s rate from your jeweller'}</p>
      ${T.own ? inp('gdTax', S.tax[reg] ?? '', 'Tax on jewellery', '%') : ''}</div>
    <div class="seg gd-modes" role="radiogroup" aria-label="Wastage given as">${MODES.map(([k, l]) => `<button type="button" role="radio" aria-checked="${S.mode === k}" data-gdmode="${k}">${l}</button>`).join('')}</div>
    ${rate22 ? body : '<div class="card"><p class="sub">Type today’s 22K rate to see the price.</p></div>'}`;
  if (!S.region) S.region = reg;
}
view.addEventListener('input', e => {
  const S = G(), reg = S.region, t = e.target, v = t.value;
  if (t.id === 'gdRate') { S.rate[reg] = n(v); S.rateAt[reg] = new Date().toISOString(); }
  else if (t.id === 'gdTax') S.tax[reg] = n(v);
  else if (t.id === 'gdW') S.w = v; else if (t.id === 'gdX') (S.xs ||= {})[S.mode] = v;
  else if (t.id === 'gdExG') S.ex.grams = v; else if (t.id === 'gdExC') S.ex.cut = v; else return;
  save(); keepFocus(t.id, paint);
});
view.addEventListener('change', e => { if (e.target.id === 'gdReg') { G().region = e.target.value; save(); paint(); } });
view.addEventListener('click', e => {
  const b = e.target.closest('[data-gdmode],[data-gdpur],[data-gdexp],[data-gdcut]'); if (!b) return; const S = G();
  if (b.dataset.gdmode) S.mode = b.dataset.gdmode; else if (b.dataset.gdpur) S.purity = n(b.dataset.gdpur);
  else if (b.dataset.gdexp) S.ex.purity = n(b.dataset.gdexp); else S.ex.cutIn = b.dataset.gdcut;
  save(); paint();
});
// redraw while typing without losing the cursor
function keepFocus(id, f) { const el = $(id), at = el ? el.selectionStart : null; f(); const nw = $(id); if (nw) { nw.focus(); if (at != null) try { nw.setSelectionRange(at, at); } catch (e) {} } }

document.head.insertAdjacentHTML('beforeend', `<style>
#v-gold .card{margin-bottom:10px}
.gd-in{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.gd-in>span:first-child{font:500 15px var(--font);color:var(--ink)}
.gd-f{display:flex;align-items:center;gap:6px}.gd-f input{width:120px;text-align:right}.gd-f i{font-style:normal;color:var(--sub);font-size:13px}
.gd-in .seg{flex:0 1 auto;min-width:180px}
.gd-modes{margin:0 0 10px}
.gd-l{display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px}.gd-l span{color:var(--sub)}.gd-l b{font-weight:600;white-space:nowrap}
.gd-t{border-top:1px solid var(--line);margin-top:4px;padding-top:10px;font-size:17px}.gd-t span{color:var(--ink)}
.gd-wt summary{font:600 15px var(--font);cursor:pointer}
</style>`);
