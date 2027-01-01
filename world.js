// Pocket worldwide: every account lives in a country, as a bank, a pay-later (BNPL) app or cash.
// Only what you've added and kept active shows up anywhere. Emirates NBD and Indian Bank keep their own readers;
// any other bank works by hand, by SMS or from a CSV/Excel statement.
import { buildXlsx } from './xlsx.js';
const C = window.__core;
const { $, esc, fmt, fmt0, iso, pd, nice, today } = C;

/* ---------------- countries, currencies, pay-later apps ---------------- */
const ISO = 'AE IN SA QA KW BH OM EG JO LB PK BD LK NP PH ID MY SG TH VN CN HK TW JP KR AU NZ US CA MX BR AR CL CO PE GB IE FR DE NL BE LU ES PT IT CH AT SE NO DK FI PL CZ HU RO GR TR RU UA IL ZA NG KE GH MA TN DZ ET TZ UG ZM ZW AF AL AM AZ BY BA BG HR CY EE GE IS IQ IR KZ KG LV LT MT MD ME MK RS SK SI TJ TM UZ YE SY PS SD LY MU MV BT MM KH LA MN BN FJ PG CR PA DO JM TT GT HN SV NI EC BO PY UY VE CU HT BS BB BZ GY SR AO BW CM CI CD SN ML NE BF MG MZ NA RW SO SS ER DJ GM GN GW LR SL TG BJ MR GA GQ CG CF TD BI MW LS SZ KM SC CV ST'.split(' ');
const CUR = { AE: 'AED', IN: 'INR', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR', EG: 'EGP', JO: 'JOD', LB: 'LBP', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR', PH: 'PHP', ID: 'IDR', MY: 'MYR', SG: 'SGD', TH: 'THB', VN: 'VND', CN: 'CNY', HK: 'HKD', TW: 'TWD', JP: 'JPY', KR: 'KRW', AU: 'AUD', NZ: 'NZD', US: 'USD', CA: 'CAD', MX: 'MXN', BR: 'BRL', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', GB: 'GBP', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', TR: 'TRY', RU: 'RUB', UA: 'UAH', IL: 'ILS', ZA: 'ZAR', NG: 'NGN', KE: 'KES', GH: 'GHS', MA: 'MAD', TN: 'TND', DZ: 'DZD', ET: 'ETB', TZ: 'TZS', UG: 'UGX', IQ: 'IQD', IR: 'IRR', KZ: 'KZT', GE: 'GEL', AM: 'AMD', AZ: 'AZN', UZ: 'UZS', MV: 'MVR', MM: 'MMK', KH: 'KHR', MN: 'MNT', BN: 'BND', FJ: 'FJD', IS: 'ISK', RS: 'RSD', BG: 'BGN', BA: 'BAM', MK: 'MKD', AL: 'ALL', BY: 'BYN', MD: 'MDL', YE: 'YER', SD: 'SDG', LY: 'LYD', MU: 'MUR', JM: 'JMD', TT: 'TTD', DO: 'DOP', CR: 'CRC', GT: 'GTQ', UY: 'UYU', PY: 'PYG', BO: 'BOB', VE: 'VES', ZM: 'ZMW', BW: 'BWP', NA: 'NAD', RW: 'RWF', MZ: 'MZN', AO: 'AOA', SN: 'XOF', CI: 'XOF', CM: 'XAF' };
const EURO = 'IE FR DE NL BE LU ES PT IT AT FI GR SK SI EE LV LT MT CY HR'.split(' ');
const curOf = c => CUR[c] || (EURO.includes(c) ? 'EUR' : 'USD');
const BNPL = {
  AE: ['Tabby', 'Tamara', 'Postpay', 'Cashew', 'Spotii (Zip)', 'Bank instalment plan'],
  IN: ['LazyPay', 'Amazon Pay Later', 'Flipkart Pay Later', 'ICICI PayLater', 'Paytm Postpaid', 'Kissht', 'Snapmint', 'Bank EMI'],
  SA: ['Tabby', 'Tamara', 'MISpay', 'Madfu', 'Emkan'], KW: ['Tabby', 'Taly', 'Deema'], QA: ['Tabby', 'Tamara'], BH: ['Tabby', 'Tamara'], OM: ['Tabby'],
  EG: ['valU', 'Sympl', 'Souhoola', 'Contact', 'Tabby'], JO: ['Tabby'],
  US: ['Affirm', 'Afterpay', 'Klarna', 'PayPal Pay Later', 'Sezzle', 'Zip'], CA: ['Affirm', 'Klarna', 'Sezzle', 'PayPal Pay Later'],
  GB: ['Klarna', 'Clearpay', 'PayPal Pay in 3', 'Zilch'], AU: ['Afterpay', 'Zip', 'Klarna', 'Humm', 'PayPal Pay in 4'], NZ: ['Afterpay', 'Zip', 'Klarna'],
  SG: ['Atome', 'Grab PayLater', 'ShopBack PayLater'], MY: ['Atome', 'Grab PayLater', 'ShopBack PayLater', 'SPayLater'], ID: ['Kredivo', 'Akulaku', 'GoPayLater', 'SPayLater'],
  PH: ['BillEase', 'Atome', 'SPayLater', 'GGives'], PK: ['QisstPay'], BR: ['Koin', 'PicPay'], MX: ['Aplazo', 'Kueski Pay', 'Klarna'],
  DE: ['Klarna', 'PayPal Pay Later', 'Riverty'], NL: ['Klarna', 'Riverty', 'in3'], SE: ['Klarna', 'Qliro', 'Walley'], FR: ['Alma', 'Klarna', 'Scalapay', 'Oney'], IT: ['Scalapay', 'Klarna', 'PayPal Pay in 3'], ES: ['Klarna', 'Aplazame', 'Sequra'],
  TR: ['Papara', 'Hepsipay'], ZA: ['PayJustNow', 'Payflex', 'HappyPay']
};
const bnplOf = c => BNPL[c] || ['Klarna', 'PayPal Pay Later', 'Afterpay'];
const flag = c => String.fromCodePoint(...[...c].map(ch => 0x1f1a5 + ch.charCodeAt(0)));
const CN = c => C.countryName(c); // the one country name (index.html)
const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const chev = '<svg class="i go" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg>';

/* ---------------- the registry ---------------- */
const W = () => { const s = C.settings; s.world ||= { closed: {}, bnpl: [], cash: [] }; s.world.closed ||= {}; s.world.bnpl ||= []; s.world.cash ||= []; s.wtx ||= []; return s.world; };
const isCashAE = t => C.isCash(t); // the one rule (index.html)
// Everything you've added, with where it lives. Closed items are kept (history) but marked.
/* Instalment plans belong to a lender: a bank or card you added (Bank EMI), a pay-later app (Pay later), or a lender typed in */
const planType = p => p.type || (p.viaCard || /card emi|\bemi\b/i.test(p.prov || '') ? 'card' : /loan/i.test(p.prov || '') ? 'loan' : /^other$/i.test(p.prov || '') ? 'other' : 'split');
function baseItems() {
  const s = C.settings, w = W(), out = [], dom = C.dom || { accounts: [] };
  // UAE: Emirates NBD current account and cards
  if (C.tx.some(t => !t.onCard && t.src !== 'Manual')) out.push({ id: 'enbd-acct', country: 'AE', kind: 'bank', cat: 'banks', name: 'Emirates NBD', sub: '', up: 'enbd', open: 'acc' });
  for (const c of s.cards || []) out.push({ id: 'card:' + c.last4, country: 'AE', kind: 'bank', cat: 'cards', card: true, name: 'Emirates NBD', sub: c.last4 ? '••' + c.last4 : '', up: 'enbd', open: 'crd', ref: c, aliases: (c.addOns || []).map(n => 'card:' + n) });
  // other banks (any country)
  for (const b of s.banks || []) out.push({ id: 'bank:' + b.id, country: b.country || 'AE', kind: 'bank', cat: b.type === 'card' ? 'cards' : 'banks', card: b.type === 'card', name: b.bank, sub: (b.last4 ? '••' + b.last4 : ''), up: 'csv', cur: b.cur, ref: b });
  // India
  for (const a of dom.accounts || []) out.push({ id: 'in:' + a.id, country: 'IN', kind: 'bank', cat: 'banks', name: a.bank || 'Bank', sub: a.last4 ? '••' + a.last4 : '', up: 'india', ref: a });
  // Tabby Card (a card) and Tabby Cash (a wallet)
  const tb = s.tabby || {}, wl = dom.wallet || {};
  if ((tb.tx || []).length || wl.tbLimit || wl.tbCash != null) out.push({ id: 'bnpl:AE:Tabby', country: 'AE', kind: 'bnpl', cat: 'cards', name: 'Tabby', sub: wl.tbCash != null ? 'with Tabby Cash' : '', open: 'tabby' });
  // cash
  // cash is an account of every country you use, as Accounts shows it
  if (out.some(x => x.country === 'AE') || C.tx.some(isCashAE) || w.cash.includes('AE')) out.push({ id: 'cash:AE', country: 'AE', kind: 'cash', cat: 'cash', name: 'Cash', sub: 'AED' });
  if ((dom.accounts || []).length || C.dtx.some(t => t.acct === 'cash') || w.cash.includes('IN')) out.push({ id: 'cash:IN', country: 'IN', kind: 'cash', cat: 'cash', name: 'Cash', sub: 'INR' });
  for (const c of w.cash) if (c !== 'AE' && c !== 'IN') out.push({ id: 'cash:' + c, country: c, kind: 'cash', cat: 'cash', name: 'Cash', sub: curOf(c) });
  return out;
}
function planLender(p) {
  const c = p.country || 'AE', t = planType(p), base = baseItems();
  const named = id => { const x = base.find(i => i.id === id); return x ? `${look(x).title}${x.ref && x.ref.last4 ? ' ••' + x.ref.last4 : ''}` : null; };
  let id = p.lender;
  if (!id) {
    if (p.viaCard || (t === 'card' && c === 'AE')) id = 'card:' + (p.viaCard || ((C.settings.cards || [])[0] || {}).last4 || '');
    else if (t === 'split') id = `bnpl:${c}:${p.prov}`;
    else id = `other:${c}:${p.prov}`;
  }
  const cat = id.startsWith('bnpl:') ? 'bnpl' : (t === 'card' || t === 'loan' || /^(card|bank|in|enbd)/.test(id)) ? 'emi' : t === 'split' ? 'bnpl' : 'emi';
  const name = p.lenderName || named(id) || (id.startsWith('bnpl:') || id.startsWith('other:') ? id.split(':').slice(2).join(':') : p.prov);
  return { id, country: c, cat, name, cur: p.cur || curOf(c), type: t, bank: (base.find(i => i.id === id) || {}).name || name }; // bank: whose logo shows
}
C.planLender = planLender; C.planType = planType;
/* One name and one icon for anything in the registry or a lender: the shared provider + product rule (index.html).
   A lender on a card or bank takes that account's provider ("ENBD Card EMIs"); a pay-later app is its own ("Tabby Pay Later"). */
function look(x) {
  const id = x.id || '', base = /^(card|bank|in):/.test(id) && x.cat === 'emi' ? baseItems().find(i => i.id === id) : null;
  // a lender whose card or bank is gone keeps the bank named in its plan: "Card EMI (Emirates NBD)" → Emirates NBD
  const of = base || x, prov = of.kind === 'cash' ? '' : base ? base.name : x.cat === 'emi' ? ((String(x.name || '').match(/\(([^)]+)\)/) || [])[1] || x.name) : x.name;
  const kind = of.kind === 'cash' ? 'cash' : x.cat === 'emi' ? (of.card || id.startsWith('card:') ? 'emi' : 'loan') : x.cat === 'bnpl' ? 'paylater' // Tabby's plans are "Tabby Pay Later"; Tabby itself, in Cards, is "Tabby Card"
    : of.card || id === 'bnpl:AE:Tabby' ? 'card' : (of.ref && of.ref.type === 'savings') || id.startsWith('in:') ? 'savings' : 'current'; // a bank with no type is a current account, as its form says
  const product = !x.cat || x.cat === 'banks' ? (id.startsWith('in:') && of.ref ? C.acctProduct(of.ref.type) : '') : '';
  // short: the name beside its logo tile, which already shows the provider ("Current account")
  return { prov: id.startsWith('other:') ? '' : prov, title: id.startsWith('other:') ? x.name : C.placeName(prov, kind, product), short: id.startsWith('other:') ? x.name : C.placeShort(kind, product || (prov === 'Tabby' && kind === 'card' ? 'Card' : '')), tile: C.tile(prov, kind) };
}
C.look = look; // also used by Plans (instal.js)
// Everything you've added, with where it lives. Closed items are kept (history) but marked.
function items() {
  const w = W(), out = baseItems();
  // lenders with plans, and pay-later apps you added (cards and banks with an EMI are already listed)
  const seen = new Set(out.map(x => x.id));
  for (const p of C.settings.plans || []) { const L = planLender(p); if (seen.has(L.id)) continue; seen.add(L.id); out.push({ id: L.id, country: L.country, kind: 'bnpl', cat: L.cat, name: L.name, sub: planCount(L.id), open: 'plans', cur: L.cur }); }
  for (const b of w.bnpl) { const id = `bnpl:${b.country}:${b.prov}`; if (seen.has(id)) continue; seen.add(id); out.push({ id, country: b.country, kind: 'bnpl', cat: 'bnpl', name: b.prov, sub: planCount(id), open: 'plans' }); }
  for (const it of out) it.active = !w.closed[it.id];
  return out;
}
function planCount(id) { const n = (C.settings.plans || []).filter(p => planLender(p).id === id && C.planLeft(p)).length; return n ? `${n} plan${n > 1 ? 's' : ''} running` : 'No plans running'; }
const active = () => items().filter(i => i.active);
// where you live, then home (Profile › Location; UAE and India until you set them): the one country order for every switch and list
C.myCountries = () => { const P = C.prefs ? C.prefs() : {}, a = P.country || 'AE', b = P.home || (a === 'IN' ? 'AE' : 'IN'); return a === b ? [a] : [a, b]; };
const countries = () => { const set = new Set(active().map(i => i.country)), M = C.myCountries(), rank = c => { const i = M.indexOf(c); return i < 0 ? 9 : i; }; return [...set].sort((a, b) => rank(a) - rank(b) || CN(a).localeCompare(CN(b))); };
C.allCountries = () => ISO.slice(); // every country Pocket knows (for the Location pickers)
C.worldBnplNames = () => [...new Set(Object.values(BNPL).flat())].filter(n => !/instalment|EMI$/i.test(n)); C.worldItems = items;
/* The account list: every account, card, pay-later app and cash, with its id, country and money. C.account(id) finds one by
   its id or an alias (an add-on card's number). Worked out once per change of data. */
let accVer = -1, accMap = null;
C.account = id => { if (accVer !== C.dataVer || !accMap) { accVer = C.dataVer; accMap = new Map(); for (const x of items()) { const a = { ...x, cur: x.cur || (x.ref && x.ref.cur) || curOf(x.country) }; accMap.set(x.id, a); for (const k of x.aliases || []) accMap.set(k, a); } } return accMap.get(id) || null; }; C.worldCountries = countries; C.worldCurOf = curOf;

/* ---------------- balances for items outside the two built-in countries ---------------- */
// A bank you added by hand: its typed (or statement) balance plus entries made after that figure
function bankBal(b) { const p = C.settings.wtx.filter(t => t.item === 'bank:' + b.id && (b.balAt && t.at ? t.at > b.balAt : t.date > (b.asOf || ''))).reduce((a, t) => a + t.amount, 0); return Math.round(((+b.bal || 0) + (b.type === 'card' ? -p : p)) * 100) / 100; }
const cashBal = c => C.cashNow ? (C.cashNow(c) || 0) : 0;

/* ---------------- glass bubble switch (tap, or press and slide) ---------------- */
function gsw(opts, cur, attr) {
  const i = Math.max(0, opts.findIndex(o => o.v === cur));
  return `<div class="gsw" style="--n:${opts.length};--i:${i}" role="radiogroup"><span class="gsw-b" aria-hidden="true"></span>${opts.map(o => `<button type="button" role="radio" ${attr}="${esc(o.v)}" aria-checked="${o.v === cur}">${o.label}</button>`).join('')}</div>`;
}
{ // slide support for every .gsw
  let g = null;
  const idx = (el, x) => { const r = el.getBoundingClientRect(), n = +getComputedStyle(el).getPropertyValue('--n') || 1; return Math.max(0, Math.min(n - 1, Math.floor((x - r.left) / (r.width / n)))); };
  document.addEventListener('pointerdown', e => { const el = e.target.closest('.gsw'); if (!el) return; g = { el, x0: e.clientX, moved: false }; el.classList.add('press'); });
  document.addEventListener('pointermove', e => { if (!g) return; if (Math.abs(e.clientX - g.x0) > 6) { g.moved = true; g.el.classList.add('drag'); } if (g.moved) g.el.style.setProperty('--i', idx(g.el, e.clientX)); });
  const end = e => { if (!g) return; const { el, moved } = g; g = null; el.classList.remove('press', 'drag'); if (moved && e.type === 'pointerup') { const b = el.querySelectorAll('button')[idx(el, e.clientX)]; if (b) { el.dataset.hush = '1'; setTimeout(() => delete el.dataset.hush, 400); b.click(); } } };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('click', e => { const el = e.target.closest('.gsw'); if (el && el.dataset.hush && e.isTrusted) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
C.gsw = gsw;
function glass(el) {
  const bs = [...el.querySelectorAll(':scope > button')]; if (bs.length < 2) return;
  if (!el.classList.contains('gsw')) { el.classList.add('gsw'); if (!el.querySelector(':scope > .gsw-b')) el.insertAdjacentHTML('afterbegin', '<span class="gsw-b" aria-hidden="true"></span>'); }
  el.style.setProperty('--n', bs.length);
  const i = bs.findIndex(b => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true');
  if (i >= 0 && !el.classList.contains('drag')) el.style.setProperty('--i', i);
}
const glassAll = r => (r.querySelectorAll ? r : document).querySelectorAll('.seg:not(#appearSeg),.ov-seg').forEach(glass);
glassAll(document);
new MutationObserver(ms => { const seen = new Set(); for (const m of ms) { const t = m.target; if (m.type === 'attributes') { const el = t.parentElement; if (el && el.classList.contains('gsw') && !seen.has(el)) { seen.add(el); glass(el); } } else if (t.nodeType === 1) { if (t.matches && t.matches('.seg:not(#appearSeg),.ov-seg')) glass(t); glassAll(t); } } })
  .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected'] });
const paintGsw = (el, cur, attr) => { if (!el) return; const bs = [...el.querySelectorAll(`[${attr}]`)]; const i = Math.max(0, bs.findIndex(b => b.getAttribute(attr) === cur)); el.style.setProperty('--i', i); bs.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); };

/* ---------------- Accounts: one pane per active country ---------------- */
/* One country for the whole app: pick it on Accounts, Activity or Budget and every page follows. */
// Home's first line: each country's net worth, the same figure as Accounts; tap opens that country there
let netBy = {};
function paintHubSum(L) {
  const box = $('hubSum'); if (!box) return;
  box.innerHTML = L.map(c => netBy[c] ? `<button type="button" data-go="accounts" data-sumc="${c}"><small>${C.countryLabel(c)} · net worth</small><b class="${netBy[c][0] < 0 ? 'neg' : ''}">${C.ui.money(netBy[c][0], netBy[c][1], { dec: 0 })}</b></button>` : '').join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-sumc]'); if (b && b.dataset.sumc !== C.region()) C.setRegion(b.dataset.sumc, true); }, true);
let region = (() => { try { return localStorage.getItem('sc.region') || localStorage.getItem('sc.accc') || 'AE'; } catch (e) { return 'AE'; } })();
C.region = () => { const L = countries(); return L.includes(region) ? region : L[0] || 'AE'; };
let regionT = 0;
C.setRegion = (c, now) => { if (!c || c === region) { if (now) C.renderAll(); return; } region = c; try { localStorage.setItem('sc.region', c); } catch (e) {} clearTimeout(regionT); if (now) C.renderAll(); else regionT = setTimeout(() => C.renderAll(), 520); }; // after Accounts' 450ms slide; now = draw at once
C.regionReady = () => countries().includes(region); // the stored country exists here (not before your accounts have loaded)
C.countryLabel = c => `${flag(c)} ${esc(CN(c).length > 9 ? c : CN(c))}`; // every country switch: flag and name (a long name as its code)
C.actOfRegion = c => c === 'AE' ? 'uae' : c === 'IN' ? 'india' : 'w:' + c; // Activity's filter values
C.regionOfAct = v => v === 'uae' ? 'AE' : v === 'india' ? 'IN' : String(v).startsWith('w:') ? v.slice(2) : '';
const row = (...a) => C.ui.row(...a);
const money = (v, cur) => C.ui.amount(v, cur);
// ae / ind: the UAE and India panes India's module already builds (their banks, Tabby, cash)
const SECTS = [['banks', 'Banks'], ['cards', 'Cards'], ['wallet', 'Wallet'], ['emi', 'Bank EMI'], ['bnpl', 'Pay later'], ['cash', 'Cash']];
C.SECTS = SECTS;
// one row per lender: Bank EMI (cards, banks, loans) and Pay later (Tabby, Tamara…)
function lenderRows(c, cat) {
  const w = W(), by = new Map();
  for (const p of C.settings.plans || []) { if (!C.planLeft(p)) continue; const L = planLender(p); if (L.country !== c || L.cat !== cat || w.closed[L.id]) continue; if (!by.has(L.id)) by.set(L.id, { L, ps: [] }); by.get(L.id).ps.push(p); }
  if (cat === 'bnpl') for (const b of w.bnpl) { const id = `bnpl:${b.country}:${b.prov}`; if (b.country === c && !by.has(id) && !w.closed[id]) by.set(id, { L: { id, name: b.prov, cur: curOf(c) }, ps: [] }); }
  return [...by.values()].map(({ L, ps }) => {
    const left = ps.reduce((a, p) => a + (p.remaining ?? C.planLeft(p) * p.amt), 0), nx = ps.map(p => C.planNext(p)).filter(Boolean).sort()[0];
    const sub = ps.length ? `${ps.length} plan${ps.length > 1 ? 's' : ''}${nx ? ' · next ' + nice(nx) : ''}${cat === 'emi' && L.id.startsWith('card:') ? ' · part of the card’s balance' : ''}` : 'No plans running';
    const lk = look({ ...L, cat }); const inCard = ps.length && cat === 'emi' && L.id.startsWith('card:'); // already in the card's balance (said in the line under the name)
    return row(`data-go="plans" data-lender="${esc(L.id)}"`, lk.tile, lk.short, esc(sub), ps.length ? (inCard ? `<span class="in-card">${money(left, L.cur)}</span>` : money(-left, L.cur)) : '<small>Add plan</small>', lk.prov);
  }).join('');
}
C.worldAccounts = ({ ae, ind, parts = {} }) => {
  const box = $('accBody'); if (!box) return;
  const L = countries();
  // a new Pocket: no country is assumed; the first step is choosing where your money is
  if (!L.length || !active().length) { netBy = {}; paintHubSum([]); box.innerHTML = `<div class="hcard"><b>Where is your money?</b><p class="sub" style="margin:4px 0 12px">Add a country, then its banks and cards</p><button type="button" data-wadd="">${ico('plus')}Add a country</button></div>`; return; }
  const accC = C.region();
  const it = active();
  const addBtn = c => `<div class="acc-acts"><button type="button" class="ghost small acc-add" data-wadd="${c}">${ico('plus')}Add</button><button type="button" class="ghost small" data-wmanage="${c}">Manage</button><button type="button" class="ghost small" data-go="statements">Statements</button><button type="button" class="ghost small" data-savestmt="${c}">Save statement</button></div>`;
  const pane = c => {
    const P = parts[c] || {}, cur = P.cur || curOf(c);
    const sec = { banks: P.banks || '', cards: P.cards || '', wallet: P.wallet || '', emi: lenderRows(c, 'emi') + (P.emiExtra || ''), bnpl: lenderRows(c, 'bnpl'), cash: P.cash || '' };
    let net = P.net;
    if (c !== 'AE' && c !== 'IN') {
      const banks = it.filter(x => x.country === c && x.id.startsWith('bank:')), cash = it.find(x => x.id === 'cash:' + c);
      const r = x => { const v = bankBal(x.ref), lk = look(x); return row(`data-wbank="${esc(x.ref.id)}"`, lk.tile, lk.short, esc([x.sub, C.lastUpd && C.lastUpd(x.id)].filter(Boolean).join(' · ')), money(x.card ? -v : v, x.cur || cur), x.name); };
      sec.banks = banks.filter(x => !x.card).map(r).join(''); sec.cards = banks.filter(x => x.card).map(r).join('');
      sec.cash = cash ? C.cashRow(c, cur) : '';
      net = banks.reduce((a, x) => a + (x.card ? -bankBal(x.ref) : bankBal(x.ref)), 0) + (cash ? cashBal(c) : 0);
    }
    net = net || 0; netBy[c] = [net, cur];
    return `<div class="hcard"><div class="acc-h"><span><span aria-hidden="true">${flag(c)}</span> ${esc(c === 'AE' ? 'UAE' : CN(c))}</span><span class="acc-net">Net worth <b class="${net < 0 ? 'neg' : ''}">${C.ui.money(net, cur, { dec: 0 })}</b></span></div>
      ${SECTS.map(([k, t]) => sec[k] ? `<h3 class="acc-sub">${t}</h3>${sec[k]}` : '').join('')}
      ${addBtn(c)}</div>`;
  };
  // closed accounts are kept but not shown; they can be reopened from here
  const closedOf = c => items().filter(x => !x.active && x.country === c);
  const reopen = c => closedOf(c).length ? `<details class="acc-closed"><summary>Closed (${closedOf(c).length})</summary>${closedOf(c).map(x => `<div class="mrow"><span class="mt"><b>${esc(look(x).title)}</b><span>${esc(x.sub)} · history kept</span></span><button type="button" class="ghost small" data-wopen="${esc(x.id)}">Reopen</button></div>`).join('')}</details>` : '';
  netBy = {}; const panes = L.map(c => [c, pane(c)]), nets = Object.values(netBy);
  paintHubSum(L);
  // everything together, in your first country's money
  // a country's money with no rate known is left out of the total, and the line says so
  const want = (C.prefs().totals || ''), home = L.some(c => curOf(c) === want) ? want : curOf(L[0]), conv = ([v, cur]) => cur === home ? v : C.fxTo ? C.fxTo(v, cur, home) : null;
  const miss = nets.filter(n => conv(n) == null), all = nets.reduce((a, n) => a + (conv(n) ?? 0), 0);
  const allLine = L.length > 1 ? `<div class="acc-all"><span>All countries${miss.length ? `<small class="sub" style="display:block">Leaves out ${miss.map(([v, cur]) => C.ui.money(v, cur, { dec: 0 })).join(', ')}: no rate yet</small>` : ''}</span><b class="${all < 0 ? 'neg' : ''}">${C.ui.money(all, home, { dec: 0 })}</b></div>` : '';
  const opts = L.map(c => ({ v: c, label: C.countryLabel(c) }));
  box.innerHTML = `<div class="acc-top">${L.length > 1 ? gsw(opts, accC, 'data-accc') : `<span class="acc-one">${flag(L[0])} ${esc(CN(L[0]))}</span>`}<button type="button" class="ib acc-plus acc-home" data-homecards aria-label="Cards on Home"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="16" height="11" rx="2.2"/><path d="M6.5 5h12a2.5 2.5 0 0 1 2.5 2.5V15"/></svg></button><button type="button" class="ib acc-plus" data-wadd="" aria-label="Add a country">${ico('plus')}</button></div>
    <div class="acc-track" style="--n:${L.length};--i:${L.indexOf(accC)}">${L.map(c => `<div class="acc-pane" data-c="${c}"${c === accC ? '' : ' inert'}>${panes.find(p => p[0] === c)[1]}${reopen(c)}</div>`).join('')}</div>${allLine}`;

  afterAcc();};
function afterAcc() {
  const w = W();
  if (!items().some(x => x.id === 'bnpl:AE:Tabby')) $('accBody').querySelectorAll('[data-go="tabby"]').forEach(el => el.remove());
  $('accBody').querySelectorAll('.acc-pane').forEach(p => { C.worldHide(p); const c = p.dataset.c; if (w.closed['cash:' + c]) p.querySelectorAll('[data-act="cash"],[data-act="all"]').forEach(el => el.remove()); C.worldHide(p); });
}
function setAccC(c) { C.setRegion(c); const L = countries(), tr = $('accBody').querySelector('.acc-track'); if (tr) { tr.style.setProperty('--i', L.indexOf(c)); tr.style.transform = ''; [...tr.children].forEach((p, i) => p.toggleAttribute('inert', L[i] !== c)); } paintGsw($('accBody').querySelector('.gsw'), c, 'data-accc'); }
$('accBody').addEventListener('click', e => { const b = e.target.closest('[data-accc]'); if (b) setAccC(b.dataset.accc); });

/* ---------------- + Add: country → kind → provider → details ---------------- */
let addSt = {};
function openAdd(country) {
  addSt = { country: country || '', step: country ? 'kind' : 'country' };
  paintAdd(); $('wAddDlg').showModal();
}
function paintCountries() {
  const have = countries(), q = ($('wAddQ').value || '').trim().toLowerCase();
  const L = ISO.filter(x => !q || CN(x).toLowerCase().includes(q) || x.toLowerCase() === q || curOf(x).toLowerCase() === q).sort((a, b) => (have.includes(b) - have.includes(a)) || CN(a).localeCompare(CN(b)));
  $('wAddL').innerHTML = L.map(x => `<button type="button" class="bp-row${have.includes(x) ? ' on' : ''}" data-wc="${x}"><span class="bi fxp-flag">${flag(x)}</span><span><b>${esc(CN(x))}</b> <span class="fxp-n">${curOf(x)}</span></span>${have.includes(x) ? '<span class="fxp-n">Added</span>' : ''}</button>`).join('') || '<p class="sub">No country matches that.</p>';
}
function paintAdd() {
  const b = $('wAddBody'), s = addSt, c = s.country;
  if (s.step === 'country') {
    $('wAddT').textContent = 'Add a country';
    if (!b.querySelector('#wAddQ')) {
      b.innerHTML = `<div class="hsearch bp-search"><svg class="i" viewBox="0 0 24 24"><use href="#i-search"/></svg><input id="wAddQ" type="search" placeholder="Search countries" autocomplete="off" enterkeyhint="done"></div><div class="bp-list" id="wAddL"></div>`;
      $('wAddQ').addEventListener('input', paintCountries);
    }
    paintCountries(); return;
  }
  $('wAddT').textContent = `${flag(c)} ${CN(c)}`;
  if (s.step === 'manage') {
    const xs = items().filter(x => x.country === c);
    b.innerHTML = `<p class="sub">Closed accounts are hidden. History is kept.</p>
      <div class="card" style="margin:0">${xs.map(x => `<div class="mrow"><span class="mt"><b>${esc(look(x).title)}</b><span>${esc(x.sub)}${x.active ? '' : ' · closed'}</span></span><button type="button" class="${x.active ? 'ghost ' : ''}small" data-wtog="${esc(x.id)}">${x.active ? 'Close' : 'Reopen'}</button></div>`).join('') || '<p class="sub">Nothing added here yet.</p>'}</div>
      <div class="row" style="margin-top:10px"><button type="button" class="ghost" data-wadd="${c}">Add more</button></div>`;
    return;
  }
  if (s.step === 'kind') {
    b.innerHTML = `<p class="sub">What would you like to add in ${esc(CN(c))}?</p>
      <div class="card menu set-menu" style="margin:0">
        <button type="button" class="set-row" data-wk="bank"><span class="set-ic">${ico('bank')}</span><span class="me-t"><b>Bank account</b><span>Current or savings</span></span>${chev}</button>
        <button type="button" class="set-row" data-wk="card"><span class="set-ic">${ico('card')}</span><span class="me-t"><b>Credit card</b><span>From any bank</span></span>${chev}</button>
        <button type="button" class="set-row" data-wk="wallet"><span class="set-ic">${ico('wallet')}</span><span class="me-t"><b>Wallet card</b><span>Transport, loyalty or ID</span></span>${chev}</button>
        <button type="button" class="set-row" data-wk="emi"><span class="set-ic">${ico('doc')}</span><span class="me-t"><b>Bank EMI</b><span>A card instalment or loan plan</span></span>${chev}</button>
        <button type="button" class="set-row" data-wk="bnpl"><span class="set-ic">${ico('card')}</span><span class="me-t"><b>Pay later (BNPL)</b><span>${esc(bnplOf(c).slice(0, 3).join(', '))}…</span></span>${chev}</button>
        <button type="button" class="set-row" data-wk="cash"><span class="set-ic">${ico('wallet')}</span><span class="me-t"><b>Cash wallet</b><span>Cash in hand in ${curOf(c)}</span></span>${chev}</button>
      </div>${items().some(x => x.country === c) ? `<button type="button" class="ghost small" data-wmanage="${c}" style="margin-top:10px">Manage or reopen accounts in ${esc(CN(c))}</button>` : ''}`;
    return;
  }
  if (s.step === 'bank' && (c === 'AE')) { $('wAddDlg').close(); C.openBank(null); return; }
  if (s.step === 'bank' && c === 'IN') { $('wAddDlg').close(); const a = document.querySelector('[data-acct="new"]'); if (a) a.click(); else C.show('d-home'); return; }
  if (s.step === 'bank') {
    b.innerHTML = `<label for="waBank">Bank</label><input id="waBank" placeholder="e.g. Chase, Barclays, HSBC" autocomplete="off">
      <div class="row2"><div><label for="waType">Type</label><select id="waType"><option value="current">Current account</option><option value="savings">Savings account</option><option value="card">Credit card</option></select></div><div><label for="waL4">Last 4 digits</label><input id="waL4" inputmode="numeric" maxlength="4" placeholder="1234"></div></div>
      <div class="wa-acct">${C.cardField('waC4')}</div>
      <div class="row2"><div><label for="waBal" id="waBalL">Balance now</label><input id="waBal" type="text" inputmode="decimal" placeholder="0.00"></div><div><label for="waCur">Currency</label><input id="waCur" value="${curOf(c)}" maxlength="3" autocapitalize="characters"></div></div>
      <p class="sub" style="font-size:13px">Starts from the balance you type.</p>
      <p class="amsg" id="waMsg"></p>
      <div class="row"><button type="button" id="waSave">Add account</button><button type="button" class="ghost" data-wback>Back</button></div>`;
    $('waType').addEventListener('change', () => { $('waBalL').textContent = $('waType').value === 'card' ? 'Owed on the card now' : 'Balance now'; b.querySelector('.wa-acct').hidden = $('waType').value === 'card'; });
    $('waSave').addEventListener('click', () => {
      const bank = $('waBank').value.trim(); if (!bank) { $('waMsg').textContent = 'Type the bank’s name.'; return; }
      const n = parseFloat(String($('waBal').value).replace(/[^\d.-]/g, '')) || 0;
      const B = { id: 'b' + Date.now().toString(36), country: c, bank, type: $('waType').value, last4: C.four($('waL4').value), ...($('waType').value !== 'card' && C.four($('waC4').value) ? { card4: C.four($('waC4').value) } : {}), bal: n, asOf: iso(new Date()), balAt: Date.now(), cur: ($('waCur').value || curOf(c)).toUpperCase().slice(0, 3) };
      (C.settings.banks ||= []).push(B); done(`${bank} added in ${CN(c)}`);
    });
    return;
  }
  if (s.step === 'bnpl') {
    const have = active().filter(x => x.country === c && x.kind === 'bnpl').map(x => x.name);
    b.innerHTML = `<p class="sub">Pay-later apps in ${esc(CN(c))}</p><div class="bp-list">${bnplOf(c).map(p => `<button type="button" class="bp-row${have.includes(p) ? ' on' : ''}" data-wp="${esc(p)}"><span class="bi">${esc(p[0])}</span><span><b>${esc(p)}</b></span>${have.includes(p) ? '<span class="fxp-n">Added</span>' : ''}</button>`).join('')}</div>
      <label for="waOwn" style="margin-top:10px">Not listed?</label><div class="row2"><div><input id="waOwn" placeholder="App name"></div><div><button type="button" id="waOwnGo">Add</button></div></div>
      <div class="row" style="margin-top:8px"><button type="button" class="ghost" data-wback>Back</button></div>`;
    $('waOwnGo').addEventListener('click', () => { const v = $('waOwn').value.trim(); if (v) addBnpl(v); });
  }
}
function addBnpl(prov) {
  const w = W(), c = addSt.country, id = `bnpl:${c}:${prov}`;
  delete w.closed[id];
  if (!w.bnpl.some(b => b.country === c && b.prov === prov)) w.bnpl.push({ country: c, prov, added: iso(new Date()) });
  done(`${prov} added in ${CN(c)}. Add its plans from EMIs.`);
}
function done(msg) {
  C.persist([], true); if (addSt.country) C.setRegion(addSt.country); 
  $('wAddDlg').close(); C.renderAll(); // draws with the new country const t = $('toast'); if (t) { $('toastT').textContent = msg; $('toastB').textContent = ''; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3000); }
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-wadd]'); if (a) { openAdd(a.dataset.wadd); return; }
  const mg = e.target.closest('[data-wmanage]'); if (mg) { addSt = { country: mg.dataset.wmanage, step: 'manage' }; paintAdd(); $('wAddDlg').showModal(); return; }
  const tg = e.target.closest('[data-wtog]'); if (tg) { const w = W(), id = tg.dataset.wtog; if (w.closed[id]) delete w.closed[id]; else w.closed[id] = iso(new Date()); C.persist([], true); C.renderAll(); paintAdd(); return; }
  const ro = e.target.closest('[data-wopen]'); if (ro) { delete W().closed[ro.dataset.wopen]; C.persist([], true); C.renderAll(); return; }
  const c = e.target.closest('[data-wc]'); if (c) { addSt.country = c.dataset.wc; addSt.step = 'kind'; paintAdd(); return; }
  const k = e.target.closest('[data-wk]'); if (k && (k.dataset.wk === 'wallet' || k.dataset.wk === 'emi')) { $('wAddDlg').close(); const b = document.createElement('button'); b.dataset[k.dataset.wk === 'wallet' ? 'passadd' : 'iadd'] = ''; b.hidden = true; document.body.appendChild(b); b.click(); b.remove(); return; }
  if (k && k.dataset.wk === 'card') { addSt.step = 'bank'; addSt.card = true; paintAdd(); if ($('waType')) { $('waType').value = 'card'; $('waType').dispatchEvent(new Event('change')); } return; }
  if (k) { addSt.card = false; if (k.dataset.wk === 'cash') { const w = W(); if (!w.cash.includes(addSt.country)) w.cash.push(addSt.country); delete w.closed['cash:' + addSt.country]; done(`Cash wallet added in ${CN(addSt.country)}`); } else { addSt.step = k.dataset.wk; paintAdd(); } return; }
  const p = e.target.closest('[data-wp]'); if (p) { addBnpl(p.dataset.wp); return; }
  if (e.target.closest('[data-wback]')) { addSt.step = 'kind'; paintAdd(); return; }
  const wb = e.target.closest('[data-wbank]'); if (wb) { openBank(wb.dataset.wbank); }
});
$('wAddClose').addEventListener('click', () => $('wAddDlg').close());

/* ---------------- a bank you added (outside the built-in readers): view, update, close ---------------- */
let curWB = null;
function openBank(id) {
  const B = (C.settings.banks || []).find(b => b.id === id); if (!B) return; curWB = B;
  const cur = B.cur || curOf(B.country || 'AE'), v = bankBal(B), list = C.settings.wtx.filter(t => t.item === 'bank:' + B.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  $('wBankT').textContent = `${B.bank}${B.last4 ? ' ••' + B.last4 : ''}`;
  $('wBankBody').innerHTML = `<div class="cc2-l">${B.type === 'card' ? 'Outstanding' : 'Balance'}</div><div class="cc2-n">${cur} ${C.fmtH(v)}</div>
    <p class="sub" style="margin:0 0 10px">${B.asOf ? `From the figure you gave on ${nice(B.asOf)}, plus entries since` : ''}</p>
    <label for="wbBal">${B.type === 'card' ? 'Owed now (from the bank’s app)' : 'Balance now (from the bank’s app)'}</label><div class="row2"><div><input id="wbBal" type="text" inputmode="decimal" placeholder="${C.fmtH(v)}"></div><div><button type="button" id="wbSet">Update</button></div></div>
    <h3 class="acc-sub">Recent</h3>${list.length ? list.map(t => `<div class="mrow"><span class="mt"><b>${esc(t.desc)}</b><span>${nice(t.date)}</span></span><span class="ma">${C.ui.amount(t.amount, cur, { sign: 'always' })}</span></div>`).join('') : '<p class="sub">Nothing yet. Tap + on Home to add a spend.</p>'}
    <div class="row" style="margin-top:12px"><button type="button" class="ghost small" data-wup="csv" data-item="bank:${esc(B.id)}">Add statement</button><button type="button" class="ghost small" id="wbClose">${W().closed['bank:' + B.id] ? 'Reopen account' : 'Close account'}</button></div>`;
  $('wBankDlg').showModal();
}
document.addEventListener('click', e => {
  if (e.target.id === 'wbSet' && curWB) { const n = parseFloat(String($('wbBal').value).replace(/[^\d.-]/g, '')); if (!isFinite(n)) return; curWB.bal = n; curWB.asOf = iso(new Date()); curWB.balAt = Date.now(); C.persist([], true); $('wBankDlg').close(); C.renderAll(); }
  if (e.target.id === 'wbClose' && curWB) { const w = W(), k = 'bank:' + curWB.id; if (w.closed[k]) delete w.closed[k]; else w.closed[k] = iso(new Date()); C.persist([], true); $('wBankDlg').close(); C.renderAll(); }
});
$('wBankX').addEventListener('click', () => $('wBankDlg').close());

/* ---------------- + sheet: entries for countries outside UAE / India ---------------- */
C.worldPayOpts = c => active().filter(x => x.country === c && (x.kind === 'bank' || x.kind === 'cash')).map(x => [x.kind === 'cash' ? 'cash:' + c : x.id, look(x).title + (x.ref && x.ref.last4 ? ' ••' + x.ref.last4 : '')]);
C.worldAdd = (amt, note, c, inc, pay, opt = {}) => {
  const n = parseFloat(amt); if (!(n > 0)) return 'Type an amount.';
  if (!pay) return `Add a bank or cash wallet in ${CN(c)} first (Accounts › +).`;
  const it = items().find(x => x.id === pay || (pay === 'cash:' + c && x.id === pay));
  const amount = inc ? n : -n, d = C.readBank(String(note || '').toUpperCase(), amount, c);
  if (pay.startsWith('cash:')) { const w = W(); if (!w.cash.includes(c)) w.cash.push(c); }
  C.settings.wtx.push({ id: opt.id || 'w' + Date.now().toString(36), at: Date.now(), item: pay, country: c, date: opt.date || iso(new Date()), desc: note || (inc ? 'Money in' : 'Spend'), amount, cat: d.cat === 'transfer' ? 'other' : d.cat, cur: (it && it.ref && it.ref.cur) || curOf(c) });
  C.persist([], true); C.renderAll(); return '';
};
C.worldCountriesForSheet = () => { const L = countries(); for (const c of ['AE', 'IN']) if (!L.includes(c)) L.unshift(c); return [...new Set(['AE', 'IN', ...L])]; };
C.curOf = curOf; C.countryCodes = () => [...new Set([...Object.keys(CUR), ...EURO])]; // a country's money (also for the first-time country list and the market rate kept per day)
C.worldCountries = () => countries(); C.worldBanksNow = () => active().filter(x => x.id.startsWith('bank:') && !x.card).map(x => ({ name: x.name, acct: x.id, country: x.country, cur: x.ref.cur || curOf(x.country), v: bankBal(x.ref) })); C.worldCountryOfCur = cur => countries().find(c => c !== 'AE' && c !== 'IN' && curOf(c) === cur) || null; C.worldBankFor = (c, l4) => { const B = active().filter(x => x.country === c && x.id.startsWith('bank:')); const x = B.find(b => C.holds(b.ref, l4)) || B[0]; return x ? x.id : null; }; C.worldName = CN; C.worldFlag = flag;

// months with no rows at all between an account's first and last row: one rule for every account, card and country
C.monLabel = m => `${C.MNAME[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
C.gapMonths = dates => { const ms = new Set(dates.map(d => d.slice(0, 7))); if (ms.size < 2) return []; const L = [...ms].sort(); const out = []; let y = +L[0].slice(0, 4), m = +L[0].slice(5, 7); const end = L[L.length - 1]; for (;;) { m++; if (m > 12) { m = 1; y++; } const k = `${y}-${String(m).padStart(2, '0')}`; if (k >= end) break; if (!ms.has(k)) out.push(k); } return out; };

/* ---------------- Statements: every active account, grouped by country, upload + download ---------------- */
// months with no statement between an account's first and last: one rule for the account rows, health and notifications
const gapsOf = x => x.kind === 'bnpl' || x.kind === 'cash' ? [] : C.gapMonths((rowsFor(x, () => true) || []).map(y => y[0]));
C.missingMonths = () => { const seen = new Set(); return active().map(x => ({ acct: x.id, w: look(x).title, g: gapsOf(x) })).filter(x => x.g.length && !seen.has(x.w + x.g) && seen.add(x.w + x.g)); }; // two ENBD cards share their rows: one entry
C.renderWorldStatements = () => {
  const box = $('stWorld'); if (!box) return;
  if (C.renderHealth) C.renderHealth(); // what stops the totals being right, above the accounts
  const it = active(), L = countries();
  const upBtn = x => x.up === 'enbd' ? `<button type="button" class="st-btn" data-uppill data-wup="enbd">Upload</button>`
    : x.up === 'india' ? `<button type="button" class="st-btn" data-uppill data-wup="india" data-upacct="${esc(x.ref.id)}">Upload</button>`
    : x.up === 'csv' ? `<button type="button" class="st-btn" data-uppill data-wup="csv" data-item="${esc(x.id)}">Upload</button>` : '';
  const dlBtn = x => `<button type="button" class="st-btn ghost" data-wdl="${esc(x.id)}">Download</button>`;
  const span = x => { const r = rowsFor(x, () => true); if (!r || !r.length) return x.kind === 'bnpl' ? 'No statements, added by hand' : 'Nothing yet'; const d = r.map(y => y[0]).sort(); const m = v => `${C.MNAME ? C.MNAME[+v.slice(5, 7) - 1] : v.slice(5, 7)} ${v.slice(0, 4)}`; return `${r.length} transaction${r.length === 1 ? '' : 's'} · ${m(d[0])}${m(d[0]) === m(d[d.length - 1]) ? '' : ' – ' + m(d[d.length - 1])}`; };
  // every statement of this account checked against the bank's own totals when it was read
  // one balance check for each account, the same one its own page shows (watch.js C.balCheck); a card has no running balance, so its statements' own totals decide
  const chk = x => { const own = !x.card && C.balCheck ? C.balCheck(x.id) : null; /* a card's balance isn't a running bank balance */ if (own != null && own !== '') return own.replace('class="bchk', 'style="display:block;font-size:12px" class="bchk'); const mine = (C.settings.imports || []).filter(i => i.ok != null && (x.card && x.up === 'enbd' ? /card/i.test(i.src) && i.src.includes(x.ref.last4 || '') : x.id === 'enbd-acct' ? !/card/i.test(i.src) && /emirates nbd/i.test(i.src) : false)); if (!mine.length) return ''; const bad = mine.filter(i => !i.ok); return bad.length ? `<span class="st-miss">${bad.length} statement${bad.length === 1 ? '' : 's'} off · ${C.monLabel(bad[0].to.slice(0, 7))}</span>` : `<span class="bchk ok" style="display:block;font-size:12px">Matches the bank ✓ (${mine.length})</span>`; };
  const miss = x => { const g = gapsOf(x); return g.length ? `<span class="st-miss" data-gap>${g.length === 1 ? 'Missing ' + C.monLabel(g[0]) : `Missing ${g.length} months`}</span>` : ''; };
  const rowOf = x => `<div class="st-src st-row2"><span class="bi">${look(x).tile}</span><span class="bn"><b>${esc(look(x).short)}</b><span>${esc(x.sub)}</span><span class="st-span">${esc(span(x))}</span>${miss(x)}${chk(x)}</span><span class="st-acts">${upBtn(x)}${dlBtn(x)}</span></div>`;
  box.innerHTML = L.map(c => {
    const xs = it.filter(x => x.country === c); if (!xs.length) return '';
    const grp = (k, t) => { const g = xs.filter(x => x.cat === k); return g.length ? `<h3 class="acc-sub">${t}</h3>${g.map(rowOf).join('')}` : ''; };
    return `<h3 class="gh">${flag(c)} ${esc(CN(c))}</h3><div class="card">${SECTS.map(([k, t]) => grp(k, t)).join('')}</div>`;
  }).join('') + `<button type="button" class="st-go" data-wdl="*">${ico('doc')}Download everything</button>
    <button type="button" class="ghost small acc-add" data-wadd="" style="margin-top:10px">${ico('plus')}Add a country</button>`;
};
document.addEventListener('click', e => {
  const u = e.target.closest('[data-wup]'); if (!u) return;
  // one door from every page: a pill on the Statements page animates; anywhere else the preview sheet is the answer
  window.__upTarget = u.hasAttribute('data-uppill') ? u : null;
  const dlg = u.closest('dialog'); if (dlg) dlg.close();
  if (u.dataset.wup === 'enbd') $('pick').click();
  else if (u.dataset.wup === 'india') { $('dImpAcct').value = u.dataset.upacct; $('dPick').click(); }
  else { csvItem = u.dataset.item; $('wPick').click(); }
});

/* ---------------- CSV / Excel statements for any other bank ---------------- */
let csvItem = null;
const splitCsv = line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === ';' || ch === '\t') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(s => s.trim()); };
const toDate = v => { const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/))) { let y = +m[3]; if (y < 100) y += 2000; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ -](\d{2,4})/))) { const mo = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1; let y = +m[3]; if (y < 100) y += 2000; if (mo > 0) return `${y}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + +s * 864e5); return d.toISOString().slice(0, 10); }
  return null; };
const toNum = v => { if (v == null || v === '') return null; const s = String(v).replace(/[^\d.,()-]/g, ''); if (!s) return null; let n = parseFloat(s.replace(/,(?=\d{3}\b)/g, '').replace(',', '.')); if (/^\(.*\)$/.test(String(v).trim())) n = -n; return isFinite(n) ? n : null; };
function readTable(rows) {
  // find the header row: needs a date column and either an amount or debit/credit columns
  for (let h = 0; h < Math.min(rows.length, 30); h++) {
    const H = rows[h].map(x => String(x || '').toLowerCase());
    const di = H.findIndex(x => /date/.test(x)), ai = H.findIndex(x => /^amount|amount$|^amt/.test(x));
    const dr = H.findIndex(x => /debit|withdraw|paid out|money out/.test(x)), cr = H.findIndex(x => /credit|deposit|paid in|money in/.test(x));
    const de = H.findIndex(x => /desc|narration|details|particular|merchant|payee|transaction$|memo/.test(x)), bi = H.findIndex(x => /balance/.test(x));
    if (di < 0 || (ai < 0 && (dr < 0 || cr < 0))) continue;
    const out = [];
    for (const r of rows.slice(h + 1)) {
      const d = toDate(r[di]); if (!d) continue;
      let a = ai >= 0 ? toNum(r[ai]) : (toNum(r[cr]) || 0) - (toNum(r[dr]) || 0);
      if (a == null || a === 0) continue;
      out.push({ date: d, desc: String(r[de >= 0 ? de : di + 1] || 'Transaction').trim(), amount: a, balance: bi >= 0 ? toNum(r[bi]) : null });
    }
    return out;
  }
  return null;
}
$('wPick').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !csvItem) return;
  const pill = window.__upTarget || document.createElement('span'), log = $('importLog');
  await window.upPill.run(pill, [f], async file => {
    const box = document.createElement('div'); box.className = 'alert warn'; box.innerHTML = `<b>${esc(file.name)}</b>Reading…`; log.prepend(box);
    let rows = null;
    try {
      if (/\.csv$|\.txt$/i.test(file.name)) rows = (await file.text()).split(/\r?\n/).filter(Boolean).map(splitCsv);
      else if (/\.xlsx$/i.test(file.name) && C.xlsxRows && C.unzipText) rows = C.xlsxRows(await C.unzipText(await file.arrayBuffer(), [/^xl\/sharedStrings\.xml$/, /^xl\/worksheets\/sheet\d+\.xml$/]));
    } catch (er) { rows = null; }
    const got = rows && readTable(rows);
    if (!got || !got.length) { box.className = 'alert'; box.innerHTML = `<b>${esc(file.name)}</b>Pocket couldn’t find a date and amount (or debit/credit) column. Export the statement as CSV or Excel from the bank’s website; PDFs from this bank can’t be read yet.`; return; }
    const B = (C.settings.banks || []).find(b => 'bank:' + b.id === csvItem); if (!B) return;
    const key = t => `${t.date}|${Math.round(t.amount * 100)}|${t.desc.slice(0, 24).toUpperCase()}`, have = new Set(C.settings.wtx.filter(t => t.item === csvItem && !t.manual).map(key));
    let added = 0;
    // drop hand/SMS entries the statement now covers (same amount within 3 days)
    const manual = C.settings.wtx.filter(t => t.item === csvItem && t.manual !== false && t.at), gone = new Map();
    for (const r of got) {
      if (have.has(key(r))) continue; have.add(key(r)); added++;
      const row = { ...r, cat: C.readBank(r.desc.toUpperCase(), r.amount, B.country).cat };
      const m = manual.find(t => !gone.has(t.id) && Math.abs(t.amount - r.amount) < 0.005 && Math.abs(pd(t.date) - pd(r.date)) / 864e5 <= 3 && window.__same.canBe(t, row)); if (m) gone.set(m.id, 'ws' + C.hashId(key(r) + csvItem));
      C.settings.wtx.push({ id: 'ws' + C.hashId(key(r) + csvItem), item: csvItem, country: B.country, date: r.date, desc: r.desc, amount: r.amount, cat: C.readBank(r.desc.toUpperCase(), r.amount, B.country).cat, manual: false, cur: B.cur || curOf(B.country) });
    }
    if (gone.size) { for (const t of C.settings.wtx) if (gone.has(t.id)) C.archive('wtx', t, gone.get(t.id), 'Your entry, now on the statement'); C.settings.wtx = C.settings.wtx.filter(t => !gone.has(t.id)); }
    const last = window.__same.chainEnd(got); // shared rule: where the balance chain ends; newest figure wins
    if (last && window.__same.newer({ asOf: last.date, at: Date.now() }, { asOf: B.asOf, at: B.balAt })) { B.bal = B.type === 'card' ? Math.abs(last.balance) : last.balance; B.asOf = last.date; B.balAt = Date.now(); }
    C.persist([], true); C.renderAll();
    box.className = 'alert ok'; box.innerHTML = `<b>${esc(file.name)}</b>${added} new transaction${added === 1 ? '' : 's'} added to ${esc(B.bank)}${gone.size ? `, ${gone.size} hand entr${gone.size === 1 ? 'y' : 'ies'} matched` : ''}${last ? `. Balance ${C.fmtH(B.bal)} on ${nice(B.asOf)}` : ''}.`;
  }, 'importLog');
});

/* ---------------- Download: one account or everything, with a time range ---------------- */
let dl = { id: '*', rng: 'm', file: null, url: null };
const TXC = [{ h: 'Date', w: 13, t: 'date' }, { h: 'Description', w: 38 }, { h: 'Category', w: 20 }, { h: 'Money out', w: 14, t: 'money', sum: true }, { h: 'Money in', w: 14, t: 'money', sum: true }, { h: 'Balance', w: 14, t: 'money' }, { h: 'Note', w: 26 }];
const catN = id => (C.CAT[id] || {}).name || 'Other';
const r7 = (date, desc, cat, amt, bal, note) => [date, desc, cat, amt < 0 ? -amt : null, amt > 0 ? amt : null, bal ?? null, note || ''];
function period() {
  const t = new Date(), to = iso(t);
  if (dl.rng === 'c') return [$('wdFrom').value || to.slice(0, 8) + '01', $('wdTo').value || to];
  if (dl.rng === 'm') return [to.slice(0, 8) + '01', to];
  if (dl.rng === 'lm') { const a = new Date(t.getFullYear(), t.getMonth() - 1, 1), b = new Date(t.getFullYear(), t.getMonth(), 0); return [iso(a), iso(b)]; }
  return [iso(new Date(t.getFullYear(), t.getMonth() - (+dl.rng - 1), 1)), to];
}
function rowsFor(x, inR) {
  const asc = (a, b) => a.date.localeCompare(b.date);
  if (x.id === 'enbd-acct') return C.tx.filter(t => !t.onCard && t.src !== 'Manual' && inR(t.date)).sort(asc).map(t => r7(t.date, t.label || t.desc, catN(t.cat), t.amount, t.balance, t.note));
  if (x.id.startsWith('card:')) { const l4 = x.id.slice(5); return C.tx.filter(t => t.onCard && (!l4 || C.accountOf(t) === x.id) && inR(t.date)).sort(asc).map(t => r7(t.date, t.label || t.desc, catN(t.cat), t.amount, null, t.note)); }
  if (x.id === 'bnpl:AE:Tabby') return ((C.settings.tabby || {}).tx || []).filter(t => inR(t.date)).sort(asc).map(t => r7(t.date, t.mer, catN(t.cat), t.refund ? t.amt : -t.amt, null, t.refund ? 'Refund' : ''));
  if (x.id === 'cash:AE') return C.tx.filter(t => isCashAE(t) && inR(t.date)).sort(asc).map(t => r7(t.date, t.label || t.desc, catN(t.cat), t.amount, null, t.note));
  if (x.id.startsWith('in:') || x.id === 'cash:IN') { const id = x.id === 'cash:IN' ? 'cash' : x.id.slice(3); return C.dtx.filter(t => t.acct === id && inR(t.date)).sort(asc).map(t => r7(t.date, t.label || t.desc, C.dcatName ? C.dcatName(t.cat) : t.cat, t.amount, t.balance, t.note)); }
  if (x.kind === 'bnpl') return null; // plans go on their own tab
  return C.settings.wtx.filter(t => t.item === x.id && inR(t.date)).sort(asc).map(t => r7(t.date, t.desc, catN(t.cat), t.amount, null, ''));
}
function buildDl() {
  const [from, to] = period(); const inR = d => d >= from && d <= to;
  const xs = dl.id === '*' ? active() : active().filter(x => x.id === dl.id);
  const sheets = [], sum = []; let n = 0;
  for (const x of xs) {
    const rows = rowsFor(x, inR); if (rows == null) continue;
    n += rows.length; const cur = x.ref && x.ref.cur || (x.country === 'AE' ? 'AED' : x.country === 'IN' ? 'INR' : curOf(x.country));
    const out = rows.reduce((a, r) => a + (r[3] || 0), 0), inn = rows.reduce((a, r) => a + (r[4] || 0), 0);
    sum.push([`${look(x).title}${x.sub ? ' ' + x.sub : ''}`, cur, rows.length, out, inn, inn - out]);
    const hasBal = rows.some(r => r[5] != null);
    sheets.push({ name: `${look(x).title} ${x.sub || ''}`.trim(), cols: hasBal ? TXC : TXC.filter(c => c.h !== 'Balance'), rows: hasBal ? rows : rows.map(r => r.filter((_, i) => i !== 5)), total: true });
  }
  const bn = xs.filter(x => x.kind === 'bnpl');
  if (bn.length) {
    const plans = (C.settings.plans || []).filter(p => bn.some(b => b.id === planLender(p).id));
    if (plans.length) sheets.push({ name: 'Instalment plans', cols: [{ h: 'Lender', w: 22 }, { h: 'Plan', w: 28 }, { h: 'Instalment', w: 14, t: 'money' }, { h: 'Paid', w: 8, t: 'int' }, { h: 'Of', w: 8, t: 'int' }, { h: 'Left to pay', w: 14, t: 'money' }, { h: 'Next due', w: 13, t: 'date' }], rows: plans.map(p => [planLender(p).name, p.name, p.amt, p.paid, p.n, p.remaining ?? C.planLeft(p) * p.amt, C.planNext(p) || '']) });
  }
  if (dl.id === '*' || sheets.length > 1) sheets.unshift({ name: 'Summary', cols: [{ h: 'Account', w: 36 }, { h: 'Currency', w: 10 }, { h: 'Transactions', w: 13, t: 'int' }, { h: 'Money out', w: 15, t: 'money' }, { h: 'Money in', w: 15, t: 'money' }, { h: 'Net', w: 15, t: 'money' }], rows: sum.concat([[], [`Period: ${nice(from)} – ${nice(to)}`]]) });
  const nm = dl.id === '*' ? 'Pocket' : `Pocket ${xs[0] ? xs[0].name : ''}`.trim();
  if (dl.url) URL.revokeObjectURL(dl.url);
  dl.file = sheets.length ? new File([buildXlsx(sheets)], `${nm} ${from} to ${to}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) : null;
  dl.url = dl.file ? URL.createObjectURL(dl.file) : null;
  $('wdCount').textContent = !dl.file ? 'Nothing to download for this account.' : n ? `${n} transaction${n === 1 ? '' : 's'} · ${nice(from)} – ${nice(to)}` : `No transactions in this period (${nice(from)} – ${nice(to)}). The file will only have headings.`;
  $('wdGo').disabled = !dl.file; $('wdOpen').classList.add('hide'); $('wdOpen').href = dl.url || '#'; $('wdOpen').download = dl.file ? dl.file.name : '';
}
function openDl(id) {
  dl.id = id; const x = active().find(i => i.id === id);
  $('wdT').textContent = id === '*' ? 'Download everything' : `Download ${x ? look(x).title + (x.sub ? ' ' + x.sub : '') : ''}`;
  try { dl.rng = localStorage.getItem('sc.dlrng') || 'm'; } catch (e) {}
  $('wdRange').innerHTML = gsw([{ v: 'm', label: 'This month' }, { v: 'lm', label: 'Last month' }, { v: '3', label: '3 mo' }, { v: '12', label: '12 mo' }, { v: 'c', label: 'Custom' }], dl.rng, 'data-wrng');
  $('wdDates').classList.toggle('hide', dl.rng !== 'c'); $('wdMsg').textContent = '';
  buildDl(); $('wDlDlg').showModal();
}
document.addEventListener('click', e => { const d = e.target.closest('[data-wdl]'); if (d) openDl(d.dataset.wdl); });
$('wdRange').addEventListener('click', e => { const b = e.target.closest('[data-wrng]'); if (!b) return; dl.rng = b.dataset.wrng; try { localStorage.setItem('sc.dlrng', dl.rng); } catch (er) {} paintGsw($('wdRange').querySelector('.gsw'), dl.rng, 'data-wrng'); if (dl.rng === 'c' && !$('wdFrom').value) { $('wdFrom').value = iso(new Date()).slice(0, 8) + '01'; $('wdTo').value = iso(new Date()); } $('wdDates').classList.toggle('hide', dl.rng !== 'c'); buildDl(); });
$('wdFrom').addEventListener('change', buildDl); $('wdTo').addEventListener('change', buildDl);
// The file is ready before you tap, so the share sheet opens straight away (iPhone only allows it right after a tap)
$('wdGo').addEventListener('click', () => {
  const f = dl.file; if (!f) return;
  const fallback = why => { $('wdOpen').classList.remove('hide'); $('wdMsg').textContent = why || 'Tap “Open file”, then Share › Save to Files or open it in Excel.'; };
  if (navigator.canShare && navigator.share && navigator.canShare({ files: [f] })) {
    navigator.share({ files: [f], title: f.name }).then(() => { window.fxOk && window.fxOk($('wdGo'), 'Saved'); }).catch(er => { if (er && er.name === 'AbortError') return; fallback(`Sharing didn’t open (${er && er.name || 'error'}). Tap “Open file” instead.`); });
  } else {
    try { const a = document.createElement('a'); a.href = dl.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); } catch (er) {}
    fallback();
  }
});
$('wdX').addEventListener('click', () => $('wDlDlg').close());

/* ---------------- Activity: entries from countries outside UAE / India ---------------- */
// every bank and card you add (any country) gets a card in the Home stack, drawn by the same card face
C.worldStackCards = () => active().filter(x => x.id.startsWith('bank:')).map(x => {
  const v = bankBal(x.ref), cur = x.cur || curOf(x.country);
  return { id: 'w' + x.ref.id, name: look(x).title, v: x.card ? -v : v, cur, lab: x.card ? 'Owed' : 'Available', meta: '',
    face: { bank: x.name, type: x.card ? 'Credit card' : 'Account', last4: x.ref.last4 }, acts: [['accounts', 'send', 'Open']] };
});
// a new user has no other-country payments yet
C.worldActItems = () => (C.settings.wtx || []).map(t => { const it = items().find(x => x.id === t.item); return { id: t.id, acct: t.item, cat: t.cat, d: t.date, t: t.desc, c: catN(t.cat), w: it ? look(it).title : 'Account', a: t.amount, cur: t.cur || curOf(t.country), k: 'w:' + t.country, go: 'accounts' }; });

/* ---------------- hide closed accounts wherever the built-in pages list them ---------------- */
const SEL = id => id === 'enbd-acct' ? '[data-ovgo="acc"]:not([data-ovbank])' : id.startsWith('card:') ? '[data-ovgo="crd"]:not([data-ovbank])'
  : id.startsWith('bank:') ? `[data-ovbank="${CSS.escape(id.slice(5))}"]` : id.startsWith('in:') ? `[data-dgo="${CSS.escape(id.slice(3))}"]` : id === 'bnpl:AE:Tabby' ? '[data-go="tabby"]' : null;
C.worldHide = root => {
  if (!root) return; const w = W();
  for (const id of Object.keys(w.closed)) { const s = SEL(id); if (s) root.querySelectorAll(s).forEach(el => el.remove()); }
  // a heading left with nothing under it goes too
  root.querySelectorAll('h3.acc-sub').forEach(h => { const n = h.nextElementSibling; if (!n || n.tagName === 'H3' || n.classList.contains('acc-add')) h.remove(); });
};
C.worldHubRows = () => active().filter(x => x.id.startsWith('bank:') && x.country !== 'AE').map(x => { const v = bankBal(x.ref); return row(`data-wbank="${esc(x.ref.id)}"`, look(x).tile, look(x).short, `${flag(x.country)} ${esc(x.sub)}`, money(x.card ? -v : v, x.cur || curOf(x.country)), x.name); }).join('');
// Activity filter: All · each country · Cash (· Tabby), as a glass switch
let actSig = '';
C.worldActSeg = (el, cur) => {
  if (!el) return cur;
  const L = countries(), opts = [{ v: 'all', label: 'All' }].concat(L.map(c => ({ v: c === 'AE' ? 'uae' : c === 'IN' ? 'india' : 'w:' + c, label: L.length > 2 ? flag(c) : C.countryLabel(c) })));  // countries only; Cash, Tabby and each bank are in the account picker
  if (!opts.some(o => o.v === cur)) cur = 'all';
  const sig = opts.map(o => o.v).join('|');
  if (sig !== actSig || !el.querySelector('.gsw')) { actSig = sig; el.className = 'act-seg act-gsw'; el.innerHTML = gsw(opts, cur, 'data-act'); el.removeAttribute('role'); }
  else paintGsw(el.querySelector('.gsw'), cur, 'data-act');
  return cur;
};

/* ---------------- Swipe the whole page to switch its tabs (not just the tab bar) ---------------- */
{
  const SKIP = '.gsw,input,select,textarea,form,.rail,.wstack,.sl2p,dialog,[data-noswipe]';
  let g = null;
  const on = el => el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true';
  // every page: the first tab bar on the page is the one the page swipes through
  C.pageTabs = sec => { const t = [...sec.querySelectorAll('.gsw')].find(x => x.offsetParent && !x.closest('dialog,form,[data-noswipe]') && x.id !== 'appearSeg'); return t ? [...t.querySelectorAll('button')] : []; };
  document.addEventListener('touchstart', e => {
    g = null; const sec = e.target.closest('section[role=tabpanel]'); if (!sec || sec.hidden) return;
    if (e.target.closest(SKIP)) return;
    const bs = C.pageTabs(sec);
  if (bs.length < 2) return;
    g = { sec, bs, x0: e.touches[0].clientX, y0: e.touches[0].clientY, dx: 0, lock: '' };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!g) return; const t = e.touches[0]; g.dx = t.clientX - g.x0; const dy = t.clientY - g.y0;
    if (!g.lock) { if (Math.abs(g.dx) > 10 || Math.abs(dy) > 10) g.lock = Math.abs(g.dx) > Math.abs(dy) * 1.3 ? 'x' : 'y'; else return; }
    if (g.lock === 'x') { g.sec.style.transition = 'none'; g.sec.style.transform = `translateX(${g.dx / 4}px)`; }
  }, { passive: true });
  const end = () => {
    if (!g) return; const { sec, bs, dx, lock } = g; g = null;
    sec.style.transition = 'transform .28s cubic-bezier(.2,1.2,.3,1)'; sec.style.transform = '';
    setTimeout(() => { sec.style.transition = ''; }, 300);
    if (lock !== 'x' || Math.abs(dx) < 60) return;
    const i = Math.max(0, bs.findIndex(on)), n = bs[Math.max(0, Math.min(bs.length - 1, i + (dx < 0 ? 1 : -1)))];
    if (n && n !== bs[i]) n.click();
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}

/* ---------------- render hook ---------------- */
// Tabby Card sits in Cards next to the ENBD card: outstanding, available, this month's bill, Match Tabby app
function renderTabbyCard() {
  const list = $('cardList'); if (!list) return;
  let box = $('tbCardBlock'); if (!box) { box = document.createElement('div'); box.id = 'tbCardBlock'; box.className = 'grid g3'; list.after(box); }
  const it = active().find(x => x.id === 'bnpl:AE:Tabby');
  if (!it || !C.tabbyNow) { box.innerHTML = ''; return; }
  // same state as Accounts and the Tabby page: not set up until its limit is known
  if (!C.tabbyReady()) { box.innerHTML = `<div class="card cc2 cc2-tabby"><div class="cc2-top"><span>Tabby Card</span></div><div class="cc2-n">Set up</div><div class="row" style="margin-top:10px"><button type="button" class="ghost small" data-wallet="card">Add your limit</button></div></div>`; return; }
  // Tabby Card lives on its own page; Cards shows it once, as a link with what you owe
  const T = C.tabbyNow();
  box.innerHTML = `<button type="button" class="card cc2 cc2-tabby cc2-link" data-go="tabby" data-tbmode="card"><div class="cc2-top"><span>Tabby Card</span>${(dl => `<span class="${dl.late ? 'neg' : ''}">${T.next ? dl.t : ''}</span>`)(T.next ? C.dueLabel(T.next.date, T.next.s.st === 'minpaid' && 'minimum paid') : {})}</div><div class="cc2-n">${C.ui.hero(-(T.owed || 0), 'AED')}</div><div class="cc2-row"><span>${T.avail != null ? `Available ${C.MH(T.avail, 'AED')}` : ''}</span><span>Open ›</span></div></button>`;
}
C.renderWorld = () => { C.renderWorldStatements(); renderTabbyCard(); document.body.classList.toggle('no-india', !countries().includes('IN')); };
C.renderAll();

/* ---------- Settings › Currency & Format, and Profile › Location (one place for both; settings.prefs syncs) ---------- */
const P = () => (C.settings.prefs ||= {});
const setPref = (k, v) => { if (v) P()[k] = v; else delete P()[k]; C.persist([], true); C.renderAll(); };
const EX = '2026-12-31';
const fmtOpts = () => {
  const L = countries().length ? countries() : C.myCountries(), curs = [...new Set(L.map(curOf))];
  // each choice shown as it would look (worked out for that style; your setting is only read, never touched)
  const num = k => curs.map(c => `${c} ${(1234567.89).toLocaleString(C.numLoc(c, k), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' · ');
  const date = k => C.nice(EX, k);
  return {
    totals: { t: 'Show totals in', o: [['', `${curOf(L[0])} (your first country)`], ...curs.filter(c => c !== curOf(L[0])).map(c => [c, c])] },
    num: { t: 'Numbers', o: [['', 'Each currency its own way · ' + num('')], ['intl', num('intl')], ['in', num('in')]] },
    date: { t: 'Dates', o: [['', date('')], ['mdy', date('mdy')], ['num', date('num')]] }
  };
};
const fmtV = (k, O) => { const o = O[k].o.find(x => x[0] === (C.prefs()[k] || '')) || O[k].o[0]; return k === 'num' ? o[1].split(' · ').pop() : o[1]; };
C.setPaint('set-format', () => {
  const O = fmtOpts(), box = $('fmtList'); if (!box) return;
  box.innerHTML = Object.keys(O).map(k => `<button type="button" class="set-row" data-fmt="${k}"><span class="me-t"><b>${esc(O[k].t)}</b></span><span class="set-v">${esc(fmtV(k, O))}</span>${chev}</button>`).join('');
});
const paintSetV = () => { const e = $('setFmtV'); if (e) e.textContent = nice(EX); };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fmt]'); if (!b) return;
  const k = b.dataset.fmt, O = fmtOpts()[k], v = await C.sheet({ title: O.t, fields: [{ id: 'v', label: O.t, value: C.prefs()[k] || '', options: O.o }], ok: 'Save' });
  if (v) setPref(k, v.v);
});
// a country's full name in words for the Location rows and their picker (switches keep Pocket's short capitals)
const fullName = (() => { let d = null; try { d = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {} return c => { try { return d ? d.of(c) : c; } catch (e) { return c; } }; })();
// Location: where you live now, and home. They set the one country order (C.myCountries) used by every switch and list.
C.setPaint('me', () => { const M = C.myCountries(); if ($('pfCountry')) $('pfCountry').textContent = fullName(M[0]); if ($('pfHome')) $('pfHome').textContent = fullName(M[1] || M[0]); });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-loc]'); if (!b) return;
  const k = b.dataset.loc === 'home' ? 'home' : 'country', M = C.myCountries(), cur = k === 'home' ? (M[1] || M[0]) : M[0];
  const L = C.allCountries().map(c => [c, fullName(c)]).sort((x, y) => x[1].localeCompare(y[1]));
  const v = await C.sheet({ title: k === 'home' ? 'Home Country' : 'Country', text: k === 'home' ? 'Where home is: family, or the money you send' : 'Where you live now', fields: [{ id: 'v', label: 'Country', value: cur, options: L }], ok: 'Save' });
  if (!v || v.v === cur) return;
  // the other one stays different: choosing home's country as where you live swaps the two
  if (k === 'country' && v.v === (M[1] || '')) P().home = M[0];
  if (k === 'home' && v.v === M[0]) P().country = M[1] || M[0];
  setPref(k, v.v);
});
C.setPaint('profile', paintSetV); // the Settings page shows today's date style on its row
