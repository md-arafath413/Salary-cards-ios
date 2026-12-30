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

/* One price, the jeweller's way. rate = per gram of the purity bought. making: { by: 'pct'|'amount'|'grams', v }.
   discount: { by: 'pct'|'amount', v, on: 'making'|'stones'|'all' } (Joyalukkas takes it off making only).
   stones: [{ value }]. tax in %. round: grand total to the whole unit, as the shops do. Every result is a plain number. */
export function piecePrice({ weight, rate, making = {}, stones = [], discount = {}, tax, round }) {
  const w = n(weight), R = n(rate), metal = w * R, st = stones.reduce((a, s) => a + n(s.value), 0);
  const mv = n(making.v), mk = making.by === 'amount' ? mv : making.by === 'grams' ? mv * R : metal * mv / 100;
  const on = discount.on || 'making', base = on === 'stones' ? st : on === 'all' ? metal + st + mk : mk, dv = n(discount.v);
  const disc = r2(Math.min(base, discount.by === 'amount' ? dv : base * dv / 100));
  const net = metal + st + mk - disc, t = r2(net * n(tax) / 100), grand = net + t, mkNet = on === 'making' ? mk - disc : mk;
  return { metal: r2(metal), stones: r2(st), making: r2(mk), makingPct: metal ? r2(mk / metal * 100) : 0, makingG: R ? Math.round(mk / R * 1000) / 1000 : 0,
    discount: disc, discOn: on, makingNet: r2(mkNet), netPct: metal ? r2(mkNet / metal * 100) : 0, sub: r2(net), tax: t,
    grand: round ? Math.round(grand) : r2(grand), floor: round ? Math.round((metal + st) * (1 + n(tax) / 100)) : r2((metal + st) * (1 + n(tax) / 100)), sovereigns: Math.round(w / 8 * 1000) / 1000 };
}
/* Is this price fair? Compares the making charge (after discount, as % of the metal) with his own saved quotes of the
   same metal, purity and kind (plain or set with stones). Fewer than 3 such quotes: no verdict, only the floor. */
export function fairCheck(P, quotes, at) {
  const L = quotes.filter(q => q.metal === at.metal && n(q.purity) === n(at.purity) && !!q.studded === !!at.studded).map(q => n(q.pct)).sort((a, b) => a - b);
  if (L.length < 3) return { n: L.length };
  const lo = L[0], mid = L[Math.floor(L.length / 2)], hi = L[L.length - 1], p = P.netPct;
  const price = pct => (P.metal * (1 + pct / 100) + P.stones) * (1 + n(at.tax) / 100);
  const verdict = p <= lo ? 'good' : p <= mid ? 'fair' : p <= hi ? 'ask' : 'high';
  return { n: L.length, lo, mid, hi, verdict, ask: [Math.round(price(lo)), Math.round(price(Math.min(mid, p)))] };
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

{ // GRT's bills (the shop rounds each line to the rupee, Pocket to 2 decimals, so totals may differ by under 1)
  const a = piecePrice({ weight: 11.015, rate: 11640, making: { by: 'amount', v: 13211 }, tax: 3, round: true }); console.assert(Math.round(a.metal) === 128215 && Math.round(a.sub) === 141426 && Math.abs(a.grand - 145669) <= 1, 'GRT gold');
  const b = piecePrice({ weight: 6.409, rate: 5417, stones: [{ value: 2740 }, { value: 2809 }], making: { by: 'amount', v: 15128 }, tax: 3, round: true }); console.assert(Math.abs(b.sub - 55394) < 1 && b.grand === 57056, 'GRT platinum');
  const c = piecePrice({ weight: 1, rate: 2523, discount: { by: 'amount', v: 631, on: 'all' }, tax: 3, round: true }); console.assert(c.grand === 1949, 'GRT silver');
  // Joyalukkas: 30% off making only, grand total rounded. 18K diamond ring and 22K ring.
  const j = piecePrice({ weight: 1.232, rate: 9524, stones: [{ value: 3520 }], making: { by: 'amount', v: 5584 }, discount: { by: 'pct', v: 30 }, tax: 3, round: true });
  console.assert(j.discount === 1675.2 && j.makingNet === 3908.8 && j.sub === 19162.37 && j.tax === 574.87 && j.grand === 19737, 'Joyalukkas diamond');
  const k = piecePrice({ weight: 2.575, rate: 11640, stones: [{ value: 30 }], making: { by: 'amount', v: 8392.44 }, discount: { by: 'pct', v: 30 }, tax: 3, round: true });
  console.assert(k.discount === 2517.73 && k.sub === 35877.71 && k.tax === 1076.33 && k.grand === 36954, 'Joyalukkas 22K');
  // his sheet: 8 g at 260 with 1 g wastage = 2,340, making 12.5%; 3% tax 70.2
  const e = piecePrice({ weight: 8, rate: 260, making: { by: 'grams', v: 1 }, tax: 3 }); console.assert(e.sub === 2340 && e.makingPct === 12.5 && e.tax === 70.2 && e.sovereigns === 1, 'sheet grams');
  const x = goldExchange({ grams: 10, purity: 91.6, rate22: 260, cut: 2, cutIn: '%' }); console.assert(x.value === 2600 && x.final === 2548, 'gold exchange');
  const Q = [10, 23, 28].map(pct => ({ metal: 'gold', purity: 91.6, pct })), at = { metal: 'gold', purity: 91.6, tax: 3 };
  console.assert(fairCheck({ netPct: 30, metal: 1000, stones: 0 }, Q, at).verdict === 'high' && fairCheck({ netPct: 9, metal: 1000, stones: 0 }, Q, at).verdict === 'good' && fairCheck({ netPct: 9 }, Q.slice(1), at).n === 2, 'fair check');
}

/* ---------- the page ---------- */
// your saved calculator, with anything missing filled in (and the pre-178 layout moved across). It runs after your data
// changes; until you save something, a new calculator stays off your data, so opening the page never changes it.
let fresh = null;
const G = () => C.settings.gold ? norm(C.settings.gold) : (fresh ||= norm({}));
C.onChange('gold', () => { if (C.settings.gold) norm(C.settings.gold); });
function norm(g) {
  g.rates ||= {}; g.rateAt ||= {}; g.tax ||= {}; g.stones ||= []; g.owned ||= []; g.ex ||= { grams: '', purity: 91.6, cut: '', cutIn: '%' };
  if (g.rate) { // before build 178: one 22K rate per country, and wastage kept per way of giving it
    for (const [c, v] of Object.entries(g.rate)) if (v && !g.rates[`${c}||gold|91.6`]) { g.rates[`${c}||gold|91.6`] = v; g.rateAt[`${c}||gold|91.6`] = g.rateAt[c]; delete g.rateAt[c]; }
    if (['grams', 'amount', 'pct'].includes(g.mode)) { g.mk = { by: g.mode, v: (g.xs || {})[g.mode] ?? '' }; g.mode = 'buy'; }
    delete g.rate; delete g.xs;
  }
  return g;
}
const regions = () => { const L = (C.worldCountries ? C.worldCountries() : []).slice(); for (const c of ['IN', 'AE']) if (!L.includes(c)) L.push(c); return L; };
const curOf = c => (C.worldCurOf ? C.worldCurOf(c) : c === 'IN' ? 'INR' : 'AED');
const taxOf = c => GOLD_TAX[c] ? { ...GOLD_TAX[c], own: false } : { rate: n(G().tax[c]), name: 'Tax', src: 'set by you', at: '', own: true };
const rKey = (S, metal, p) => `${S.region}|${S.region === 'IN' ? S.city || '' : ''}|${metal}|${p}`;
// a purity's rate: its own if typed, else worked out from the metal's main purity
function rateFor(S, metal, p) {
  const own = n(S.rates[rKey(S, metal, p)]); if (own) return { v: own, own: true };
  const M = METALS[metal], base = n(S.rates[rKey(S, metal, M.base)]); return { v: base ? r2(base / M.base * p) : 0, own: false };
}
const save = () => { if (!C.settings.gold && fresh) C.settings.gold = fresh; fresh = null; C.persist([], true); };
const money = (v, cur) => C.ui.money(v, cur, { show: true }); // the shared format; a calculator shows its figures even while balances are hidden

// one saved quote: what the shop asked, kept with the kind of piece so like is compared with like
function quoteOf(S) {
  const M = METALS[S.metal], R = rateFor(S, S.metal, n(S.purity)), T = taxOf(S.region);
  const P = piecePrice({ weight: S.w, rate: R.v, making: S.mk, stones: S.stones, discount: S.dc, tax: T.rate, round: S.round });
  return { id: 'q' + Date.now().toString(36), at: C.iso(new Date()), shop: S.saving.shop.trim(), item: S.saving.item.trim(), region: S.region, city: S.city || '',
    metal: S.metal, purity: n(S.purity), pur: M.pur.find(([, v]) => v === n(S.purity))[0], w: n(S.w), rate: R.v, studded: P.stones > 0, pct: P.netPct, grand: P.grand, cur: curOf(S.region),
    lines: { metal: P.metal, stones: S.stones.map(x => ({ ...x })), making: P.making, discount: P.discount, discOn: P.discOn, tax: P.tax } };
}
/* ---------- My gold: the pieces you own ----------
   Each piece keeps its weight, purity, what you paid and where it was priced. Its value today is the metal only
   (weight × today's rate for that purity, in that place): making and tax are not paid back when you sell. */
export function holdings(owned, rateOf) {
  const rows = owned.map(p => { const r = rateOf(p), worth = r ? r2(n(p.w) * r) : null; return { p, rate: r, worth, gain: worth != null && n(p.paid) ? r2(worth - n(p.paid)) : null }; });
  const by = {}; for (const x of rows) { const k = x.p.cur; const t = (by[k] ||= { cur: k, worth: 0, paid: 0, missing: 0 }); if (x.worth == null) t.missing++; else { t.worth += x.worth; t.paid += n(x.p.paid); } }
  const grams = {}; for (const x of rows) grams[x.p.metal] = r2((grams[x.p.metal] || 0) + n(x.p.w));
  return { rows, totals: Object.values(by).map(t => ({ ...t, worth: r2(t.worth), paid: r2(t.paid), gain: t.paid ? r2(t.worth - t.paid) : null })), grams };
}
{ // made-up pieces: 8 g of 22K bought for 2,500 at a 260 rate is worth 2,080 today (making lost); a piece with no rate is counted as missing
  const H = holdings([{ metal: 'gold', purity: 91.6, w: 8, paid: 2500, cur: 'INR' }, { metal: 'silver', purity: 92.5, w: 10, paid: 0, cur: 'INR' }], p => (p.metal === 'gold' ? 260 : 0));
  console.assert(H.rows[0].worth === 2080 && H.rows[0].gain === -420 && H.totals[0].missing === 1 && H.grams.gold === 8, 'holdings');
}
const pieceOf = q => ({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: q.item || q.shop || 'Piece', metal: q.metal, purity: n(q.purity), pur: (METALS[q.metal].pur.find(([, v]) => v === n(q.purity)) || [''])[0],
  w: n(q.w), paid: n(q.grand), cur: q.cur, date: q.at, region: q.region, city: q.city || '' });
const pieceRate = S => p => rateFor({ rates: S.rates, region: p.region, city: p.city }, p.metal, n(p.purity)).v;
function mineBody(S, inp, line, seg) {
  const H = holdings(S.owned, pieceRate(S)), A = S.adding;
  const form = A ? `<div class="card">${inp('', A.name, 'Piece', '', 'Chain, ring or coin', 'text').replace('id=""', 'data-gdpf="name"')}
      <div class="gd-in"><span>Metal</span>${seg('data-gdpmet', Object.entries(METALS).map(([k, m]) => [k, m.name]), A.metal, 'Metal')}</div>
      ${METALS[A.metal].pur.length > 1 ? `<div class="gd-in"><span>Purity</span>${seg('data-gdppur', METALS[A.metal].pur.map(([l, v]) => [v, l]), n(A.purity), 'Purity')}</div>` : ''}
      ${inp('', A.w, 'Weight', 'g', 'Needed').replace('id=""', 'data-gdpf="w"')}${inp('', A.paid, 'You paid', curOf(S.region)).replace('id=""', 'data-gdpf="paid"')}
      <label class="gd-in"><span>Bought on</span><input type="date" data-gdpf="date" value="${esc(A.date || '')}"></label>
      <div class="gd-btns"><button type="button" class="primary" data-gdpok="1">Add</button><button type="button" class="ghost" data-gdpno="1">Cancel</button></div></div>` : '';
  if (!H.rows.length) return form || `<div class="card"><p class="sub">Add the gold you own to see what it is worth today.</p><div class="gd-btns"><button type="button" class="primary" data-gdpadd="1">Add a piece</button></div></div>`;
  const tot = `<div class="card"><h3 class="gd-h">Your gold</h3>${Object.entries(H.grams).map(([m, g]) => line(METALS[m].name, `${g} g${m === 'gold' ? ` · ${Math.round(g / 8 * 1000) / 1000} sovereign${Math.round(g / 8 * 1000) === 1000 ? '' : 's'}` : ''}`)).join('')}
      ${H.totals.map(t => line(`Worth today${H.totals.length > 1 ? ' · ' + t.cur : ''}`, money(t.worth, t.cur), true) + (t.paid ? line('You paid', money(t.paid, t.cur)) + line(t.gain < 0 ? 'Less than you paid' : 'More than you paid', money(Math.abs(t.gain), t.cur)) : '') + (t.missing ? `<p class="sub">${t.missing} piece${t.missing === 1 ? '' : 's'} without today’s rate: type it above.</p>` : '')).join('')}
      <div class="gd-ii">${infoI('Worth today', [['How it is worked out', 'Weight × today’s rate for its purity'], ['Not counted', 'Making charges and tax: shops don’t pay them back'], ['Rates', 'The ones you typed for each place']], 'How the value is worked out')}</div></div>`;
  const rows = `<div class="card">${H.rows.map(x => `<div class="gd-q"><span><b>${esc(x.p.name)}</b><span>${esc(x.p.pur)} ${esc(METALS[x.p.metal].name.toLowerCase())} · ${x.p.w} g${x.p.date ? ' · ' + C.nice(x.p.date) : ''}</span></span>
      <span class="gd-pv"><b>${x.worth == null ? '—' : money(x.worth, x.p.cur)}</b>${x.gain != null ? `<span class="${x.gain < 0 ? 'neg' : 'pos'}">${x.gain < 0 ? '−' : '+'}${money(Math.abs(x.gain), x.p.cur)}</span>` : ''}</span>
      <span class="gd-pa">${x.p.metal === 'gold' ? `<button type="button" class="ghost small" data-gdpex="${esc(x.p.id)}" aria-label="Exchange ${esc(x.p.name)}">Exchange</button>` : ''}<button type="button" data-gdpx="${esc(x.p.id)}" aria-label="Remove ${esc(x.p.name)}" class="ghost small gd-x">×</button></span></div>`).join('')}
      ${A ? '' : '<div class="gd-btns"><button type="button" class="ghost" data-gdpadd="1">Add a piece</button></div>'}</div>`;
  return tot + rows + form;
}
const infoI = (t, l, a) => C.infoI ? C.infoI(t, l, a) : '';
const view = C.addView('gold', 'Gold', true, paint);
function paint() {
  const S = G();
  if (!regions().includes(S.region)) S.region = regions().includes('IN') ? 'IN' : regions()[0];
  if (!METALS[S.metal]) S.metal = 'gold';
  const M = METALS[S.metal]; if (!M.pur.some(([, v]) => v === n(S.purity))) S.purity = M.base;
  const cur = curOf(S.region), T = taxOf(S.region), R = rateFor(S, S.metal, n(S.purity)), at = S.rateAt[rKey(S, S.metal, n(S.purity))];
  const inp = (id, v, label, unit, ph = '', mode = 'decimal') => `<label class="gd-in"><span>${label}</span><span class="gd-f"><input id="${id}" type="text" inputmode="${mode}" autocomplete="off" value="${esc(v ?? '')}"${ph ? ` placeholder="${esc(ph)}"` : ''}>${unit ? `<i>${unit}</i>` : ''}</span></label>`;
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
    ${seg('data-gdmode', [['buy', 'Price'], ['exchange', 'Old gold'], ['mine', 'My gold']], ['exchange', 'mine'].includes(S.mode) ? S.mode : 'buy', 'Calculator').replace('class="seg"', 'class="seg gd-modes"')}`;
  let body;
  if (S.mode === 'mine') body = mineBody(S, inp, line, seg);
  else if (S.mode === 'exchange') {
    const E = S.ex, X = goldExchange({ grams: E.grams, purity: E.purity, rate22: rateFor(S, 'gold', 91.6).v, cut: E.cut, cutIn: E.cutIn });
    body = `<div class="card">${inp('gdExG', E.grams, 'Old gold', 'g')}
      <div class="gd-in"><span>Purity</span>${seg('data-gdexp', METALS.gold.pur.map(([l, v]) => [v, l]), n(E.purity), 'Old gold purity')}</div>
      ${inp('gdExC', E.cut, 'Shop’s cut', E.cutIn === 'g' ? 'g' : '%')}
      ${seg('data-gdcut', [['%', 'In percent'], ['g', 'In grams']], E.cutIn === 'g' ? 'g' : '%', 'Cut in')}</div>
      <div class="card">${line(`Rate at ${esc(String(E.purity))}`, money(X.purityRate, cur) + ' /g')}${line('Value', money(X.value, cur))}${line('Cut', `${X.cutPct}% · ${X.cutG} g`)}${line('You get', money(X.final, cur), true)}</div>`;
  } else {
    const mk = S.mk ||= { by: 'pct', v: '' }, dc = S.dc ||= { by: 'pct', v: '', on: 'making' }; if (S.round == null) S.round = true;
    const P = piecePrice({ weight: S.w, rate: R.v, making: mk, stones: S.stones, discount: dc, tax: T.rate, round: S.round });
    const kind = { metal: S.metal, purity: n(S.purity), studded: P.stones > 0, tax: T.rate };
    const A = fairCheck(P, S.quotes ||= [], kind), V = { good: ['Good price', 'At or below the lowest making charge you have seen.'], fair: ['Fair price', 'In the lower half of what other shops charged you.'], ask: ['Bargain', 'Above the middle of what you have seen. Ask for the price below.'], high: ['High · try the next store', 'More making charge than any shop you saved.'] }[A.verdict];
    const kindName = `${esc(M.pur.find(([, v]) => v === n(S.purity))[0])} ${esc(M.name.toLowerCase())}${kind.studded ? ' with stones' : ''}`;
    body = `<div class="card">${inp('gdW', S.w, 'Weight', 'g')}
      <div class="gd-in"><span>Making</span><span class="gd-f"><input id="gdMk" type="text" inputmode="decimal" autocomplete="off" value="${esc(mk.v ?? '')}" aria-label="Making charges">${seg('data-gdmk', [['pct', '%'], ['amount', cur], ['grams', 'g']], mk.by, 'Making charges given as')}</span></div>
      <div class="gd-in"><span>Discount</span><span class="gd-f"><input id="gdDc" type="text" inputmode="decimal" autocomplete="off" value="${esc(dc.v ?? '')}" aria-label="Discount">${seg('data-gddc', [['pct', '%'], ['amount', cur]], dc.by, 'Discount given as')}</span></div>
      <div class="gd-in"><span>Discount on</span>${seg('data-gddon', [['making', 'Making'], ['stones', 'Stones'], ['all', 'Bill']], dc.on || 'making', 'Discount taken off')}</div>
      ${S.stones.map((s, i) => `<div class="gd-sr"><input data-gdsf="name" data-gdsi="${i}" value="${esc(s.name || '')}" placeholder="Stone or diamond" aria-label="Stone ${i + 1}"><input data-gdsf="ct" data-gdsi="${i}" value="${esc(s.ct || '')}" inputmode="decimal" placeholder="ct" aria-label="Stone ${i + 1} carat"><input data-gdsf="count" data-gdsi="${i}" value="${esc(s.count || '')}" inputmode="numeric" placeholder="pcs" aria-label="Stone ${i + 1} count"><input data-gdsf="value" data-gdsi="${i}" value="${esc(s.value || '')}" inputmode="decimal" placeholder="${cur}" aria-label="Stone ${i + 1} value"><button type="button" class="ghost small" data-gdsx="${i}" aria-label="Remove stone ${i + 1}">×</button></div>`).join('')}
      <div class="gd-in"><button type="button" class="ghost small" data-gdsadd="1">Add stone or diamond</button><label class="gd-rd"><input type="checkbox" id="gdRound"${S.round ? ' checked' : ''}> Round total</label></div></div>
      ${R.v ? `<div class="card">${line(`${esc(M.name)} ${n(S.w)} g × ${fmt(R.v)}`, money(P.metal, cur))}${P.stones ? line(`Stones${S.stones.length > 1 ? ' · ' + S.stones.length : ''}`, money(P.stones, cur)) : ''}
      ${line(`Making ${P.makingPct}% · ${P.makingG} g`, money(P.making, cur))}${P.discount ? line(`Discount on ${{ making: 'making', stones: 'stones', all: 'bill' }[P.discOn]}`, '−' + money(P.discount, cur)) : ''}
      ${line('Subtotal', money(P.sub, cur))}${line(`${esc(T.name)} ${T.rate}% · ${esc(T.src)}${T.at ? ' · as of ' + C.nice(T.at) : ''}`, money(P.tax, cur))}${line('Grand total', money(P.grand, cur), true)}
      ${S.metal === 'gold' ? line('Sovereigns', String(P.sovereigns)) : ''}
      <div class="gd-btns"><button type="button" class="primary" data-gdan="1" aria-expanded="${!!S.an}">Analyse</button><button type="button" class="ghost" data-gdsave="1">Save quote</button></div></div>
      ${S.an ? `<div class="card gd-an"><h3 class="gd-h">Is it a fair price?</h3>
        ${line('Lowest possible (no making)', money(P.floor, cur))}${line(`Making after discount · ${P.netPct}%`, money(P.makingNet, cur))}
        ${A.verdict ? `<div class="gd-v gd-${A.verdict}"><b>${V[0]}</b><span>${V[1]}</span></div>${line(`Making at your ${A.n} shops, ${kindName}`, `${A.lo}–${A.hi}%`)}${A.verdict !== 'good' ? line('Ask for', `${money(A.ask[0], cur)} – ${money(A.ask[1], cur)}`, true) : ''}`
          : `<p class="sub">Save ${3 - A.n} more quote${3 - A.n === 1 ? '' : 's'} for ${kindName} from different shops to get a price range. Bargain on the making charge: the rate is the same at most shops.</p>`}</div>` : ''}
      ${S.saving ? `<div class="card">${inp('gdShop', S.saving.shop, 'Shop', '', 'Needed', 'text')}${inp('gdItem', S.saving.item, 'Item', '', 'Ring or chain', 'text')}<label class="gd-rd gd-in"><input type="checkbox" id="gdBought"${S.saving.bought ? ' checked' : ''}> I bought it: add to My gold</label><div class="gd-btns"><button type="button" class="primary" data-gdsok="1">Save</button><button type="button" class="ghost" data-gdsno="1">Cancel</button></div></div>` : ''}
      ${S.quotes.length ? `<details class="card gd-wt"${S.qOpen ? ' open' : ''}><summary>Saved quotes · ${S.quotes.length}</summary>${S.quotes.slice().reverse().map(q => `<div class="gd-q"><span><b>${esc(q.shop)}${q.item ? ' · ' + esc(q.item) : ''}</b><span>${C.nice(q.at)} · ${esc(q.pur)} ${esc(q.metal)}${q.studded ? ' with stones' : ''} · ${q.w} g · making ${q.pct}%</span></span><b>${money(q.grand, q.cur)}</b><button type="button" class="ghost small" data-gdqx="${q.id}" aria-label="Remove quote from ${esc(q.shop)}">×</button></div>`).join('')}</details>` : ''}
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
  else if (d.gdsf) S.stones[+d.gdsi][d.gdsf] = v; else if (t.id === 'gdShop' || t.id === 'gdItem') { S.saving[t.id === 'gdShop' ? 'shop' : 'item'] = v; return; }
  else if (t.id === 'gdExG') S.ex.grams = v; else if (t.id === 'gdExC') S.ex.cut = v;
  else if (d.gdpf) { S.adding[d.gdpf] = v; return; } else return;
  save(); keepFocus(t);
});
view.addEventListener('change', e => { const S = G(), id = e.target.id; if (id === 'gdBought') { S.saving.bought = e.target.checked; return; } if (id === 'gdRound') S.round = e.target.checked; else if (id === 'gdReg') S.region = e.target.value; else if (id === 'gdCity') S.city = e.target.value; else return; save(); paint(); });
view.addEventListener('click', e => {
  const b = e.target.closest('[data-gdmode],[data-gdmet],[data-gdpur],[data-gdexp],[data-gdcut],[data-gdmk],[data-gddc],[data-gdsadd],[data-gdsx],[data-gdpadd],[data-gdpok],[data-gdpno],[data-gdpmet],[data-gdppur],[data-gdpx],[data-gdpex],[data-gddon],[data-gdan],[data-gdsave],[data-gdsok],[data-gdsno],[data-gdqx]'); if (!b) return; const S = G(), d = b.dataset;
  if (d.gdmode) S.mode = d.gdmode; else if (d.gdmet) { S.metal = d.gdmet; S.purity = METALS[d.gdmet].base; } else if (d.gdpur) S.purity = n(d.gdpur);
  else if (d.gdexp) S.ex.purity = n(d.gdexp); else if (d.gdcut) S.ex.cutIn = d.gdcut; else if (d.gdmk) S.mk.by = d.gdmk; else if (d.gddc) S.dc.by = d.gddc;
  else if (d.gddon) S.dc.on = d.gddon; else if (d.gdan) S.an = !S.an; else if (d.gdsave) S.saving = { shop: '', item: '' }; else if (d.gdsno) S.saving = null;
  else if (d.gdsok) { if (!S.saving.shop.trim()) { const f = view.querySelector('#gdShop'); f.setAttribute('aria-invalid', 'true'); return f.focus(); } { const q = quoteOf(S); S.quotes.push(q); if (S.saving.bought) S.owned.push(pieceOf(q)); } S.saving = null; S.qOpen = true; }
  else if (d.gdqx) S.quotes = S.quotes.filter(q => q.id !== d.gdqx);
  else if (d.gdpadd) S.adding = { name: '', metal: 'gold', purity: 91.6, w: '', paid: '', date: C.iso(new Date()) };
  else if (d.gdpno) S.adding = null; else if (d.gdpmet) { S.adding.metal = d.gdpmet; S.adding.purity = METALS[d.gdpmet].base; } else if (d.gdppur) S.adding.purity = n(d.gdppur);
  else if (d.gdpok) { const A = S.adding; if (!n(A.w)) { const f = view.querySelector('[data-gdpf="w"]'); f.setAttribute('aria-invalid', 'true'); return f.focus(); } S.owned.push(pieceOf({ ...A, item: A.name, region: S.region, city: S.city || '', cur: curOf(S.region), grand: n(A.paid), at: A.date })); S.adding = null; }
  else if (d.gdpx) S.owned = S.owned.filter(p => p.id !== d.gdpx);
  else if (d.gdpex) { const p = S.owned.find(x => x.id === d.gdpex); if (p) { S.ex.grams = String(p.w); S.ex.purity = p.metal === 'gold' ? p.purity : S.ex.purity; S.mode = 'exchange'; } }
  else if (d.gdsadd) S.stones.push({ name: '', ct: '', count: '', value: '' }); else S.stones.splice(+d.gdsx, 1);
  save(); paint();
});
// redraw while typing without losing the cursor
function keepFocus(el) {
  const sel = el.id ? '#' + el.id : el.dataset.gdpf ? `[data-gdpf="${el.dataset.gdpf}"]` : `[data-gdsf="${el.dataset.gdsf}"][data-gdsi="${el.dataset.gdsi}"]`, at = el.selectionStart;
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
.gd-sr{display:grid;grid-template-columns:1fr 52px 48px 80px 32px;gap:6px;margin:6px 0}.gd-sr input{min-width:0}.gd-add{margin-top:6px}
.gd-l{display:flex;justify-content:space-between;gap:12px;padding:6px 0;font-size:14px}.gd-l span{color:var(--sub);min-width:0}.gd-l b{font-weight:500;white-space:nowrap}
.gd-t{border-top:1px solid var(--line);margin-top:4px;padding-top:10px;font-size:17px}.gd-t span{color:var(--ink)}
.gd-rd{display:flex;align-items:center;gap:6px;font-size:14px;color:var(--sub)}
.gd-btns{display:flex;gap:8px;margin-top:12px}.gd-btns button{flex:1}
.gd-h{font:500 16px var(--font);margin:0 0 6px}
.gd-v{display:flex;flex-direction:column;gap:2px;padding:10px 12px;margin:8px 0;border-radius:12px;background:var(--fill,rgba(127,127,127,.12))}.gd-v span{font-size:13px;color:var(--sub)}
.gd-q{display:grid;grid-template-columns:1fr auto 32px;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}.gd-q>span{display:flex;flex-direction:column;min-width:0}.gd-q>span span{font-size:12px;color:var(--sub)}
.gd-pv{display:flex;flex-direction:column;align-items:flex-end;font-size:14px}.gd-pv span{font-size:12px}.gd-pa{display:flex;flex-direction:column;align-items:flex-end;gap:2px}.gd-pa button{min-height:30px;padding:0 10px;font-size:13px}.gd-pa .gd-x{width:30px;padding:0;border:0;color:var(--mute)}.gd-ii{display:flex;justify-content:flex-end;margin-top:-4px}#v-gold .card>.gd-q:first-child{border-top:0}#v-gold .gd-q:has(.gd-pa){grid-template-columns:1fr auto auto}
.gd-wt summary{font:500 15px var(--font);cursor:pointer}
</style>`);
