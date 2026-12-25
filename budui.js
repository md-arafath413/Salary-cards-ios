/* Pocket · one budget page for Personal, Family, Both and every country (design: claude/pocket-budget-redesign.md).
   Each budget builds a model; this file draws it the same way everywhere:
     page      switch · month · country · left this month (with Insights) · parts (Add part) · payments (Link a payment) · foot
     insights  its own page: ring, By part, Where it came from, Through the month, Findings
   Ice blue is only in the bars, the ring and the charts. */
const C = window.__core;
const { esc } = C;
const pct = f => Math.round(Math.min(1, Math.max(0, f || 0)) * 100);
const bar = (f, over, h = 6) => `<div class="bu-bar${over ? ' over' : ''}" style="height:${h}px"><i style="width:${pct(f)}%"></i></div>`;
const sh = v => { const a = Math.abs(v); return a >= 1e5 ? (a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + 'L' : a >= 1000 ? (a / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(a)); };

/* model: { page, seg, month: { label, prev, next, nextOff }, region, hero: { cap, left, cur, sub, frac, over, stat }, parts: { title, add, rows: [{ attr, name, right, cls, frac, over, sub }] },
           payments: { title, link, rows: [{ attr, title, sub, amt, cur, pos, chip }], more }, extra, foot, insights } */
const models = {};
C.budPage = M => {
  models[M.page] = M; const H = M.hero, money = (v, c) => C.ui.money(v, c || H.cur, { dec: 0 });
  const month = `<div class="bu-mon"><button type="button" class="bu-arr" ${M.month.prev} aria-label="Earlier">‹</button><b>${esc(M.month.label)}</b><button type="button" class="bu-arr" ${M.month.next} aria-label="Later"${M.month.nextOff ? ' disabled' : ''}>›</button>${M.region || ''}</div>`;
  const hero = `<div class="card bu-hero"><div class="bu-cap">${esc(H.cap)}</div><div class="bu-big${H.left < 0 ? ' neg' : ''}">${H.left < 0 ? '−' : ''}${money(Math.abs(H.left))}</div>
    ${H.sub ? `<div class="bu-cap">${H.sub}</div>` : ''}${bar(H.frac, H.over)}
    <div class="bu-r bu-hf"><span class="bu-cap">${H.stat || ''}</span>${M.insights ? `<button type="button" class="bu-ins" data-budins="${esc(M.page)}">Insights<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-bars"/></svg></button>` : ''}</div></div>`;
  const P = M.parts, parts = P ? `<div class="bu-h"><span>${esc(P.title || 'Parts')}</span>${P.add ? `<button type="button" class="bu-act" ${P.add}>+ Add part</button>` : ''}</div>
    <div class="card bu-list">${P.rows.length ? P.rows.map(r => `<button type="button" class="bu-part" ${r.attr || ''}><span class="bu-r"><b>${esc(r.name)}</b><span class="${r.cls || 'bu-dim'}">${r.right}<svg class="i bu-chev" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-chev"/></svg></span></span>${bar(r.frac, r.over, 5)}${r.sub ? `<span class="bu-sub">${r.sub}</span>` : ''}</button>`).join('') : `<p class="sub" style="margin:0">${esc(P.empty || 'No parts yet.')}</p>`}</div>` : '';
  const Y = M.payments, pay = Y ? `<div class="bu-h"><span>${esc(Y.title || 'Payments')}</span>${Y.link ? `<button type="button" class="bu-act" ${Y.link}>Link a payment</button>` : ''}</div>
    <div class="card bu-list">${Y.rows.length ? Y.rows.map(r => `<${r.attr ? 'button type="button"' : 'div'} class="bu-pay" ${r.attr || ''}><span class="bu-pt"><b>${esc(r.title)}</b><span>${r.sub}</span></span><span class="bu-pa"><b class="${r.pos ? 'bu-pos' : ''}">${r.pos ? '+' : '−'}${money(Math.abs(r.amt), r.cur)}</b>${r.chip ? `<span class="bu-chip">${esc(r.chip)}</span>` : ''}</span></${r.attr ? 'button' : 'div'}>`).join('') : `<p class="sub" style="margin:0">${esc(Y.empty || 'No payments yet.')}</p>`}
      ${Y.more ? `<button type="button" class="bu-more" data-budmore="${esc(M.page)}">${Y.more}</button>` : ''}</div>` : '';
  return (C.budgetSeg ? C.budgetSeg(M.seg) : '') + month + hero + (M.extra || '') + parts + pay + (M.foot || '');
};

/* ---------- Insights: its own page ---------- */
let insFrom = 'family';
const vIns = C.addView('bud-insights', 'Insights', true, paintIns);
document.addEventListener('click', e => { const b = e.target.closest('[data-budins]'); if (b) { insFrom = b.dataset.budins; C.show('bud-insights'); } });
function paintIns() {
  const M = models[insFrom]; if (!M || !M.insights) { vIns.innerHTML = '<div class="card"><p class="sub">Open a budget first.</p></div>'; return; }
  const I = M.insights, cur = M.hero.cur, money = v => C.ui.money(v, cur, { dec: 0 }), f = pct(I.ring), R = 36, L = 2 * Math.PI * R;
  const ring = `<svg width="84" height="84" viewBox="0 0 86 86" role="img" aria-label="${f} percent used"><circle cx="43" cy="43" r="${R}" fill="none" stroke="var(--fill)" stroke-width="9"/><circle cx="43" cy="43" r="${R}" fill="none" stroke="${I.ring > 1 ? 'var(--neg,#e5484d)' : '#a9dcff'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(L * f / 100).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 43 43)"/><text x="43" y="48" text-anchor="middle" fill="currentColor" font-size="15">${Math.round((I.ring || 0) * 100)}%</text></svg>`;
  const max = Math.max(1, ...I.byPart.map(x => x[1]));
  const byPart = I.byPart.length ? `<svg width="100%" height="${I.byPart.length * 26}" viewBox="0 0 300 ${I.byPart.length * 26}" role="img" aria-label="${esc(I.byPart.map(([n, v]) => `${n} ${Math.round(v)}`).join(', '))}">${I.byPart.map(([n, v], i) => { const w = Math.max(2, 150 * v / max); return `<text x="0" y="${i * 26 + 15}" fill="currentColor" opacity=".75" font-size="11">${esc(String(n).slice(0, 18))}</text><rect x="110" y="${i * 26 + 5}" width="${w.toFixed(1)}" height="12" rx="3" fill="#a9dcff"/><text x="${(116 + w).toFixed(1)}" y="${i * 26 + 15}" fill="currentColor" font-size="10">${sh(v)}</text>`; }).join('')}</svg>` : '<p class="sub" style="margin:0">Nothing yet.</p>';
  const tot = I.sources.reduce((s, x) => s + x[1], 0), shades = ['#a9dcff', '#5c8fb3', '#2f4d63', '#1e3342'];
  let x0 = 0; const src = tot ? `<svg width="100%" height="16" viewBox="0 0 300 16" preserveAspectRatio="none" role="img" aria-label="${esc(I.sources.map(([n, v]) => `${n} ${Math.round(v)}`).join(', '))}">${I.sources.map(([, v], i) => { const w = 300 * v / tot, r = `<rect x="${x0.toFixed(1)}" y="0" width="${Math.max(0, w - 2).toFixed(1)}" height="16" rx="3" fill="${shades[i % 4]}"/>`; x0 += w; return r; }).join('')}</svg>
    <div class="bu-leg">${I.sources.map(([n, v], i) => `<span><i style="background:${shades[i % 4]}"></i>${esc(n)} <b>${money(v)}</b></span>`).join('')}</div>` : '<p class="sub" style="margin:0">Nothing yet.</p>';
  const C2 = I.cum, cmax = Math.max(C2.total || 0, ...C2.points.map(p => p[1]), 1), X = d => (300 * (d - 1) / Math.max(1, C2.days - 1)).toFixed(1), Yv = v => (88 - 78 * v / cmax).toFixed(1);
  const pts = [[1, 0], ...C2.points]; let run = '';
  for (let i = 0; i < pts.length; i++) { if (i) run += ` ${X(pts[i][0])},${Yv(pts[i - 1][1])}`; run += ` ${X(pts[i][0])},${Yv(pts[i][1])}`; }
  const end = Math.min(C2.days, C2.today || C2.days); run += ` ${X(end)},${Yv(pts[pts.length - 1][1])}`;
  const cum = `<svg width="100%" height="104" viewBox="0 0 300 104" role="img" aria-label="${esc(I.cumLabel || 'Through the month')}">${C2.total ? `<line x1="0" y1="${Yv(C2.total)}" x2="300" y2="${Yv(C2.total)}" stroke="currentColor" opacity=".25" stroke-dasharray="4 4"/><text x="300" y="${(+Yv(C2.total) - 3).toFixed(1)}" text-anchor="end" fill="currentColor" opacity=".6" font-size="10">${sh(C2.total)}</text>` : ''}
    <polyline fill="none" stroke="#a9dcff" stroke-width="2.5" points="${run.trim()}"/><text x="0" y="102" fill="currentColor" opacity=".6" font-size="10">${esc(C2.first)}</text><text x="300" y="102" text-anchor="end" fill="currentColor" opacity=".6" font-size="10">${esc(C2.last)}</text></svg>`;
  vIns.innerHTML = `<p class="bu-cap" style="margin:0 2px 10px">${esc(I.title)}</p>
    <div class="card bu-ring">${ring}<div class="bu-stats">${I.stats.map(([l, v]) => `<span>${esc(l)}<b>${v}</b></span>`).join('')}</div></div>
    <div class="bu-h"><span>${esc(I.byTitle || 'By part')}</span></div><div class="card">${byPart}</div>
    <div class="bu-h"><span>Where it came from</span></div><div class="card">${src}</div>
    <div class="bu-h"><span>Through the month</span></div><div class="card">${cum}</div>
    <div class="bu-h"><span>Findings</span></div><div class="card bu-list">${I.findings.map(t => `<p class="bu-find">${t}</p>`).join('')}</div>`;
}
// a run of dated amounts into the points the line chart draws: [day of the period, running total]
C.budCum = (rows, from, to) => {
  const d0 = new Date(from + 'T00:00:00'), days = Math.round((new Date(to + 'T00:00:00') - d0) / 864e5) + 1, by = {};
  for (const [d, v] of rows) { const k = Math.round((new Date(d + 'T00:00:00') - d0) / 864e5) + 1; if (k >= 1 && k <= days) by[k] = (by[k] || 0) + v; }
  let s = 0; const points = Object.keys(by).map(Number).sort((a, b) => a - b).map(k => [k, (s += by[k])]);
  const t = Math.round((new Date(C.iso(new Date()) + 'T00:00:00') - d0) / 864e5) + 1;
  return { points, days, today: Math.min(days, Math.max(1, t)), first: C.nice(from), last: C.nice(to) };
};

document.head.insertAdjacentHTML('beforeend', `<style>
.bu-mon{display:flex;align-items:center;gap:8px;margin:0 0 10px}.bu-mon b{flex:1;font:600 17px var(--font)}
.bu-arr{width:36px;height:36px;min-height:0;padding:0;border-radius:50%;background:var(--fill)!important;color:var(--ink)!important;box-shadow:none!important;font-size:18px}
.bu-arr[disabled]{opacity:.35}
.bu-cap{font-size:13px;color:var(--mute)}.bu-big{font:700 32px var(--font);margin:2px 0}.bu-big.neg{color:var(--neg,#e5484d)}
.bu-bar{background:var(--fill);border-radius:4px;overflow:hidden;margin:8px 0 0}.bu-bar i{display:block;height:100%;background:#a9dcff;border-radius:4px}.bu-bar.over i{background:var(--neg,#e5484d)}
.bu-r{display:flex;justify-content:space-between;align-items:center;gap:10px}.bu-hf{margin-top:10px}
.bu-ins{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:0 14px;border-radius:17px;font-size:14px}.bu-ins svg{width:16px;height:16px}
.bu-h{display:flex;justify-content:space-between;align-items:center;margin:14px 2px 6px;font-size:13px;color:var(--mute)}
.bu-act{min-height:30px;padding:0 4px;background:none!important;box-shadow:none!important;color:var(--ink)!important;font-size:14px;font-weight:600}
.bu-list{padding-top:4px;padding-bottom:4px}
.bu-part,.bu-pay{display:flex;width:100%;padding:11px 0;background:none!important;box-shadow:none!important;border:0;border-bottom:1px solid var(--line);border-radius:0;color:var(--ink);text-align:left;min-height:0}
.bu-part{flex-direction:column;align-items:stretch}.bu-list>:last-child{border-bottom:0}
.bu-dim{color:var(--mute)}.bu-chev{width:14px;height:14px;margin-left:4px;vertical-align:-2px;opacity:.5}.bu-sub{font-size:12px;color:var(--mute);margin-top:4px}
.bu-pay{justify-content:space-between;align-items:center;gap:10px}.bu-pt{display:flex;flex-direction:column;min-width:0}.bu-pt b{font-weight:600}.bu-pt span{font-size:12px;color:var(--mute)}
.bu-pa{display:flex;flex-direction:column;align-items:flex-end;gap:3px;white-space:nowrap}.bu-pos{color:var(--pos,#1a7f37)}
.bu-chip{font-size:12px;padding:1px 9px;border-radius:999px;border:1px solid var(--line);color:var(--ink)}
.bu-more{width:100%;min-height:36px;background:none!important;box-shadow:none!important;color:var(--mute)!important;font-size:13px}
.bu-ring{display:flex;align-items:center;gap:14px}.bu-stats{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:8px}.bu-stats span{display:flex;flex-direction:column;font-size:12px;color:var(--mute)}.bu-stats b{font:600 15px var(--font);color:var(--ink);margin-top:2px}
.bu-leg{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:13px}.bu-leg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px}.bu-leg b{font-weight:600}
.bu-find{margin:0;padding:10px 0;border-bottom:1px solid var(--line);font-size:14px}.bu-find:last-child{border-bottom:0}
#v-bud-insights .card{margin-bottom:10px}
</style>`);
