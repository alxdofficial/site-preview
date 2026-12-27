// Pace: how much the pictures may cost on this device. The page watches its own frames and steps down when they run late.
//   0  every frame, full sharpness, every 3D point        2  20 a second, softer, fewest points, no shimmer
//   1  30 a second, sharp, fewer points (phones start here)  3  still pictures
const LEVELS = [{ cap: 2, ms: 0, points: Infinity, film: 1 }, { cap: 2, ms: 32, points: 110000, film: 1 }, { cap: 1.25, ms: 48, points: 36000, film: 0 }, { cap: 1.25, ms: Infinity, points: 36000, film: 0 }];
const touch = matchMedia('(hover: none)').matches, KEY = 'pace', read = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
// Is there a graphics chip at all? Without one the 3D view and the shimmer are left out from the start.
const chip = (() => { const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); const n = g && g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g && !/swiftshader|llvmpipe|software|basic render/i.test(n); })();
const small = (navigator.deviceMemory ?? 8) <= 2 || (navigator.hardwareConcurrency ?? 8) <= 2;
const floor = touch ? 1 : 0;
export const pace = { level: Math.max(floor, Math.min(3, +(read() ?? (small || !chip ? 2 : floor)))), chip, get now() { return LEVELS[this.level]; }, change: null };
let from = 0, prev = 0, gaps = [], work = [], bad = 0, good = 0, stalls = 0, tried = pace.level;
const mid = (a) => a.sort((x, y) => x - y)[a.length >> 1];
// Call when something heavy has just loaded or changed size: those frames say nothing about the steady pace.
export const pardon = (ms = 700) => { from = Math.max(from, performance.now() + ms); };
function go(l) { if (l === pace.level || l < 0 || l > 3) return; pace.level = l; try { sessionStorage.setItem(KEY, l); } catch {} bad = good = 0; pardon(900); pace.change?.(); }
const spent = [], LIMIT = [22, 34, 60];
export function beat(ms, cost, painted) {
  const gap = ms - prev; prev = ms;
  // One painting that freezes the page for this long is reason enough, even while things are still loading.
  if (cost > 260 && ++stalls >= (cost > 700 ? 1 : 3)) { stalls = 0; tried = Math.max(tried, pace.level + 1); go(pace.level + 1); return; }
  // Painting alone takes too long: no need to wait and see.
  if (painted && pace.level < 3) { spent.push(cost); if (spent.length >= 7) { const m = mid(spent); spent.length = 0; if (m > LIMIT[pace.level]) { tried = Math.max(tried, pace.level + 1); go(pace.level + 1); return; } } }
  if (performance.now() < from || document.hidden || gap > 1500) { gaps = []; work = []; return; }
  gaps.push(gap); work.push(cost); if (gaps.length < 8 || gaps.reduce((a, b) => a + b, 0) < 900) return;
  const g = mid(gaps), late = gaps.filter((x) => x > 42).length / gaps.length, w = work.reduce((a, b) => a + b, 0) / work.length; gaps = []; work = [];
  // A phone saving battery runs at 30 frames a second with little work: that is not a reason to step down.
  const slow = pace.level < 2 ? (g > 24 && w > 9) || g > 45 || (late > .22 && w > 9) : g > 58 && w > 6;
  if (slow) { good = 0; if ((bad += g > 40 ? 2 : 1) >= 2) { tried = Math.max(tried, pace.level + 1); go(pace.level + 1); } return; } bad = 0;
  // Step back up once at most, and never to a level that has already failed here.
  if (pace.level > floor && pace.level < 3 && g < 19 && w < 4 && ++good >= 6 && pace.level > tried) go(pace.level - 1);
}
pardon(1800);
