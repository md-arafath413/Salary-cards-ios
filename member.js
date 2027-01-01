/* Pocket · Family member's phone (plan: claude/pocket-family-members-plan.md).
   A member signs in with the username and password set in the owner's Pocket, sees the family budget the owner's
   Pocket publishes (read-only), and adds, changes or removes their own expenses in the parts open to them.
   firestore.rules enforces all of it; this page only offers what the rules allow. */
import { firebaseConfig, memberDomain } from './firebase-config.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const r2 = v => Math.round(v * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// a member's sign-in address: never mailed, only a name Firebase accepts (a real domain, so its email check passes)

/* ---------- words: English and Tamil ---------- */
const T = {
  en: { signIn: 'Sign in', user: 'Username', pw: 'Password', hello: 'Hello', budget: 'Family budget', left: 'left', usedOf: (a, b) => `${a} used of ${b}`,
    add: 'Add expense', change: 'Change expense', rent: 'Rent came in', rentHeld: 'Rent · cash with you', rentText: 'The cash you received for the house. It stays with you until it is used.', amount: 'Amount', part: 'For', what: 'What was it?', date: 'Date', paid: 'Paid with', cash: 'Cash', bank: 'Bank',
    save: 'Save', cancel: 'Cancel', remove: 'Remove', removeQ: 'Remove this expense?', given: 'Given', spent: 'Spent', inHand: 'In hand', parts: 'Parts',
    wait: 'Waiting for the money to be given', mine: 'My expenses this month', none: 'Nothing added yet.', out: 'Sign out', yours: 'You can add',
    bad: 'Wrong username or password.', paused: 'Your access is paused. Ask the family admin.', alone: 'This login isn’t part of a family.',
    noView: 'The budget shows here once the family admin’s Pocket shares it.', fail: 'Couldn’t save. Check the connection and try again.',
    needAmt: 'Enter an amount.', needPart: 'Pick what it was for.', pending: 'Not counted yet', of: (a, b) => `${a} of ${b}`, noAdd: 'Nothing is open for your expenses yet.', offline: 'No connection.' },
  ta: { signIn: 'உள்நுழை', user: 'பயனர் பெயர்', pw: 'கடவுச்சொல்', hello: 'வணக்கம்', budget: 'குடும்ப பட்ஜெட்', left: 'மீதம்', usedOf: (a, b) => `${b} இல் ${a} செலவு`,
    add: 'செலவு சேர்', change: 'செலவை மாற்று', rent: 'வாடகை வந்தது', rentHeld: 'வாடகை · உங்களிடம் உள்ள பணம்', rentText: 'வீட்டு வாடகையாக நீங்கள் பெற்ற பணம். அது பயன்படும் வரை உங்களிடம் இருக்கும்.', amount: 'தொகை', part: 'எதற்கு', what: 'என்ன செலவு?', date: 'தேதி', paid: 'எப்படி செலுத்தியது', cash: 'ரொக்கம்', bank: 'வங்கி',
    save: 'சேமி', cancel: 'ரத்து', remove: 'நீக்கு', removeQ: 'இந்த செலவை நீக்கவா?', given: 'கொடுத்தது', spent: 'செலவு', inHand: 'கையில்', parts: 'பிரிவுகள்',
    wait: 'பணம் கொடுக்கப்படும் வரை காத்திருக்கிறது', mine: 'இந்த மாதம் என் செலவுகள்', none: 'இன்னும் எதுவும் சேர்க்கவில்லை.', out: 'வெளியேறு', yours: 'நீங்கள் சேர்க்கலாம்',
    bad: 'பயனர் பெயர் அல்லது கடவுச்சொல் தவறு.', paused: 'உங்கள் அணுகல் நிறுத்தப்பட்டுள்ளது. குடும்ப நிர்வாகியிடம் கேளுங்கள்.', alone: 'இந்த உள்நுழைவு எந்த குடும்பத்துடனும் இணைக்கப்படவில்லை.',
    noView: 'குடும்ப நிர்வாகியின் Pocket பகிர்ந்ததும் பட்ஜெட் இங்கே தெரியும்.', fail: 'சேமிக்க முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலவும்.',
    needAmt: 'தொகையை உள்ளிடவும்.', needPart: 'எதற்கான செலவு என்று தேர்வு செய்யவும்.', pending: 'இன்னும் கணக்கில் சேரவில்லை', of: (a, b) => `${b} இல் ${a}`, noAdd: 'உங்கள் செலவுகளுக்கு இன்னும் எதுவும் திறக்கப்படவில்லை.', offline: 'இணைப்பு இல்லை.' } };
const stored = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
let lang = stored('pm.lang') || 'en';
const t = k => (T[lang] || T.en)[k];

/* ---------- the shared family space (the test page gives its own: window.__memberApi) ---------- */
async function firebaseApi() {
  const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
  const [app, A, F] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const fb = app.initializeApp(firebaseConfig), auth = A.getAuth(fb), db = F.getFirestore(fb), ref = p => F.doc(db, ...p.split('/'));
  const ms = d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v && v.toMillis ? v.toMillis() : v]));
  return {
    onUser: cb => A.onAuthStateChanged(auth, u => cb(u ? u.uid : null)),
    signIn: (u, p) => A.signInWithEmailAndPassword(auth, `${u}@${memberDomain}`, p),
    signOut: () => A.signOut(auth),
    get: async p => { const s = await F.getDoc(ref(p)); return s.exists() ? ms(s.data()) : null; },
    watch: (p, cb, bad) => F.onSnapshot(ref(p), s => cb(s.exists() ? ms(s.data()) : null), bad),
    watchAll: (p, cb, bad) => F.onSnapshot(F.collection(db, ...p.split('/')), q => cb(q.docs.map(x => ({ id: x.id, ...ms(x.data()) }))), bad),
    create: (p, d) => F.setDoc(ref(p), { ...d, at: F.serverTimestamp() }), // the rules check the time is the server's
    update: (p, d) => F.updateDoc(ref(p), d) };
}

/* ---------- state ---------- */
let api = null, me = null, fid = null, member = null, view = null, entries = [], state = 'load', stops = [];
// the owner's number style (Currency & Format) comes with the view; the default is the currency's own way
const money = v => { const n = view && view.num, cur = (view && view.cur) || ''; return `${cur} ${Number(Math.abs(v) || 0).toLocaleString(n === 'intl' ? 'en-US' : n === 'in' ? 'en-IN' : cur === 'AED' ? 'en-US' : 'en-IN', { maximumFractionDigits: 2 })}`.trim(); };
const monthName = m => new Date(m + '-01T00:00:00').toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-GB', { month: 'long', year: 'numeric' });
const mine = () => entries.filter(e => e.by === me && !e.deleted && view && String(e.date).slice(0, 7) === view.m).sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0));
// a part the member may add to: switched on for them, and open (money given, tracking on)
const canAdd = () => view ? view.parts.filter(p => (member.parts || []).includes(p.id) && view.open.includes(p.id)) : [];
const partName = id => ((view && view.parts.find(p => p.id === id)) || {}).name || '';
// their own expenses the owner's Pocket hasn't counted yet are added on this phone, so the figures move at once
const extra = id => mine().filter(e => e.cat === id && !(view.counted || []).includes(e.id)).reduce((s, e) => s + e.amt, 0);

function stopAll() { for (const f of stops) try { f(); } catch (e) {} stops = []; }
async function start(uid) {
  stopAll(); me = uid; fid = member = view = null; entries = [];
  if (!uid) { state = 'signin'; return paint(); }
  state = 'load'; paint();
  try { fid = ((await api.get(`memberOf/${uid}`)) || {}).fid; } catch (e) { fid = null; }
  if (!fid) { state = 'alone'; return paint(); }
  const denied = () => { state = 'paused'; paint(); };
  stops.push(api.watch(`families/${fid}/members/${uid}`, d => {
    member = d; if (!d) { state = 'alone'; return paint(); }
    if (d.blocked) return denied();
    if (d.lang && !stored('pm.lang.set')) lang = d.lang;
    if (state !== 'home') { state = 'home'; watchFamily(); } paint();
  }, denied));
}
function watchFamily() {
  const denied = () => { state = 'paused'; paint(); };
  stops.push(api.watch(`families/${fid}/view/budget`, d => { view = d; paint(); }, denied));
  stops.push(api.watchAll(`families/${fid}/entries`, L => { entries = L; paint(); }, denied));
}

/* ---------- screens ---------- */
const langSw = () => `<div class="lang" role="group" aria-label="Language"><button type="button" data-lang="en" aria-pressed="${lang === 'en'}">English</button><button type="button" data-lang="ta" aria-pressed="${lang === 'ta'}">தமிழ்</button></div>`;
function paint() {
  document.documentElement.lang = lang;
  const app = $('app'), add = document.querySelector('.add'); if (add) add.remove();
  if (state === 'load') { app.innerHTML = '<p class="center sub">…</p>'; return; }
  if (state === 'signin') {
    app.innerHTML = `<div class="top"><span></span>${langSw()}</div><img class="logo" src="icon-192.png" alt=""><h1 style="text-align:center">Pocket · ${esc(t('budget'))}</h1>
      <form id="signin" class="card" autocomplete="on"><label for="mu">${esc(t('user'))}</label><input id="mu" autocomplete="username" autocapitalize="none" spellcheck="false" required>
      <label for="mp">${esc(t('pw'))}</label><input id="mp" type="password" autocomplete="current-password" required>
      <p class="err" id="merr"></p><button class="primary" type="submit">${esc(t('signIn'))}</button></form>`;
    return;
  }
  if (state === 'paused' || state === 'alone') {
    app.innerHTML = `<div class="top"><span></span>${langSw()}</div><div class="card center"><p>${esc(t(state === 'paused' ? 'paused' : 'alone'))}</p><button type="button" class="ghost" data-out>${esc(t('out'))}</button></div>`;
    return;
  }
  const name = (member && member.name) || '';
  const head = `<div class="top"><span class="sub">${esc(t('hello'))}</span>${langSw()}</div><h1>${esc(name)}</h1>`;
  if (!view) { app.innerHTML = head + `<div class="card"><p class="sub">${esc(t('noView'))}</p></div>` + `<p style="text-align:center"><button type="button" class="ghost" data-out>${esc(t('out'))}</button></p>`; return; }
  const plus = view.parts.reduce((s, p) => s + extra(p.id), 0), used = r2(view.used + plus), left = r2(view.toSpend - used);
  const open = canAdd(), M = mine();
  const parts = view.parts.map(p => {
    const sp = r2(p.spent + extra(p.id)), allowed = (member.parts || []).includes(p.id), isOpen = view.open.includes(p.id);
    const line = allowed && !isOpen ? `<span class="wait">${esc(t('wait'))}</span>`
      : p.track ? `${esc(t('given'))} ${money(p.given)} · ${esc(t('spent'))} ${money(sp)} · ${esc(t('inHand'))} ${money(Math.max(0, p.given - sp))}`
      : esc(t('of')(money(p.given + p.direct), money(p.toSpend)));
    return `<div class="row"><span><b>${esc(p.name)}${allowed && isOpen ? `<span class="tag">${esc(t('yours'))}</span>` : ''}</b><span class="sub">${line}</span></span><span class="amt">${money(p.toSpend)}</span></div>`;
  }).join('');
  const rows = M.map(e => `<button type="button" class="row" data-e="${esc(e.id)}"><span><b>${esc(e.kind === 'rent' ? t('rentHeld') : e.note || partName(e.cat))}</b><span class="sub">${esc(new Date(e.date + 'T00:00:00').toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-GB', { day: 'numeric', month: 'short' }))} · ${esc(partName(e.cat))}${(view.counted || []).includes(e.id) ? '' : ' · ' + esc(t('pending'))}</span></span><span class="amt">−${money(e.amt)}</span></button>`).join('');
  app.innerHTML = head + `<div class="hero"><div class="lab">${esc(t('budget'))} · ${esc(monthName(view.m))}</div><div class="big${left < 0 ? ' neg' : ''}">${left < 0 ? '−' : ''}${money(left)} <span class="sub">${esc(t('left'))}</span></div>
    <div class="sub">${esc(t('usedOf')(money(used), money(view.toSpend)))}</div><div class="bar"><i style="width:${Math.min(100, view.toSpend ? used / view.toSpend * 100 : 0)}%"></i></div></div>
    <h2>${esc(t('mine'))}</h2><div class="card list">${rows || `<p class="sub">${esc(open.length ? t('none') : t('noAdd'))}</p>`}</div>
    <h2>${esc(t('parts'))}</h2><div class="card list">${parts}</div>
    <p style="text-align:center;margin-top:22px"><button type="button" class="ghost" data-out>${esc(t('out'))}</button></p>`;
  const btns = [open.length ? `<button type="button" data-add>${esc(t('add'))}</button>` : '', member.rent ? `<button type="button" data-rent>${esc(t('rent'))}</button>` : ''].filter(Boolean);
  if (btns.length) document.body.insertAdjacentHTML('beforeend', `<div class="add">${btns.join('')}</div>`);
}

/* ---------- add, change, remove ---------- */
function rentSheet(e) {
  const d = $('dlg');
  d.innerHTML = `<form method="dialog" id="ef"><h3>${esc(t('rent'))}</h3><p class="sub">${esc(t('rentText'))}</p>
    <label for="ea">${esc(t('amount'))} · ${esc(view.cur)}</label><input id="ea" inputmode="decimal" value="${e ? e.amt : ''}" autocomplete="off">
    <label for="ed">${esc(t('date'))}</label><input id="ed" type="date" value="${esc(e ? e.date : todayIso())}" min="${view.m}-01" max="${view.m}-31">
    <p class="err" id="eerr"></p>
    <div class="btns"><button class="primary" value="ok">${esc(t('save'))}</button><button class="ghost" value="cancel" formnovalidate>${esc(t('cancel'))}</button></div>
    ${e ? `<p style="text-align:center"><button type="button" class="ghost danger" data-del="${esc(e.id)}">${esc(t('remove'))}</button></p>` : ''}</form>`;
  d.showModal(); setTimeout(() => $('ea').focus(), 60);
  $('ef').onsubmit = async ev => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const amt = r2(parseFloat(String($('ea').value).replace(/,/g, '')) || 0), date = $('ed').value || todayIso();
    if (!(amt > 0 && amt < 1e7)) return ($('eerr').textContent = t('needAmt'));
    const rec = { kind: 'rent', amt, cat: '', note: '', method: 'cash', date };
    try {
      if (e) await api.update(`families/${fid}/entries/${e.id}`, rec);
      else { const id = 'me' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await api.create(`families/${fid}/entries/${id}`, { id, ...rec, by: me }); }
      d.close();
    } catch (er) { $('eerr').textContent = navigator.onLine === false ? t('offline') : t('fail'); }
  };
}
function sheet(e) {
  if (e && e.kind === 'rent') return rentSheet(e);
  const open = canAdd(), d = $('dlg');
  const parts = e && !open.some(p => p.id === e.cat) ? [...open, { id: e.cat, name: partName(e.cat) }] : open;
  d.innerHTML = `<form method="dialog" id="ef"><h3>${esc(t(e ? 'change' : 'add'))}</h3>
    <label for="ea">${esc(t('amount'))} · ${esc(view.cur)}</label><input id="ea" inputmode="decimal" value="${e ? e.amt : ''}" autocomplete="off">
    <label for="ep">${esc(t('part'))}</label><select id="ep">${parts.map(p => `<option value="${esc(p.id)}" ${e && e.cat === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <label for="en">${esc(t('what'))}</label><input id="en" maxlength="200" value="${esc(e ? e.note : '')}">
    <label for="ed">${esc(t('date'))}</label><input id="ed" type="date" value="${esc(e ? e.date : todayIso())}" min="${view.m}-01" max="${view.m}-31">
    <label for="em">${esc(t('paid'))}</label><select id="em"><option value="cash">${esc(t('cash'))}</option><option value="bank" ${e && e.method === 'bank' ? 'selected' : ''}>${esc(t('bank'))}</option></select>
    <p class="err" id="eerr"></p>
    <div class="btns"><button class="primary" value="ok">${esc(t('save'))}</button><button class="ghost" value="cancel" formnovalidate>${esc(t('cancel'))}</button></div>
    ${e ? `<p style="text-align:center"><button type="button" class="ghost danger" data-del="${esc(e.id)}">${esc(t('remove'))}</button></p>` : ''}</form>`;
  d.showModal(); setTimeout(() => $('ea').focus(), 60);
  $('ef').onsubmit = async ev => {
    if (ev.submitter && ev.submitter.value === 'cancel') return;
    ev.preventDefault();
    const amt = r2(parseFloat(String($('ea').value).replace(/,/g, '')) || 0), cat = $('ep').value, date = $('ed').value || todayIso();
    if (!(amt > 0 && amt < 1e7)) return ($('eerr').textContent = t('needAmt'));
    if (!cat) return ($('eerr').textContent = t('needPart'));
    const rec = { kind: 'expense', amt, cat, note: $('en').value.trim().slice(0, 200), method: $('em').value === 'bank' ? 'bank' : 'cash', date };
    try {
      if (e) await api.update(`families/${fid}/entries/${e.id}`, rec);
      else { const id = 'me' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await api.create(`families/${fid}/entries/${id}`, { id, ...rec, by: me }); }
      d.close();
    } catch (er) { $('eerr').textContent = navigator.onLine === false ? t('offline') : t('fail'); }
  };
}

document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-lang],[data-out],[data-add],[data-rent],[data-e],[data-del]'); if (!b) return;
  if (b.dataset.lang) { lang = b.dataset.lang; try { localStorage.setItem('pm.lang', lang); localStorage.setItem('pm.lang.set', '1'); } catch (e) {} return paint(); }
  if ('out' in b.dataset) { stopAll(); return api.signOut(); }
  if ('add' in b.dataset) return sheet(null);
  if ('rent' in b.dataset) return rentSheet(null);
  if (b.dataset.e) { const e = mine().find(x => x.id === b.dataset.e); if (e) sheet(e); return; }
  if (b.dataset.del) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = t('removeQ'); return; } // a second tap removes
    try { await api.update(`families/${fid}/entries/${b.dataset.del}`, { deleted: true }); $('dlg').close(); } catch (er) { $('eerr').textContent = t('fail'); }
  }
});
document.addEventListener('submit', async ev => {
  if (ev.target.id !== 'signin') return; ev.preventDefault();
  const u = $('mu').value.trim().toLowerCase(), p = $('mp').value; $('merr').textContent = '';
  try { await api.signIn(u, p); } catch (er) { $('merr').textContent = /network/.test(er.code || '') ? t('offline') : t('bad'); }
});

api = window.__memberApi || await firebaseApi().catch(() => null);
if (!api) { $('app').innerHTML = `<p class="center sub">${esc(t('offline'))}</p>`; }
else api.onUser(start);
