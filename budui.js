/* Pocket · one budget page for Personal, Family, Both and every country (build 198; previews in claude/pocket-budget-redesign.md).
   A budget and savings planner, not a bank: limit, used, left, saved. Each budget builds a model; this file draws it the
   same way everywhere, with the same sizes:
     page      switch · month · country · main card · two small cards · five actions · parts (drag ⠿ to reorder) · payments
     insights  its own page: This month / This year, one switch, ring by part, three small rings, by month
     ⋯ menu    in the top bar: the budget's own settings (edit, goal, month end, reset, delete all)
   Colours: each part has its own; ice blue is the app's own (bars, charts); the main card is dark in both themes. */
const C = window.__core;
const { esc } = C;
const pct = f => Math.round(Math.min(1, Math.max(0, f || 0)) * 100);
const sh = v => { const a = Math.abs(v); return a >= 1e5 ? (a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + 'L' : a >= 1000 ? (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(a)); };

/* ---------- part colours and icons: one list for every budget ---------- */
C.BUD_COLORS = [['pink', '#f472b6'], ['blue', '#60a5fa'], ['orange', '#fb923c'], ['violet', '#a78bfa'], ['green', '#4ade80'], ['teal', '#2dd4bf'], ['yellow', '#eab308'], ['ice', '#7cc0f2'], ['red', '#f87171']];
C.BUD_ICONS = [['fork', 'Food'], ['bag', 'Shopping'], ['car', 'Transport'], ['home', 'Home'], ['phone', 'Phone & internet'], ['media', 'Subscriptions'], ['user', 'A person'], ['pen', 'School'], ['loan', 'Loan'], ['cash', 'Cash'], ['card', 'Card'], ['trend', 'Savings'], ['globe', 'Travel'], ['pie', 'Other']];
const ICON_BY = [[/food|grocer|eat|restaur|dining|meal/i, 'fork'], [/shop|amazon|cloth/i, 'bag'], [/transport|taxi|car\b|fuel|petrol|bus|metro|salik|nol/i, 'car'], [/rent|home|house|household/i, 'home'],
  [/phone|mobile|internet|broadband|wifi|\bdu\b|etisalat|jio|airtel|bill|electric|water/i, 'phone'], [/subscri|netflix|spotify|media|prime/i, 'media'], [/school|educat|fees|tuition|book/i, 'pen'],
  [/loan|emi/i, 'loan'], [/cash/i, 'cash'], [/card/i, 'card'], [/saving|invest|gold/i, 'trend'], [/travel|trip|flight|holiday/i, 'globe'], [/dad|mom|mum|father|mother|grand|sister|brother|aunt|uncle|wife|son|daughter|elder|medic|health|family|person/i, 'user']];
C.budIcon = p => p.icon || (ICON_BY.find(([re]) => re.test(p.name || '')) || [0, 'pie'])[1];
C.budColor = (p, i) => (C.BUD_COLORS.find(([k]) => k === p.color) || C.BUD_COLORS[i % C.BUD_COLORS.length])[1];
const tileIc = (icon, color, cls = 'bu-ic') => `<span class="${cls}" style="--c:${color}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${icon}"/></svg></span>`;
// a bar fades from dark into its colour (the part's, else the page's)
const bar = (f, over, color) => `<span class="bu-bar${over ? ' over' : ''}"><i style="width:${pct(f)}%${color ? `;background:linear-gradient(90deg,color-mix(in srgb,${color} 35%,#000),${color})` : ''}"></i></span>`;

/* model: { page, seg, month: { label, prev, next, nextOff }, region (html),
     hero: { label, icon, color, pill, info: [title, lines], frac, over, l1, l2, big, small, neg },
     tiles: [{ title, icon, color, frac, p1, p2, attr }] (two), acts: [{ icon, label, attr }] (up to five), extra (html),
     parts: { title, add, rows: [{ attr, id, name, icon, color, sub, frac, over, plan, used, usedCls }], reorder(from, to) },
     payments: { title, link, rows: [{ attr, icon, color, title, sub, amt, cur, pos, chip }], more },
     menu: [{ icon, label, sub, run, danger }], insights(period, toggle) → see paintIns, empty: { title, text, btn } } */
const models = {};
C.budModel = page => models[page];
C.budPage = M => {
  models[M.page] = M; setMore(M.page);
  const month = `<div class="bu-mon"><button type="button" class="bu-arr" ${M.month.prev} aria-label="Earlier">‹</button><b>${esc(M.month.label)}</b><button type="button" class="bu-arr" ${M.month.next} aria-label="Later"${M.month.nextOff ? ' disabled' : ''}>›</button><span class="bu-reg">${M.region || ''}</span></div>`;
  const top = (C.budgetSeg ? C.budgetSeg(M.seg) : '') + month;
  if (M.empty) return top + `<div class="bu-empty">${tileIc('plus', '#7cc0f2')}<b>${esc(M.empty.title)}</b><p>${esc(M.empty.text)}</p>${M.empty.btn || ''}</div>`;
  const H = M.hero, hero = `<div class="bu-hero"><div class="bu-hh"><span class="bu-lab">${tileIc(H.icon, H.color || '#7cc0f2', 'bu-ic sm')}${esc(H.label)}</span>${H.pill ? `<span class="bu-pill">${esc(H.pill)}${H.info && C.infoI ? C.infoI(H.info[0], H.info[1]) : ''}</span>` : ''}</div>
    ${bar(H.frac, H.over, H.barColor)}<div class="bu-hb"><span class="bu-hl"><span>${H.l1}</span><span>${H.l2}</span></span><span class="bu-big${H.neg ? ' neg' : ''}">${H.big}<small>${esc(H.small)}</small></span></div></div>`;
  const tiles = (M.tiles || []).length ? `<div class="bu-two">${M.tiles.map(t => `<${t.attr ? 'button type="button"' : 'div'} class="bu-tile" ${t.attr || ''}><span class="bu-th">${tileIc(t.icon, t.color, 'bu-ic sm')}<b>${esc(t.title)}</b></span>${bar(t.frac, false, t.color)}<span class="bu-tp">${t.p1}</span><span class="bu-tp">${t.p2}</span></${t.attr ? 'button' : 'div'}>`).join('')}</div>` : '';
  const acts = (M.acts || []).length ? `<div class="bu-acts">${M.acts.map(a => `<button type="button" class="bu-a" ${a.attr}>${tileIc(a.icon, 'var(--ink)', 'bu-ai')}<span>${esc(a.label)}</span></button>`).join('')}</div>` : '';
  const P = M.parts, parts = P ? `<div class="bu-h"><span>${esc(P.title || 'Parts')}</span>${P.add ? `<button type="button" class="bu-act" ${P.add}>+ Add part</button>` : ''}</div>
    <div class="card bu-list" ${P.reorder ? `data-budlist="${esc(M.page)}"` : ''}>${P.rows.length ? P.rows.map((r, i) => `<div class="bu-row bu-part" data-budi="${i}"><button type="button" class="bu-rb" ${r.attr || ''}>${tileIc(r.icon, r.color)}<span class="bu-rt"><b>${esc(r.name)}</b><span>${r.sub || ''}</span>${bar(r.frac, r.over, r.color)}</span><span class="bu-rr"><b>${r.plan}</b><span class="${r.usedCls || ''}">${r.used}</span></span></button>${P.reorder ? `<span class="bu-grip" data-budgrip aria-label="Move ${esc(r.name)}" role="button" tabindex="0">⠿</span>` : ''}</div>`).join('') : `<p class="sub" style="margin:10px 0">${esc(P.empty || 'No parts yet.')}</p>`}</div>` : '';
  const Y = M.payments, money = (v, c) => C.ui.money(v, c, { dec: 0 });
  const pay = Y ? `<div class="bu-h"><span>${esc(Y.title || 'Payments')}</span>${Y.link ? `<button type="button" class="bu-act" ${Y.link}>Link a payment</button>` : ''}</div>
    <div class="card bu-list">${Y.rows.length ? Y.rows.map(r => `<${r.attr ? 'button type="button"' : 'div'} class="bu-row bu-pay" ${r.attr || ''}>${tileIc(r.icon || 'pie', r.color || 'var(--mute)')}<span class="bu-rt"><b>${esc(r.title)}</b><span>${r.sub}</span></span><span class="bu-rr"><b class="${r.pos ? 'bu-pos' : ''}">${r.raw || (r.pos ? '+' : '−') + money(Math.abs(r.amt), r.cur)}</b>${r.chip ? `<span class="bu-chip">${esc(r.chip)}</span>` : ''}</span></${r.attr ? 'button' : 'div'}>`).join('') : `<p class="sub" style="margin:10px 0">${esc(Y.empty || 'Nothing yet.')}</p>`}
      ${Y.more ? `<button type="button" class="bu-more" data-budmore="${esc(M.page)}">${Y.more}</button>` : ''}</div>` : '';
  return top + hero + tiles + acts + (M.extra || '') + parts + pay + (M.foot || '');
};

/* ---------- one account page: every bank account, card, pay-later and cash, drawn the same way (build 204) ----------
   model: { page, seg (html: this provider's own accounts only), face (html),
     hero: { label ('Balance' | 'Owed'), icon, updated ('Updated 23 Dec'), check (html), l1, l2, big (html), frac (cards only: used of the limit), neg,
             tiles: [[label, html]] (cards: Due · Minimum · Charges) },
     acts: four, always Add · Statement · Activity · Insights, each { attr },
     tx: { see (attr), html, empty }, st: { see (attr), rows: [{ attr, title, sub, amt (html) }], empty, more (html) },
     menuTitle, menu: [{ icon, label, sub, run }] }
   The look is the Budget page's (hero, action row, section heads, rows); a page only fills in its figures. */
// a page that isn't a budget or an account page can still put its own extras behind ⋯
C.pageMenu = (page, title, menu) => { models[page] = { ...(models[page] || {}), page, menuTitle: title, menu }; setMore(page); };
// a menu item can name a button's data attribute instead of a function: the page's own click handler then does the work
C.tapAttr = attr => { const t = document.createElement('div'); t.innerHTML = `<button ${attr}></button>`; const x = t.firstChild; x.hidden = true; document.body.append(x); x.click(); x.remove(); };
const ACT_ICONS = ['plus', 'doc', 'list', 'pie'], ACT_NAMES = ['Add', 'Statement', 'Activity', 'Insights'];
C.acctPage = M => {
  M.acct = true; models[M.page] = M; setMore(M.page);
  const H = M.hero;
  const hero = `<div class="bu-hero ac-hero${H.tiles ? ' tall' : ''}"><div class="bu-hh"><span class="bu-lab">${tileIc(H.icon || 'wallet', 'var(--pc,#7cc0f2)', 'bu-ic sm')}${esc(H.label)}</span>${H.updated ? `<span class="bu-pill ac-upd">${esc(H.updated)}</span>` : ''}</div>
    ${H.frac != null ? bar(H.frac, H.frac > 1) : ''}<div class="bu-hb"><span class="bu-hl"><span class="acno">${H.l1 || ''}</span><span>${H.l2 || ''}</span></span><span class="bu-big${H.neg ? ' neg' : ''}">${H.big}</span></div>
    ${H.tiles ? `<div class="ac-tiles">${H.tiles.map(([l, v]) => `<div class="ac-tile"><span>${esc(l)}</span><b>${String(v).replace(/^(−?)([A-Z]{3}) /, '$1<small>$2</small> ')}</b></div>`).join('')}</div>` : ''}${H.check ? `<div class="ac-check">${H.check}</div>` : ''}</div>`;
  const acts = `<div class="bu-acts ac-acts">${M.acts.map((a, i) => `<button type="button" class="bu-a" ${a.attr}>${tileIc(ACT_ICONS[i], 'var(--ink)', 'bu-ai')}<span>${ACT_NAMES[i]}</span></button>`).join('')}</div>`;
  const T = M.tx, St = M.st;
  const tx = `<div class="bu-h"><span>Transactions</span>${T.see ? `<button type="button" class="bu-act" ${T.see}>See all</button>` : ''}</div><div class="ac-tx">${T.html || `<p class="empty">${esc(T.empty || 'No transactions yet')}</p>`}</div>`;
  const st = `<div class="bu-h"><span>Statements</span>${St.see ? `<button type="button" class="bu-act" ${St.see}>See all</button>` : ''}</div>
    <div class="card bu-list">${St.rows.length ? St.rows.map(r => `<${r.attr ? 'button type="button"' : 'div'} class="bu-row bu-pay" ${r.attr || ''}>${tileIc('doc', 'var(--mute)')}<span class="bu-rt"><b>${esc(r.title)}</b><span>${r.sub}</span></span><span class="bu-rr"><b>${r.amt || ''}</b></span></${r.attr ? 'button' : 'div'}>`).join('') : `<p class="empty">${esc(St.empty || 'No statements yet')}</p>`}${St.more || ''}</div>`;
  return (M.seg || '') + (M.face ? `<div class="ac-face">${M.face}</div>` : '') + hero + acts + (M.extra || '') + tx + st;
};
// the Insights action opens the one Insight page for what this page shows
document.addEventListener('click', e => { const b = e.target.closest('[data-insopen]'); if (b && C.openInsight) C.openInsight(b.dataset.insopen); });
// the Activity action: data-actopen="<where>|<account>" opens Activity for that one account
document.addEventListener('click', e => { const b = e.target.closest('[data-actopen]'); if (b && C.openActivity) { const [k, a] = b.dataset.actopen.split('|'); C.openActivity(k, a); } });

/* ---------- ⋯ in the top bar: the budget's own settings ---------- */
function setMore(page) {
  let b = document.getElementById('navMore');
  if (!b) { const r = document.querySelector('#nav .nav-r'); if (!r) return; r.insertAdjacentHTML('afterbegin', '<button class="ib" id="navMore" aria-label="More" hidden><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg></button>'); b = document.getElementById('navMore'); }
  b.dataset.page = page; b.hidden = !(models[page] && (models[page].menu || []).length);
}
// the button shows only on a page that drew a model with a menu (a budget, an account): every other page hides it
new MutationObserver(() => { const b = document.getElementById('navMore'); if (!b) return; const on = Object.keys(models).find(p => { const s = document.getElementById('v-' + p); return s && !s.hidden; }); b.hidden = !(on && models[on] && (models[on].menu || []).length); if (on) b.dataset.page = on; })
  .observe(document.querySelector('.wrap') || document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
let menuRun = [];
document.addEventListener('click', e => {
  if (e.target.closest('#navMore')) {
    const M = models[e.target.closest('#navMore').dataset.page]; if (!M) return; menuRun = M.menu;
    C.sheet({ title: M.menuTitle || 'More', cancel: 'Close', ok: 'Done', html: `<div class="bu-menu">${M.menu.map((x, i) => `<button type="button" class="bu-mi${x.danger ? ' danger' : ''}" data-bumenu="${i}">${tileIc(x.icon, x.danger ? '#f87171' : x.color || '#7cc0f2')}<span class="bu-rt"><b>${esc(x.label)}</b><span>${esc(x.sub || '')}</span></span><svg class="i bu-chev" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg></button>`).join('')}</div>` });
    return;
  }
  const m = e.target.closest('[data-bumenu]'); if (!m) return;
  e.preventDefault(); const run = menuRun[+m.dataset.bumenu]; document.getElementById('pkSheet').close('cancel'); if (run) setTimeout(() => run.run ? run.run() : C.tapAttr(run.attr), 80);
});

/* ---------- press and hold a part to edit it (every budget page: the page's parts.hold) ---------- */
let hold = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.bu-part .bu-rb'), list = b && b.closest('[data-budlist]'); if (!list || e.target.closest('[data-budgrip]')) return;
  const P = models[list.dataset.budlist] && models[list.dataset.budlist].parts, i = +b.closest('.bu-row').dataset.budi; if (!P || !P.hold) return;
  hold = { x: e.clientX, y: e.clientY, t: setTimeout(() => { hold = { fired: 1 }; navigator.vibrate && navigator.vibrate(12); P.hold(i); }, 520) };
});
const holdOff = () => { if (hold && hold.t) { clearTimeout(hold.t); hold = null; } };
document.addEventListener('pointermove', e => { if (hold && hold.t && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) holdOff(); });
document.addEventListener('pointerup', holdOff); document.addEventListener('pointercancel', holdOff);
// the tap that ends a hold doesn't also open the part
document.addEventListener('click', e => { if (hold && hold.fired && e.target.closest('.bu-part')) { e.preventDefault(); e.stopImmediatePropagation(); hold = null; } }, true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.bu-part .bu-rb')) e.preventDefault(); });

/* ---------- drag ⠿ to put a part higher or lower ---------- */
let drag = null;
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-budgrip]'); if (!g) return;
  const list = g.closest('[data-budlist]'), row = g.closest('.bu-row'); if (!list || !row) return;
  e.preventDefault(); g.setPointerCapture(e.pointerId);
  const rows = [...list.querySelectorAll('.bu-part')], r0 = row.getBoundingClientRect();
  drag = { list, row, rows, from: rows.indexOf(row), to: rows.indexOf(row), y0: e.clientY, h: r0.height, page: list.dataset.budlist };
  row.classList.add('lift');
});
document.addEventListener('pointermove', e => {
  if (!drag) return; const dy = e.clientY - drag.y0; drag.row.style.transform = `translateY(${dy}px) scale(1.02)`;
  const n = drag.rows.length, to = Math.max(0, Math.min(n - 1, drag.from + Math.round(dy / drag.h)));
  drag.to = to; drag.rows.forEach((r, i) => { if (r === drag.row) return; const s = i > drag.from && i <= to ? -drag.h : i < drag.from && i >= to ? drag.h : 0; r.style.transform = s ? `translateY(${s}px)` : ''; });
});
const endDrag = () => {
  if (!drag) return; const { from, to, page, rows, row } = drag; drag = null;
  rows.forEach(r => { r.style.transform = ''; }); row.classList.remove('lift');
  if (from !== to && models[page] && models[page].parts && models[page].parts.reorder) models[page].parts.reorder(from, to);
};
document.addEventListener('pointerup', endDrag); document.addEventListener('pointercancel', endDrag);
// keyboard: ⠿ then arrow up or down moves the part one place
document.addEventListener('keydown', e => {
  const g = e.target.closest('[data-budgrip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault();
  const list = g.closest('[data-budlist]'), rows = [...list.querySelectorAll('.bu-part')], i = rows.indexOf(g.closest('.bu-row')), j = i + (e.key === 'ArrowUp' ? -1 : 1), M = models[list.dataset.budlist];
  if (j >= 0 && j < rows.length && M && M.parts.reorder) M.parts.reorder(i, j);
});

/* ---------- Insights: its own page ---------- */
let insFrom = 'family', insPeriod = 'month', insToggle = true;
const vIns = C.addView('bud-insights', 'Insights', true, paintIns);
document.addEventListener('click', e => { const b = e.target.closest('[data-budins]'); if (b) { insFrom = b.dataset.budins; insPeriod = 'month'; insToggle = true; C.show('bud-insights'); } });
vIns.addEventListener('click', e => { const p = e.target.closest('[data-insp]'); if (p) { insPeriod = p.dataset.insp; paintIns(); } });
vIns.addEventListener('change', e => { if (e.target.matches('[data-inst]')) { insToggle = e.target.checked; paintIns(); } });
function ring(segs, total, label) {
  const r = 84, L = 2 * Math.PI * r, sum = segs.reduce((s, x) => s + x[1], 0), gap = segs.length > 1 ? 7 : 0; let off = 0;
  const arcs = sum ? segs.map(([c, v]) => { const len = Math.max(0.5, L * v / sum - gap), s = `<circle cx="104" cy="104" r="${r}" fill="none" stroke="${c}" stroke-width="18" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${L.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`; off += L * v / sum; return s; }).join('') : '';
  return `<svg class="bu-ring" width="208" height="208" viewBox="0 0 208 208" role="img" aria-label="${esc(label + ' ' + total)}"><g transform="rotate(-90 104 104)"><circle cx="104" cy="104" r="${r}" fill="none" stroke="var(--fill)" stroke-width="18"/>${arcs}</g>
    <text x="104" y="96" text-anchor="middle" fill="currentColor" opacity=".6" font-size="12.5">${esc(label)}</text><text x="104" y="124" text-anchor="middle" fill="currentColor" font-size="25" font-weight="700">${esc(total)}</text></svg>`;
}
const mini = ([color, f, label, value]) => { const L = 2 * Math.PI * 21; return `<span class="bu-st"><svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="21" fill="none" stroke="var(--fill)" stroke-width="6"/><circle cx="27" cy="27" r="21" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${Math.max(0.5, L * Math.min(1, Math.max(0, f))).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 27 27)"/></svg>${esc(label)}<b>${value}</b></span>`; };
function bars(rows, plan, unit) { // rows: [[label, value, current]]
  const n = rows.length, W = 320, gw = W / n, bw = Math.min(40, gw - 10), max = Math.max(1, plan || 0, ...rows.map(r => r[1])) * 1.12, y = v => 104 - 86 * v / max;
  const cur = rows.findIndex(r => r[2]), cx = cur >= 0 ? gw * cur + gw / 2 : 0, tip = cur >= 0 ? sh(rows[cur][1]) : '';
  return `<svg width="100%" viewBox="0 0 ${W} 124" role="img" aria-label="${esc(rows.map(r => `${r[0]} ${Math.round(r[1])}`).join(', '))}">
    ${plan ? `<line x1="0" y1="${y(plan).toFixed(1)}" x2="${W}" y2="${y(plan).toFixed(1)}" stroke="#7cc0f2" stroke-dasharray="4 5" opacity=".6"/>` : ''}
    ${rows.map((r, i) => `<rect class="bu-track" x="${(gw * i + (gw - bw) / 2).toFixed(1)}" y="18" width="${bw.toFixed(1)}" height="86" rx="${Math.min(10, bw / 3).toFixed(1)}" fill="var(--fill)" opacity=".55"/>`).join('')}
    ${rows.map((r, i) => `<rect x="${(gw * i + (gw - bw) / 2).toFixed(1)}" y="${y(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(104 - y(r[1])).toFixed(1)}" rx="${Math.min(10, bw / 3).toFixed(1)}" fill="${r[2] ? 'var(--pc,#7cc0f2)' : 'color-mix(in srgb,var(--pc,#7cc0f2) 35%,var(--fill))'}"/>`).join('')}
    ${cur >= 0 && rows[cur][1] > 0 ? `<rect x="${(cx - 30).toFixed(1)}" y="${Math.max(0, y(rows[cur][1]) - 24).toFixed(1)}" width="60" height="19" rx="9.5" fill="currentColor"/><text x="${cx.toFixed(1)}" y="${(Math.max(0, y(rows[cur][1]) - 24) + 13.5).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--card)">${tip}</text>` : ''}
    ${rows.map((r, i) => `<text x="${(gw * i + gw / 2).toFixed(1)}" y="121" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="${r[2] ? 1 : .55}">${esc(r[0])}</text>`).join('')}</svg>`;
}
/* insights(period, toggle) → { title, chip, toggle: label, ring: { segs: [[color, value]], total, label }, minis: [[color, fraction, label, value]] (three),
   bars: { title, unit, rows: [[label, value, current]], plan }, parts: [[name, color, value]], notes: [] } */
function paintIns() {
  const M = models[insFrom]; if (!M || !M.insights) { vIns.innerHTML = '<div class="card"><p class="sub">Open a budget first.</p></div>'; return; }
  const I = M.insights(insPeriod, insToggle), money = v => C.ui.money(v, I.cur, { dec: 0 });
  vIns.innerHTML = `<div class="bu-mon"><b>${esc(I.title)}</b><span class="bu-reg"><span class="bu-chipr">${esc(I.chip)}</span></span></div>
    <div class="seg bu-tabs" role="tablist">${[['month', 'This month'], ['year', 'This year']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${insPeriod === k}" data-insp="${k}">${l}</button>`).join('')}</div>
    ${I.toggle ? `<div class="card bu-tog"><span id="buTogL">${esc(I.toggle)}</span><input type="checkbox" role="switch" class="sw" aria-labelledby="buTogL" data-inst ${insToggle ? 'checked' : ''}></div>` : ''}
    <div class="bu-ringw">${ring(I.ring.segs, I.ring.total, I.ring.label)}</div>
    <div class="bu-stats">${I.minis.map(mini).join('')}</div>
    <div class="card"><div class="bu-ch"><b>${esc(I.bars.title)}</b><span>${esc(I.bars.unit)}</span></div>${bars(I.bars.rows, I.bars.plan, I.bars.unit)}</div>
    ${I.parts.length ? `<div class="bu-h"><span>By part</span></div><div class="card bu-list">${I.parts.map(([n, c, v]) => `<div class="bu-row bu-ip"><span class="bu-dot" style="background:${c}"></span><span class="bu-rt"><b>${esc(n)}</b></span><span class="bu-rr"><b>${money(v)}</b></span></div>`).join('')}</div>` : ''}
    ${I.notes.length ? `<div class="bu-h"><span>Notes</span></div><div class="card bu-list">${I.notes.map(t => `<p class="bu-find">${t}</p>`).join('')}</div>` : ''}`;
}

document.head.insertAdjacentHTML('beforeend', `<style>
.bu-mon{display:flex;align-items:center;gap:8px;margin:0 0 12px;height:40px}.bu-mon b{font:500 17px var(--font);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.bu-reg{margin-left:auto;flex:none}
.bu-arr{width:32px;height:32px;min-height:0;padding:0;border-radius:50%;background:none!important;color:var(--mute)!important;box-shadow:none!important;font-size:20px;flex:none}.bu-arr[disabled]{opacity:.3}
.bu-chipr{display:inline-flex;align-items:center;height:36px;padding:0 14px;border-radius:18px;background:var(--fill);font-size:13.5px}
.bu-hero{height:196px;border-radius:26px;padding:18px;display:flex;flex-direction:column;color:#f3f5f7;background:radial-gradient(120% 90% at 100% 0%,#1d3a52 0%,#121a22 45%,#0d0f12 100%);border:1px solid rgba(255,255,255,.07);margin-bottom:10px}
.bu-hh{display:flex;justify-content:space-between;align-items:center;gap:8px;height:34px}.bu-lab{display:flex;align-items:center;gap:10px;font-weight:500;font-size:15.5px;white-space:nowrap;min-width:0}
.bu-pill{display:inline-flex;align-items:center;gap:2px;background:rgba(255,255,255,.09);border-radius:99px;padding:0 4px 0 10px;height:28px;font-size:12.5px;color:#cfd6dd;white-space:nowrap}.bu-pill .info-i{color:#cfd6dd;min-height:0;width:24px;height:24px}
.bu-ic{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--c) 17%,transparent);color:var(--c)}.bu-ic svg{width:19px;height:19px}.bu-ic.sm{width:34px;height:34px;border-radius:11px}.bu-ic.sm svg{width:17px;height:17px}
.bu-bar{display:block;height:6px;border-radius:6px;background:var(--fill);overflow:hidden;flex:none}.bu-bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,var(--pc2,#3f86c4),var(--pc,#8fc8f5))}.bu-bar.over i{background:var(--neg,#e5484d)!important}
.bu-hero .bu-bar{height:9px;margin-top:18px;background:rgba(255,255,255,.08)}
.bu-hb{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;margin-top:auto}.bu-hl{display:flex;flex-direction:column;gap:4px;min-width:0;font-size:13.5px;color:#c9ced4}.bu-hl span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bu-hl b{color:#f3f5f7;font-weight:500}
.bu-big{font:400 28px var(--font);letter-spacing:-.4px;text-align:right;white-space:nowrap}.bu-big small{display:block;font-size:12.5px;font-weight:400;color:#aab2ba;letter-spacing:0}.bu-big.neg{color:#ff8a8a}
.bu-two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px}
.bu-tile{height:150px;border-radius:20px;padding:14px;background:var(--card);display:flex;flex-direction:column;min-width:0;text-align:left;color:var(--ink);border:0;box-shadow:none!important;min-height:0}
.bu-th{display:flex;align-items:center;gap:10px;min-width:0}.bu-th b{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bu-tile .bu-bar{margin:14px 0 10px}
.bu-tp{font-size:12.5px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.55}.bu-tp b{color:var(--ink);font-weight:500}
.bu-acts{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:6px}
.bu-a{display:flex;flex-direction:column;align-items:center;gap:6px;background:none!important;box-shadow:none!important;border:0;padding:0;min-height:0;color:var(--ink);font-size:12px;white-space:nowrap}
.bu-ai{width:52px;height:52px;border-radius:18px;display:grid;place-items:center;background:var(--card);color:var(--c)}.bu-ai svg{width:20px;height:20px}
.bu-h{display:flex;justify-content:space-between;align-items:center;margin:16px 2px 8px;height:22px;font:500 15px var(--font)}
.bu-act{min-height:0;padding:0 2px;background:none!important;box-shadow:none!important;color:#4f9fdc!important;font-size:13.5px;font-weight:500}
.bu-act+.bu-act{margin-left:14px}
html[data-theme=dark] .bu-act{color:#8fc8f5!important}
.bu-list{padding:2px 14px!important}
.bu-row{display:flex;align-items:center;gap:12px;height:72px;border-bottom:1px solid var(--line);width:100%;background:none;color:var(--ink);text-align:left;border-radius:0;padding:0;min-height:0;box-shadow:none!important}
button.bu-row{border-top:0;border-left:0;border-right:0}.bu-list>.bu-row:last-of-type{border-bottom:0}
.bu-rb{flex:1;display:flex;align-items:center;gap:12px;height:100%;background:none!important;box-shadow:none!important;border:0;padding:0;min-height:0;color:var(--ink);text-align:left;min-width:0}
.bu-rt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.bu-rt b{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bu-rt>span{font-size:12.5px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bu-rt .bu-bar{height:4px;margin-top:4px}
.bu-rr{flex:0 0 auto;min-width:96px;max-width:55%;text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:2px}.bu-rr b{font-size:14.5px;font-weight:500;white-space:nowrap}.bu-rr span{font-size:12.5px;color:var(--mute);white-space:nowrap}
.bu-rr .ok{color:var(--pos,#16a34a)}.bu-rr .neg{color:var(--neg,#e5484d)}.bu-pos{color:var(--pos,#16a34a)}
.bu-part .bu-rb{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.bu-grip{width:22px;flex:none;text-align:center;font-size:18px;color:var(--mute);opacity:.55;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.bu-part{transition:transform .15s}.bu-part.lift{transition:none;position:relative;z-index:3;background:var(--card);border-radius:16px;box-shadow:0 14px 30px rgba(0,0,0,.35),inset 0 0 0 1.5px #8fc8f5!important}.bu-part.lift .bu-grip{color:#8fc8f5;opacity:1}
.bu-chip{font-size:12px;padding:1px 9px;border-radius:999px;border:1px solid var(--line);color:var(--ink)}
.bu-more{width:100%;height:46px;min-height:0;background:none!important;box-shadow:none!important;color:var(--mute)!important;font-size:13.5px}
.bu-empty{height:196px;border-radius:26px;border:1.5px dashed var(--line);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:0 28px;margin-bottom:10px}.bu-empty p{color:var(--mute);font-size:13.5px;margin:0}
.bu-menu{margin:6px 0 4px}.bu-mi{display:flex;align-items:center;gap:12px;width:100%;height:62px;min-height:0;padding:0;background:none!important;box-shadow:none!important;border:0;border-bottom:1px solid var(--line);border-radius:0;color:var(--ink);text-align:left}.bu-mi:last-child{border-bottom:0}.bu-mi.danger b{color:var(--neg,#e5484d)}
.bu-chev{width:14px;height:14px;opacity:.45;flex:none}
.bu-tabs{margin:0 0 10px}.bu-tog{display:flex;justify-content:space-between;align-items:center;height:52px;padding:0 14px!important;font-size:14.5px}
.bu-give{padding:14px 16px;margin-bottom:10px;display:flex;flex-direction:column;gap:4px;border:1px solid rgba(124,192,242,.35)}.bu-give b{font-weight:500;font-size:15px}
.bu-ringw{display:grid;place-items:center;height:226px}.bu-stats{display:grid;grid-template-columns:repeat(3,1fr);margin:0 0 12px}
.bu-st{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:12px;color:var(--mute)}.bu-st b{font-size:15px;color:var(--ink);white-space:nowrap}
.bu-ch{display:flex;justify-content:space-between;font-size:14px;margin-bottom:6px}.bu-ch span{color:var(--mute)}
.bu-ip{height:52px}.bu-dot{width:10px;height:10px;border-radius:50%;flex:none}
.bu-find{margin:0;padding:12px 0;border-bottom:1px solid var(--line);font-size:14px}.bu-find:last-child{border-bottom:0}
#v-bud-insights .card{margin-bottom:10px}
/* one gap between the card picture and the box under it, on every account and card page */
.ac-face{margin:0 0 14px}.ac-face>*{margin-top:0!important;margin-bottom:0!important}
.ac-hero{height:auto;min-height:176px}.ac-hero .bu-hb{margin-top:18px}
.ac-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}.ac-tile{background:rgba(255,255,255,.06);border-radius:14px;padding:9px 11px;min-width:0}
.ac-tile>span{display:block;font:500 11px var(--font);letter-spacing:1px;text-transform:uppercase;color:#9aa3ad;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ac-tile b{display:block;margin-top:3px;font:500 15px var(--font);white-space:nowrap}
.ac-check{margin-top:10px;font-size:12px}.bu-big .cur{font:400 13px var(--font);color:#aab2ba;letter-spacing:0;margin-right:3px}.ac-hero .bu-hl{flex:1}
.ac-acts .bu-a:first-child .bu-ai{background:var(--ink);color:var(--card)}.ac-tile b{overflow:hidden;text-overflow:ellipsis}.ac-tile b small{font-size:10px;color:#9aa3ad;margin-right:1px}
@media (max-width:360px){.ac-hero .bu-hb{flex-direction:column-reverse;align-items:flex-start;gap:6px}.ac-hero .bu-big{text-align:left}.ac-hero .bu-hl{flex-direction:row;gap:10px;flex-wrap:wrap}.ac-tile{padding:8px 8px}.ac-tile b{font-size:12.5px}.ac-tile b small{font-size:9px}}.ac-acts{grid-template-columns:repeat(4,1fr);margin:4px 0 4px}.ac-tx .tbx-d{margin:10px 4px 6px}
.pk-big{display:flex;align-items:center;justify-content:center;gap:18px;margin:6px 0}.pk-big input{width:150px;text-align:center;font:500 34px var(--font);background:none!important;border:0!important;box-shadow:none!important;padding:0}
.pk-big button{width:44px;height:44px;min-height:0;padding:0;border-radius:50%;font-size:22px}
</style>`);
