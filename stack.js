// ONE card stack for every stack in Pocket (your bank cards on Home, Cards & documents): Apple Wallet-style.
// The front card and up to three tucked behind it; tap a card behind to bring it to the front, tap the front card to open it
// (its details below it, the rest in a pile), tap again to close. Press and hold, then drag down to spread the cards out (and up
// to stack them); with them spread, hold a card and drag it to move it. Each stack is one instance with its own state.
// opts: box() / det() the elements, details(id) the html under an open card, saveOrder(ids) after a move, key (remembers the
// front card), dflt (first front card), onOpen(id, open) after a card opens or closes, look: 'stack' (the front card with up
// to three tucked behind, Home's bank cards), 'list' (every card's top strip showing, one under the other: one tap opens a card,
// hold one to move it) or 'fan' (the list, each card turned a little, like cards in a hand).
const C = window.__core;
const setCls = (el, k, on) => { if (el.classList.contains(k) !== !!on) el.classList.toggle(k, !!on); };
const setSt = (el, k, v) => { if (el.style[k] !== String(v)) el.style[k] = v; };
const RATIO = 1.594; // a bank card and an ID card are the same size (ISO ID-1)
const STRIP = 0.27; // 'list' look: how much of each card shows (its name, number and type), as a part of the card's height
const all = new Map(); // box element → instance, so one set of touch and click listeners serves every stack

function stack(o) {
  const S = { sel: (() => { try { return localStorage.getItem(o.key) || o.dflt || ''; } catch (e) { return o.dflt || ''; } })(), open: false, spread: false, peek: null, dragged: 0 };
  const keep = id => { S.sel = id; try { localStorage.setItem(o.key, id); } catch (e) {} };
  /* ONE layout for the closed stack, the spread and every frame of a drag between them: peek is how far it's spread (0 = stack,
     1 = spread), and each card moves from its place in the stack to its place in the spread, frame by frame, so nothing jumps */
  function layout(animate = true) {
    const box = o.box(), det = o.det(); if (!box || !det) return;
    all.set(box, api);
    const W = box.clientWidth || 360, H = W / RATIO;
    const cards = [...box.querySelectorAll('.wcard')];
    setCls(box, 'noanim', !animate); setCls(box, 'open', S.open);
    if (!cards.some(el => el.dataset.wid === S.sel) && cards[0]) S.sel = cards[0].dataset.wid;
    if (S.open && !cards.some(el => el.dataset.wid === S.sel)) S.open = false;
    if (!S.open && (o.look === 'list' || o.look === 'fan')) { // every strip showing, the last card whole (the fan: each turned a little)
      setCls(det, 'on', false); const gap = Math.round(H * STRIP), n = cards.length, fan = o.look === 'fan';
      cards.forEach((el, k) => {
        const a = fan && n > 1 ? Math.max(-7, Math.min(7, (k - (n - 1) / 2) * 2.4)) : 0, sc = fan && n > 1 ? 0.92 + 0.08 * k / (n - 1) : 1;
        setSt(el, 'transform', `translateY(${k * gap}px)${a ? ` rotate(${Math.round(a * 10) / 10}deg)` : ''}${sc < 1 ? ` scale(${Math.round(sc * 1000) / 1000})` : ''}`); el.style.setProperty('--sc', 1); setSt(el, 'zIndex', k + 1); setSt(el, 'opacity', 1);
        setCls(el, 'sel', false); setCls(el, 'back', false); setCls(el, 'pile', false); if (el.getAttribute('aria-expanded') !== 'false') el.setAttribute('aria-expanded', 'false');
        const no = el.querySelector('.pf-no'); if (no) delete no.dataset.more;
      });
      setSt(box, 'height', Math.round((cards.length - 1) * gap + H + (fan ? 14 : 0)) + 'px');
    } else if (!S.open) {
      setCls(det, 'on', false);
      const t = S.peek != null ? S.peek : S.spread ? 1 : 0;
      const back = cards.filter(el => el.dataset.wid !== S.sel), nb = Math.min(3, back.length), Sx = Math.round(W * 0.115);
      const order = [...back].reverse().concat(cards.filter(el => el.dataset.wid === S.sel)), gap = H + 12, n = order.length;
      order.forEach((el, k) => {
        const d = n - 1 - k, vis = d <= nb, sel = d === 0; // d: how far behind the front card
        const y0 = vis ? (nb - d) * Sx : nb * Sx, s0 = sel ? 1 : vis ? 1 - 0.06 * d : 0.8, o0 = vis ? 1 : 0;
        const y = y0 + (cards.indexOf(el) * gap - y0) * t, sc = s0 + (1 - s0) * t, op = o0 + (1 - o0) * t;
        setSt(el, 'transform', `translateY(${Math.round(y * 10) / 10}px)${sc < 1 ? ` scale(${Math.round(sc * 1000) / 1000})` : ''}`);
        el.style.setProperty('--sc', Math.round(sc * 1000) / 1000); // the strip above undoes the card's shrink: every logo the same height
        setSt(el, 'zIndex', sel ? 20 : vis ? 10 - d : 1); setSt(el, 'opacity', Math.round(op * 1000) / 1000);
        setCls(el, 'sel', sel && t === 0); setCls(el, 'back', !sel && t === 0); setCls(el, 'pile', false);
        if (el.getAttribute('aria-expanded') !== 'false') el.setAttribute('aria-expanded', 'false');
      });
      // how many more are tucked away: a small chip after the top card's number, so it never covers a logo
      const more = back.length > 3 && t === 0 ? '+' + (back.length - 3) : '';
      order.forEach((el, k) => { const v = n - 1 - k === nb ? more : '', no = el.querySelector('.pf-no'); if (no && (no.dataset.more || '') !== v) { if (v) no.dataset.more = v; else delete no.dataset.more; } });
      setSt(box, 'height', Math.round(nb * Sx + H + ((n - 1) * gap - nb * Sx) * t) + 'px');
    } else {
      det.innerHTML = o.details(S.sel); det.style.top = (H + 14) + 'px'; setCls(det, 'on', true);
      const pileTop = H + 14 + det.offsetHeight + 16; let j = 0;
      cards.forEach(el => { const no = el.querySelector('.pf-no'); if (no) delete no.dataset.more; });
      cards.forEach(el => {
        el.style.opacity = 1; setCls(el, 'back', false);
        if (el.dataset.wid === S.sel) { el.style.transform = 'translateY(0)'; el.style.zIndex = 60; setCls(el, 'sel', true); setCls(el, 'pile', false); el.setAttribute('aria-expanded', 'true'); }
        else { el.style.transform = `translateY(${pileTop + j * 12}px) scale(.94)`; el.style.zIndex = 10 + j; setCls(el, 'pile', true); setCls(el, 'sel', false); el.setAttribute('aria-expanded', 'false'); j++; }
      });
      box.style.height = (pileTop + Math.max(0, j - 1) * 12 + 58) + 'px';
    }
    if (!animate) requestAnimationFrame(() => setCls(box, 'noanim', false));
  }
  function tap(id, card) {
    if (Date.now() - S.dragged < 400) return; // the end of a drag isn't a tap
    // spread out: tapping a card stacks them all again, with that card in front (hold a card to move it instead)
    if (S.spread && !S.open) { keep(id); S.spread = false; layout(true); return; }
    // a card tucked behind comes to the front first; the front card opens
    if (!S.open && card.classList.contains('back')) { keep(id); layout(true); return; }
    if (!S.open) { S.open = true; keep(id); } else { S.open = false; S.spread = false; } // tapping the open card or the pile puts the cards back
    layout(true);
    if (o.onOpen) o.onOpen(S.sel, S.open);
    if (S.open) setTimeout(() => { const b = o.box(); const r = b && b.getBoundingClientRect(); if (r && r.top < 0) scrollBy({ top: r.top - 12, behavior: 'smooth' }); }, 50);
  }
  const api = { layout, tap, S, o, get sel() { return S.sel; }, set sel(v) { keep(v); }, get open() { return S.open; },
    close() { if (S.open || S.spread) { S.open = false; S.spread = false; layout(true); if (o.onOpen) o.onOpen(S.sel, false); } } };
  return api;
}

// Every card stack: press and hold, then drag down to spread the cards out, up to stack them again.
// The cards follow your finger frame by frame (one layout per frame, nothing rebuilt), and let go they settle open or closed.
{
  let hold = null, y0 = 0, t0 = 0, on = null, frame = 0, want = 0;
  let mv = null; // with the cards spread: { st, el, i0, to, gap, els } — the card being moved
  const of = el => { const b = el && el.closest('.wstack'); return b ? all.get(b) : null; };
  const moveTo = dy => {
    const { el, i0, gap, els } = mv; mv.to = Math.max(0, Math.min(els.length - 1, i0 + Math.round(dy / gap)));
    els.forEach((x, k) => { const sh = x === el ? dy : k > i0 && k <= mv.to ? -gap : k < i0 && k >= mv.to ? gap : 0; setSt(x, 'transform', `translateY(${Math.round(k * gap + sh)}px)`); });
  };
  document.addEventListener('touchstart', e => {
    const c = e.target.closest('.wstack .wcard'), st = of(c); if (!c || !st || st.S.open) return;
    const box = st.o.box(); y0 = e.touches[0].clientY; clearTimeout(hold);
    if (st.S.spread || st.o.look === 'list' || st.o.look === 'fan') { // spread out (or the list look): hold to pick a card up and move it
      if (!st.o.saveOrder) return;
      hold = setTimeout(() => {
        const els = [...box.querySelectorAll('.wcard')], W = box.clientWidth || 360;
        mv = { st, el: c, i0: els.indexOf(c), to: els.indexOf(c), gap: st.o.look === 'list' || st.o.look === 'fan' ? Math.round(W / RATIO * STRIP) : W / RATIO + 12, els };
        box.classList.add('drag', 'moving'); setSt(c, 'zIndex', 50); c.classList.add('lift'); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {}
      }, 320);
      return;
    }
    hold = setTimeout(() => { on = st; t0 = 0; box.classList.add('drag'); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {} }, 280);
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (mv) { e.preventDefault(); const dy = e.touches[0].clientY - y0; if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (mv) moveTo(dy); }); return; }
    if (!on) { if (hold && Math.abs(e.touches[0].clientY - y0) > 8) { clearTimeout(hold); hold = null; } return; }
    e.preventDefault(); const range = (on.o.box().clientWidth || 360) / RATIO * 1.6; // how far you drag for a full spread
    want = Math.max(0, Math.min(1, t0 + (e.touches[0].clientY - y0) / range));
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (!on) return; on.S.peek = want; on.layout(true); });
  }, { passive: false });
  const end = () => {
    clearTimeout(hold); hold = null;
    if (mv) {
      const { st, el, i0, to, els } = mv; mv = null; cancelAnimationFrame(frame); frame = 0; el.classList.remove('lift'); st.o.box().classList.remove('drag', 'moving'); st.S.dragged = Date.now();
      if (to !== i0) { const ids = els.map(x => x.dataset.wid); ids.splice(to, 0, ids.splice(i0, 1)[0]); st.o.saveOrder(ids); } else st.layout(true);
      return;
    }
    if (!on) return; const st = on; on = null; cancelAnimationFrame(frame); frame = 0; st.o.box().classList.remove('drag');
    st.S.spread = (st.S.peek != null ? st.S.peek : t0) > 0.5; st.S.peek = null; st.S.dragged = Date.now(); st.layout(true);
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.wstack')) e.preventDefault(); });
  document.addEventListener('click', e => { const card = e.target.closest('.wstack .wcard'), st = of(card); if (card && st) st.tap(card.dataset.wid, card); });
  addEventListener('resize', () => { for (const [b, st] of all) if (b.isConnected) st.layout(false); });
}
C.ui.stack = stack;
