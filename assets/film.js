// Frames of Méliès' "A Trip to the Moon", shared by the two film pictures. One small sheet holds every frame, so a picture is
// complete after one small download. A sharper copy of a frame is fetched only when it is shown large, and only if the connection allows.
const NAMES = ['assembly', 'workshop', 'loading', 'cannon', 'send-off', 'approach', 'moon-face', 'landing', 'earthrise', 'dream', 'snow', 'caves', 'selenites', 'king', 'escape', 'fall', 'seabed', 'harbour', 'parade'];
const at = Object.fromEntries(NAMES.map((n, i) => [n, [i % 5 * 160, Math.floor(i / 5) * 120]])), big = {}, thrifty = () => navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType ?? '');
const redraw = () => window.mock?.plates?.forEach((p) => { if (p.kind === 'cut' || p.kind === 'loop') p.dirty = true; });
const get = (n, done) => { const im = new Image(); im.decoding = 'async'; im.src = new URL(`./film/${n}.webp`, import.meta.url).href; im.decode().then(() => { done(im); redraw(); }).catch(() => {}); };
let sheet = null; if (typeof Image !== 'undefined') get('sheet', (im) => { sheet = im; });
// `px`: how wide the whole frame will be on screen, in device pixels.
export function pic(n, px) {
  if (px > 210 && sheet && big[n] === undefined && !thrifty()) { big[n] = null; get(n, (im) => { big[n] = im; }); }
  const b = big[n]; if (b) return { im: b, ox: 0, oy: 0, W: b.naturalWidth, H: b.naturalHeight };
  return sheet && at[n] ? { im: sheet, ox: at[n][0], oy: at[n][1], W: 160, H: 120 } : null;
}
