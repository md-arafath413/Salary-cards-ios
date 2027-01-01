// Insight: one report for every account, card, pay-later and country.
// It reads the same list Activity shows, so whatever is on the page you came from is what the report covers.
const C = window.__core, $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ctry = x => String(x.k || '').startsWith('w:') ? x.k.slice(2) : x.cur === 'INR' ? 'IN' : 'AE';
const cName = c => (window.__core.countryName ? window.__core.countryName(c) : c); // the one country name (world.js)

// What each page covers. A page with nothing to report shows no icon.
function scopeOf(v) {
  const acct = (name, id) => ({ name, acct: id, f: x => x.acct === id });
  const land = c => ({ name: cName(c), kind: c === 'AE' ? 'uae' : c === 'IN' ? 'india' : 'w:' + c, f: x => ctry(x) === c });
  if (v === 'accounts') return land(C.region());
  if (v === 'overview' && C.curBank && C.curBank !== 'enbd') { const b = (C.settings.banks || []).find(x => x.id === C.curBank); if (b) return acct(b.bank, 'bank:' + b.id); }
  if (v === 'overview') return C.ovMode === 'crd' ? acct(C.placeName('Emirates NBD', 'card'), C.ovCardId()) : acct(C.placeName('Emirates NBD', 'current'), 'enbd-acct');
  if (v === 'cards') return acct(C.placeName('Emirates NBD', 'card'), C.ovCardId());
  if (v === 'tabby') return acct(C.placeName('Tabby', 'card'), 'bnpl:AE:Tabby');
  if (v === 'd-home') { const id = C.dSelAcct ? C.dSelAcct() : ''; const a = (C.dom.accounts || []).find(x => x.id === id); return a ? acct(a.bank || 'Bank in India', 'in:' + id) : land('IN'); }
  if (v === 'activity' && C.actScope) return C.actScope();
  return null;
}

let scope = null, per = 'm', off = 0, lastL = [], lastCur = 'AED', trendGo = [], tline = 'o', tend = 0;
function range(o = off, pr = per) { // the period o steps back from now (the page's own period by default)
  let now = new Date(); const n = pr === 'm' ? 1 : pr === 'q' ? 3 : 12;
  if (pr === 'y' && now.getMonth() === 0) now = new Date(now.getFullYear() - 1, 11, 31); // in January, the year that just ended
  const end = new Date(now.getFullYear(), now.getMonth() - o * n + 1, 0), start = new Date(end.getFullYear(), end.getMonth() - n + 1, 1);
  const pEnd = new Date(start.getFullYear(), start.getMonth(), 0), pStart = new Date(pEnd.getFullYear(), pEnd.getMonth() - n + 1, 1);
  const lab = (a, b) => a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear() ? `${MN[a.getMonth()]} ${a.getFullYear()}` : `${MN[a.getMonth()]} ${a.getFullYear() !== b.getFullYear() ? a.getFullYear() + ' ' : ''}– ${MN[b.getMonth()]} ${b.getFullYear()}`;
  return { from: iso(start), to: iso(end), pFrom: iso(pStart), pTo: iso(pEnd), label: lab(start, end) };
}
// a ring of slices; the six biggest, the rest together
// a ring only when there are two or more parts to compare; one part is just its row
function donut(parts, total, cur, label) {
  const top = parts.slice(0, 6), rest = parts.slice(6).reduce((a, x) => a + x.v, 0);
  if (rest > 0) top.push({ k: 'Everything else', v: rest, col: 'var(--mute)', rest: true });
  const R = 54, L = 2 * Math.PI * R; let at = 0;
  const arcs = top.map(p => { const f = total ? p.v / total : 0, d = Math.max(0, f * L - (top.length > 1 ? 2 : 0)); const s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${p.col}" stroke-width="16" stroke-dasharray="${d} ${L - d}" stroke-dashoffset="${-at}"/>`; at += f * L; return s; }).join('');
  const rows = top.map(p => `<button class="ins-row" ${p.rest ? 'disabled' : `data-insq="${esc(p.k)}"`}><i style="background:${p.col}"></i><span>${esc(p.k)}</span><b>${C.ui.money(p.v, cur, { dec: 0 })}</b><em>${total ? Math.round(p.v / total * 100) : 0}%</em></button>`).join('');
  return `<div class="hcard ins-card" data-sign="${label === 'Came in' ? 'in' : 'out'}"><div class="ins-h">${esc(label)}<b>${C.ui.money(total, cur, { dec: 0 })}</b></div>
    ${total ? (top.length > 1 ? `<div class="ins-pie"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(label)}"><circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--line,rgba(127,127,127,.15))" stroke-width="16"/><g transform="rotate(-90 70 70)">${arcs}</g></svg></div>` : '') + `<div class="ins-rows">${rows}</div>` : '<p class="sub" style="margin:6px 0 0">Nothing in this period</p>'}</div>`;
}
function list(title, rows) { return rows.length ? `<h3 class="gh">${esc(title)}</h3><div class="hcard ins-list">${rows.join('')}</div>` : ''; }
const line = (a, b, sub) => `<div class="ins-li"><span><b>${esc(a)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</span><b>${b}</b></div>`;

function render() {
  const box = $('insBody'); if (!box || !scope) return;
  const all0 = C.actItems().filter(scope.f);
  const curs = {}; for (const x of all0) curs[x.cur] = (curs[x.cur] || 0) + 1;
  const cur = Object.keys(curs).sort((a, b) => curs[b] - curs[a])[0] || 'AED';
  // other currencies are converted into this page's money at the rate of each payment's day; only ones with no rate are left out, and that is said
  let off_ = 0; const all = all0.map(x => x.cur === cur ? x : (() => { const v = C.fxOn ? C.fxOn(x.a, x.cur, cur, x.d) : 0; /* at the rate of its own day */ if (!v) { off_++; return null; } return { ...x, a: v, cur }; })()).filter(Boolean);
  // one counting rule for the whole app (count.js): what's on this page decides which moves drop out
  const accts = new Set(all.map(x => x.acct)), inScope = a => accts.has(a);
  const r = range(), S = C.tally(all, r.from, r.to, inScope), L = S.L, P = C.tally(all, r.pFrom, r.pTo, inScope);
  lastL = L; lastCur = cur;
  const kept = S.I - S.O, pk = P.I - P.O;
  // a card's report is what it spent and what was paid to it; any page says what only moved between your own money,
  // and a salary counted for another month, so its figures add up to the statement's
  const isCard = /card/.test(scope.acct || '');
  const salOut = all.filter(x => x.cat === 'salary' && x.a > 0 && x.d >= r.from && x.d <= r.to && C.countDate(x) < r.from).reduce((a, x) => a + x.a, 0);
  const mv = [!isCard && (S.MI || S.MO) ? `Moved between your own money: in ${C.ui.money(S.MI, cur, { dec: 0 })} · out ${C.ui.money(S.MO, cur, { dec: 0 })}` : '',
    salOut ? `Salary of ${C.ui.money(salOut, cur, { dec: 0 })} paid this month is counted for the month before` : '',
    S.SM ? `Includes salary of ${C.ui.money(S.SM, cur, { dec: 0 })} paid early next month` : ''].filter(Boolean);
  const moved = mv.map(t => `<p class="sub ins-vs">${esc(t)}</p>`).join('');
  // the same month a year ago, for a month view
  const ly = per === 'm' ? (() => { const a = r.from, b = r.to; const yA = (+a.slice(0, 4) - 1) + a.slice(4), yB = (+b.slice(0, 4) - 1) + b.slice(4); const Y = C.tally(all, yA, yB, inScope); return Y.I || Y.O ? Y.I - Y.O : null; })() : null;
  const seg = [['m', 'Month'], ['q', '3 months'], ['y', 'Year']].map(([k, t]) => `<button type="button" role="radio" data-insp="${k}" aria-checked="${per === k}">${t}</button>`).join('');
  const oldest = all.reduce((a, x) => x.d < a ? x.d : a, r.from);
  if (off < tend) tend = off; else if (off > tend + 5) tend = off - 5; // the chart's six periods stay put while you pick one; the arrows move them at the edge
  // the trend over time: the six months (or quarters) up to this one; in Year, the year's twelve months. Tap one to open it.
  const now = new Date(), monthsAgo = d => (now.getFullYear() * 12 + now.getMonth()) - (+d.slice(0, 4) * 12 + +d.slice(5, 7) - 1);
  const pts = per === 'y' ? Array.from({ length: 12 }, (_, i) => range(monthsAgo(r.from) - i, 'm')).map(q => ({ q, go: ['m', monthsAgo(q.from)] }))
    : Array.from({ length: 6 }, (_, i) => range(tend + 5 - i)).map((q, i) => ({ q, go: [per, tend + 5 - i] }));
  const first = all.reduce((a, x) => x.d < a ? x.d : a, '9999'); // the first day with any money here: no months drawn before it
  const shown = pts.filter(p => p.q.to >= first.slice(0, 7) + '-01' && monthsAgo(p.q.from) >= 0);
  trendGo = shown.map(p => p.go);
  const T = shown.map(p => { const t = C.tally(all, p.q.from, p.q.to, inScope); return { lab: per === 'q' ? `${MN[+p.q.from.slice(5, 7) - 1]} ${p.q.from.slice(2, 4)}` : MN[+p.q.from.slice(5, 7) - 1], o: t.O, i: isCard ? t.MI : t.I }; });
  const tsel = per === 'y' ? -1 : shown.findIndex(p => p.go[1] === off), tv = tsel >= 0 ? T[tsel] : { o: S.O, i: isCard ? S.MI : S.I };
  const aName = isCard ? 'Spent' : 'Went out', bName = isCard ? 'Paid to it' : 'Came in';
  // one line at a time, on its own scale (what comes in is often many times what goes out, and one scale would flatten it);
  // the legend says both and switches the line
  const leg = (k, name, v) => `<button type="button" class="tr-key" data-insline="${k}" aria-pressed="${tline === k}"><i></i>${name} <b>${C.ui.money(v, cur, { dec: 0 })}</b></button>`;
  const lname = tline === 'i' ? bName : aName;
  const trend = T.length > 1 ? `<div class="ins-trend"><div class="tr-leg">${leg('o', aName, tv.o)}${leg('i', bName, tv.i)}</div>
    ${C.ui.trend({ labels: T.map(t => t.lab), a: T.map(t => tline === 'i' ? t.i : t.o), sel: tsel, cur, label: `${lname} by ${per === 'q' ? 'quarter' : 'month'}`, aName: lname, tap: 'data-instrend' })}</div>` : '';
  // who you paid most, and what repeats every month (from the 6 months up to the end of the period)
  const payees = new Map(); for (const x of L) if (x.kind === 'spend' && x.cat !== 'remit') { const e = payees.get(x.t) || { n: 0, v: 0 }; e.n++; e.v -= x.a; payees.set(x.t, e); }
  const top = [...payees].sort((a, b) => b[1].v - a[1].v).slice(0, 5).map(([t, e]) => line(t, C.ui.money(e.v, cur, { dec: 0 }), `${e.n} payment${e.n === 1 ? '' : 's'}`));
  const s6 = new Date(+r.to.slice(0, 4), +r.to.slice(5, 7) - 6, 1), rep = new Map();
  for (const x of C.tally(all, iso(s6), r.to, inScope).L) if (x.kind === 'spend') { const e = rep.get(x.t) || { m: new Set(), v: 0, n: 0 }; e.m.add(x.d.slice(0, 7)); e.v -= x.a; e.n++; rep.set(x.t, e); }
  const repeats = [...rep].filter(([, e]) => e.m.size >= 3).sort((a, b) => b[1].v / b[1].m.size - a[1].v / a[1].m.size).slice(0, 6).map(([t, e]) => line(t, C.ui.money(e.v / e.m.size, cur, { dec: 0 }), `${e.m.size} of the last 6 months`));
  const fees = L.filter(x => x.cat === 'charges' && x.a < 0).reduce((a, x) => a - x.a, 0);
  box.innerHTML = `<div class="ins-top"><h2>${esc(scope.name)}</h2>
      <div class="seg ins-seg" role="radiogroup" aria-label="Period">${seg}</div>
      <div class="ins-nav"><button type="button" class="ib" data-insoff="1" aria-label="Earlier" ${r.from <= oldest ? 'disabled' : ''}><svg class="i" viewBox="0 0 24 24"><use href="#i-back"/></svg></button><span>${esc(r.label)}</span><button type="button" class="ib" data-insoff="-1" aria-label="Later" ${off ? '' : 'disabled'}><svg class="i" viewBox="0 0 24 24" style="transform:scaleX(-1)"><use href="#i-back"/></svg></button></div>${trend}</div>
    ${isCard ? `<div class="hcard ins-kept"><span>Spent on this card</span><div class="ins-n">${C.ui.hero(S.O, cur, { dec: 0 })}</div>
      <div class="ins-io"><span>Paid to it <b class="pos">${C.ui.money(S.MI, cur, { dec: 0 })}</b></span>${S.I ? `<span>Money back <b>${C.ui.money(S.I, cur, { dec: 0 })}</b></span>` : ''}</div>`
    : `<div class="hcard ins-kept"><span>${kept >= 0 ? 'Kept' : 'Spent more than came in'}</span><div class="ins-n">${C.ui.hero(kept, cur, { dec: 0 })}</div>
      <div class="ins-io"><span>In <b class="pos">${C.ui.money(S.I, cur, { dec: 0 })}</b></span><span>Out <b>${C.ui.money(S.O, cur, { dec: 0 })}</b></span></div>`}
      ${moved}
      ${ly != null ? `<p class="sub ins-vs">Same month last year: kept ${C.ui.money(ly, cur, { dec: 0 })}</p>` : ''}
      ${P.I || P.O ? `<p class="sub ins-vs">${per === 'm' ? 'Month before' : per === 'q' ? '3 months before' : 'Year before'}: kept ${C.ui.money(pk, cur, { dec: 0 })}</p>` : ''}</div>
    ${!L.length ? `<div class="hcard" style="margin-top:12px;text-align:center"><p class="sub" style="margin:0 0 8px">No transactions in ${esc(r.label)}</p><button type="button" class="ghost small" data-go="statements">Add a statement</button></div>` : ''}
    ${donut(S.ins, S.I, cur, 'Came in')}
    ${donut(S.outs, S.S, cur, 'Went out')}
    ${S.R ? list('Money back', [line('Refunds, taken off what went out', C.ui.money(S.R, cur, { dec: 0 }))]) : ''}
    ${list('Paid most', top)}
    ${list('Every month', repeats)}
    ${fees ? list('Fees', [line('Bank charges and fees', C.ui.money(fees, cur))]) : ''}
    ${C.friendsHtml ? C.friendsHtml(cur) : ''}
    ${off_ ? `<p class="sub" style="font-size:12px">${off_} payment${off_ === 1 ? '' : 's'} in another currency not included (no rate yet)</p>` : ''}
    ${C.insightMore ? C.insightMore(scope) : ''}`; // a country's own extra card (India: money home from the UAE)
}

C.openInsight = (v, o = {}) => { scope = scopeOf(v || C.curView); if (!scope) return; off = 0; tend = 0; if (o.per) per = o.per; C.show('insight'); };
C.setPaint('insight', render); // drawn when opened and after every change (Hide Amounts, new payments), like every other page
// an account page has its own Insights button, so the top-bar one stays hidden there
C.insightPaint = v => { const s = v === 'insight' ? null : scopeOf(v), on = !!(s && C.actItems && C.actItems().some(s.f)) && !(C.budModel && (C.budModel(v) || {}).acct); C.navActs(v, 'insight', on ? `<button class="ib ins-btn" id="insBtn" data-v="${v}" aria-label="Insight"><svg class="i" viewBox="0 0 24 24"><use href="#i-pie"/></svg></button>` : ''); };
C.renderInsight = render;
document.addEventListener('click', e => {
  if (e.target.closest('#insBtn')) { C.openInsight(e.target.closest('#insBtn').dataset.v); return; }
  const p = e.target.closest('[data-insp]'); if (p) { per = p.dataset.insp; off = 0; tend = 0; render(); return; }
  const tl = e.target.closest('[data-insline]'); if (tl) { tline = tl.dataset.insline; render(); return; }
  const tg = e.target.closest('[data-instrend]'); if (tg) { const g = trendGo[+tg.dataset.instrend]; if (g) { [per, off] = g; render(); } return; }
  const o = e.target.closest('[data-insoff]'); if (o && !o.disabled) { off = Math.max(0, off + +o.dataset.insoff); render(); return; }
  const q = e.target.closest('[data-insq]'); if (q && scope) openSlice(q.dataset.insq, q.closest('.ins-card') && q.closest('.ins-card').dataset.sign === 'in' ? 1 : -1);
});

/* ---------- One pop-up for every slice, on the same page: category → names → shops → transactions ---------- */
document.body.insertAdjacentHTML('beforeend', `<dialog id="insDlg" class="sheet-dlg"><div class="sheet-in"><div class="ins-dh"><button type="button" class="ib" id="insBack" aria-label="Back"><svg class="i" viewBox="0 0 24 24"><use href="#i-back"/></svg></button><h2 id="insDT"></h2><button type="button" class="ghost small" id="insClose">Close</button></div><p class="sub" id="insDS" style="margin:0 0 6px"></p><div id="insDB" class="ins-dl"></div></div></dialog>`);
let stack = [];
const catName = x => (C.CAT[x.cat] || C.CAT.other).name;
function group(rows, key) { const m = new Map(); for (const x of rows) { const k = key(x) || 'Other'; const e = m.get(k) || { k, v: 0, n: 0, rows: [] }; e.v += Math.abs(x.a); e.n++; e.rows.push(x); m.set(k, e); } return [...m.values()].sort((a, b) => b.v - a.v); }
function paintDlg() {
  const top = stack[stack.length - 1]; if (!top) { $('insDlg').close(); return; }
  $('insDT').textContent = top.title; $('insBack').style.visibility = stack.length > 1 ? 'visible' : 'hidden';
  const tot = top.rows.reduce((a, x) => a + Math.abs(x.a), 0);
  $('insDS').textContent = `${C.ui.money(tot, lastCur, { dec: 0 })} · ${top.rows.length} payment${top.rows.length === 1 ? '' : 's'}`;
  if (top.level === 'tx') {
    $('insDB').innerHTML = [...top.rows].sort((a, b) => b.d.localeCompare(a.d)).map((x, i) => `<button type="button" class="ins-li ins-friend" data-insx="${i}"><span><b>${esc(C.nice(x.d))}</b><span>${esc(x.shop || x.w || '')}</span></span><b>${C.ui.money(x.a, x.cur)}</b></button>`).join('');
    top.sorted = [...top.rows].sort((a, b) => b.d.localeCompare(a.d)); return;
  }
  const G = group(top.rows, top.level === 'names' ? x => x.t : x => x.shop || x.t);
  top.groups = G;
  $('insDB').innerHTML = G.map((g, i) => `<button type="button" class="ins-li ins-friend" data-insg="${i}"><span><b>${esc(g.k)}</b><span>${g.n} payment${g.n === 1 ? '' : 's'}</span></span><b>${C.ui.money(g.v, lastCur, { dec: 0 })}</b></button>`).join('');
}
function openSlice(cat, sign) {
  const rows = lastL.filter(x => catName(x) === cat && (sign > 0 ? x.kind === 'income' : x.kind === 'spend')); // the slice holds what it counted
  stack = [{ title: cat, level: 'names', rows }]; paintDlg(); $('insDlg').showModal();
}
$('insClose').addEventListener('click', () => $('insDlg').close());
$('insBack').addEventListener('click', () => { stack.pop(); paintDlg(); });
$('insDB').addEventListener('click', e => {
  const top = stack[stack.length - 1]; if (!top) return;
  const g = e.target.closest('[data-insg]');
  if (g) { const G = top.groups[+g.dataset.insg]; const shops = new Set(G.rows.map(x => x.shop || x.t)); stack.push({ title: G.k, level: top.level === 'names' && shops.size > 1 ? 'shops' : 'tx', rows: G.rows }); paintDlg(); return; }
  const t = e.target.closest('[data-insx]');
  if (t) { const x = top.sorted[+t.dataset.insx]; $('insDlg').close(); const tmp = document.createElement('div'); tmp.innerHTML = `<button ${x.attr}></button>`; tmp.hidden = true; document.body.appendChild(tmp); tmp.firstChild.click(); tmp.remove(); }
});
document.head.insertAdjacentHTML('beforeend', '<style>.ins-dh{display:grid;grid-template-columns:40px 1fr auto;align-items:center;gap:6px}.ins-dh h2{margin:0;font-size:20px;text-align:center}.ins-dl{max-height:60vh;overflow:auto}</style>');
