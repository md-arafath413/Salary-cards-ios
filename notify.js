// Notifications: the bell opens one list of everything Pocket wants you to know —
// things that need attention, payments due, and every bank SMS Pocket received.
// Calendar alerts (for when Pocket is closed) are set up at the bottom of the same page.
const C = window.__core;
const { $, esc, nice } = C;
const page = $('v-reminders');
C.TITLES.reminders = 'Notifications';
document.querySelectorAll('[data-go="reminders"][aria-label]').forEach(b => b.setAttribute('aria-label', 'Notifications'));
const relabel = () => document.querySelectorAll('[data-go="reminders"]').forEach(b => { for (const n of b.childNodes) if (n.nodeType === 3 && n.nodeValue.trim() === 'Reminders') n.nodeValue = 'Notifications'; });

document.head.insertAdjacentHTML('beforeend', `<style>
.nf-i{display:flex;gap:12px;align-items:flex-start;padding:13px 0;border-top:1px solid var(--line)}.nf-i:first-child{border-top:0}
.nf-ic{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--fill);font:700 15px var(--font)}
.nf-ic.ok{background:color-mix(in srgb,var(--pos,#16a34a) 16%,transparent);color:var(--pos,#16a34a)}.nf-ic.bad{background:color-mix(in srgb,var(--pink,#e5484d) 16%,transparent);color:var(--pink,#e5484d)}
.nf-t{flex:1;min-width:0}.nf-t b{display:block;font:600 15px var(--font)}.nf-t span{display:block;font-size:13px;color:var(--mute);margin-top:2px;overflow-wrap:anywhere}
.nf-t p{margin:4px 0 0;font-size:13px;color:var(--mute);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.nf-new{width:8px;height:8px;border-radius:50%;background:var(--pink,#e5484d);flex:none;margin-top:6px}
.nf-more{width:100%;margin-top:6px}
</style>`);

// layout: attention, due soon (Pocket's existing list), bank SMS, then the Calendar settings at the bottom
const box = document.createElement('div'); box.id = 'nfTop'; page.prepend(box);
const smsBox = document.createElement('div'); smsBox.id = 'nfSms';
const setH = document.createElement('h3'); setH.className = 'gh'; setH.textContent = 'Alerts when Pocket is closed';
const remList = $('remList'); remList.after(smsBox);
const setCard = page.querySelector('.setrow'); smsBox.after(setH); setH.after(setCard); setCard.after($('remCal')); $('remCal').after($('remNote'));

const seenAt = () => { try { return +localStorage.getItem('sc.nfSeen') || 0; } catch (e) { return 0; } };
const smsLog = () => { try { return JSON.parse(localStorage.getItem('sc.smslog') || '[]'); } catch (e) { return []; } };
let smsShow = 10;

function attention() {
  const out = [];
  for (const d of C.settings.planDrafts || []) out.push({ k: 'pd:' + d.id, t: `New ${d.lname} plan: ${d.mer}`, s: `${C.ui.money(d.amt, d.cur)} · add the payments`, pd: d.id });
  const p = C.smsProblem && C.smsProblem(); if (p) out.push({ k: 'sms', t: p.t, s: p.s, go: 'set-app', sms: true });
  for (const x of (C.toPay ? C.toPay() : []).filter(x => x.late)) out.push({ k: 'late:' + x.what, t: `Overdue: ${x.what}`, s: `Was due ${nice(x.date)}`, go: '' });
  try { const R = C.budgetMonth && C.budgetMonth(C.iso(new Date()).slice(0, 7)); if (R && R.cfg.total && R.left < 0) out.push({ k: 'budget', t: 'India budget is over', s: `${C.ui.money(-R.left, 'INR', { dec: 0 })} over this month`, go: 'd-budget' }); } catch (e) {}
  try { const L = C.ledger && C.ledger(); const card = C.settings.cards[0]; if (card) { const T = C.cardTotal(card); if (T.limit && T.avail < 0) out.push({ k: 'limit', t: 'Credit card is over its limit', s: `${C.ui.money(-T.avail)} over · an over-limit fee may be added`, go: 'cards' }); } } catch (e) {}
  // Balance check: each bank row's balance must follow from the one before. A gap means a row is missing or counted twice.
  try {
    const since = C.iso(new Date(Date.now() - 60 * 864e5)), seenW = new Set();
    for (const b of (C.balanceIssues || []).filter(b => b.row.date >= since).sort((a, b) => b.row.date.localeCompare(a.row.date))) {
      const name = b.india ? ((C.dom.accounts.find(a => a.id === b.where) || {}).bank || 'Bank account') : String(b.where).replace(/\s*\u2022+\s*\d+$/, '');
      if (seenW.has(name)) continue; seenW.add(name);
      out.push({ k: 'bal:' + name, t: `${name}: balance doesn’t add up`, s: `Around ${nice(b.row.date)} · add that period’s statement`, go: 'statements' });
    }
  } catch (e) {}
  return out;
}
function render() {
  relabel();
  const A = attention(), seen = seenAt(), log = smsLog();
  box.innerHTML = A.length ? `<h3 class="gh">Needs attention</h3><div class="hcard">${A.map(x => `<div class="nf-i" ${x.go ? `data-go="${x.go}"` : ''} ${x.sms ? 'data-nfsms' : ''} ${x.pd ? `data-pdraft="${esc(x.pd)}"` : ''} role="${x.go || x.pd ? 'button' : 'listitem'}"><span class="nf-ic bad">!</span><span class="nf-t"><b>${esc(x.t)}</b><span>${esc(x.s)}</span></span></div>`).join('')}</div>` : '';
  smsBox.innerHTML = `<h3 class="gh">Bank SMS</h3><div class="hcard">${log.length ? log.slice(0, smsShow).map(x => {
    const ok = x.r === 'added' || x.r === 'plan', skip = x.r === 'skipped';
    return `<div class="nf-i"><span class="nf-ic ${ok ? 'ok' : skip ? '' : 'bad'}">${ok ? '✓' : skip ? '–' : '!'}</span><span class="nf-t"><b>${x.r === 'plan' ? 'Plan waiting for you' : ok ? 'Added to Pocket' : skip ? 'Not a bank payment' : 'Not added'}</b><span>${new Date(x.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${!ok && !skip ? ' · ' + esc(x.r) : ''}</span><p>${esc(x.t || '')}</p></span>${x.at > seen ? '<span class="nf-new" aria-label="New"></span>' : ''}</div>`;
  }).join('') + (log.length > smsShow ? `<button type="button" class="ghost small nf-more" data-nfmore>Show more</button>` : '')
    : '<p class="empty" style="text-align:left;padding:6px 0">No bank SMS yet. They show here as they arrive.</p>'}</div>`;
  badge(A, log, seen);
}
function badge(A = attention(), log = smsLog(), seen = seenAt()) {
  const n = A.length + log.filter(x => x.at > seen).length + (C.toPay ? C.toPay().filter(x => !x.late && C.daysTo(x) <= C.remDays()).length : 0);
  for (const id of ['badge', 'hubBadge']) { const b = $(id); if (!b) continue; b.classList.toggle('hide', !n); if (id === 'badge') b.textContent = n > 9 ? '9+' : String(n); }
}
function markSeen() { try { localStorage.setItem('sc.nfSeen', String(Date.now())); } catch (e) {} setTimeout(() => badge(), 1500); }
page.addEventListener('click', e => {
  if (e.target.closest('[data-nfmore]')) { smsShow += 20; render(); return; }
  if (e.target.closest('[data-nfsms]')) setTimeout(() => { const o = $('openSms'); if (o) o.click(); }, 60);
});
document.addEventListener('click', e => { const g = e.target.closest('[data-go="reminders"]'); if (g) { render(); markSeen(); } }, true);
window.addEventListener('hashchange', () => { if (location.hash === '#reminders') { render(); markSeen(); } });

const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); try { render(); } catch (e) { console.warn('notifications', e); } };
render();
