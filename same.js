// One bank movement, counted once — the single rule every part of Pocket uses, for every bank and country.
// The same movement can arrive twice: a PDF and an Excel copy of one statement, a statement and the bank app's export,
// or two statements that overlap. The files write it differently (a day apart, a name cut across lines), so rows are
// matched on what the bank itself fixes: its reference number, or the amount with the balance left after it.
(() => {
  const day = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
  const cents = v => Math.round((+v || 0) * 100);

  // The bank's own reference for a movement, read the same way from any file (spaces from line breaks removed).
  function ref(desc) {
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
    return (a.bal == null) !== (b.bal == null) && gap <= 1;
  }
  // "23:57:19" or "11:57:19 PM" → "23:57:19" (seconds make it the bank's own time stamp)
  function smsClock(t) {
    const m = String(t).match(/\b(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i); if (!m) return '';
    let h = +m[1]; if (m[4]) { const pm = /pm/i.test(m[4]); if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
    return `${String(h).padStart(2, '0')}:${m[2]}:${m[3]}`;
  }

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
      const c = bank.filter(b => acct(b) === k && cents(b.amount) === cents(m.amount) && Math.abs(day(b.date) - day(m.date)) <= 3 * 864e5 && !not.has(b.id))
        .sort((x, y) => Math.abs(day(x.date) - day(m.date)) - Math.abs(day(y.date) - day(m.date)))[0];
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
  window.__same = { ref, sameMove, fold, breaks, smsTwin, smsClock, cover, chainEnd, newer };
})();
