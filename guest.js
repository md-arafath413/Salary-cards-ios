// Explore Pocket without an account. Until someone signs in, Pocket shows sample data (in memory only, never saved).
// One rule for the whole app: the moment you start adding or changing anything — an account, a card, a payment,
// a statement, a pass, a plan — Pocket asks you to sign in first. Two layers, both in this one file:
//   1. before: opening any "add/edit" sheet, a file picker or an add button asks to sign in instead;
//   2. always: any save at all (core persist/dpersist) in sample mode is refused, the sample is put back, and sign-in is asked.
const C = window.__core;
const $ = id => document.getElementById(id);

// A new visitor gets a new, empty Pocket: every page and option is there, waiting for their own accounts.
// No sample people, banks or numbers. Nothing is saved until they sign in.
function sample() {
  return { tx: [], dtx: [], settings: { rules: {}, imports: [], budget: null, method: 'avalanche', salary: null, cards: [], plans: [] },
    dom: { accounts: [], deposits: [], loans: [], rules: {}, imports: [], fx: null } };
}

const isDemo = () => C.mode === 'demo';
const WHY = 'Sign in to add your accounts, cards and payments.';
const ask = why => window.__auth?.ask ? window.__auth.ask(why || WHY) : null;

/* ---------- 1. before: add buttons, add/edit sheets, file pickers ---------- */
const ADD = '#hubAdd,[data-addbank],[data-acct="new"],#mAdd,#dmAdd,#smsAdd,[data-dq],#pfPhotoBtn,#pfPhoto2,#aiEdit';
document.addEventListener('click', e => {
  if (!isDemo()) return;
  const t = e.target.closest && e.target.closest(ADD + ',input[type=file]');
  if (!t) return;
  e.preventDefault(); e.stopImmediatePropagation(); ask();
}, true);
// sheets that only show something can open; every sheet that adds or changes data asks to sign in
const VIEW_OK = new Set(['txDlg', 'dtxDlg', 'ivDlg', 'passDlg', 'acctInfoDlg', 'fxPickDlg', 'bankPickDlg', 'wDlDlg', 'lockDlg']);
const showModal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () {
  if (isDemo() && !VIEW_OK.has(this.id)) { ask(); return; }
  const r = showModal.call(this);
  // every sheet: focus the sheet itself, not its first button (which then showed a focus ring), unless a field asks for it
  if (!this.querySelector('[autofocus]')) { this.tabIndex = -1; this.focus({ preventScroll: true }); }
  return r;
};
const fileClick = HTMLInputElement.prototype.click;
HTMLInputElement.prototype.click = function () {
  if (isDemo() && this.type === 'file') { ask(); return; }
  return fileClick.call(this);
};

/* ---------- 2. always: any save in sample mode ---------- */
let gest = 0, gestNav = false, pending = false;
const NAV = '[data-go],[data-v],[role=tab],.tabbar,#back,[data-ovmode]';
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
.gbar span{flex:1;min-width:0}.gbar b{display:block;font:500 14px var(--font)}.gbar small{color:var(--mute);font-size:12.5px}
.gbar button{flex:none}
</style>`);
const bar = document.createElement('div'); bar.className = 'gbar'; bar.hidden = true;
bar.innerHTML = '<span><b>Welcome to Pocket</b><small>Sign in to add your accounts</small></span><button type="button" class="small" id="gSign">Sign in</button>';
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
