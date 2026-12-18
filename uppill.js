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
  let timer = null, locked = null;
  // A password-protected PDF met during a batch is held here instead of opening its own password box;
  // the batch then asks once and tries that password on every locked file (any bank, any country).
  const lockedHere = f => { if (!locked) return false; locked.push(f); return true; };
  async function run(p, files, fn, logId) {
    init(p); files = [...files]; if (!files.length) return;
    clearTimeout(timer); p.classList.remove('done', 'err'); p.classList.add('reach');
    await new Promise(r => setTimeout(r, 260));
    p.classList.remove('reach'); p.classList.add('busy');
    const log = document.getElementById(logId); let ok = 0, bad = 0, skipped = 0, lastBad = null;
    const C = window.__core, hold = C && C.stmtBegin ? C.stmtBegin() : null; // one door: preview before anything is saved
    const keep = []; // each statement read: its file unlocked and renamed, offered at the end to save in Files / iCloud
    const pass = async (list, pw) => {
      const again = []; locked = again;
      for (let i = 0; i < list.length; i++) {
        lab(p, list.length > 1 ? `Reading ${i + 1} of ${list.length}` : 'Reading…');
        // Reading happens on the phone with no progress events, so ease towards the end of this file's share
        const a = i / list.length, b = (i + 1) / list.length; let t = 0;
        fill(p, a + .04);
        const tick = setInterval(() => { t += .08; fill(p, a + (b - a) * (1 - Math.exp(-t)) * .9); }, 120);
        const n0 = log ? log.children.length : 0, lk = again.length, had = new Set(C && C.imports ? C.imports() : []);
        if (list.length > 1) { let pp = document.getElementById('progPill'); if (!pp) { pp = document.createElement('div'); pp.id = 'progPill'; pp.className = 'offline-pill'; document.body.appendChild(pp); } pp.hidden = false; pp.textContent = `Reading ${i + 1} of ${list.length}`; }
        try { await fn(list[i], pw); } catch (e) { bad++; }
        await new Promise(r => setTimeout(r, 0)); // let the phone breathe between files
        clearInterval(tick); fill(p, b);
        if (again.length > lk) continue; // locked: waits for the password
        const box = log && log.children.length > n0 ? log.firstElementChild : null;
        if (!box) continue; else if (box.classList.contains('ok') || box.classList.contains('warn')) ok++; else { bad++; box.classList.add('up-failed'); lastBad = box; }
        const imp = C && C.imports && /\.pdf$/i.test(list[i].name) ? C.imports().find(x => !had.has(x)) : null;
        if (imp) try { keep.push(new File([await C.unlockPdf(list[i], pw)], C.stmtFileName(imp), { type: 'application/pdf' })); } catch (e) { /* the import already worked; only the copy is skipped */ }
      }
      locked = null; return again;
    };
    let wait = await pass(files), tries = 0;
    { const pp = document.getElementById('progPill'); if (pp) pp.hidden = true; }
    // one password for every locked file; ask again only for the ones it didn't open
    while (wait.length && C && C.sheet) {
      const n = wait.length, names = wait.slice(0, 3).map(f => f.name).join(', ') + (n > 3 ? ` and ${n - 3} more` : '');
      const v = await C.sheet({ title: tries ? 'Wrong password' : 'Password needed', text: `${tries ? `${n === 1 ? 'This file' : `${n} files`} didn’t open with that password` : `${n === 1 ? 'This PDF is' : `${n} PDFs are`} password-protected`}: ${names}. ${n > 1 && !tries ? 'Enter it once for all of them. ' : ''}It isn’t saved.`, fields: [{ id: 'pw', label: 'PDF password', type: 'password' }], ok: 'Open' });
      if (!v || !v.pw) break;
      p.classList.add('busy'); tries++;
      wait = await pass(wait, v.pw);
      { const pp = document.getElementById('progPill'); if (pp) pp.hidden = true; }
    }
    skipped = wait.length;
    await new Promise(r => setTimeout(r, 250));
    const why = bad ? (lastBad ? lastBad.textContent.replace(/\s+/g, ' ').trim().slice(0, 140) : 'A file couldn’t be read') : skipped ? `${skipped} file${skipped === 1 ? '' : 's'} skipped (no password)` : '';
    if (hold) await C.stmtEnd(hold, why);
    p.classList.remove('busy');
    if (ok && !bad && !skipped) { p.classList.add('done'); lab(p, ok > 1 ? `${ok} uploaded` : 'Uploaded'); p.querySelector('.up-ico').innerHTML = OK; bubbles(p); }
    else if (bad) { p.classList.add('err'); lab(p, ok ? `${bad} didn’t upload – see why below` : 'Didn’t upload – see why below'); if (lastBad) setTimeout(() => lastBad.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300); }
    else if (skipped) { p.classList.add('err'); lab(p, ok ? `${ok} uploaded · ${skipped} skipped` : 'Needs password'); }
    else { fill(p, 0); lab(p, p.dataset.lab); }
    if (keep.length && log) offerSave(log, keep);
    timer = setTimeout(() => { p.classList.remove('done', 'err'); fill(p, 0); lab(p, p.dataset.lab); p.querySelector('.up-ico').innerHTML = UP; }, 2600);
  }
  // One tap hands every statement just read – unlocked, renamed – to the iPhone share sheet (Save to Files → iCloud Drive).
  // The copies live only in this button; nothing is stored in Pocket or uploaded.
  function offerSave(log, files) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost small';
    b.textContent = `Save ${files.length === 1 ? 'statement' : `${files.length} statements`} to Files`;
    b.onclick = async () => {
      if (navigator.canShare && navigator.canShare({ files })) { try { await navigator.share({ files }); } catch (e) { return; } }
      else for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      b.remove();
    };
    log.prepend(b);
  }
  window.upPill = { init, run, locked: lockedHere };
  document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('[data-uppill]').forEach(init));
})();
