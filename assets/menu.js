// Fills the panels and the phone bar, and runs both. Behaviour follows the two Unify menu files.
const home = document.body.dataset.page === 'home', at = (h) => (home ? '' : 'index.html') + h, top = document.querySelector('.top'), nav = top.querySelector('.nav');
const OUT = [['GitHub', 'https://github.com/alxdofficial'], ['LinkedIn', 'https://www.linkedin.com/in/alexdingzihan']];
const list = (a) => `<ul>${a.map(([t, h]) => `<li><a href="${h}"${/^https?:/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${t}</a></li>`).join('')}</ul>`;
const col = (cls, title, body) => `<div class="${cls}"><div class="eyebrow">${title}</div>${body}</div>`;
const PANELS = {
  about: col('lead', 'About', list([['About me', at('#about')], ['Write to me', at('#write')]])) + col('', 'Elsewhere', list(OUT)) + col('', 'Now', `<p>PhD student in computer science at HKUST. Based in Hong Kong + Vancouver.</p><a class="cta" href="alex-ding-cv.pdf" target="_blank" rel="noopener">Read the CV</a>`),
};
nav.insertAdjacentHTML('afterend', `<div class="floor"></div><div class="aura"></div><div class="mega">${Object.entries(PANELS).map(([k, h]) => `<div class="panel" id="panel-${k}" hidden>${h}</div>`).join('')}</div>`);

const aura = top.querySelector('.aura'), mega = top.querySelector('.mega'), links = [...nav.querySelectorAll('[data-menu]')];
let open = null, timer = 0;
function set(key) {
  clearTimeout(timer); open = key; const link = links.find((l) => l.dataset.menu === key);
  links.forEach((l) => { l.toggleAttribute('data-open', l === link); if (l.hasAttribute('aria-expanded')) l.setAttribute('aria-expanded', String(l === link)); });
  if (!link) { top.removeAttribute('data-open'); aura.style.setProperty('--ax', '50%'); aura.style.setProperty('--glow-strength', '.62'); return; }
  for (const p of mega.children) p.hidden = p.id !== 'panel-' + key;
  top.style.setProperty('--panel-h', mega.querySelector('.panel:not([hidden])').offsetHeight + 'px'); top.setAttribute('data-open', '');
  // The darkest part of the shade sits under the label that is open.
  const r = link.getBoundingClientRect(); aura.style.setProperty('--ax', (r.left + r.width / 2) / innerWidth * 100 + '%'); aura.style.setProperty('--glow-strength', '1');
}
const later = () => { clearTimeout(timer); timer = setTimeout(() => set(null), 140); };
nav.querySelectorAll('li a').forEach((l) => {
  const key = PANELS[l.dataset.menu] ? l.dataset.menu : null; let touch = false;
  if (key) { l.setAttribute('aria-expanded', 'false'); l.setAttribute('aria-controls', 'panel-' + key); }
  l.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') set(key); });
  l.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; });
  l.addEventListener('click', (e) => { if (touch && key && open !== key) { e.preventDefault(); set(key); } else set(null); touch = false; });
  l.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && key) { e.preventDefault(); set(key); mega.querySelector('.panel:not([hidden]) a').focus(); } });
});
// The darkest point of the shade follows the mouse across the bar and the open panel, easing after it (--ax, 160ms);
// on leave it settles back under the open label, or to the centre when nothing is open.
const follow = (e) => { if (e.pointerType !== 'mouse') return; aura.style.setProperty('--ax', e.clientX / innerWidth * 100 + '%'); aura.style.setProperty('--glow-strength', '1'); };
nav.addEventListener('pointermove', follow); mega.addEventListener('pointermove', follow);
nav.addEventListener('pointerleave', later); mega.addEventListener('pointerleave', later); mega.addEventListener('pointerenter', () => clearTimeout(timer));
mega.addEventListener('click', (e) => e.target.closest('a') && set(null));
mega.addEventListener('focusout', (e) => { if (e.relatedTarget && !mega.contains(e.relatedTarget)) set(null); });

/* Phone bar */
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = { mail: '<path d="M3 5h18v14H3z"/><path d="m3 6 9 7 9-7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', page: '<path d="M6 3h9l4 4v14H6z"/><path d="M10 12h5M10 16h5"/>' };
// Safari on iPhone lets the page show through under its floating bar; Chrome there does not (see .ledge in menu.css).
const under = /iPhone|iPod/.test(navigator.userAgent) && !/CriOS/.test(navigator.userAgent);
const ROWS = [['user', 'About', at('#about')], ['page', 'CV', 'alex-ding-cv.pdf'], ['mail', 'Email me', at('#write')]];
top.insertAdjacentHTML('beforeend', `${under ? '<div class="sink" aria-hidden="true"></div><div class="ledge" aria-hidden="true"></div>' : ''}<nav class="rail" aria-label="Main, phone"><div class="plate"></div><div class="shade"></div><div class="veil"></div><ul class="column" id="column">${ROWS.map(([i, t, h]) => `<li><a href="${h}"${/pdf$/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${I(ICON[i])}<span>${t}</span></a></li>`).join('')}</ul><div class="keys"><button type="button" aria-label="Menu" aria-expanded="false" aria-controls="column"><span class="burger"><i></i><i></i><i></i></span></button></div></nav>`);
const rail = top.querySelector('.rail'), burger = rail.querySelector('button'), column = rail.querySelector('.column');
function tap(on) {
  if (on) {
    // Measure the column and size the plume so every row sits in its near-black core (the inner ~40%).
    const h = column.scrollHeight; let w = 0; column.querySelectorAll('a').forEach((a) => { w = Math.max(w, a.lastElementChild.getBoundingClientRect().right - a.firstElementChild.getBoundingClientRect().left); });
    rail.style.setProperty('--col-h', h + 'px'); rail.toggleAttribute('data-tall', h > innerHeight - 90);
    rail.style.setProperty('--veil-rx', Math.round(Math.min(innerWidth * .98, Math.max(270, w * 2.7))) + 'px'); rail.style.setProperty('--veil-ry', Math.round(Math.max(360, (h + 26) * 2.6)) + 'px');
  }
  rail.toggleAttribute('data-open', on); burger.setAttribute('aria-expanded', String(on)); burger.setAttribute('aria-label', on ? 'Close menu' : 'Menu');
}
burger.addEventListener('click', () => tap(!rail.hasAttribute('data-open')));
column.addEventListener('click', (e) => e.target.closest('a') && tap(false));
// pointerdown, not click: iOS sends no click for a tap on plain text or pictures, so tapping the page never closed the menu.
document.addEventListener('pointerdown', (e) => { if (rail.hasAttribute('data-open') && !rail.contains(e.target)) tap(false); }, { passive: true });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (open) { const l = links.find((x) => x.dataset.menu === open), inside = mega.contains(document.activeElement); set(null); if (inside) l.focus(); } if (rail.hasAttribute('data-open')) { tap(false); burger.focus(); } });

const name = document.querySelector('h1'); let last = scrollY, down = 0;
function onScroll() {
  const y = scrollY, dy = y - last; last = y; top.toggleAttribute('data-scrolled', y > 8); if (home) nav.toggleAttribute('data-named', name.getBoundingClientRect().bottom < 40);
  if (y < 40) { rail.removeAttribute('data-hidden'); down = 0; } else if (dy > 0) { tap(false); down += dy; if (down > 24) rail.setAttribute('data-hidden', ''); } else if (dy < -2) { rail.removeAttribute('data-hidden'); down = 0; }
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => set(null)); onScroll();

/* Press feedback on touch. iOS Safari only runs :active when a touch listener exists, and a quick tap lasts ~80ms,
   too short to see the fill grow. So a touch sets [data-press] at once and holds it for at least the 260ms
   the Unify fill takes; the CSS transitions do the rest. Mouse presses keep the plain :active rules. */
const PRESS = 260, held = new Map();
addEventListener('touchstart', () => {}, { passive: true });
const release = (el, now) => { const t = held.get(el); if (!t) return; clearTimeout(t.timer); t.timer = setTimeout(() => { el.removeAttribute('data-press'); held.delete(el); }, now ? 0 : Math.max(0, t.at + PRESS - performance.now())); };
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !e.isPrimary) return;
  const el = e.target.closest('.btn, .keys > *, .column a'); if (!el) return;
  if (el.classList.contains('btn')) { const r = el.getBoundingClientRect(); el.style.setProperty('--px', (e.clientX - r.left) / r.width * 100 + '%'); el.style.setProperty('--py', (e.clientY - r.top) / r.height * 100 + '%'); }
  clearTimeout(held.get(el)?.timer); held.set(el, { at: performance.now(), timer: 0 }); el.setAttribute('data-press', '');
}, { passive: true });
document.addEventListener('pointerup', () => held.forEach((_, el) => release(el)), { passive: true });
document.addEventListener('pointercancel', () => held.forEach((_, el) => release(el, true)), { passive: true }); // the touch became a scroll
// A link that leaves the page waits until the fill has finished, so the press is seen before the page goes.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]'), t = a && held.get(a);
  if (!t || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href); if (url.origin + url.pathname + url.search === location.origin + location.pathname + location.search) return; // same page
  const wait = t.at + PRESS - performance.now(); if (wait < 20) return;
  e.preventDefault(); setTimeout(() => location.assign(url.href), wait);
});
// Coming back with the back button restores the page as it was left: clear any press and close the menu.
addEventListener('pageshow', (e) => { if (!e.persisted) return; held.forEach((t, el) => { clearTimeout(t.timer); el.removeAttribute('data-press'); }); held.clear(); tap(false); });
