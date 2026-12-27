// Fills the panels and the phone bar, and runs both. Behaviour follows the two Unify menu files.
const home = document.body.dataset.page === 'home', at = (h) => (home ? '' : 'index.html') + h, top = document.querySelector('.top'), nav = top.querySelector('.nav');
const OUT = [['GitHub', 'https://github.com/alxdofficial'], ['LinkedIn', 'https://www.linkedin.com/in/alexdingzihan']];
const list = (a) => `<ul>${a.map(([t, h]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul>`;
const col = (cls, title, body) => `<div class="${cls}"><div class="eyebrow">${title}</div>${body}</div>`;
const PANELS = {
  about: col('lead', 'About', list([['Who I am', at('#about')], ['Where I’ve worked', at('#jobs')], ['Write to me', at('#write')]])) + col('', 'Elsewhere', list(OUT)) + col('', 'Now', `<p>PhD student in computer science at HKUST, in Hong Kong.</p><a class="cta" href="${at('#cv')}">Read the CV</a>`),
};
nav.insertAdjacentHTML('afterend', `<div class="floor"></div><div class="aura"></div><div class="mega">${Object.entries(PANELS).map(([k, h]) => `<div class="panel" id="panel-${k}" hidden>${h}</div>`).join('')}</div>`);

const aura = top.querySelector('.aura'), mega = top.querySelector('.mega'), links = [...nav.querySelectorAll('[data-menu]')];
let open = null, timer = 0;
function set(key) {
  clearTimeout(timer); open = key; const link = links.find((l) => l.dataset.menu === key);
  links.forEach((l) => { l.toggleAttribute('data-open', l === link); if (l.hasAttribute('aria-expanded')) l.setAttribute('aria-expanded', String(l === link)); });
  if (!link) { top.removeAttribute('data-open'); aura.style.setProperty('--mx', '50%'); aura.style.setProperty('--glow-strength', '.62'); return; }
  for (const p of mega.children) p.hidden = p.id !== 'panel-' + key;
  top.style.setProperty('--panel-h', mega.querySelector('.panel:not([hidden])').offsetHeight + 'px'); top.setAttribute('data-open', '');
  // The darkest part of the shade sits under the label that is open.
  const r = link.getBoundingClientRect(); aura.style.setProperty('--mx', (r.left + r.width / 2) / innerWidth * 100 + '%'); aura.style.setProperty('--glow-strength', '1');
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
nav.addEventListener('pointerleave', later); mega.addEventListener('pointerleave', later); mega.addEventListener('pointerenter', () => clearTimeout(timer));
mega.addEventListener('click', (e) => e.target.closest('a') && set(null));
mega.addEventListener('focusout', (e) => { if (e.relatedTarget && !mega.contains(e.relatedTarget)) set(null); });

/* Phone bar */
const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = { house: '<path d="M3 10.5 12 3l9 7.5V21H3V10.5Z"/><path d="M9 21v-6h6v6"/>', mail: '<path d="M3 5h18v14H3z"/><path d="m3 6 9 7 9-7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', page: '<path d="M6 3h9l4 4v14H6z"/><path d="M10 12h5M10 16h5"/>' };
const ROWS = [['user', 'About', at('#about')], ['page', 'CV', at('#cv')]];
top.insertAdjacentHTML('beforeend', `<nav class="rail" aria-label="Main, phone"><div class="plate"></div><div class="shade"></div><ul class="column" id="column">${ROWS.map(([i, t, h]) => `<li><a href="${h}">${I(ICON[i])}<span>${t}</span></a></li>`).join('')}</ul><div class="keys"><a href="index.html" aria-label="Home"${home ? ' aria-current="page"' : ''}>${I(ICON.house)}</a><a href="${at('#write')}" aria-label="Write to me">${I(ICON.mail)}</a><button type="button" aria-label="Menu" aria-expanded="false" aria-controls="column"><span class="burger"><i></i><i></i><i></i></span></button></div></nav>`);
const rail = top.querySelector('.rail'), burger = rail.querySelector('button'), column = rail.querySelector('.column');
function tap(on) {
  if (on) { rail.style.setProperty('--col-h', column.scrollHeight + 'px'); let w = 0; column.querySelectorAll('a').forEach((a) => { w = Math.max(w, a.lastElementChild.getBoundingClientRect().right - a.firstElementChild.getBoundingClientRect().left); }); rail.style.setProperty('--content-w', Math.max(90, w + 36) + 'px'); }
  rail.toggleAttribute('data-open', on); burger.setAttribute('aria-expanded', String(on)); burger.setAttribute('aria-label', on ? 'Close menu' : 'Menu');
}
burger.addEventListener('click', () => tap(!rail.hasAttribute('data-open')));
column.addEventListener('click', (e) => e.target.closest('a') && tap(false));
addEventListener('click', (e) => { if (!rail.contains(e.target)) tap(false); });
addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (open) { const l = links.find((x) => x.dataset.menu === open), inside = mega.contains(document.activeElement); set(null); if (inside) l.focus(); } if (rail.hasAttribute('data-open')) { tap(false); burger.focus(); } });

const name = document.querySelector('h1'); let last = scrollY, down = 0;
function onScroll() {
  const y = scrollY, dy = y - last; last = y; top.toggleAttribute('data-scrolled', y > 8); if (home) nav.toggleAttribute('data-named', name.getBoundingClientRect().bottom < 40);
  if (y < 40) { rail.removeAttribute('data-hidden'); down = 0; } else if (dy > 0) { tap(false); down += dy; if (down > 24) rail.setAttribute('data-hidden', ''); } else if (dy < -2) { rail.removeAttribute('data-hidden'); down = 0; }
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', () => set(null)); onScroll();
