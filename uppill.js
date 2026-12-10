// Upload pill for statement uploads: reaches up for the file, carries it along a filling track,
// turns green and settles into "Uploaded" with a few bubbles. Pocket's own design (inspired by a pill-style upload button idea).
(() => {
  const UP = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19h14"/></svg>';
  const DOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l4 4v14H7z" fill="currentColor" opacity=".9"/><path d="M14 3v4h4" fill="none" stroke="#fff" stroke-width="1.4"/></svg>';
  const OK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function init(p) {
    if (p.dataset.upready) return; p.dataset.upready = '1';
    p.dataset.lab = p.textContent.trim() || 'Upload';
    p.innerHTML = `<span class="up-fill"></span><span class="up-doc">${DOC}</span><span class="up-ico">${UP}</span><span class="up-lab">${p.dataset.lab}</span>`;
  }
  const lab = (p, t) => { p.querySelector('.up-lab').textContent = t; };
  const fill = (p, f) => { p.style.setProperty('--up', Math.max(0, Math.min(1, f)).toFixed(3)); };
  function bubbles(p) {
    for (let i = 0; i < 6; i++) {
      const b = document.createElement('i'); b.className = 'up-bub';
      b.style.left = (20 + Math.random() * 60) + '%'; b.style.setProperty('--d', (Math.random() * 0.25).toFixed(2) + 's'); b.style.setProperty('--x', ((Math.random() - .5) * 30).toFixed(0) + 'px'); b.style.setProperty('--s', (4 + Math.random() * 5).toFixed(0) + 'px');
      p.appendChild(b); setTimeout(() => b.remove(), 1300);
    }
  }
  let timer = null;
  async function run(p, files, fn, logId) {
    init(p); files = [...files]; if (!files.length) return;
    clearTimeout(timer); p.classList.remove('done', 'err'); p.classList.add('reach');
    await new Promise(r => setTimeout(r, 260));
    p.classList.remove('reach'); p.classList.add('busy');
    const log = document.getElementById(logId); let ok = 0, bad = 0, wait = 0, lastBad = null;
    const C = window.__core, hold = C && C.stmtBegin ? C.stmtBegin() : null; // one door: preview before anything is saved
    for (let i = 0; i < files.length; i++) {
      lab(p, files.length > 1 ? `Reading ${i + 1} of ${files.length}` : 'Reading…');
      // Reading happens on the phone with no progress events, so ease towards the end of this file's share
      const a = i / files.length, b = (i + 1) / files.length; let t = 0;
      fill(p, a + .04);
      const tick = setInterval(() => { t += .08; fill(p, a + (b - a) * (1 - Math.exp(-t)) * .9); }, 120);
      const n0 = log ? log.children.length : 0;
      if (files.length > 1) { let pp = document.getElementById('progPill'); if (!pp) { pp = document.createElement('div'); pp.id = 'progPill'; pp.className = 'offline-pill'; document.body.appendChild(pp); } pp.hidden = false; pp.textContent = `Reading ${i + 1} of ${files.length}`; }
      try { await fn(files[i]); } catch (e) { bad++; }
      await new Promise(r => setTimeout(r, 0)); // let the phone breathe between files
      clearInterval(tick); fill(p, b);
      const box = log && log.children.length > n0 ? log.firstElementChild : null;
      if (!box) wait++; else if (box.classList.contains('ok') || box.classList.contains('warn')) ok++; else { bad++; box.classList.add('up-failed'); lastBad = box; }
    }
    await new Promise(r => setTimeout(r, 250));
    { const pp = document.getElementById('progPill'); if (pp) pp.hidden = true; }
    if (hold) await C.stmtEnd(hold, bad ? (lastBad ? lastBad.textContent.replace(/\s+/g, ' ').trim().slice(0, 140) : 'A file couldn’t be read') : wait ? 'pw' : '');
    p.classList.remove('busy');
    if (ok && !bad) { p.classList.add('done'); lab(p, ok > 1 ? `${ok} uploaded` : 'Uploaded'); p.querySelector('.up-ico').innerHTML = OK; bubbles(p); }
    else if (bad) { p.classList.add('err'); lab(p, ok ? `${bad} didn’t upload – see why below` : 'Didn’t upload – see why below'); if (lastBad) setTimeout(() => lastBad.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300); }
    else { lab(p, 'Needs password'); p.classList.add('err'); }
    timer = setTimeout(() => { p.classList.remove('done', 'err'); fill(p, 0); lab(p, p.dataset.lab); p.querySelector('.up-ico').innerHTML = UP; }, 2600);
  }
  window.upPill = { init, run };
  document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-uppill]').forEach(init));
})();
