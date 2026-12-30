// Before the page draws: the theme you chose, so a dark Pocket never flashes white (moved from index.html, build 226).
// The one place the theme is decided (app.js calls it again when the choice changes). Safari's bar takes the page colour.
window.__pocketTheme=function(){var t='light';try{t=localStorage.getItem('sc.appearance')||'light';}catch(e){}
var d=t==='dark'||(t==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';
var m=document.querySelector('meta[name=theme-color]');if(m)m.content=d?'#000000':'#f3f1ed';return t;};
try{window.__pocketTheme();}catch(e){}
