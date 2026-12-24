// One rule for what every row counts as, used by every page that adds money up (Insight, Budgets, account summaries).
//   spend   money that left you: shops, bills, pay-later instalments, transfers to people
//   income  money that came in: salary, money received, interest
//   refund  money back for something you bought; it lowers spending, it isn't income
//   move    your own money changing place: a card bill paid from your bank, a card EMI (the purchase was counted when
//           you made it), a balance conversion, money sent home and arriving, a linked or lent amount
// A move only drops out when both sides are on the page you're looking at: on the bank alone, the card bill is money out.
const C = window.__core;

const PAYLATER = /\b(TABBY|TAMARA|POSTPAY|CASHEW|SPOTII)\b/i;
const text = x => `${x.t || ''} ${x.desc || ''}`;
// Where an account is and whether it's a card, from the one registry of accounts (world.js)
let regVer = -1, reg = null;
const ROWID = { 'bnpl:AE:Tabby': 'tabby-card' }; // the registry's id → the id its rows carry (every ENBD card's rows are 'enbd-card')
function place(acct) {
  if (regVer !== C.dataVer || !reg) {
    regVer = C.dataVer; reg = new Map();
    for (const x of (C.worldItems ? C.worldItems() : [])) reg.set(ROWID[x.id] || (x.id.startsWith('card:') ? 'enbd-card' : x.id), { country: x.country, card: !!x.card || x.id === 'bnpl:AE:Tabby' });
  }
  const m = String(acct || '').match(/^cash:(\w+)/);
  return reg.get(acct) || (m ? { country: m[1], card: false } : { country: /^in:/.test(acct) ? 'IN' : 'AE', card: /card/.test(acct) });
}
// the cards a bill payment could be paying: Tabby's when it says Tabby, else the cards in Pocket in the same country
const billFor = x => {
  if (/tabby/i.test(text(x))) return ['tabby-card'];
  const ctry = place(x.acct).country; return [...reg.keys()].filter(a => a !== 'tabby-card' && reg.get(a).card && reg.get(a).country === ctry);
};
const prevMonth = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };

// which accounts have their own purchases in Pocket, by month (a bill paid to a card whose purchases we have is a move)
let buyVer = -1, buys = null;
function bought(acct, m) {
  if (buyVer !== C.dataVer || !buys) { buyVer = C.dataVer; buys = new Set(); for (const y of C.actItems()) if (y.a < 0 && !/^(ccpay|cc|loan|emi|charges)$/.test(y.cat)) buys.add(y.acct + '|' + y.d.slice(0, 7)); }
  return buys.has(acct + '|' + m) || buys.has(acct + '|' + prevMonth(m));
}

// inScope(acct) → true when that account is on the page; leave it out for "everything"
function countAs(x, inScope = () => true, own = ownSets()) {
  if (own.has(x.id)) return 'move';
  const cat = x.cat || 'other', card = place(x.acct).card, link = C.linkOf ? C.linkOf(x.id) : null;
  // a card bill or money sent home that was linked to its other side: a move when that side is on the page too
  if (link && (link.to === 'bill' || link.to === 'home')) return inScope(link.acct) ? 'move' : x.a > 0 ? (cat === 'fromuae' ? 'income' : 'move') : 'spend';
  if (/^(ccpay|cc)$/.test(cat)) {
    if (x.a > 0) return 'move'; // "payment received" on the card itself is never income
    if (C.linkNone && C.linkNone(x.id)) return 'spend'; // you said this bill payment isn't a move
    return billFor(x).some(to => inScope(to) && bought(to, x.d.slice(0, 7))) ? 'move' : 'spend'; // a card not in Pocket: the payment is the only record of the spending
  }
  if ((cat === 'loan' || cat === 'emi') && card) return 'move';
  // cash taken out where you log what it's spent on (Family cash): only a move into cash; the logged spends are the spending
  if (cat === 'cash' && x.a < 0 && x.acct !== 'cash' && C.cashLogged && C.cashLogged(x)) return 'move'; // a card EMI: the purchase was counted when it was made
  if (x.a > 0 && window.__same.cardToPlan.test(text(x).toUpperCase())) return 'move'; // a purchase or balance moved into a Card EMI (same.js)
  // sent home with no arrival found: it went to someone (spending); an arrival with no sending found: income
  if (/^(fd|invest)$/.test(cat)) return 'move'; // saved, not spent; a deposit paid back isn't income
  if (x.a > 0) return cat === 'refund' || (cat === 'received' && PAYLATER.test(text(x))) ? 'refund' : 'income';
  return 'spend';
}
const ownSets = () => new Set([...(C.loanTx ? C.loanTx() : []), ...(C.linkedIds ? C.linkedIds() : [])]);

// The month a row counts in. Salary paid in the first days of a month is last month's pay, unless the bank says which month.
function countDate(x) {
  // the statement says which month it's for ("FOR THE MONTH 022023"): that month
  const fm = x.cat === 'salary' && String(x.desc || '').match(/FOR THE MONTH\s+(\d{2})(\d{4})\b/i);
  if (fm && +fm[1] >= 1 && +fm[1] <= 12) { const e = new Date(+fm[2], +fm[1], 0); return `${fm[2]}-${fm[1]}-${String(e.getDate()).padStart(2, '0')}`; }
  if (x.cat === 'salary' && x.a > 0 && +x.d.slice(8, 10) <= 10) { const [y, m] = x.d.split('-').map(Number); const e = new Date(y, m - 1, 0); return `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-${String(e.getDate()).padStart(2, '0')}`; }
  return x.d;
}

// Add up rows between two dates (inclusive) for the accounts on the page.
function tally(items, from, to, inScope = () => true) {
  const own = ownSets(), cat = k => C.CAT[k] || C.CAT.other, L = [];
  const ins = new Map(), outs = new Map(); let I = 0, S = 0, R = 0, MI = 0, MO = 0, SM = 0;
  const put = (m, x) => { const c = cat(x.cat), e = m.get(c.name) || { k: c.name, v: 0, col: c.color, cat: x.cat }; e.v += Math.abs(x.a); m.set(c.name, e); };
  for (const x of items) {
    const d = countDate(x); if (d < from || d > to) continue;
    const kind = countAs(x, inScope, own);
    if (kind === 'move') { if (x.a > 0) MI += x.a; else MO -= x.a; continue; } // your own money changing place
    if (x.cat === 'salary' && d.slice(0, 7) !== x.d.slice(0, 7)) SM += x.a; // salary counted for the month it's for
    L.push({ ...x, kind });
    if (kind === 'income') { I += x.a; put(ins, x); } else if (kind === 'refund') R += x.a; else { S -= x.a; put(outs, x); }
  }
  // refunds lower what went out; the slices show what was spent before them
  return { L, ins: [...ins.values()], outs: [...outs.values()], I, S, R, O: Math.max(0, S - R), MI, MO, SM };
}

C.PAYLATER = PAYLATER; C.countAs = countAs; C.countDate = countDate; C.tally = tally;
if (C.renderAll) C.renderAll(); // pages drawn before this loaded add up with it now
