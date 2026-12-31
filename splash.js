// Opening screen: shown until Home is drawn from the data on this phone (the 'pocket:ready' event), then it fades out.
// Tap to go straight in. Never longer than 4 s. It also covers the one reload that brings a new build.
(() => {
  const el = document.getElementById('splash');
  // what this phone really did, kept for About › Developer: where the logo's centre landed, and where the launch picture
  // has it (the middle of the screen plus the logo's own place in the opening screen). The two should be the same.
  try { const m = el.querySelector('.sp-mark').getBoundingClientRect(), b = el.getBoundingClientRect();
    localStorage.setItem('sc.splash', JSON.stringify({ at: Date.now(), app: !!navigator.standalone, screen: screen.height, page: innerHeight, box: Math.round(b.height),
      logo: Math.round(m.top + m.height / 2), launch: Math.round(screen.height / 2 + (m.top + m.height / 2 - (b.top + b.height / 2))) })); } catch (e) {}
  let done = false;
  const go = () => { if (done) return; done = true; requestAnimationFrame(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }); };
  el.addEventListener('click', go);
  addEventListener('pocket:ready', go, { once: true });
  setTimeout(go, 4000);
})();
