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
.nf-ic{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:var(--fill);font:500 15px var(--font)}
.nf-ic.ok{background:color-mix(in srgb,var(--pos,#16a34a) 16%,transparent);color:var(--pos,#16a34a)}.nf-ic.bad{background:color-mix(in srgb,var(--pink,#e5484d) 16%,transparent);color:var(--pink,#e5484d)}
.nf-t{flex:1;min-width:0}.nf-t b{display:block;font:500 15px var(--font)}.nf-t span{display:block;font-size:13px;color:var(--mute);margin-top:2px;overflow-wrap:anywhere}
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
const smsLog = () => C.smsLogGet();
let smsShow = 5; // the latest 5; "Show more" for the rest

function attention() {
  const out = [];
  for (const d of C.settings.planDrafts || []) out.push({ k: 'pd:' + d.id, t: `New ${d.lname} plan: ${d.mer}`, s: `${C.ui.money(d.amt, d.cur)} · add the payments`, pd: d.id });
  const p = C.smsProblem && C.smsProblem(); if (p) out.push({ k: 'sms', t: p.t, s: p.s, go: 'set-app', sms: true });
  for (const x of (C.toPay ? C.toPay() : []).filter(x => x.late)) out.push({ k: 'late:' + x.what, t: `Overdue: ${x.what}`, s: `Was due ${nice(x.date)}`, go: '' });
  try { for (const c of Object.keys(C.settings.budgets || {})) { const R = C.budgetOf(c, 0); if (R && R.money > 0 && R.left < 0) out.push({ k: 'budget:' + c, t: `${C.worldName ? C.worldName(c) : c} budget is over`, s: `${C.ui.money(-R.left, R.cur)} over`, go: 'd-budget' }); } C.fault.ok('budget alerts'); } catch (e) { C.fault('budget alerts', e, 'checking whether a budget is over'); }
  try { const L = C.ledger && C.ledger(); const card = C.settings.cards[0]; if (card) { const T = C.cardTotal(card); if (T.limit && T.avail < 0) out.push({ k: 'limit', t: 'Credit card is over its limit', s: `${C.ui.money(-T.avail)} over · an over-limit fee may be added`, go: 'cards' }); } C.fault.ok('card limit alert'); } catch (e) { C.fault('card limit alert', e, 'checking the card limit'); }
  // Balance check: each bank row's balance must follow from the one before. A gap means a row is missing or counted twice.
  try {
    const since = C.iso(new Date(Date.now() - 60 * 864e5)), seenW = new Set();
    for (const b of (C.balanceIssues || []).filter(b => b.row.date >= since).sort((a, b) => b.row.date.localeCompare(a.row.date))) {
      const name = b.india ? ((C.dom.accounts.find(a => a.id === b.where) || {}).bank || 'Bank account') : String(b.where).replace(/\s*\u2022+\s*\d+$/, '');
      if (seenW.has(name)) continue; seenW.add(name);
      out.push({ k: 'bal:' + name, t: `${name}: balance doesn’t add up`, s: `Around ${nice(b.row.date)} · add that period’s statement`, go: 'statements' });
    }
  C.fault.ok('balance check alerts'); } catch (e) { C.fault('balance check alerts', e, 'checking that bank balances add up'); }
  // a card number on your payments that no card has: a new card, or an add-on card on one you have (asked once, never guessed)
  for (const u of C.unknownCards ? C.unknownCards() : []) out.push({ k: 'sortcard:' + u.last4, t: `Card ending ${u.last4} isn’t set up`, s: `${u.n} payment${u.n === 1 ? '' : 's'}, last ${nice(u.last)} · a new card or an add-on?`, act: 'cardask|' + u.last4 });
  if (C.watchAlerts) out.push(...C.watchAlerts());
  return out;
}
C.renderNotify = () => render();
function render() {
  relabel();
  const A = attention(), seen = seenAt(), log = smsLog();
  // red is for a real problem (money short, overdue, salary late, texts not arriving, a payment twice…); a task to sort is neutral; news is just news
  const lvl = x => /^(lc|sort|pb)/.test(x.k || '') ? 'todo' : /^yr/.test(x.k || '') ? 'info' : 'bad';
  box.innerHTML = A.length ? `<h3 class="gh">Needs attention</h3><div class="hcard">${A.map(x => `<div class="nf-i" ${x.go ? `data-go="${x.go}"` : ''} ${x.sms ? 'data-nfsms' : ''} ${x.pd ? `data-pdraft="${esc(x.pd)}"` : ''} ${x.act ? `data-nfact="${esc(x.act)}"` : ''} role="${x.go || x.pd || x.act ? 'button' : 'listitem'}"><span class="nf-ic ${lvl(x)}">${{ bad: "!", todo: "•", info: "i" }[lvl(x)]}</span><span class="nf-t"><b>${esc(x.t)}</b><span>${esc(x.s)}</span></span></div>`).join('')}</div>` : '';
  // the same SMS list and rows as the Bank SMS page: only what needs you or waits for its statement
  const S = C.smsItems ? C.smsItems() : [];
  // Bank SMS shows only once SMS is set up (a message has arrived or something needs fixing)
  smsBox.hidden = !S.length && !smsLog().length && C.smsStatus()[0] !== 'bad';
  smsBox.innerHTML = `<h3 class="gh">Bank SMS</h3><div class="hcard"><p class="sms-stat ${C.smsStatus()[0]}" style="margin:0 0 4px">${esc(C.smsStatus()[1])}</p>${S.slice(0, smsShow).map(C.smsRow).join('')}${S.length > smsShow ? `<button type="button" class="ghost small nf-more" data-nfmore>Show more</button>` : ''}</div>`;
  badge(A, log, seen);
}
function badge(A = attention(), log = smsLog(), seen = seenAt()) {
  const n = A.length + (C.smsItems ? C.smsItems() : []).filter(x => x.at > seen && x.st !== 'wait').length + (C.toPay ? C.toPay().filter(x => !x.late && C.daysTo(x) <= C.remDays()).length : 0);
  for (const id of ['badge', 'hubBadge']) { const b = $(id); if (!b) continue; b.classList.toggle('hide', !n); if (id === 'badge') b.textContent = n > 9 ? '9+' : String(n); }
}
function markSeen() { try { localStorage.setItem('sc.nfSeen', String(Date.now())); } catch (e) {} setTimeout(() => badge(), 1500); }
page.addEventListener('click', e => {
  if (e.target.closest('[data-nfmore]')) { smsShow += 20; render(); return; }
  if (e.target.closest('[data-nfsms]')) setTimeout(() => { const o = $('openSms'); if (o) o.click(); }, 60);
});
C.onShow(v => { if (v === 'reminders') { render(); markSeen(); } });

const prev = C.renderWorld; C.renderWorld = () => { if (prev) prev(); try { render(); } catch (e) { console.warn('notifications', e); } };
render();
