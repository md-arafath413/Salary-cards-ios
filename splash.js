// Opening screen: shown until Home is drawn from the data on this phone (the 'pocket:ready' event), then it fades out.
// Tap to go straight in. Never longer than 4 s. It also covers the one reload that brings a new build.
(() => {
  const el = document.getElementById('splash');
  // From the Home Screen, iPhone starts the page below the status bar, but its launch picture fills the whole screen:
  // centred in the shorter page, the logo would sit half a status bar lower than on the picture. Move it up by that.
  const bar = navigator.standalone ? screen.height - innerHeight : 0;
  if (bar > 0 && bar < 100) el.style.setProperty('--sp-up', -bar / 2 + 'px');
  let done = false;
  const go = () => { if (done) return; done = true; requestAnimationFrame(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }); };
  el.addEventListener('click', go);
  addEventListener('pocket:ready', go, { once: true });
  setTimeout(go, 4000);
})();
