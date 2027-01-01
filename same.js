// One bank movement, counted once — the single rule every part of Pocket uses, for every bank and country.
// The same movement can arrive twice: a PDF and an Excel copy of one statement, a statement and the bank app's export,
// or two statements that overlap. The files write it differently (a day apart, a name cut across lines), so rows are
// matched on what the bank itself fixes: its reference number, or the amount with the balance left after it.
(() => {
  const day = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
  const cents = v => Math.round((+v || 0) * 100);

  // The bank's own reference for a movement, read the same way from any file (spaces from line breaks removed).
  // Remembered per text: the duplicate check compares rows in pairs, so the same text is read many times.
  const refSeen = new Map();
  function ref(desc) {
    const k = String(desc || ''); let v = refSeen.get(k);
    if (v === undefined) { if (refSeen.size > 20000) refSeen.clear(); refSeen.set(k, v = readRef(k)); }
    return v;
  }
  function readRef(desc) {
    const D = String(desc || '').toUpperCase().replace(/\s+/g, '');
    let m;
    if ((m = D.match(/UPI\/(?:CR\/|DR\/)?(\d{9,14})(?!\d)/))) return 'U' + m[1];          // UPI reference (India)
    if ((m = D.match(/IMPS\/(?:P2[AM]\/)?(\d{9,14})(?!\d)/))) return 'I' + m[1];          // IMPS reference
    if ((m = D.match(/(?:^|[^A-Z])([A-Z]{4}[NRH]\d{12,})/))) return 'N' + m[1];           // NEFT / RTGS UTR
    if ((m = D.match(/SEQNO(\d{8,})/))) return 'A' + m[1];                                 // ATM withdrawal
    if ((m = String(desc || '').toUpperCase().match(/^RMA\s+\S+\s+(\d{12}[0-9A-Z]{4,})\s+(\d{6,})/))) return 'T' + m[1] + m[2]; // ENBD transfer: the same two numbers in the statement and the app export
    if ((m = D.match(/(?:^|[^0-9])(\d{6})(\d{2}-\d{2}-\d{4})/))) return 'C' + m[1] + m[2];      // card purchase: authorisation code + purchase date
    if ((m = D.match(/(?:RMAREFNO\.?-?|RMAREF:?|BNKREF\.?-?|REF(?:NO)?\.?[-:]?)([A-Z0-9]{8,})/))) return 'R' + m[1]; // Emirates NBD
    return '';
  }

  // Are a and b the same movement on one account? Same amount, within a few days, and the bank's reference
  // agrees — or, when either has none, the balance left after it agrees.
  function sameMove(a, b, days = 4) {
    if (cents(a.amount) !== cents(b.amount)) return false;
    if (Math.abs(day(a.date) - day(b.date)) > days * 864e5) return false;
    const ra = ref(a.desc), rb = ref(b.desc);
    // a PDF can run the next words into the reference (spaces are dropped), so one reference starting with the other is the same
    if (ra && rb) return ra === rb || (Math.min(ra.length, rb.length) >= 12 && (ra.startsWith(rb) || rb.startsWith(ra)));
    return a.balance != null && b.balance != null && cents(a.balance) === cents(b.balance);
  }

  // Of two copies, keep the one that says more (a PDF often cuts the description across lines).
  const better = (a, b) => (String(b.desc || '').length > String(a.desc || '').length ? b : a);

  // Fold duplicate bank rows. rows: bank rows (not hand/SMS entries). group: which account a row belongs to.
  // Returns [{ keep, gone }] — the caller removes each gone row; what you added to it (a note, merged entries) is kept.
  function fold(rows, group) {
    const out = [], gone = new Set(), buckets = new Map();
    for (const t of rows) { const k = group(t) + '|' + cents(t.amount); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(t); }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (gone.has(a.id) || gone.has(b.id) || !sameMove(a, b)) continue;
        const keep = better(a, b), drop = keep === a ? b : a;
        if (drop.note && !keep.note) keep.note = drop.note;
        if (drop.mm) keep.mm = { ...drop.mm, ...(keep.mm || {}) };
        if (drop.abs) keep.abs = [...(keep.abs || []), ...drop.abs];
        gone.add(drop.id); out.push({ keep, gone: drop });
      }
    }
    return out;
  }

  // Rows whose balance doesn't follow from an earlier row (order-free, so rows from different files can mix).
  function breaks(rows) {
    const out = [], byBal = new Map();
    const oldest = rows.reduce((a, t) => (t.date < a ? t.date : a), '9999');
    for (const t of rows) { const k = cents(t.balance); if (!byBal.has(k)) byBal.set(k, []); byBal.get(k).push(t); }
    for (const t of rows) {
      if (t.date <= oldest) continue;
      const ok = (byBal.get(cents(t.balance - t.amount)) || []).some(p => p !== t && day(p.date) - day(t.date) <= 7 * 864e5);
      if (!ok) out.push({ row: t, before: Math.round((t.balance - t.amount) * 100) / 100 });
    }
    return out;
  }

  // Two bank SMS about ONE movement: banks send the balance SMS ("… Avl Bal Rs 39,740") and often a second one from
  // the channel used (mobile banking, UPI, card network) that confirms the same payment without a balance.
  // Same account, same amount and direction, and either the same clock time in both texts, or exactly one of
  // the two carries a balance and they are a day or less apart. Two balance SMS are always two movements.
  function smsTwin(a, b) {
    if (a.acct !== b.acct || cents(a.amount) !== cents(b.amount)) return false;
    const gap = Math.abs(day(a.date) - day(b.date)) / 864e5;
    if (a.time && b.time && a.time === b.time && gap <= 2) return true;
    // the same balance (or limit) left after the same amount: one payment told twice – a second real charge would lower it
    if (a.bal != null && b.bal != null && cents(a.bal) === cents(b.bal) && gap <= 1) return true;
    return (a.bal == null) !== (b.bal == null) && gap <= 1;
  }
  // "23:57:19" or "11:57:19 PM" → "23:57:19" (seconds make it the bank's own time stamp)
  function smsClock(t) {
    const m = String(t).match(/\b(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i); if (!m) return '';
    let h = +m[1]; if (m[4]) { const pm = /pm/i.test(m[4]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
    return `${String(h).padStart(2, '0')}:${m[2]}:${m[3]}`;
  }

  // Can an entry (typed, SMS, shortcut) be this statement row? Amount and day are not enough: a purchase and money
  // to or from a person are never the same payment (AED 13 at a cafeteria is not AED 13 "To <name>" that day).
  // Rows without a category (an SMS not read yet) are not ruled out. Used by every "your entry is now on the statement".
  const SHOP = new Set(['food', 'groceries', 'transport', 'fuel', 'shopping', 'mobile', 'subs', 'health', 'care', 'education', 'fun']);
  const PERSON = new Set(['transfer', 'family', 'remit', 'rent']);
  const canBe = (m, b) => !((SHOP.has(m.cat) && PERSON.has(b.cat)) || (PERSON.has(m.cat) && SHOP.has(b.cat)));
  // when two rows fit: does the bank row's text share a word (3+ letters) with the name typed?
  const words = s => String(s || '').toUpperCase().match(/[A-Z]{3,}/g) || [];
  const named = (m, b) => { const w = words([m.desc, m.label, m.note].join(' ')); if (!w.length) return false; const t = ' ' + [b.desc, b.label, b.shop, b.note].join(' ').toUpperCase(); return w.some(x => t.includes(x)); };

  // The statement is the truth for the days it covers. Every SMS, typed or shortcut entry dated inside that span
  // belongs to a statement row: same account, same amount, within 3 days — even if that row already took another
  // SMS about the same payment. An entry no row matches is kept (the statement is missing something).
  // manual/bank: rows; acct: which account a row is on. Returns [{ m, b }]: fold m into b.
  function cover(manual, bank, acct) {
    const last = new Map();
    for (const b of bank) { const k = acct(b); if (!last.has(k) || b.date > last.get(k)) last.set(k, b.date); }
    const out = [];
    for (const m of manual) {
      const k = acct(m); if (!last.has(k) || m.date > last.get(k) || m.sep) continue;
      const not = new Set(m.notWith || []);
      const c = bank.filter(b => acct(b) === k && cents(b.amount) === cents(m.amount) && Math.abs(day(b.date) - day(m.date)) <= 3 * 864e5 && !not.has(b.id) && canBe(m, b))
        .sort((x, y) => (named(m, y) - named(m, x)) || Math.abs(day(x.date) - day(m.date)) - Math.abs(day(y.date) - day(m.date)))[0];
      if (c) out.push({ m, b: c });
    }
    return out;
  }

  // The account's balance now: the row no other row follows in the bank's order. Dates can't tell, because a card
  // payment shows the day you paid while the bank books it days later, after rows dated later.
  function chainEnd(rows) {
    const R = rows.filter(t => t.balance != null); if (!R.length) return null;
    const newest = R.reduce((a, t) => (t.date > a ? t.date : a), ''), near = R.filter(t => day(newest) - day(t.date) <= 10 * 864e5);
    // start at the newest-dated row and follow the balance forward to the last row booked after it
    let r = R.find(t => t.date === newest); const seen = new Set([r]);
    for (;;) { const x = near.find(y => !seen.has(y) && cents(r.balance + y.amount) === cents(y.balance)); if (!x) return r; seen.add(x); r = x; }
  }
  // One rule for every account's balance: the figure the bank gave most recently wins.
  // A statement is known up to the last day it covers; an SMS from the moment it arrived.
  // asOf is a day (YYYY-MM-DD); at is when Pocket learnt it (ms). Same day: the one learnt later wins.
  const newer = (n, o) => !o || !o.asOf || n.asOf > o.asOf || (n.asOf === o.asOf && (n.at || 0) >= (o.at || 0));

  // ---------- Credit-card payments: one reader, one count ----------
  // Words a bank uses for money paid INTO a card (on the account it left, or the card it reached).
  const cardPayOut = /^CC NO|CREDIT CARD PAYMENT|\bCC PAYMENT\b|CARD PAYMENT|PAYMENT TO (?:YOUR )?(?:CREDIT )?CARD/;
  const cardPayIn = /PAYMENT RECEIVED|PAYMENT RECVD|TRANSFER PAYMENT|PAYMENT - THANK|PAYMENT THANK/; // RECVD: the automatic direct-debit payment (2023)
  // The credit a card gives back when a purchase or the balance becomes an instalment plan (Card EMI): every wording
  // Emirates NBD has used – "CONVERSION TO INSTALLMENT 1599.9" (2023–25), "BALANCE CONVERSION", "IPP … CONVERSION",
  // "Full balance IPP" (2024). Not a refund and not income: the money moves into the plan, and the plan's EMIs pay it off.
  // A plan paid off before its last instalment: what was left comes back onto the card as one line ("FORECLOSURE DEBIT TRANSACTION")
  const planPayoff = /\bFORECLOSURE\b|\bPRE-?CLOSURE\b|\bEARLY SETTLEMENT\b/;
  const cardToPlan = /\bBALANCE CONVERSION\b|\bIPP\b.*CONVERSION|\bCONVERSION TO INSTAL+MENT|\bFULL BALANCE IPP\b/;
  // The card a line names, as its last 4 digits, however the bank masks it: 400012XXXXXX1234, 4000-1XXX-XXXX-1234,
  // 4000 1XXX XXXX 1234, 40001XXXXXXXXX1234, ****1234, ••1234, "card ending (in) 1234". '' when there is none.
  // A number counts as a card number only when part of it is masked, so references and amounts are never read as one.
  // An old ending of a card whose number changed reads as the card's current ending (cardNo, index.html).
  function cardRef(text) { const n = cardRef0(text), C = window.__core; return n && C && C.cardNo ? C.cardNo(n) : n; }
  function cardRef0(text) {
    const D = String(text || '').toUpperCase().replace(/•/g, '*');
    let m;
    const full = D.match(/(?<![\dA-Z*])\d[\dX* -]{10,24}\d(?![\d])/g) || [];
    for (const s of full) { const n = s.replace(/[ -]/g, ''); if (/^\d{4,6}[X*]{3,}\d{0,2}?\d{4}$/.test(n) && n.length >= 12 && n.length <= 19 && /[X*]/.test(n)) return n.slice(-4); }
    if ((m = D.match(/(?<![\dA-Z])[X*]{2,}[ -]?(\d{4})(?!\d)/))) return m[1];
    if ((m = D.match(/\bENDING(?: IN| WITH)?[ :]*(\d{4})(?!\d)/))) return m[1];
    return '';
  }
  // Payments to ONE card, each counted once. A payment shows on both sides: the account it left (statement, app
  // export, SMS) and the card it reached (card statement, card export, "payment received" SMS). rows: every
  // card-payment row for this card, each with side 'acct' | 'card', amount > 0, date, and hand = an SMS/typed copy.
  // 1. On one side, an SMS and the bank row that later replaces it are one payment (same amount, within 3 days).
  //    Two bank rows are two payments. 2. Across sides, the same amount within `days` is one payment (closest dates
  //    first, each row used once). 3. A payment seen on one side only still counts once. Its date is the day the card
  //    got it when known (that's what the card statement goes by), else the day it left the account.
  function cardPays(rows, days = 4) {
    const side = s => {
      const L = rows.filter(r => r.side === s).sort((a, b) => a.date.localeCompare(b.date) || (a.hand ? 1 : 0) - (b.hand ? 1 : 0));
      const ev = [], near = (e, r) => cents(e.amount) === cents(r.amount) && Math.abs(day(e.date) - day(r.date)) <= 3 * 864e5;
      for (const r of L) {
        if (r.hand) {
          // the same message read twice (same day, same words), or the SMS of a bank row already here
          const e = ev.find(x => near(x, r) && x.hand.some(h => h.date === r.date && h.desc === r.desc)) || ev.find(x => near(x, r) && x.bank && !x.hand.length);
          if (e) { e.hand.push(r); continue; }
          ev.push({ amount: r.amount, date: r.date, bank: null, hand: [r] });
        } else {
          const e = ev.find(x => near(x, r) && !x.bank); // an SMS that arrived before its bank row
          if (e) { e.bank = r; e.date = r.date; continue; }
          ev.push({ amount: r.amount, date: r.date, bank: r, hand: [] });
        }
      }
      return ev;
    };
    const A = side('acct'), K = side('card'), used = new Set(), out = [];
    const pairs = [];
    K.forEach((k, i) => A.forEach((a, j) => { const g = Math.abs(day(a.date) - day(k.date)); if (cents(a.amount) === cents(k.amount) && g <= days * 864e5) pairs.push([g, k.date, i, j]); }));
    pairs.sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2] || x[3] - y[3]);
    const kd = new Set();
    for (const [, , i, j] of pairs) { if (kd.has(i) || used.has(j)) continue; kd.add(i); used.add(j); out.push({ amount: K[i].amount, date: K[i].date, card: K[i], acct: A[j] }); }
    K.forEach((k, i) => { if (!kd.has(i)) out.push({ amount: k.amount, date: k.date, card: k, acct: null }); });
    A.forEach((a, j) => { if (!used.has(j)) out.push({ amount: a.amount, date: a.date, card: null, acct: a }); });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }
  /* The time the iPhone got a message, as the SMS shortcut wrote it at the start ("@<time> "): ISO ("2027-01-01T01:12:00+04:00",
     "+0400", a space for the T, no seconds) or the phone's own words ("1 Jan 2027 at 1:12 AM", "Jan 1, 2027 at 1:12 AM", "01/01/2027, 01:12").
     Words carry no time zone: they are the phone's own clock, read in this device's zone. Returns { at, rest } or null. */
  const MON = 'janfebmaraprmayjunjulaugsepoctnovdec';
  function stamp(part) {
    const s = String(part);
    let m = s.match(/^@\s*(\d{4}-\d{2}-\d{2})[T ](\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?)\s*(Z|[+-]\d{2}:?\d{2})?\s+/);
    if (m) { const z = m[3] ? (m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')) : ''; const at = Date.parse(`${m[1]}T${m[2].length <= 5 ? m[2] + ':00' : m[2]}${z}`); return isFinite(at) ? { at, rest: s.slice(m[0].length) } : null; }
    m = s.match(/^@\s*(?:(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})|([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})|(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})),?\s+(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([AaPp])\.?\s?[Mm]\.?)?\s+/);
    if (!m) return null;
    const mon = w => { const i = MON.indexOf(String(w).slice(0, 3).toLowerCase()); return i >= 0 && i % 3 === 0 ? i / 3 + 1 : 0; };
    let d, mo, y;
    if (m[1]) { d = +m[1]; mo = mon(m[2]); y = +m[3]; } else if (m[4]) { d = +m[5]; mo = mon(m[4]); y = +m[6]; } else { d = +m[7]; mo = +m[8]; y = +m[9]; if (y < 100) y += 2000; } // numbers: day first, as phones in the UAE and India write it
    let h = +m[10]; if (m[13]) { const pm = /p/i.test(m[13]); h = h % 12 + (pm ? 12 : 0); }
    const t = new Date(y, mo - 1, d, h, +m[11], +(m[12] || 0));
    if (!mo || t.getDate() !== d || t.getMonth() !== mo - 1 || h > 23) return null; // no 31 Feb, no month 13
    return { at: +t, rest: s.slice(m[0].length) };
  }
  window.__same = { stamp, ref, sameMove, fold, breaks, smsTwin, smsClock, cover, canBe, named, chainEnd, newer, cardRef, cardPays, cardPayOut, cardPayIn, cardToPlan, planPayoff };
})();
