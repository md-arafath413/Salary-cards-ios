// The first-time experience, in one place: on a new Pocket's first open, Welcome → your country → a short guide to the
// real buttons; then "Set up your Pocket" on Home (it ticks itself from your data) and one tip on each main page.
// What has been seen is kept on this phone only (sc.ftx.*); nothing is added to your account.
const C = window.__core;
const $ = id => document.getElementById(id);
const KEY = k => 'sc.ftx.' + k;
const seen = k => { try { return localStorage.getItem(KEY(k)) === '1'; } catch (e) { return true; } };
const mark = k => { try { localStorage.setItem(KEY(k), '1'); } catch (e) {} };
const unmark = k => { try { localStorage.removeItem(KEY(k)); } catch (e) {} };
// "new" means a new account, not an empty phone: once an account that already has data is on this phone (signing in on a
// fresh phone, or after adding Pocket to the Home Screen again), its tips and set-up card end here, and any showing go
const notNew = () => { unmark('new'); document.querySelectorAll('.ftx-tip').forEach(e => e.remove()); paintSetup(); };
addEventListener('pocket:signinpage', close);
addEventListener('pocket:cloud', e => { if (e.detail && e.detail.existing && seen('new')) notNew(); });
const signedIn = () => { try { return !!(window.__auth && window.__auth.user) || !!localStorage.getItem('sc.user'); } catch (e) { return false; } };
const hasData = () => !!(C.tx.length || C.dtx.length || (C.settings.wtx || []).length || (C.settings.cards || []).length || (C.dom.accounts || []).length);
const I = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const MARK = `<svg class="ftx-mark" viewBox="0 0 1024 1024" aria-hidden="true"><rect width="1024" height="1024" fill="#0b0d10"/><g transform="rotate(-8 512 400)"><rect x="346" y="186" width="332" height="340" rx="48" fill="#fff"/><rect x="346" y="248" width="332" height="48" fill="#0b0d10"/></g><path d="M222 446Q222 404 264 404H760Q802 404 802 446V622Q802 694 740 730L562 834Q512 862 462 834L284 730Q222 694 222 622Z" fill="#8fc8f5"/><path d="M286 498H738" stroke="#0b0d10" stroke-width="24" stroke-dasharray="58 40.5" stroke-linecap="round" fill="none"/></svg>`;
const ART = `<svg class="ftx-art" viewBox="0 0 390 404" role="img" aria-label="Cards going into a pocket"><defs><radialGradient id="ftxGlow"><stop offset="0" stop-color="#8fc8f5" stop-opacity=".62"/><stop offset=".5" stop-color="#3f86c4" stop-opacity=".24"/><stop offset="1" stop-color="#3f86c4" stop-opacity="0"/></radialGradient><linearGradient id="ftxBody" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#d8ecff"/><stop offset=".45" stop-color="#8fc8f5"/><stop offset="1" stop-color="#5fa8e6"/></linearGradient></defs>
<ellipse cx="195" cy="214" rx="215" ry="205" fill="url(#ftxGlow)"/><g transform="rotate(-12 170 190)"><rect x="82" y="92" width="194" height="150" rx="16" fill="#1c1c1e" stroke="#4a5560"/><rect x="102" y="114" width="30" height="22" rx="5" fill="#8fc8f5"/></g><g transform="rotate(8 220 180)"><rect x="118" y="82" width="194" height="150" rx="16" fill="#fff"/><rect x="118" y="106" width="194" height="22" fill="#111"/></g><g transform="rotate(-2 195 190)"><rect x="98" y="140" width="194" height="110" rx="16" fill="#2f6fa8"/><rect x="118" y="160" width="62" height="8" rx="4" fill="#cfe8ff"/></g><path d="M66 202Q66 182 86 182H304Q324 182 324 202V284Q324 318 294 335L219 377Q195 390 171 377L96 335Q66 318 66 284Z" fill="url(#ftxBody)"/><path d="M98 224H292" fill="none" stroke="#0b0d10" stroke-width="9" stroke-dasharray="25 17.25" stroke-linecap="round"/></svg>`;

/* ---------- the overlay: Welcome, country, guide ---------- */
let box = null;
function open(html) {
  if (!box) { box = document.createElement('div'); box.id = 'ftx'; box.className = 'ftx'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); document.body.appendChild(box); }
  box.innerHTML = html; box.hidden = false; document.documentElement.classList.add('ftx-on');
}
function close() { if (box) { box.hidden = true; box.innerHTML = ''; } document.documentElement.classList.remove('ftx-on'); removeEventListener('resize', place); }

function welcome() {
  mark('new'); // a new Pocket: the page tips are for it
  open(`<div class="ftx-w">${ART}<div class="ftx-body">
    <h1>All your accounts and cards in one place</h1>
    <ul class="ftx-pts"><li>${I('<rect x="3.5" y="6" width="17" height="13" rx="3.5"/><path d="M15.5 12.5h2"/>')}See everything you have</li>
      <li>${I('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>')}Know where your money goes</li>
      <li>${I('<path d="M4 16.5l5-5 3.5 3.5L20 7.5M15.5 7.5H20V12"/>')}Watch your savings grow</li></ul>
    <div class="ftx-go"><button type="button" class="ftx-main" data-ftx="country">Get started</button>
      <button type="button" class="ftx-link" data-ftx="signin">I already have an account</button></div></div></div>`);
}

// every country Pocket has a money for, by name; search by country or currency
let pick = null;
const COUNTRIES = () => (C.countryCodes ? C.countryCodes() : ['AE', 'IN'])
  .map(c => ({ c, name: String(C.countryName(c) || c).toUpperCase(), cur: C.curOf ? C.curOf(c) : '' })).sort((a, b) => a.name.localeCompare(b.name));
function country() {
  try { pick = pick || localStorage.getItem('sc.region') || 'AE'; } catch (e) { pick = pick || 'AE'; }
  open(`<div class="ftx-c"><button type="button" class="ftx-back" data-ftx="welcome" aria-label="Back">${I('<path d="M14.5 6l-6 6 6 6"/>')}</button>
    <h1>Where do you keep your money?</h1><p class="ftx-sub">You can add more countries later</p>
    <label class="ftx-q">${I('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>')}<input type="search" id="ftxQ" placeholder="Search country or currency" aria-label="Search country or currency" autocomplete="off"></label>
    <div class="ftx-list" id="ftxList"></div>
    <button type="button" class="ftx-main" data-ftx="guide">Continue</button></div>`);
  const L = COUNTRIES(), paint = () => {
    const q = ($('ftxQ').value || '').trim().toLowerCase();
    const rows = L.filter(x => !q || (x.name + ' ' + x.cur + ' ' + x.c).toLowerCase().includes(q));
    // the chosen country first, so it's never hidden below the fold
    rows.sort((a, b) => (b.c === pick) - (a.c === pick));
    $('ftxList').innerHTML = rows.slice(0, 60).map(x => `<button type="button" class="ftx-row" data-ftxc="${x.c}" aria-pressed="${x.c === pick}"><span>${C.esc(x.name)}</span><small>${C.esc(x.cur)}</small><span class="ftx-tick">${x.c === pick ? I('<path d="M5 12.5l4.5 4.5L19 7.5"/>') : ''}</span></button>`).join('') || '<p class="ftx-sub">No match</p>';
  };
  $('ftxQ').addEventListener('input', paint); paint();
}

// the guide points at the real buttons, wherever they are on this phone
const STEPS = [
  ['#htabs [data-v="hub"]', 'Home', 'Your money at a glance, and what’s coming up.'],
  ['#htabs [data-v="accounts"]', 'Accounts', 'Every bank, card and wallet, with its balance.'],
  ['#hubAdd', 'Add', 'Tap + to add a payment in a few seconds.'],
  ['#htabs [data-v="d-budget"]', 'Budget', 'Plan your month and see what’s left.'],
  ['#htabs [data-v="activity"]', 'Activity', 'Every payment, in one searchable list.'],
  ['#hpill', 'Hide and alerts', 'Hide your amounts in public. The bell shows your alerts.']
];
let step = 0;
function guide(i = 0) {
  step = i; C.show('hub');
  const [, t, d] = STEPS[i], last = i === STEPS.length - 1;
  open(`<div class="ftx-spot" id="ftxSpot" aria-hidden="true"></div><div class="ftx-card" id="ftxCard"><span class="ftx-arrow" id="ftxArrow" aria-hidden="true"></span>
    <h2>${t}</h2><p>${d}</p><div class="ftx-nav"><span>${i + 1} of ${STEPS.length}</span><button type="button" class="ftx-link" data-ftx="done">Skip</button><button type="button" class="ftx-next" data-ftx="next">${last ? 'Done' : 'Next'}</button></div></div>`);
  box.classList.add('ftx-g'); requestAnimationFrame(place); addEventListener('resize', place);
}
function place() {
  const el = document.querySelector(STEPS[step][0]), sp = $('ftxSpot'), cd = $('ftxCard'), ar = $('ftxArrow'); if (!el || !sp) return;
  const r = el.getBoundingClientRect(), pad = 6, vh = innerHeight;
  Object.assign(sp.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
  const below = r.top < vh / 2, ch = cd.offsetHeight;
  cd.style.top = (below ? r.bottom + 18 : r.top - 18 - ch) + 'px';
  ar.style.left = Math.max(18, Math.min(cd.offsetWidth - 36, r.left + r.width / 2 - cd.getBoundingClientRect().left - 9)) + 'px';
  ar.className = 'ftx-arrow ' + (below ? 'up' : 'down');
}
function done() { mark('welcome'); mark('guide'); close(); C.renderAll(); }

document.addEventListener('click', e => {
  const r = e.target.closest('[data-ftxc]'); if (r) { pick = r.dataset.ftxc; const q = $('ftxQ'); q && q.dispatchEvent(new Event('input')); return; }
  const b = e.target.closest('[data-ftx]'); if (!b) return;
  const a = b.dataset.ftx;
  if (a === 'welcome') welcome();
  else if (a === 'country') country();
  else if (a === 'signin') { mark('welcome'); unmark('new'); close(); window.__auth && window.__auth.ask && window.__auth.ask('Sign in to Pocket'); }
  else if (a === 'guide') { if (C.setRegion) C.setRegion(pick); mark('country'); guide(0); }
  else if (a === 'next') { if (step >= STEPS.length - 1) done(); else guide(step + 1); }
  else if (a === 'done') done();
  else if (a === 'replay') { e.preventDefault(); guide(0); }
  else if (a === 'setup-hide') { mark('setup'); paintSetup(); }
  else if (a === 'setup-country') { pick = null; country(); }
  else if (a === 'tip') { mark('tip.' + b.dataset.v); b.closest('.ftx-tip').remove(); }
});

/* ---------- "Set up your Pocket" on Home: each step ticks itself from your data ---------- */
function setupSteps() {
  const S = C.settings, budgets = Object.keys(S.budgets || {}).length || Object.keys((C.dom.family || {}).budgets || {}).length;
  return [
    ['country', 'Choose your country', seen('country') || hasData(), 'setup-country'],
    ['account', 'Add your first account', !!((S.cards || []).length || (C.dom.accounts || []).length || (C.worldBanksNow ? C.worldBanksNow().length : 0) || C.tx.length), 'go:accounts'],
    ['pay', 'Add your first payment', !!(C.tx.length || C.dtx.length || (S.wtx || []).length), 'add'],
    ['budget', 'Set a budget', !!budgets, 'go:d-budget']
  ];
}
function paintSetup() {
  const hub = $('v-hub'); if (!hub) return;
  let el = $('ftxSetup');
  const L = setupSteps(), n = L.filter(x => x[2]).length;
  if (!seen('new') || seen('setup') || n === L.length) { if (el) el.remove(); return; } // a new Pocket's card; yours is already set up
  if (!el) { el = document.createElement('div'); el.id = 'ftxSetup'; el.className = 'card ftx-setup'; const at = hub.querySelector('.hsrow'); at ? at.after(el) : hub.prepend(el); }
  el.innerHTML = `<div class="ftx-sh"><b>Set up your Pocket</b><span>${n} of ${L.length}</span><button type="button" class="ftx-x" data-ftx="setup-hide" aria-label="Hide set-up">${I('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div>
    <div class="ftx-bars" aria-hidden="true">${L.map(x => `<span class="${x[2] ? 'on' : ''}"></span>`).join('')}</div>
    ${L.map(([k, t, ok, act]) => `<button type="button" class="ftx-step${ok ? ' done' : ''}" ${ok ? 'disabled' : ''} data-ftxs="${act}"><span class="ftx-tick${ok ? ' on' : ''}">${ok ? I('<path d="M5 12.5l4.5 4.5L19 7.5"/>') : ''}</span><span>${t}</span>${ok ? '' : I('<path d="M9.5 6l6 6-6 6"/>')}</button>`).join('')}`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ftxs]'); if (!b) return;
  const a = b.dataset.ftxs;
  if (a === 'setup-country') { pick = null; country(); }
  else if (a === 'add') { const f = $('hubAdd'); f && f.click(); }
  else if (a.startsWith('go:')) C.show(a.slice(3));
});
// Home redraws through renderHub (on a change and when shown), so the card follows it
const rh = C.renderHub; if (rh) C.renderHub = (...a) => { const r = rh(...a); paintSetup(); return r; };

/* ---------- one tip the first time each main page opens (a new Pocket only) ---------- */
const TIPS = {
  accounts: ['Your accounts', 'Every bank, card, wallet and pay-later in one list. Tap one to see its payments.'],
  'd-budget': ['Plan the month here', 'Set an amount for each part of your life. Pocket counts what’s left.'],
  activity: ['Every payment', 'Search and filter everything you’ve spent and received, from every account.']
};
C.onShow(v => {
  const T = TIPS[v]; if (!T || !seen('new') || seen('tip.' + v)) return;
  const sec = $('v-' + v); if (!sec || sec.querySelector('.ftx-tip')) return;
  const el = document.createElement('div'); el.className = 'ftx-tip';
  el.innerHTML = `<h2>${T[0]}</h2><p>${T[1]}</p><button type="button" data-ftx="tip" data-v="${v}">Got it</button>`;
  sec.prepend(el);
});

/* ---------- start: a new Pocket on its first open (never once you have data or have signed in) ---------- */
// what decides it is what this phone has saved, not what is on screen: signed out, Pocket shows an empty sample in its place
function start() { if (!seen('welcome') && !hasData() && !C.phoneHadData && !signedIn()) welcome(); paintSetup(); }
if (window.__pocketReady) start(); else addEventListener('pocket:ready', start, { once: true });
C.replayGuide = () => guide(0);
