/* Pocket · Gold calculator (backlog task 19). Prices a piece the way jewellers bill it (his GRT bills, 24 Dec):
   metal = that purity's rate × weight, plus each stone or diamond's value, plus making charges (in percent, as an
   amount, or in grams of wastage, as in his own sheet), less any discount, then the country's tax on the rest.
   Also old-gold exchange and the wastage table (claude/gold-calculator-rules.md). Rates are per gram, kept per region
   (country, and city in India), metal and purity, typed in with the time; a purity with no rate of its own is worked
   out from the metal's main purity and marked "est.". For Indian cities a link opens that city's rates for the day. */
const C = window.__core;
const { esc, fmt } = C;

// tax on a jewellery purchase, by country: rate %, name, source, checked on
export const GOLD_TAX = {
  IN: { rate: 3, name: 'GST', src: 'CBIC', at: '2026-12-24' },
  AE: { rate: 5, name: 'VAT', src: 'UAE VAT guide', at: '2026-12-24' },
};
// metals, their purities (fineness %) and the purity a shop's main rate is for
export const METALS = {
  gold: { name: 'Gold', pur: [['24K', 99.9], ['22K', 91.6], ['18K', 75], ['14K', 58.5], ['9K', 37.5]], base: 91.6 },
  silver: { name: 'Silver', pur: [['999', 99.9], ['925', 92.5]], base: 99.9 },
  platinum: { name: 'Platinum', pur: [['950', 95]], base: 95 },
};
// shortcut: a fixed list of Indian cities with a daily-rates page; add more when he asks
const CITIES = ['Chennai', 'Coimbatore', 'Madurai', 'Thanjavur', 'Kumbakonam', 'Tiruchirappalli', 'Salem', 'Bangalore', 'Hyderabad', 'Mumbai', 'Delhi', 'Kolkata', 'Kochi', 'Pune', 'Ahmedabad'];
const ratesLink = (ctry, city, metal) => ctry !== 'IN' ? '' : metal === 'gold' ? (city ? `https://groww.in/gold-rates/gold-rate-today-in-${city.toLowerCase()}` : 'https://groww.in/gold-rates') : metal === 'silver' ? 'https://groww.in/silver-rates' : '';
const n = v => { const x = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(x) ? x : 0; };
const r2 = x => Math.round(x * 100) / 100;

/* One price, the jeweller's way. rate = per gram of the purity bought. making / discount: { by: 'pct'|'amount'|'grams', v }.
   stones: [{ value }]. tax in %. Every result is a plain number. */
export function piecePrice({ weight, rate, making = {}, stones = [], discount = {}, tax }) {
  const w = n(weight), R = n(rate), metal = w * R, st = stones.reduce((a, s) => a + n(s.value), 0);
  const mv = n(making.v), mk = making.by === 'amount' ? mv : making.by === 'grams' ? mv * R : metal * mv / 100;
  const total = metal + st + mk, dv = n(discount.v), disc = Math.min(total, discount.by === 'amount' ? dv : total * dv / 100);
  const net = total - disc, t = net * n(tax) / 100;
  return { metal: r2(metal), stones: r2(st), making: r2(mk), makingPct: metal ? r2(mk / metal * 100) : 0, makingG: R ? Math.round(mk / R * 1000) / 1000 : 0,
    total: r2(total), discount: r2(disc), tax: r2(t), grand: r2(net + t), sovereigns: Math.round(w / 8 * 1000) / 1000 };
}
// old gold given in: its value at its purity, less the shop's cut (in % or in grams)
export function goldExchange({ grams, purity, rate22, cut, cutIn }) {
  const g = n(grams), pr = n(rate22) / 91.6 * n(purity), value = g * pr;
  const final = cutIn === 'g' ? value - n(cut) * pr : value * (1 - n(cut) / 100);
  const cutG = cutIn === 'g' ? n(cut) : pr ? g - final / pr : 0, cutPct = cutIn === 'g' ? (g ? n(cut) / g * 100 : 0) : n(cut);
  return { purityRate: r2(pr), value: r2(value), final: r2(final), cutG: Math.round(cutG * 1000) / 1000, cutPct: r2(cutPct) };
}
// the wastage table: making charges for each percent the shops ask
export const WASTE = [18, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5];
export const wasteTable = (weight, rate) => WASTE.map(p => ({ p, grams: Math.round(n(weight) * p / 100 * 1000) / 1000, amt: r2(n(weight) * n(rate) * p / 100) }));

{ // GRT's bills (the shop rounds each line to the rupee, Pocket to 2 decimals, so totals may differ by under 1): 22K 11,640 × 11.015 g + making 13,211 = 1,41,426; GST 3% = 4,243; grand total 1,45,669
  const a = piecePrice({ weight: 11.015, rate: 11640, making: { by: 'amount', v: 13211 }, tax: 3 }); console.assert(Math.round(a.metal) === 128215 && Math.round(a.total) === 141426 && Math.abs(a.grand - 145669) < 1, 'GRT gold');
  // platinum 5,417 × 6.409 + diamonds 2,740 + 2,809 + making 15,128 = 55,394; grand total 57,056
  const b = piecePrice({ weight: 6.409, rate: 5417, stones: [{ value: 2740 }, { value: 2809 }], making: { by: 'amount', v: 15128 }, tax: 3 }); console.assert(Math.abs(b.total - 55394) < 1 && Math.round(b.grand) === 57056, 'GRT platinum');
  // silver 2,523 less a 631 discount; GST on the 1,892 = 57; grand total 1,949
  const c = piecePrice({ weight: 1, rate: 2523, discount: { by: 'amount', v: 631 }, tax: 3 }); console.assert(Math.round(c.grand) === 1949, 'GRT silver');
  // his sheet: 8 g at 260 with 1 g wastage = 2,340, making 12.5%; 3% tax 70.2
  const e = piecePrice({ weight: 8, rate: 260, making: { by: 'grams', v: 1 }, tax: 3 }); console.assert(e.total === 2340 && e.makingPct === 12.5 && e.tax === 70.2 && e.sovereigns === 1, 'sheet grams');
  const x = goldExchange({ grams: 10, purity: 91.6, rate22: 260, cut: 2, cutIn: '%' }); console.assert(x.value === 2600 && x.final === 2548, 'gold exchange');
}

/* ---------- the page ---------- */
const G = () => {
  const g = (C.settings.gold ||= {});
  g.rates ||= {}; g.rateAt ||= {}; g.tax ||= {}; g.stones ||= []; g.ex ||= { grams: '', purity: 91.6, cut: '', cutIn: '%' };
  if (g.rate) { // before build 179: one 22K rate per country, and wastage kept per way of giving it
    for (const [c, v] of Object.entries(g.rate)) if (v && !g.rates[`${c}||gold|91.6`]) { g.rates[`${c}||gold|91.6`] = v; g.rateAt[`${c}||gold|91.6`] = g.rateAt[c]; delete g.rateAt[c]; }
    if (['grams', 'amount', 'pct'].includes(g.mode)) { g.mk = { by: g.mode, v: (g.xs || {})[g.mode] ?? '' }; g.mode = 'buy'; }
    delete g.rate; delete g.xs;
  }
  return g;
};
const regions = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['IN', 'AE']) if (!L.includes(c)) L.push(c); return L; };
const curOf = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const taxOf = c => GOLD_TAX[c] ? { ...GOLD_TAX[c], own: false } : { rate: n(G().tax[c]), name: 'Tax', src: 'set by you', at: '', own: true };
const rKey = (S, metal, p) => `${S.region}|${S.region === 'IN' ? S.city || '' : ''}|${metal}|${p}`;
// a purity's rate: its own if typed, else worked out from the metal's main purity
function rateFor(S, metal, p) {
  const own = n(S.rates[rKey(S, metal, p)]); if (own) return { v: own, own: true };
  const M = METALS[metal], base = n(S.rates[rKey(S, metal, M.base)]); return { v: base ? r2(base / M.base * p) : 0, own: false };
}
const save = () => C.persist([], true);
const money = (v, cur) => `${cur} ${fmt(v)}`;

const view = C.addView('gold', 'Gold', true, paint);
function paint() {
  const S = G();
  if (!regions().includes(S.region)) S.region = regions().includes('IN') ? 'IN' : regions()[0];
  if (!METALS[S.metal]) S.metal = 'gold';
  const M = METALS[S.metal]; if (!M.pur.some(([, v]) => v === n(S.purity))) S.purity = M.base;
  const cur = curOf(S.region), T = taxOf(S.region), R = rateFor(S, S.metal, n(S.purity)), at = S.rateAt[rKey(S, S.metal, n(S.purity))];
  const inp = (id, v, label, unit, ph = '') => `<label class="gd-in"><span>${label}</span><span class="gd-f"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" value="${esc(v ?? '')}"${ph ? ` placeholder="${esc(ph)}"` : ''}>${unit ? `<i>${unit}</i>` : ''}</span></label>`;
  const line = (k, v, strong) => `<div class="gd-l${strong ? ' gd-t' : ''}"><span>${k}</span><b>${v}</b></div>`;
  const seg = (attr, list, now, label) => `<div class="seg" role="radiogroup" aria-label="${label}">${list.map(([v, l]) => `<button type="button" role="radio" aria-checked="${String(now) === String(v)}" ${attr}="${v}">${l}</button>`).join('')}</div>`;
  const link = ratesLink(S.region, S.city, S.metal), main = M.pur.find(([, v]) => v === M.base)[0];
  const head = `<div class="card">
      <div class="gd-in"><span>Region</span><select id="gdReg" aria-label="Country">${regions().map(c => `<option value="${c}"${c === S.region ? ' selected' : ''}>${C.countryLabel ? C.countryLabel(c) : c} · ${curOf(c)}</option>`).join('')}</select></div>
      ${S.region === 'IN' ? `<div class="gd-in"><span>City</span><select id="gdCity" aria-label="City"><option value="">Any</option>${CITIES.map(c => `<option${c === S.city ? ' selected' : ''}>${c}</option>`).join('')}</select></div>` : ''}
      <div class="gd-in"><span>Metal</span>${seg('data-gdmet', Object.entries(METALS).map(([k, m]) => [k, m.name]), S.metal, 'Metal')}</div>
      ${M.pur.length > 1 ? `<div class="gd-in"><span>Purity</span>${seg('data-gdpur', M.pur.map(([l, v]) => [v, l]), n(S.purity), 'Purity')}</div>` : ''}
      ${inp('gdRate', R.own ? R.v : '', 'Rate per gram', cur, R.v ? `${fmt(R.v)} est.` : 'Today’s rate')}
      <p class="sub gd-note">${R.own ? `Typed ${C.nice(String(at || '').slice(0, 10))}` : R.v ? `Worked out from your ${main} rate` : 'Type the rate the shop shows today'}${link ? ` · <a href="${link}" target="_blank" rel="noopener">Today’s rates${S.city ? ' in ' + esc(S.city) : ''}</a>` : ''}</p>
      ${T.own ? inp('gdTax', S.tax[S.region] ?? '', 'Tax on jewellery', '%') : ''}</div>
    ${seg('data-gdmode', [['buy', 'Price'], ['exchange', 'Old gold']], S.mode === 'exchange' ? 'exchange' : 'buy', 'Calculator').replace('class="seg"', 'class="seg gd-modes"')}`;
  let body;
  if (S.mode === 'exchange') {
    const E = S.ex, X = goldExchange({ grams: E.grams, purity: E.purity, rate22: rateFor(S, 'gold', 91.6).v, cut: E.cut, cutIn: E.cutIn });
    body = `<div class="card">${inp('gdExG', E.grams, 'Old gold', 'g')}
      <div class="gd-in"><span>Purity</span>${seg('data-gdexp', METALS.gold.pur.map(([l, v]) => [v, l]), n(E.purity), 'Old gold purity')}</div>
      ${inp('gdExC', E.cut, 'Shop’s cut', E.cutIn === 'g' ? 'g' : '%')}
      ${seg('data-gdcut', [['%', 'In percent'], ['g', 'In grams']], E.cutIn === 'g' ? 'g' : '%', 'Cut in')}</div>
      <div class="card">${line(`Rate at ${esc(String(E.purity))}`, money(X.purityRate, cur) + ' /g')}${line('Value', money(X.value, cur))}${line('Cut', `${X.cutPct}% · ${X.cutG} g`)}${line('You get', money(X.final, cur), true)}</div>`;
  } else {
    const mk = S.mk ||= { by: 'pct', v: '' }, dc = S.dc ||= { by: 'pct', v: '' };
    const P = piecePrice({ weight: S.w, rate: R.v, making: mk, stones: S.stones, discount: dc, tax: T.rate });
    body = `<div class="card">${inp('gdW', S.w, 'Weight', 'g')}
      <div class="gd-in"><span>Making</span><span class="gd-f"><input id="gdMk" type="text" inputmode="decimal" autocomplete="off" value="${esc(mk.v ?? '')}" aria-label="Making charges">${seg('data-gdmk', [['pct', '%'], ['amount', cur], ['grams', 'g']], mk.by, 'Making charges given as')}</span></div>
      <div class="gd-in"><span>Discount</span><span class="gd-f"><input id="gdDc" type="text" inputmode="decimal" autocomplete="off" value="${esc(dc.v ?? '')}" aria-label="Discount">${seg('data-gddc', [['pct', '%'], ['amount', cur]], dc.by, 'Discount given as')}</span></div>
      ${S.stones.map((s, i) => `<div class="gd-sr"><input data-gdsn="${i}" value="${esc(s.name || '')}" placeholder="Stone or diamond" aria-label="Stone ${i + 1}"><input data-gdsv="${i}" value="${esc(s.value || '')}" inputmode="decimal" placeholder="${cur}" aria-label="Stone ${i + 1} value"><button type="button" class="ghost small" data-gdsx="${i}" aria-label="Remove stone ${i + 1}">×</button></div>`).join('')}
      <button type="button" class="ghost small gd-add" data-gdsadd="1">Add stone or diamond</button></div>
      ${R.v ? `<div class="card">${line(`${esc(M.name)} ${n(S.w)} g × ${fmt(R.v)}`, money(P.metal, cur))}${P.stones ? line('Stones', money(P.stones, cur)) : ''}
      ${line(`Making ${P.makingPct}% · ${P.makingG} g`, money(P.making, cur))}${line('Total', money(P.total, cur))}${P.discount ? line('Discount', '−' + money(P.discount, cur)) : ''}
      ${line(`${esc(T.name)} ${T.rate}% · ${esc(T.src)}${T.at ? ' · as of ' + C.nice(T.at) : ''}`, money(P.tax, cur))}${line('Grand total', money(P.grand, cur), true)}
      ${S.metal === 'gold' ? line('Sovereigns', String(P.sovereigns)) : ''}</div>
      ${S.metal === 'gold' ? `<details class="card gd-wt"><summary>Wastage table</summary>${wasteTable(S.w, R.v).map(x => line(`${x.p}%`, `${x.grams} g · ${money(x.amt, cur)}`)).join('')}</details>` : ''}`
      : '<div class="card"><p class="sub">Type the rate to see the price.</p></div>'}`;
  }
  view.innerHTML = head + body;
}
view.addEventListener('input', e => {
  const S = G(), t = e.target, v = t.value, d = t.dataset;
  if (t.id === 'gdRate') { const k = rKey(S, S.metal, n(S.purity)); S.rates[k] = n(v); S.rateAt[k] = new Date().toISOString(); }
  else if (t.id === 'gdTax') S.tax[S.region] = n(v);
  else if (t.id === 'gdW') S.w = v; else if (t.id === 'gdMk') S.mk.v = v; else if (t.id === 'gdDc') S.dc.v = v;
  else if (d.gdsn != null) S.stones[+d.gdsn].name = v; else if (d.gdsv != null) S.stones[+d.gdsv].value = v;
  else if (t.id === 'gdExG') S.ex.grams = v; else if (t.id === 'gdExC') S.ex.cut = v; else return;
  save(); keepFocus(t);
});
view.addEventListener('change', e => { const S = G(), id = e.target.id; if (id === 'gdReg') S.region = e.target.value; else if (id === 'gdCity') S.city = e.target.value; else return; save(); paint(); });
view.addEventListener('click', e => {
  const b = e.target.closest('[data-gdmode],[data-gdmet],[data-gdpur],[data-gdexp],[data-gdcut],[data-gdmk],[data-gddc],[data-gdsadd],[data-gdsx]'); if (!b) return; const S = G(), d = b.dataset;
  if (d.gdmode) S.mode = d.gdmode; else if (d.gdmet) { S.metal = d.gdmet; S.purity = METALS[d.gdmet].base; } else if (d.gdpur) S.purity = n(d.gdpur);
  else if (d.gdexp) S.ex.purity = n(d.gdexp); else if (d.gdcut) S.ex.cutIn = d.gdcut; else if (d.gdmk) S.mk.by = d.gdmk; else if (d.gddc) S.dc.by = d.gddc;
  else if (d.gdsadd) S.stones.push({ name: '', value: '' }); else S.stones.splice(+d.gdsx, 1);
  save(); paint();
});
// redraw while typing without losing the cursor
function keepFocus(el) {
  const sel = el.id ? '#' + el.id : el.dataset.gdsn != null ? `[data-gdsn="${el.dataset.gdsn}"]` : `[data-gdsv="${el.dataset.gdsv}"]`, at = el.selectionStart;
  paint(); const nw = view.querySelector(sel); if (nw) { nw.focus(); try { nw.setSelectionRange(at, at); } catch (e) {} }
}

document.head.insertAdjacentHTML('beforeend', `<style>
#v-gold .card{margin-bottom:10px}
.gd-in{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.gd-in>span:first-child{font:500 15px var(--font);color:var(--ink);flex:0 0 auto}
.gd-f{display:flex;align-items:center;gap:6px;min-width:0}.gd-f input{width:96px;text-align:right}.gd-f i{font-style:normal;color:var(--sub);font-size:13px}
.gd-in .seg{flex:0 1 auto;min-width:0}.gd-in select{max-width:62%}
.gd-note a{color:var(--ink);text-decoration:underline}
.gd-modes{margin:0 0 10px}
.gd-sr{display:grid;grid-template-columns:1fr 96px 36px;gap:6px;margin:6px 0}.gd-sr input{min-width:0}.gd-add{margin-top:6px}
.gd-l{display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px}.gd-l span{color:var(--sub)}.gd-l b{font-weight:600;white-space:nowrap}
.gd-t{border-top:1px solid var(--line);margin-top:4px;padding-top:10px;font-size:17px}.gd-t span{color:var(--ink)}
.gd-wt summary{font:600 15px var(--font);cursor:pointer}
</style>`);
