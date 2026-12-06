// Explore Pocket without an account. Until someone signs in, Pocket shows sample data (in memory only, never saved).
// One rule for the whole app: the moment you start adding or changing anything — an account, a card, a payment,
// a statement, a pass, a plan — Pocket asks you to sign in first. Two layers, both in this one file:
//   1. before: opening any "add/edit" sheet, a file picker or an add button asks to sign in instead;
//   2. always: any save at all (core persist/dpersist) in sample mode is refused, the sample is put back, and sign-in is asked.
const C = window.__core;
const $ = id => document.getElementById(id);

const ym = k => { const d = new Date(); d.setMonth(d.getMonth() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const on = (k, day) => `${ym(k)}-${String(day).padStart(2, '0')}`;
const A = 'Emirates NBD Current Account ••0001', K = 'Emirates NBD card ••0002';
function sample() {
  const tx = [], dtx = [];
  let bal = 3200;
  // the sample never has days that haven't happened yet
  const T0 = new Date().toISOString().slice(0, 10), past = (k, d) => on(k, d) <= T0;
  const acct = (k, d, desc, label, cat, amount) => { if (!past(k, d)) return; bal = Math.round((bal + amount) * 100) / 100; tx.push({ id: `s${tx.length}`, date: on(k, d), desc, label, key: label.toUpperCase(), amount, balance: bal, src: A, cat }); };
  const card = (k, d, desc, label, cat, amount) => past(k, d) && tx.push({ id: `s${tx.length}`, date: on(k, d), desc, label, key: label.toUpperCase(), amount, balance: null, src: K, onCard: true, card: '0002', cat });
  for (const k of [2, 1, 0]) {
    acct(k, 1, 'SALARY', 'Salary', 'salary', 12000);
    acct(k, 2, 'TRANSFER INR 50,000', 'Sent home (India)', 'remit', -2210);
    acct(k, 3, 'RENT', 'Rent', 'rent', -3500);
    acct(k, 5, 'CC PAYMENT', 'Payment to credit card', 'ccpay', -2500);
    acct(k, 8, 'DEWA', 'DEWA', 'bills', -380);
    card(k, 4, 'CARREFOUR', 'Carrefour', 'groceries', -260.5);
    card(k, 9, 'TALABAT', 'Talabat', 'food', -62);
    card(k, 12, 'NETFLIX.COM', 'Netflix', 'subs', -39);
    card(k, 15, 'ENOC', 'ENOC', 'fuel', -120);
  }
  let ib = 4000;
  const ind = (k, d, desc, label, cat, amount) => { if (!past(k, d)) return; ib += amount; dtx.push({ id: `sd${dtx.length}`, acct: 'si', date: on(k, d), desc, label, key: label.toUpperCase(), amount, balance: ib, seq: dtx.length, cat }); };
  for (const k of [2, 1, 0]) {
    ind(k, 3, 'NEFT CR FROM UAE', 'From Emirates NBD (UAE)', 'fromuae', 50000);
    ind(k, 5, 'ATM WDL', 'ATM cash withdrawal', 'cash', -10000);
    ind(k, 6, 'UPI TO FAMILY', 'Family support', 'transfer', -10000);
    ind(k, 10, 'BROADBAND AUTOPAY', 'Broadband', 'bills', -707);
    ind(k, 15, 'MOBILE RECHARGE', 'Mobile recharge', 'mobile', -349);
  }
  return {
    tx, dtx,
    settings: { rules: {}, imports: [], budget: 3000, method: 'avalanche', salary: 12000,
      cards: [{ id: 'c0002', last4: '0002', name: 'Credit card', limit: 15000, balance: 4200, stmt: 3900, minDue: 195, due: on(-1, 20), rate: 3.25, shield: false }],
      plans: [{ id: 'sp1', prov: 'Tabby', name: 'Phone', amt: 250, n: 4, paid: 2, first: on(2, 14), freq: '1m', fee: 0 }] },
    dom: { accounts: [{ id: 'si', bank: 'Indian Bank', nick: '', type: 'Savings', last4: '0003', balance: ib, asOf: dtx[dtx.length - 1].date, status: 'Open' }], deposits: [], loans: [], rules: {}, imports: [], fx: null },
  };
}

const isDemo = () => C.mode === 'demo';
const WHY = 'Sign in to add your own accounts, cards and payments. The sample data goes away when you do.';
const ask = why => window.__auth?.ask ? window.__auth.ask(why || WHY) : null;

/* ---------- 1. before: add buttons, add/edit sheets, file pickers ---------- */
const ADD = '#hubAdd,[data-addbank],[data-acct="new"],#addCard,#mAdd,#dmAdd,#smsAdd,[data-dq],#pfPhotoBtn,#pfPhoto2';
document.addEventListener('click', e => {
  if (!isDemo()) return;
  const t = e.target.closest && e.target.closest(ADD + ',input[type=file]');
  if (!t) return;
  e.preventDefault(); e.stopImmediatePropagation(); ask();
}, true);
// sheets that only show something can open; every sheet that adds or changes data asks to sign in
const VIEW_OK = new Set(['txDlg', 'dtxDlg', 'ivDlg', 'passDlg', 'acctInfoDlg', 'walletDlg', 'fxPickDlg', 'bankPickDlg', 'wDlDlg', 'lockDlg']);
const showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  if (isDemo() && !VIEW_OK.has(this.id)) { ask(); return; }
  return showModal.call(this);
};
const fileClick = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function () {
  if (isDemo() && this.type === 'file') { ask(); return; }
  return fileClick.call(this);
};

/* ---------- 2. always: any save in sample mode ---------- */
let gest = 0, gestNav = false, pending = false;
const NAV = '[data-go],[data-v],[role=tab],.tabbar,#back,[data-region],[data-ovmode]';
for (const ev of ['click', 'submit', 'change'])
  document.addEventListener(ev, e => { gest = Date.now(); gestNav = !!(e.target.closest && e.target.closest(NAV)) && ev === 'click'; }, true);
let lastQuiet = 0;
function blocked() {
  if (pending) return;
  const byYou = Date.now() - gest < 1500 && !gestNav;
  if (!byYou) { if (Date.now() - lastQuiet < 3000) return; lastQuiet = Date.now(); } // a save Pocket made on its own: put the sample back once, never loop
  pending = true;
  // put the sample back once the current tap has finished, so nothing you tried to change sticks
  setTimeout(async () => {
    pending = false;
    if (!isDemo()) return;
    C.demoEnd(); await C.demoStart(sample()); paint();
    if (byYou) ask();
  }, 0);
}

/* ---------- banner ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.gbar{display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:10px 12px 10px 14px;border-radius:16px;background:var(--fill);font-size:14px}
.gbar span{flex:1;min-width:0}.gbar b{display:block;font:600 14px var(--font)}.gbar small{color:var(--mute);font-size:12.5px}
.gbar button{flex:none}
</style>`);
const bar = document.createElement('div'); bar.className = 'gbar'; bar.hidden = true;
bar.innerHTML = '<span><b>You’re exploring with sample data</b><small>Nothing here is yours. Sign in to add your own.</small></span><button type="button" class="small" id="gSign">Sign in</button>';
const wrap = document.querySelector('.wrap'); if (wrap) wrap.prepend(bar);
bar.addEventListener('click', e => { if (e.target.closest('#gSign')) ask('Sign in or create an account to start using Pocket with your own money.'); });
function paint() { bar.hidden = !isDemo(); }

window.__guest = {
  async set(want) {
    if (want) { await C.demoStart(sample()); }
    else if (isDemo()) C.demoEnd();
    paint();
  },
  blocked, get active() { return isDemo(); },
};
