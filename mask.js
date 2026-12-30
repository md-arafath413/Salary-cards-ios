// Table labels and the hidden card / account endings, applied to the whole page (moved from index.html, build 226).
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
/* hide the ending card / account number (••1234) everywhere it is shown, except on the card face itself (.pf-no) and an account page's own number line (.acno) */
(function(){var re=/\s*\u2022{2,4}\s?\d{3,4}\b/g,skip='#aiList,.iban,.acno,.pf-no,script,style,textarea,input,[contenteditable]';
function fix(n){if(n.nodeType===3){var v=n.nodeValue;if(v&&v.indexOf('\u2022\u2022')>-1&&/\u2022\s?\d/.test(v)){var p=n.parentElement;if(p&&p.closest(skip))return;var w=v.replace(re,'');if(w!==v)n.nodeValue=w;}return;}
if(n.nodeType===1){if(n.matches&&n.matches(skip))return;var t=document.createTreeWalker(n,4),x;while(x=t.nextNode())fix(x);}}
new MutationObserver(function(ms){for(var m of ms){if(m.type==='characterData')fix(m.target);else m.addedNodes.forEach(fix);}}).observe(document.documentElement,{childList:true,subtree:true,characterData:true});
document.addEventListener('DOMContentLoaded',function(){fix(document.body)});})();
