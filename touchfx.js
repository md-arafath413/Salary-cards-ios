// Pocket's button interactions, made for touch (iPhone has no hover):
// ripple on list rows and secondary buttons, a springy bounce on tab icons, a pressed-in 3D feel on main buttons,
// success morphs ("✓ Added", "✓ Saved") and hold-to-confirm with a liquid fill for anything that deletes data.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Ripple */
  const RIP = '.ghost, .brow, .act-row, .bp-row, .menu button, .wd-acts button, .st-link, .hc-h, .emi-add';
  document.addEventListener('pointerdown', e => {
    if (reduce) return;
    const el = e.target.closest(RIP); if (!el || el.closest('.tabbar,[data-uppill],[data-hold]')) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
    el.classList.add('rip-host');
    const s = document.createElement('span'); s.className = 'rip';
    s.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    el.appendChild(s); setTimeout(() => s.remove(), 650);
  }, { passive: true });
  /* Elastic tab icons */
  document.addEventListener('click', e => {
    const t = e.target.closest('.tabbar button[role=tab], .tabbar .fab'); if (!t || reduce) return;
    t.classList.remove('boing'); void t.offsetWidth; t.classList.add('boing');
  });
  /* Success morph: call fxOk(button, 'Added') */
  window.fxOk = (b, label, ms = 1500) => {
    if (!b) return; if (!b.dataset.okLab) b.dataset.okLab = b.innerHTML;
    b.classList.add('fx-ok'); b.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${label}`;
    clearTimeout(b._okT); b._okT = setTimeout(() => { b.classList.remove('fx-ok'); b.innerHTML = b.dataset.okLab; delete b.dataset.okLab; }, ms);
  };
  /* Hold to confirm (liquid fill): <button data-hold="Hold to delete"> — a normal tap only explains, holding 1.2 s runs it */
  const HOLD = 1200;
  function prepHold(b) {
    if (b.dataset.holdReady) return; b.dataset.holdReady = '1'; b.dataset.holdLab = b.textContent.trim();
    b.innerHTML = `<span class="hold-fill"></span><span class="hold-lab">${b.dataset.holdLab}</span>`;
  }
  document.querySelectorAll('[data-hold]').forEach(prepHold);
  let holdT = null, holdEl = null;
  const lab = (b, t) => { b.querySelector('.hold-lab').textContent = t; };
  const stop = () => { if (!holdEl) return; clearTimeout(holdT); holdEl.classList.remove('holding'); if (!holdEl.classList.contains('held')) lab(holdEl, holdEl.dataset.holdLab); holdEl = null; };
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-hold]'); if (!b) return; prepHold(b);
    holdEl = b; b.classList.add('holding'); lab(b, b.dataset.hold);
    holdT = setTimeout(() => { b.classList.remove('holding'); b.classList.add('held'); lab(b, 'Done'); b.dataset.holdOk = '1'; b.click(); setTimeout(() => { b.classList.remove('held'); lab(b, b.dataset.holdLab); }, 1600); holdEl = null; }, HOLD);
  });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, stop, true));
  document.addEventListener('pointerleave', e => { if (e.target === holdEl) stop(); }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
  // A plain tap never runs the action
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hold]'); if (!b) return;
    if (b.dataset.holdOk) { delete b.dataset.holdOk; return; }
    e.stopImmediatePropagation(); e.preventDefault(); prepHold(b);
    lab(b, b.dataset.hold); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
    setTimeout(() => { if (!b.classList.contains('holding')) lab(b, b.dataset.holdLab); }, 1400);
  }, true);
})();
