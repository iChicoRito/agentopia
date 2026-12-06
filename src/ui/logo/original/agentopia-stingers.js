// Agentopia stinger transitions: 50 pixel-art, theme-made wipes (OBS-stinger style).
// Each stinger is a pure function of progress p (0..1): clear at 0, fully covering the screen at the
// cut point p = 0.5 (switch your page there), and clear again at 1.
//
// Usage:
//   import { createStingerPlayer } from './agentopia-stingers.js';
//   const stinger = createStingerPlayer(document.querySelector('#stage'));   // or 'screen' for the whole window
//   stinger.play('ice', { onCut: () => showNextPage(), onDone: () => {} });
import { LOGO, FX, BACKGROUNDS } from './agentopia-logo.js';

const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
const cl = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
const inn = (p) => cl(p / 0.5), out = (p) => cl((p - 0.5) / 0.5);
export const EASE = {
  lin: (t) => t, inQ: (t) => t * t, outQ: (t) => 1 - (1 - t) * (1 - t), ioQ: (t) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2,
  inC: (t) => t * t * t, outC: (t) => 1 - (1 - t) ** 3, ioC: (t) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  inE: (t) => t <= 0 ? 0 : 2 ** (10 * t - 10), outE: (t) => t >= 1 ? 1 : 1 - 2 ** (-10 * t),
  outBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  inBack: (t) => { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
  outBounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; },
  outElastic: (t) => t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
  sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
};
const E = EASE;

function stingerKit(W, H, theme) {
  const buf = new Uint32Array(W * H);
  const pk = (r, g, b) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const memo = new Map();
  const hx = (h) => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const un = (c) => [c & 255, (c >>> 8) & 255, (c >>> 16) & 255];
  const c = (v) => { if (typeof v === 'number') return v; let r = memo.get(v); if (r === undefined) { const a = hx(v); r = pk(a[0], a[1], a[2]); memo.set(v, r); } return r; };
  const mix = (a, b, k) => { const A = typeof a === 'number' ? un(a) : hx(a), B = typeof b === 'number' ? un(b) : hx(b); return pk(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k); };
  const hash = (x, y = 0, z = 0) => { let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1442695041) + 1013904223) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const noise = (x, f = 1, sd = 0) => { const v = x * f, xi = Math.floor(v), xf = v - xi, a = hash(xi, sd, 3), b = hash(xi + 1, sd, 3), u = xf * xf * (3 - 2 * xf); return a + (b - a) * u; };
  const noise2 = (x, y, f = 1, sd = 0) => { const X = x * f, Y = y * f, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, sd), b = hash(xi + 1, yi, sd), cc = hash(xi, yi + 1, sd), d = hash(xi + 1, yi + 1, sd); return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v; };
  const pal = LOGO.themes[theme] || LOGO.themes.golden, u = LOGO.ui, bg = BACKGROUNDS[theme] || BACKGROUNDS.golden, fx = FX[theme] || FX.golden;
  const T = { prim: c('#' + pal[u.primary]), sec: c('#' + pal[u.second]), ext: c('#' + pal[u.extr]), out: c('#' + pal[u.outline]), hi: c('#' + pal[u.hi]),
    top: c(bg[0]), bot: c(bg[1]), glow: c(bg[2]), fx: fx.emit[0].colors.map(h => c('#' + h)), burst: fx.burst.map(h => c('#' + h)) };
  const g = {
    W, H, buf, c, mix, hash, noise, noise2, T, cx: W / 2, cy: H / 2, diag: Math.hypot(W, H),
    bay: (x, y) => BAY[(y & 3) * 4 + (x & 3)],
    clear() { buf.fill(0); },
    px(x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) buf[y * W + x] = c(v); },
    rect(x, y, w, h, v) { const cc = c(v); for (let j = Math.max(0, Math.round(y)); j < Math.min(H, Math.round(y + h)); j++) for (let i = Math.max(0, Math.round(x)); i < Math.min(W, Math.round(x + w)); i++) buf[j * W + i] = cc; },
    disc(cx, cy, r, v) { const cc = c(v); for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) buf[y * W + x] = cc; },
    line(x0, y0, x1, y1, v, w = 1) { const cc = c(v), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) { const X = x + a - (w >> 1), Y = y + b - (w >> 1); if (X >= 0 && Y >= 0 && X < W && Y < H) buf[Y * W + X] = cc; } } },
    spr(rows, col, x, y) { const cc = c(col); for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === '#') { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X >= 0 && Y >= 0 && X < W && Y < H) buf[Y * W + X] = cc; } },
    // fn(x, y) returns a packed colour (number) to paint, or 0 / undefined to leave the pixel clear
    each(fn) { let i = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const r = fn(x, y); if (r) buf[i] = r; } },
  };
  return g;
}
const STG = {};

STG.golden = { name: 'Coin avalanche', desc: 'Columns of gold coins drop and bounce into place, then tumble away.', dur: 1300,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), cw = 6;
    const gold = [g.c('#6a420c'), g.c('#c88a20'), g.c('#f2b937'), g.c('#ffe27a')], edge = g.c('#3a2206'), white = g.c('#ffffff');
    for (let x = 0; x < W; x++) {
      const i = (x / cw) | 0, d = g.hash(i, 1) * 0.35;
      const y1 = Math.round(H * E.outBounce(cl((a - d) / 0.65))), y0 = Math.round(H * E.inQ(cl((b - d) / 0.65)));
      const shift = b > 0 ? y0 : y1 - H, lx = x % cw;
      for (let y = y0; y < y1; y++) {
        const ly = ((y - shift) % 3 + 3) % 3;
        let col = lx === 0 ? gold[0] : ly === 0 ? gold[0] : ly === 1 ? (lx === 1 ? gold[3] : gold[2]) : gold[1];
        if (y === y1 - 1 || y === y0) col = edge;
        if (g.hash(x, y - shift, (p * 14) | 0) < 0.012) col = white;
        g.buf[y * W + x] = col;
      }
    }
  } };

STG.summer = { name: 'Tidal wave', desc: 'A foaming wave rolls up from the shore, then drains back to the sea.', dur: 1200,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const foam = g.c('#f0fcff'), lite = g.c('#7ae8f0'), mid = g.c('#2aa8d0'), deep = g.c('#0f6a9a'), deeper = g.c('#0a4a7a'), white = g.c('#ffffff');
    g.each((x, y) => {
      const wave = 4 * Math.sin(x * 0.18 + p * 12) + 1.5 * Math.sin(x * 0.5 - p * 20);
      const level = b > 0 ? -6 + (H + 12) * E.ioQ(b) + wave : H + 6 - (H + 12) * E.outC(a) + wave;
      const d = y - level;
      if (d < 0) return (d > -4 && g.hash(x, y, (p * 20) | 0) < 0.12) ? foam : 0;
      if (d < 1.5) return foam; if (d < 3) return lite; if (d < 8) return mid;
      if (g.hash(x, y, (p * 10) | 0) < 0.008) return white;
      return g.bay(x, y) < (d - 8) / 20 ? deeper : deep;
    });
  } };

STG.winter = { name: 'Whiteout', desc: 'A blizzard dithers the screen to snow-white from the left, then clears the same way.', dur: 1400,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const snow = [g.c('#ffffff'), g.c('#e6f2ff'), g.c('#c8dcf4')];
    g.each((x, y) => {
      const k = b > 0 ? null : cl(a * 1.7 - (x / W) * 0.7);
      const covered = b > 0 ? g.bay(x, y) >= cl(b * 1.7 - (x / W) * 0.7) : g.bay(x, y) < k;
      if (!covered) return 0;
      return snow[(g.noise2(x, y, 0.12, 4) * 3) | 0];
    });
    for (let i = 0, nS = Math.round(46 * cl(Math.min(p, 1 - p) * 5)); i < nS; i++) { const sp = 0.8 + g.hash(i, 3) * 1.2, x = ((g.hash(i) * 1.3 + p * sp * 1.8) % 1.3 - 0.15) * W, y = g.hash(i, 2) * H + p * H * 0.35 * sp; const L = 2 + (g.hash(i, 4) * 4 | 0); g.line(x, y % H, x - L, (y % H) - L * 0.4, i % 3 ? '#ffffff' : '#a8c8f0'); }
  } };

const BAT = [['#.....#', '##.#.##', '.#####.', '..#.#..'], ['.......', '.##.##.', '#######', '#.#.#.#']];
STG.halloween = { name: 'Bat swarm', desc: 'Bats pour in from both sides into a shadowy mass, then the swarm lifts off upward.', dur: 1250,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), dark = g.c('#140818'), mid = g.c('#2a1238'), eye = g.c('#ffd23a');
    const e = E.outQ(a);
    g.each((x, y) => {
      let cov;
      if (b > 0) cov = y < (H + 8) * (1 - E.inQ(b)) - 4 + 3 * Math.sin(x * 0.5 + p * 40);
      else { const n = 4 * Math.sin(y * 0.7 + p * 30) + 3 * g.hash(y, 9); cov = x < (W / 2 + 42) * e - 30 + n - 3 || x > W - (W / 2 + 42) * e + 30 - n + 3; }
      if (!cov) return 0;
      const bx = x % 9, by = y % 6, rows = BAT[((x / 9 | 0) + (y / 6 | 0) + ((p * 16) | 0)) & 1];
      return (by < 4 && bx < 7 && rows[by][bx] === '#') ? mid : dark;
    });
    const fr = ((p * 20) | 0) & 1;
    for (let i = 0; i < 26; i++) { let x, y;
      if (b > 0) { x = g.hash(i, 1) * W; y = (H + 8) * (1 - E.inQ(b)) - 6 - g.hash(i, 2) * 16 - b * 20; }
      else { const side = i % 2 ? 1 : -1, edge = side < 0 ? (W / 2 + 42) * e - 30 : W - (W / 2 + 42) * e + 30; x = edge - side * (4 + g.hash(i, 3) * 22); y = g.hash(i, 4) * H; }
      g.spr(BAT[fr], '#0a0410', x - 3, y - 2); g.px(x - 1, y, eye); g.px(x + 1, y, eye); }
  } };

STG.galaxy = { name: 'Hyperspace', desc: 'Stars stretch into light-speed streaks and a nebula iris opens from the centre.', dur: 1100,
  draw(g, p) {
    const { W, H, cx, cy, diag } = g, a = inn(p), b = out(p), R = diag * 0.63;
    const rin = R * E.inC(a), rout = g.diag * 0.75 * E.ioQ(b);
    const neb = [g.c('#120a30'), g.c('#2a1250'), g.c('#4e1a70'), g.c('#8a2e7a')], star = g.c('#ffffff'), cyan = g.c('#9ff0ff');
    g.each((x, y) => {
      const d = Math.hypot(x - cx, y - cy), cov = b > 0 ? d >= rout * (0.7 + 0.6 * g.hash(((Math.atan2(y - cy, x - cx) / 6.2832 + 1) * 18) | 0, 5)) : d < rin;
      if (!cov) return 0;
      if (g.hash(x, y, 7) < 0.012) return g.hash(x, y, (p * 10) | 0) < .5 ? star : cyan;
      const n = g.noise2(x, y, 0.07, 2) * 0.7 + (1 - d / R) * 0.4;
      return neb[Math.min(3, (n * 3.2 + g.bay(x, y) * 0.6) | 0)];
    });
    for (let i = 0, nL = Math.round(60 * cl(Math.min(p, 1 - p) * 6)); i < nL; i++) { const th = g.hash(i) * 6.283, sp = 0.4 + g.hash(i, 2), r0 = (g.hash(i, 3) * 0.6 + p * sp * 1.4) % 1 * R, r1 = r0 + 3 + p * 14 * sp;
      const lo = b > 0 ? rout * 0.7 : rin, hi = b > 0 ? R * 1.4 : R; if (r0 < lo || r0 > hi) continue;
      g.line(cx + Math.cos(th) * r0, cy + Math.sin(th) * r0, cx + Math.cos(th) * Math.min(r1, hi), cy + Math.sin(th) * Math.min(r1, hi), i % 4 ? '#ffffff' : '#9ff0ff'); }
  } };

STG.christmas = { name: 'Gift wrap', desc: 'Four sheets of wrapping paper slide in from the corners and a gold ribbon ties them shut.', dur: 1320,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), hw = W / 2, hh = H / 2;
    const k = b > 0 ? E.inBack(b) : 1 - E.outBack(a);
    const red = g.c('#b8202e'), red2 = g.c('#8a1420'), grn = g.c('#1e7a3a'), grn2 = g.c('#145a2a'), gold = g.c('#ffd24a'), gold2 = g.c('#c8962a'), white = g.c('#f4f8ff');
    g.each((x, y) => {
      const qx = x < hw ? 0 : 1, qy = y < hh ? 0 : 1, ox = (qx ? 1 : -1) * k * (hw + 3), oy = (qy ? 1 : -1) * k * (hh + 3);
      const lx = x - ox, ly = y - oy;
      if ((qx ? lx < hw : lx >= hw) || (qy ? ly < hh : ly >= hh) || lx < -1 || ly < -1 || lx > W || ly > H) return 0;
      const isRed = (qx + qy) % 2 === 0;
      const rib = Math.abs(lx - hw + 0.5) < 3 || Math.abs(ly - hh + 0.5) < 3;
      if (rib) return (Math.abs(lx - hw + 0.5) > 2 && Math.abs(lx - hw + 0.5) < 3) || (Math.abs(ly - hh + 0.5) > 2 && Math.abs(ly - hh + 0.5) < 3) ? gold2 : gold;
      if (isRed) return (((lx + ly) & 7) === 0 || ((lx - ly) & 7) === 0) ? gold : (((lx >> 2) + (ly >> 2)) & 1 ? red : red2);
      return ((lx % 6) === 3 && (ly % 6) === 3) ? white : ((ly & 3) === 0 ? grn2 : grn);
    });
    if (k < 0.08) { const bx = W / 2, by = H / 2; for (const s of [-1, 1]) for (let t = 0; t < 6.28; t += 0.15) g.px(bx + s * (5 + Math.cos(t) * 4), by - 3 + Math.sin(t) * 3, '#ffe27a'); g.rect(bx - 2, by - 5, 4, 4, '#ffd24a'); }
  } };

STG.sakura = { name: 'Petal storm', desc: 'A gust of cherry petals sweeps a pink wall across the screen and carries it away.', dur: 1500,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const pk = [g.c('#ffd0e4'), g.c('#ffb7d5'), g.c('#ff8fbf'), g.c('#e86aa0')];
    g.each((x, y) => {
      const wob = 8 * Math.sin(y * 0.3 + p * 20) + 4 * Math.sin(y * 0.11 - p * 9);
      const cov = b > 0 ? x > (W + 40) * E.ioQ(b) - 20 + wob : x < (W + 40) * E.ioQ(a) - 20 + wob;
      if (!cov) return 0;
      const h = g.hash((x + y * 0.5) >> 1, y >> 1, 5); return pk[h < 0.08 ? 3 : h < 0.3 ? 2 : (y + x * 0.3) / (H + W * 0.3) < 0.5 ? 0 : 1];
    });
    for (let i = 0, nP = Math.round(70 * cl(Math.min(p, 1 - p) * 5)); i < nP; i++) { const x = ((g.hash(i) * 1.4 + p * (1.2 + g.hash(i, 5))) % 1.4 - 0.2) * W, y = g.hash(i, 2) * H + Math.sin(p * 10 + i) * 4; g.px(x, y, i % 3 ? '#ffb7d5' : '#ffffff'); g.px(x + 1, y, '#ff8fbf'); }
  } };

STG.ocean = { name: 'Bubble rise', desc: 'Bubbles swell up from the sea floor until they fill the screen, then pop from the top down.', dur: 1280,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), s = 10, rh = s * 0.866;
    const rim = g.c('#bff6ff'), w1 = g.c('#1a7ab0'), w2 = g.c('#145e96'), hl = g.c('#ffffff');
    const ni = Math.ceil(W / s) + 3, nj = Math.ceil(H / rh) + 3, RR = new Float32Array(ni * nj);
    for (let jj = 0; jj < nj; jj++) for (let ii = 0; ii < ni; ii++) {
      const j = jj - 1, i = ii - 1, cyy = j * rh, t = cl(1 - cyy / H);
      RR[jj * ni + ii] = b > 0 ? s * 0.8 * (1 - E.inBack(cl((b - cl(cyy / H) * 0.45) / 0.45))) : s * 0.8 * E.outBack(cl((a - t * 0.45 - g.hash(i, j) * 0.1) / 0.45));
    }
    g.each((x, y) => {
      const j0 = Math.round(y / rh);
      for (let j = j0 - 1; j <= j0 + 1; j++) { const off = (j & 1) * s / 2, cy = j * rh, i0 = Math.round((x - off) / s);
        for (let i = i0 - 1; i <= i0 + 1; i++) { const ii = i + 1, jj = j + 1; if (ii < 0 || jj < 0 || ii >= ni || jj >= nj) continue;
          const r = RR[jj * ni + ii]; if (r <= 0) continue; const cx = i * s + off, dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 <= r * r) { const d = Math.sqrt(d2); if (d > r - 1.2) return rim; if (dx < -r * 0.25 && dy < -r * 0.25 && d > r * 0.35 && d < r * 0.6) return hl; return dy > 0 ? w2 : w1; } } }
      return 0;
    });
  } };

STG.autumn = { name: 'Leaf pile', desc: 'Falling leaves pile up to the top, then a gust blows the whole heap off to the right.', dur: 1420,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const L = ['#b8381c', '#d85a1a', '#e88a22', '#ffcf3a', '#8a2a14'].map(g.c), vein = g.c('#5a1a0a');
    g.each((x, y) => {
      const cov = b > 0 ? x > (W + 16) * E.inQ(b) - 8 + 3 * Math.sin(y * 0.9) + 2 * g.hash(y, 4) : y > H + 4 - (H + 10) * E.outQ(a) + 3 * Math.sin(x * 0.8) + 2 * g.hash(x, 4);
      if (!cov) return 0;
      const cx = (x / 3) | 0, cy = (y / 3) | 0, h = g.hash(cx, cy, 11);
      return ((x + y) % 3 === 0 && g.hash(cx, cy, 12) < 0.4) ? vein : L[(h * 5) | 0];
    });
    for (let i = 0, nL = Math.round(34 * cl(Math.min(p, 1 - p) * 5)); i < nL; i++) { let x, y; if (b > 0) { x = (g.hash(i) * 0.5 + b * 1.4) * W; y = g.hash(i, 2) * H - b * H * 0.2; } else { x = g.hash(i) * W + Math.sin(p * 9 + i) * 6; y = ((g.hash(i, 2) + p * 1.6) % 1) * H * (1 - E.outQ(a)) ; }
      const c = L[i % 5]; g.px(x, y, c); g.px(x + 1, y, c); g.px(x, y + 1, c); g.px(x + 1, y - 1, L[(i + 2) % 5]); }
  } };

STG.neon = { name: 'Neon blinds', desc: 'Alternating bars slide in from left and right with glowing cyan and magenta edges.', dur: 980,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), bh = 8;
    const base = g.c('#0c0620'), line = g.c('#1e0e3a'), nc = [g.c('#00f4ff'), g.c('#ff2bd6')], ncd = [g.c('#007a88'), g.c('#8a1474')];
    g.each((x, y) => {
      const i = (y / bh) | 0, dir = i & 1 ? 1 : -1, d = (i % 3) * 0.07 + g.hash(i, 2) * 0.06;
      let cov, lead;
      if (b > 0) { const ex = E.inC(cl((b - d) / 0.8)) * (W + 4); cov = dir > 0 ? x >= ex : x < W - ex; lead = dir > 0 ? x - ex : (W - ex) - x; }
      else { const ex = E.outC(cl((a - d) / 0.8)) * (W + 4); cov = dir > 0 ? x < ex : x >= W - ex; lead = dir > 0 ? ex - x : x - (W - ex); }
      if (!cov) return 0;
      if (lead < 2) return nc[i & 1]; if (lead < 4) return ncd[i & 1];
      return (y % bh === 0) ? ncd[(i + 1) & 1] : ((y % bh === bh - 1) ? line : base);
    });
  } };

STG.desert = { name: 'Sandstorm', desc: 'A diagonal wall of blowing sand rolls in with tumbleweeds and blows on through.', dur: 1450,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), span = W + H * 0.6 + 40;
    const sand = [g.c('#e0b066'), g.c('#c8904a'), g.c('#a8743a'), g.c('#8a5a2a')];
    const fIn = span * E.ioC(a) - 10, fOut = span * E.ioC(b) - 22;
    g.each((x, y) => {
      const u = (W - x) + y * 0.6;
      let cov;
      if (b > 0) cov = u > fOut + 12 || (u > fOut && g.bay(x, y) < (u - fOut) / 12);
      else cov = u < fIn - 12 || (u < fIn && g.bay(x, y) < (fIn - u) / 12);
      if (!cov) return 0;
      const st = ((x * 0.6 + y + p * 30) % 9);
      return st < 1 ? sand[2] : st < 2 ? sand[3] : g.hash(x, y, (p * 8) | 0) < 0.1 ? sand[0] : sand[1];
    });
    const f = b > 0 ? fOut + 6 : fIn - 6;
    for (const [yy, rr] of [[H - 6, 4], [H * 0.55, 3]]) { const xx = W - (f - yy * 0.6); for (let t = 0; t < 6.28; t += 0.35) g.px(xx + Math.cos(t + p * 20) * rr, yy + Math.sin(t * 2 + p * 20) * rr * 0.9, '#6a4a22'); g.px(xx, yy, '#8a6a32'); }
  } };

STG.candy = { name: 'Syrup drip', desc: 'Glossy pink syrup drips down from the top and slides off the bottom.', dur: 1350,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const s1 = g.c('#ff5fa8'), s2 = g.c('#ff8fd0'), gloss = g.c('#ffe0f0'), sp = ['#7dd8ff', '#fff3a8', '#9ff2cc', '#ffffff'].map(g.c);
    const drip = (x) => { let m = 0; for (let k = Math.floor(x / 9) - 1; k <= Math.floor(x / 9) + 1; k++) { const c = k * 9 + 4, len = 4 + g.hash(k, 3) * 10, dx = Math.abs(x - c); if (dx <= 2.5) m = Math.max(m, len * Math.sqrt(1 - (dx / 2.6) ** 2)); } return m; };
    g.each((x, y) => {
      const dr = drip(x);
      const cov = b > 0 ? y > (H + 30) * E.inQ(b) - 24 - dr * 0.4 : y < (H + 14) * E.ioQ(a) - 14 + dr;
      if (!cov) return 0;
      const edge = b > 0 ? y - ((H + 30) * E.inQ(b) - 24 - dr * 0.4) : ((H + 14) * E.ioQ(a) - 14 + dr) - y;
      if (x % 9 === 2 && edge > 2) return gloss;
      if (g.hash(x >> 1, y >> 1, 21) < 0.03) return sp[(g.hash(x, y, 2) * 4) | 0];
      return edge < 3 ? s1 : s2;
    });
  } };

STG.jungle = { name: 'Vine curtain', desc: 'Leafy vine curtains swing shut from both sides, then part again.', dur: 1380,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const base = g.c('#0c3a18'), vine = g.c('#1e6a2a'), leaf = g.c('#3a9a3a'), leaf2 = g.c('#5ac84a'), flower = g.c('#ff6a8a');
    const e = b > 0 ? 1 - E.inQ(b) : E.outQ(a);
    g.each((x, y) => {
      const n = 3 * Math.sin(y * 0.6 + p * 14), n2 = 3 * Math.sin(y * 0.55 - p * 12 + 2);
      const L = (W / 2 + 12) * e - 6 + n, R = W - (W / 2 + 12) * e + 6 - n2;
      const left = x < L, right = x >= R;
      if (!left && !right) return 0;
      const lx = left ? L - x : x - R;
      if (lx < 2 && g.hash(x >> 1, y >> 1, 4) < 0.5) return leaf2;
      const vx = (x + Math.round(Math.sin(y * 0.2 + x) * 1.2)) % 4;
      if (g.hash(x >> 1, y >> 1, 8) < 0.04) return flower;
      if (g.hash(x >> 1, (y + 1) >> 1, 9) < 0.18) return leaf;
      return vx === 0 ? vine : base;
    });
  } };

STG.volcano = { name: 'Lava flood', desc: 'Bubbling lava rises to the top, then cools into rock that crumbles away downward.', dur: 1520,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const hot = g.c('#ffd23a'), lava = g.c('#ff7a1a'), lava2 = g.c('#e8400e'), crust = g.c('#3a1208'), rock = g.c('#2a1a16'), rock2 = g.c('#3e2a24');
    g.each((x, y) => {
      if (b > 0) { const top = (H + 12) * E.inQ(b) - 10 + 4 * g.noise(x, 0.2, 3); if (y <= top) return 0; const k = b * 1.4; const n = g.noise2(x, y, 0.15, 6); if (n < 0.2 && k < 1) return lava; return (n > 0.55 ? rock2 : rock); }
      const s = H + 4 - (H + 14) * E.ioQ(a) + 3 * Math.sin(x * 0.3 + p * 25) + (g.hash(x >> 2, (p * 12) | 0) < 0.15 ? -2 : 0);
      if (y <= s) return 0; const d = y - s;
      if (d < 2) return hot; const n = g.noise2(x + p * 20, y, 0.14, 2); if (n > 0.62) return crust; return n > 0.45 ? lava2 : lava;
    });
  } };

STG.aurora = { name: 'Aurora veil', desc: 'Shimmering green-violet aurora curtains descend like a veil, then rise back into the sky.', dur: 1640,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const night = g.c('#06122a'), teal = g.c('#2ad8a0'), vio = g.c('#7a5ae0'), mint = g.c('#c8fff0');
    g.each((x, y) => {
      const wave = 8 * Math.sin(x * 0.07 + p * 6) + 4 * Math.sin(x * 0.19 - p * 3);
      const edge = b > 0 ? (H + 30) * (1 - E.inQ(b)) - 12 + wave : (H + 30) * E.outQ(a) - 12 + wave;
      if (y >= edge) return 0;
      const toEdge = edge - y, hue = (Math.sin(x * 0.05 + p * 3) + 1) / 2, streak = g.hash(x, 0, 3) * 0.6 + 0.4;
      if (toEdge < 2) return mint;
      const k = cl(1 - toEdge / (H * 0.7)) * streak;
      return g.bay(x, y) < k ? (hue > 0.5 ? teal : vio) : (g.bay(x, y) < k * 1.6 ? g.mix(hue > .5 ? teal : vio, night, 0.6) : night);
    });
  } };

STG.valentine = { name: 'Heart iris', desc: 'A field of hearts pops open from the centre outward, then shrinks away from the middle.', dur: 1180,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), s = 14, md = Math.hypot(cx, cy);
    const r1 = g.c('#e8325e'), r2 = g.c('#ff6a90'), hl = g.c('#ffd6e2');
    const ni = Math.ceil(W / s) + 2, nj = Math.ceil(H / s) + 2, K = new Float32Array(ni * nj);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const dn = Math.min(1, Math.hypot((i - 1) * s + s / 2 - cx, (j - 1) * s + s / 2 - cy) / md);
      K[j * ni + i] = b > 0 ? 1 - E.inBack(cl((b - dn * 0.45) / 0.5)) : E.outBack(cl((a - dn * 0.45) / 0.55));
    }
    g.each((x, y) => {
      const ci = Math.floor(x / s) + 1, cj = Math.floor(y / s) + 1;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= ni || j >= nj) continue;
        const k = K[j * ni + i]; if (k <= 0.02) continue;
        const hx = (i - 1) * s + s / 2, hy = (j - 1) * s + s / 2, R = s * 1.15 * k, X = (x - hx) / R, Y = -(y - hy) / R + 0.25;
        if (X > 1.3 || X < -1.3 || Y > 1.4 || Y < -1.1) continue;
        const q = X * X + Y * Y - 1;
        if (q * q * q - X * X * Y * Y * Y <= 0) { if (X < -0.35 && X > -0.6 && Y > 0.55 && Y < 0.85) return hl; return (i + j) & 1 ? r1 : r2; }
      }
      return 0;
    });
  } };

STG.lunar = { name: 'Palace doors', desc: 'Red lacquered doors with gold studs slam shut with a bounce, then swing open.', dur: 1460,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), half = W / 2 + 1;
    const e = b > 0 ? 1 - E.ioQ(b) : E.outBounce(a);
    const red = g.c('#b8141e'), red2 = g.c('#8a0e16'), gold = g.c('#ffd24a'), gold2 = g.c('#b8862a');
    const Ledge = half * e, Redge = W - half * e;
    g.each((x, y) => {
      let lx; if (x + 0.5 < Ledge) lx = Math.floor(x - (Ledge - half)); else if (W - x - 0.5 < half * e) lx = Math.floor((W - 1 - x) - (Ledge - half)); else return 0;
      const fromSeam = half - 1 - lx;
      if (lx < 2 || y < 2 || y > H - 3 || fromSeam < 2) return gold2;
      if (fromSeam >= 4 && fromSeam <= 8 && Math.abs(Math.hypot(fromSeam - 6, y - H / 2) - 3) < 0.8) return gold;
      if (((lx - 4) % 8 === 0) && ((y - 4) % 8 === 0)) return gold;
      return ((y >> 3) & 1) ? red : red2;
    });
    if (Math.abs(p - 0.5) < 0.08) for (let i = 0; i < 14; i++) g.px(W / 2 + (g.hash(i, (p * 60) | 0) - .5) * 12, g.hash(i, 3, (p * 60) | 0) * H, i % 2 ? '#ffd24a' : '#ff6a3a');
  } };

STG.easter = { name: 'Egg crack', desc: 'Two halves of a painted egg shell snap shut on a zigzag seam, then crack apart up and down.', dur: 1230,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const bands = ['#ffd6e8', '#cdeeff', '#fff3b0', '#d6f5d6', '#e6d6ff'].map(g.c), dot = g.c('#ffffff'), zz = g.c('#ff8fc0'), zz2 = g.c('#7ac8f0'), crack = g.c('#b89a7a');
    const k = b > 0 ? E.inQ(b) : 1 - E.outBack(cl(a * 1.15 - 0.15)), off = k * (H / 2 + 10), bh = Math.max(6, H / 7);
    g.each((x, y) => {
      const z = x % 12, seam = H / 2 + (z < 6 ? z : 12 - z) - 3;
      let ly;
      if (y + off < seam) ly = y + off; else if (y - off >= seam) ly = y - off; else return off < 1.5 ? crack : 0;
      if (Math.abs(ly - seam) < 1.2) return crack;
      const bi = Math.floor(ly / bh), ry = ly - bi * bh;
      if (bi % 2 === 1 && Math.abs(ry - bh / 2 - (((x >> 1) % 4) < 2 ? (x >> 1) % 2 : 1 - (x >> 1) % 2) * 2 + 1) < 1) return bi % 4 === 1 ? zz : zz2;
      if (bi % 2 === 0 && (x % 8) === 4 && Math.abs(ry - bh / 2) < 1) return dot;
      return bands[((bi % 5) + 5) % 5];
    });
  } };

STG.newyear = { name: 'Firework bloom', desc: 'Shells burst into overlapping firework blooms, then the sky dissolves into falling glitter.', dur: 1540,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const n = Math.max(2, Math.round(Math.max(W, H) / Math.min(W, H) * 2)), nx = W >= H ? n + 1 : 3, ny = W >= H ? 3 : n + 1;
    const cw = W / nx, ch = H / ny, cd = Math.hypot(cw, ch), night = g.c('#0a0a26'), night2 = g.c('#14143a'), white = g.c('#ffffff');
    const cols = g.T.burst.length ? g.T.burst : [g.c('#ffd23a'), g.c('#ff4a7a'), g.c('#3af0ff')];
    const bloom = (x, y, aa) => {
      const ci = Math.floor(x / cw), cj = Math.floor(y / ch);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const bx = (i + 0.5 + (g.hash(i, j, 1) - 0.5) * 0.5) * cw, by = (j + 0.5 + (g.hash(i, j, 2) - 0.5) * 0.5) * ch;
        const r = cd * E.outE(cl((aa - g.hash(i, j, 3) * 0.4) / 0.6)), d = Math.hypot(x - bx, y - by);
        if (d < r) { const th = Math.atan2(y - by, x - bx) / 6.2832 * 14 + g.hash(i, j, 4) * 14, sp = th - Math.floor(th);
          if (r - d < 1.6 && r < cd * 0.98) return white;
          if (sp < 0.3 && d > r * 0.25 && d < cd * 0.7) return cols[(i * 3 + j) % cols.length];
          if (d < 2.5) return white;
          return g.bay(x, y) < d / cd * 0.5 ? night2 : night; }
      }
      return 0;
    };
    if (b > 0) {
      const thr = E.inQ(b) * 1.02;
      g.each((x, y) => g.hash(x >> 1, y >> 1, 77) >= thr ? (g.hash(x >> 1, y >> 1, 77) < thr + 0.04 ? cols[(x + y) % cols.length] : (bloom(x, y, 1) || night)) : 0);
      for (let i = 0; i < 50; i++) g.px(g.hash(i, 5) * W, (g.hash(i, 6) * 0.6 + b * 0.8) * H, i % 3 ? cols[i % cols.length] : white);
    } else g.each((x, y) => bloom(x, y, a));
  } };

STG.forest = { name: 'Fairy spiral', desc: 'A spiral of moss and fireflies winds in toward the centre, then unwinds back out.', dur: 1440,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), R = Math.hypot(cx, cy) + 2, turns = 2;
    const moss = [g.c('#0e2a16'), g.c('#16402a'), g.c('#21583a')], glow = g.c('#d8ff7a'), glow2 = g.c('#9adf4a'), mush = g.c('#ff6a5a');
    const f = b > 0 ? 1 - E.ioQ(b) : E.ioQ(a) * 1.002;
    g.each((x, y) => {
      const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy) / R, th = (Math.atan2(dy, dx) / 6.2832 + 1 + p * 0.3) % 1;
      const s = ((1 - r) * turns + th) / (turns + 1);
      if (!(s < f)) return 0;
      const edge = f - s;
      if (edge < 0.012 && f < 0.999) return glow;
      if (edge < 0.025 && f < 0.999) return glow2;
      const h = g.hash(x >> 1, y >> 1, 31);
      if (h < 0.012) return (((p * 30) | 0) + (x >> 1)) & 1 ? glow : glow2;
      if (h > 0.996) return mush;
      return moss[Math.min(2, (g.noise2(x, y, 0.15, 5) * 2.2 + g.bay(x, y) * 0.8) | 0)];
    });
  } };

STG.matrix = { name: 'Code rain', desc: 'Columns of green glyphs pour down at their own speeds, then drain off the bottom.', dur: 1190,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const bg = g.c('#001a08'), dim = g.c('#0e5a24'), mid = g.c('#22b84a'), hi = g.c('#7affa0'), head = g.c('#e8ffe8');
    const fr = (p * 12) | 0;
    g.each((x, y) => {
      const i = (x / 4) | 0, lx = x % 4, d = g.hash(i, 1) * 0.42;
      let front, cov, lead;
      if (b > 0) { const t = (H + 16) * E.inQ(cl((b - g.hash(i, 2) * 0.42) / 0.58)); cov = y >= t; lead = y - t; }
      else { front = (H + 16) * E.inQ(cl((a - d) / 0.58)); cov = y < front; lead = front - y; }
      if (!cov) return 0;
      if (lx === 3) return bg;
      const row = (y / 6) | 0, ly = y % 6; if (ly === 5) return bg;
      const gl = g.hash(i, row, ((fr + g.hash(i, 9) * 8) | 0) >> (g.hash(i, row) < 0.7 ? 2 : 0));
      const on = ((gl * 65536) >> (ly * 3 + lx)) & 1;
      if (!on) return bg;
      if (b === 0 && lead < 6) return head;
      if (b === 0 && lead < 18) return hi;
      return g.hash(i, row, 4) < 0.25 ? hi : g.hash(i, row, 5) < 0.5 ? mid : dim;
    });
  } };

STG.ice = { name: 'Flash freeze', desc: 'Frost crystals spread from the four corners and lock the screen in ice, which then shatters away shard by shard.', dur: 1340,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), s = 14, md = Math.hypot(W / 2, H / 2);
    const faces = ['#9fd8f5', '#7cc4ec', '#5aa8e0', '#c8ecff'].map(g.c), white = g.c('#ffffff'), frost = g.c('#e6f6ff');
    const ni = Math.ceil(W / s) + 2, nj = Math.ceil(H / s) + 2, SX = new Float32Array(ni * nj), SY = new Float32Array(ni * nj), ST = new Uint8Array(ni * nj), SF = new Uint32Array(ni * nj), SC = new Uint8Array(ni * nj);
    for (let jj = 0; jj < nj; jj++) for (let ii = 0; ii < ni; ii++) {
      const i = ii - 1, j = jj - 1, k = jj * ni + ii, sx = (i + 0.15 + g.hash(i, j, 1) * 0.7) * s, sy = (j + 0.15 + g.hash(i, j, 2) * 0.7) * s;
      SX[k] = sx; SY[k] = sy; SF[k] = faces[(g.hash(i, j, 6) * 4) | 0]; SC[k] = g.hash(i, j, 7) < 0.5 ? 1 : 0;
      let st;
      if (b > 0) { const t = g.hash(i, j, 5) * 0.88; st = b >= t ? 0 : b > t - 0.07 ? 2 : 1; }
      else { const corner = Math.min(Math.hypot(sx, sy), Math.hypot(W - sx, sy), Math.hypot(sx, H - sy), Math.hypot(W - sx, H - sy)) / md, t = cl(corner) * 0.75 + g.hash(i, j, 3) * 0.13; st = a < t ? 0 : a < t + 0.05 ? 3 : 1; }
      ST[k] = st;
    }
    g.each((x, y) => {
      const ci = Math.floor(x / s) + 1, cj = Math.floor(y / s) + 1;
      let d1 = 1e9, d2 = 1e9, kk = 0;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= ni || j >= nj) continue;
        const k = j * ni + i, dx = x - SX[k], dy = y - SY[k], d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; kk = k; } else if (d < d2) d2 = d;
      }
      const st = ST[kk]; if (st === 0) return 0; if (st === 2) return white; if (st === 3) return frost;
      d1 = Math.sqrt(d1); d2 = Math.sqrt(d2);
      if (d2 - d1 < 1.3) return white;
      return d1 < 3 && SC[kk] ? frost : SF[kk];
    });
  } };

STG.slime = { name: 'Goo splat', desc: 'Toxic slime blobs splat onto the screen and merge into one sheet, which then melts down in stringy drips.', dur: 1410,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const dark = g.c('#2a8a14'), mid = g.c('#5ae02a'), lite = g.c('#b8ff6a'), bub = g.c('#e8ffb8'), rim = g.c('#164a0a');
    if (b > 0) {
      g.each((x, y) => {
        const lag = Math.pow(g.noise(x, 0.22, 4), 3) * 46 + g.noise(x, 0.6, 5) * 6, top = (H + 56) * E.inQ(b) - lag;
        if (y < top) return 0; const d = y - top;
        if (d < 1.5) return rim; if (d < 4) return lite;
        return g.hash(x >> 1, (y + ((p * 60) | 0)) >> 1, 8) < 0.02 ? bub : (g.noise2(x, y, 0.1, 3) > 0.6 ? dark : mid);
      });
      return;
    }
    const n = 10, rr = Math.min(W, H) * 0.34, blobs = [];
    for (let i = 0; i < n; i++) { const k = E.outBack(cl((a - i / n * 0.45) / 0.5)); if (k > 0) blobs.push([g.hash(i, 1) * W, g.hash(i, 2) * H, (rr * (0.7 + g.hash(i, 3) * 0.6) * k) ** 2]); }
    const lift = E.inC(a) * 1.05;
    g.each((x, y) => {
      let f = lift; for (const [bx, by, r2] of blobs) f += r2 / ((x - bx) ** 2 + (y - by) ** 2 + 1);
      if (f < 1) return 0;
      if (f < 1.12) return rim; if (f < 1.35) return lite;
      return g.hash(x >> 1, y >> 1, 8) < 0.02 ? bub : (g.noise2(x, y, 0.1, 3) > 0.6 ? dark : mid);
    });
  } };

STG.vaporwave = { name: 'VHS tracking', desc: 'Tape-tracking bands of sunset colour jitter in with RGB split, then the picture rolls up and away.', dur: 1260,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), fr = (p * 30) | 0;
    const sky = ['#2a0a4a', '#5a1a7a', '#a02a8a', '#ff4fa8', '#ff9ac8', '#7ae8ff'].map(g.c), cyan = g.c('#00f0ff'), mag = g.c('#ff2bd6'), noise = g.c('#f4f4ff');
    const tex = (x, ly) => { if (g.hash(ly >> 0, fr, 3) < 0.03) return noise; const k = cl(ly / H) * 5.99, i = k | 0; return g.bay(x, ly) < k - i ? sky[Math.min(5, i + 1)] : sky[i]; };
    if (b > 0) {
      const edge = (H + 6) * (1 - E.inQ(b)) - 6, roll = b * H * 0.8;
      g.each((x, y) => {
        if (y >= edge) return 0;
        if (edge - y < 5) return g.hash(x, y, fr) < 0.5 ? noise : (g.hash(x, y, fr + 1) < 0.5 ? cyan : mag);
        return tex(x, ((y + roll) % H + H) % H);
      });
      return;
    }
    let y0 = 0, k = 0; const bands = [];
    while (y0 < H) { const h = 3 + ((g.hash(k, 1) * 11) | 0); bands.push([y0, h, k]); y0 += h; k++; }
    for (const [by, bh, bk] of bands) {
      const t = g.hash(bk, 7) * 0.55, e = E.outQ(cl((a - t) / 0.45)), dir = g.hash(bk, 8) < 0.5, jit = e < 1 ? (g.hash(bk, fr) - 0.5) * 8 : 0;
      if (e <= 0) continue;
      const ex = e * (W + 24) - 12 + jit;
      for (let y = by; y < Math.min(H, by + bh); y++) for (let x = 0; x < W; x++) {
        const lead = dir ? ex - x : x - (W - ex); if (lead < 0) continue;
        g.buf[y * W + x] = lead < 2 && e < 1 ? cyan : lead < 4 && e < 1 ? mag : tex(x + (e < 1 ? jit : 0), y);
      }
    }
  } };

const FISH = ['..##....', '.####.#.', '########', '.####.#.', '..##....'];
STG.coral = { name: 'Fish school', desc: 'A dense school of reef fish streams across right to left, its tail clearing the way behind it.', dur: 1480,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const sea = g.c('#0a4a7a'), sea2 = g.c('#0d5a8e'), fishC = ['#ff8a3a', '#ffd23a', '#3ae0c8', '#ff6a9a'].map(g.c), eye = g.c('#0a1a2a'), bub = g.c('#bff6ff');
    const sh = p * 70;
    g.each((x, y) => {
      const wave = 6 * Math.sin(y * 0.15 + p * 10) + 3 * g.hash(y >> 2, 6);
      const cov = b > 0 ? x < W + 12 - (W + 40) * E.ioQ(b) + wave : x > W + 12 - (W + 40) * E.ioQ(a) + wave;
      if (!cov) return 0;
      const row = Math.floor(y / 7), ly = y - row * 7, X = x + sh * (1 + (row % 3) * 0.25) + row * 5, col = Math.floor(X / 11), lx = Math.floor(X - col * 11);
      if (ly < 5 && lx < 8 && FISH[ly][lx] === '#') return (lx === 1 && ly === 1) ? eye : fishC[(row + col) % 4];
      if (g.hash(x >> 1, (y + (p * 40 | 0)) >> 1, 12) < 0.008) return bub;
      return (y >> 3) & 1 ? sea2 : sea;
    });
  } };

STG.starry = { name: 'Swirling night', desc: 'Brush-stroke night sky swirls in from the edges toward the centre, then unwinds outward from the middle.', dur: 1580,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), Rm = Math.hypot(cx, cy);
    const blues = ['#0e1f5a', '#1e3a8a', '#3a6ad0', '#9ec8ff'].map(g.c), star = g.c('#ffd84a'), star2 = g.c('#fff4b8');
    const thr = b > 0 ? 1.3 * E.ioQ(b) - 0.15 : 1.15 - 1.3 * E.ioQ(a);
    const stars = [[0.22, 0.3], [0.72, 0.22], [0.5, 0.7], [0.88, 0.62], [0.12, 0.78]];
    g.each((x, y) => {
      const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), th = Math.atan2(dy, dx), v = r / Rm + 0.12 * Math.sin(th * 3 + r * 0.08 + p * 2);
      if (!(v > thr)) return 0;
      if (v - thr < 0.025 && thr > -0.1 && thr < 1.1) return star;
      for (const [sx, sy] of stars) { const d = Math.hypot(x - sx * W, y - sy * H); if (d < 2.2) return star2; if (Math.abs(d - 4.5 - Math.sin(p * 12) * 0.6) < 0.7) return star; }
      const stroke = Math.sin(r * 0.55 - th * 4 + p * 5) + (g.hash((x + y) >> 2, (x - y) >> 2, 4) - 0.5) * 0.9;
      return blues[stroke > 0.9 ? 3 : stroke > 0.2 ? 2 : stroke > -0.5 ? 1 : 0];
    });
  } };

STG.rainy = { name: 'Windshield wiper', desc: 'A wiper blade sweeps rain-streaked glass across the screen, then sweeps back to clear it.', dur: 1150,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), px0 = W / 2, py0 = H + 3, L = Math.hypot(W / 2, H + 3) + 4;
    const glass = g.c('#3a4a62'), streak = g.c('#5a6e8c'), drop = g.c('#a8c4e8'), dropD = g.c('#2a3650'), blade = g.c('#14141c'), arm = g.c('#2a2a34');
    const cur = b > 0 ? Math.PI * 1.04 * E.ioC(b) : Math.PI - Math.PI * 1.04 * E.ioC(a);
    g.each((x, y) => {
      const ang = Math.atan2(py0 - y, x - px0), dist = Math.hypot(x - px0, py0 - y);
      if (Math.abs(ang - cur) * dist < 1.6 && cur > -0.05 && cur < Math.PI + 0.05) return dist > L * 0.25 ? blade : arm;
      if (!(ang > cur)) return 0;
      const sx = x % 7, dh = g.hash(x, (y + ((p * 50) | 0) * (1 + (x % 3))) >> 2, 3);
      if (sx === 0 && dh < 0.5) return streak;
      const ci = Math.floor(x / 9), cj = Math.floor(y / 9), ddx = x - (ci * 9 + 4), ddy = y - (cj * 9 + 4), rr = 1 + g.hash(ci, cj) * 2.2;
      if (g.hash(ci, cj, 2) < 0.45 && ddx * ddx + ddy * ddy <= rr * rr) return ddy > 0 ? dropD : drop;
      return glass;
    });
  } };

STG.sunflower = { name: 'Sunflower bloom', desc: 'A giant sunflower spins open from the centre with golden petals, then its heart opens to reveal the next page.', dur: 1390,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), R0 = Math.hypot(cx, cy) / 0.72 + 3, n = 12;
    const pet = g.c('#ffd23a'), pet2 = g.c('#f0a81e'), vein = g.c('#c8780e'), seed = g.c('#5a3212'), seed2 = g.c('#8a5426'), seed3 = g.c('#2e1808');
    const shape = (th) => 0.72 + 0.28 * Math.abs(Math.cos(n * th / 2));
    g.each((x, y) => {
      const dx = x - cx, dy = y - cy, r = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
      if (b > 0) { const sh = shape(th - p * 1.5); if (!(r > R0 * E.inQ(b) * sh)) return 0; }
      else { const sh = shape(th + p * 1.5); if (!(r < R0 * E.outBack(a) * sh)) return 0; }
      const R = R0 * (b > 0 ? 1 : Math.max(0.05, E.outBack(a)));
      if (r < R * 0.26) { const k = (Math.floor(r * 0.9) + Math.floor((th + 3.2) * r * 0.5)) % 3; return k === 0 ? seed : k === 1 ? seed2 : seed3; }
      if (r < R * 0.29) return seed3;
      const c = Math.abs(Math.cos(n * (th + p * 1.5 * (b > 0 ? -1 : 1)) / 2));
      return c < 0.12 ? vein : c < 0.45 ? pet2 : pet;
    });
  } };

STG.chocolate = { name: 'Bar snap', desc: 'Chocolate squares press into a bar with caramel drizzle, then the bar snaps and the pieces drop.', dur: 1470,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), tw = 16, th = 12, ni = Math.ceil(W / tw), nj = Math.ceil(H / th);
    const hi = g.c('#8a4a26'), base = g.c('#5e2e14'), lo = g.c('#3a1a0a'), groove = g.c('#22100a'), car = g.c('#e8a040'), car2 = g.c('#ffd08a');
    const tile = (lx, ly, gx, gy) => {
      if (lx < 0 || ly < 0 || lx >= tw || ly >= th) return 0;
      const wave = gy - (H * 0.45 + Math.sin(gx * 0.09) * H * 0.22);
      if (Math.abs(wave) < 1.2) return car2; if (Math.abs(wave) < 2.4) return car;
      const wave2 = gy - (H * 0.78 + Math.sin(gx * 0.13 + 2) * H * 0.12); if (Math.abs(wave2) < 1.6) return car;
      if (lx === 0 || ly === 0) return groove;
      if (lx < 3 || ly < 3) return hi; if (lx > tw - 3 || ly > th - 3) return lo; return base;
    };
    if (b > 0) {
      g.each((x, y) => {
        const i = Math.floor(x / tw);
        for (let j = nj - 1; j >= 0; j--) { const t = g.hash(i, 3) * 0.3 + (nj - 1 - j) / nj * 0.1, drop = (H + th * 2) * E.inQ(cl((b - t) / 0.6)) + (drop0(i, j, b, t));
          const ly = y - drop - j * th; if (ly >= 0 && ly < th) return tile(x - i * tw, ly, x, y - drop); }
        return 0;
      });
      return;
    }
    g.each((x, y) => {
      const i = Math.floor(x / tw), j = Math.floor(y / th), t = (i + j) / (ni + nj) * 0.4 + g.hash(i, j) * 0.1, k = E.outBack(cl((a - t) / 0.45));
      if (k <= 0.02) return 0;
      const cx = i * tw + tw / 2, cy = j * th + th / 2, lx = (x - cx) / k + tw / 2, ly = (y - cy) / k + th / 2;
      return tile(Math.floor(lx), Math.floor(ly), x, y);
    });
  } };
const drop0 = (i, j, b, t) => b > t ? Math.sin((b - t) * 40 + i) * 0.6 : 0;

const FRUIT = [['#ff9a1e', '#ffc65a', '#e86a0e'], ['#8ad83a', '#c8f07a', '#4a9a1e'], ['#ff4a6a', '#ff8a9a', '#2a8a3a'], ['#ffd23a', '#fff08a', '#c89a1e']];
STG.tropical = { name: 'Fruit clock', desc: 'Juicy fruit wedges sweep around like a clock hand, then keep turning to clear the screen.', dur: 1210,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), Rm = Math.hypot(cx, cy);
    const F = FRUIT.map(f => f.map(g.c)), seed = g.c('#1a1a1a'), leaf = g.c('#2ac84a'), white = g.c('#fff8e0');
    const sweep = b > 0 ? E.ioQ(b) : E.ioQ(a) * 1.001;
    g.each((x, y) => {
      const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), ph = (Math.atan2(x + 0.5 - cx, -(y + 0.5 - cy)) / 6.2832 + 1) % 1;
      if (b > 0 ? ph < sweep : ph >= sweep) return 0;
      if (Math.abs(ph - sweep) * 6.2832 * Math.max(r, 4) < 2 && sweep > 0.01 && sweep < 0.99) return leaf;
      const w = Math.floor(ph * 8), f = F[w % 4], sub = ph * 8 - w;
      if (sub < 0.025 * Math.max(1, 30 / Math.max(r, 1))) return white;
      const rr = (r % 22) / 22;
      if (rr > 0.86) return f[2]; if (rr > 0.8) return white;
      if (w % 4 === 2 && Math.abs(sub - 0.5) < 0.04 && Math.abs(rr - 0.5) < 0.08) return seed;
      return (Math.floor(sub * 6) & 1) ? f[0] : f[1];
    });
  } };

STG.gameboy = { name: 'DMG fade', desc: 'A stepped four-shade Game Boy palette fade, dithered on the LCD grid, then stepped back to light.', dur: 1000,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const sh = ['#9bbc0f', '#8bac0f', '#306230', '#0f380f'].map(g.c), grid = g.c('#0a2a0a');
    const step = b > 0 ? Math.floor((1 - b) * 4.999) : Math.floor(a * 4.999), lvl = step / 4;
    if (step <= 0) return;
    const col = sh[Math.min(3, step - 1 + (b > 0 ? 0 : 0))], col2 = sh[Math.min(3, step)];
    g.each((x, y) => {
      if (!(g.bay(x >> 1, y >> 1) < lvl)) return 0;
      if (step >= 4) return (x % 3 === 2 || y % 3 === 2) ? grid : sh[3];
      return ((x + y) & 1) ? col : col2;
    });
  } };

STG.pirate = { name: 'Map unroll', desc: 'A parchment treasure map unrolls across the screen, path and X and all, then rolls itself back up.', dur: 1510,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const parch = g.c('#e8d4a0'), stain = g.c('#d4b87a'), ink = g.c('#6a4a22'), red = g.c('#b8281e'), roll = ['#c8a868', '#a8884a', '#806030', '#5a4020'].map(g.c), sea = g.c('#a8c8b8');
    const fx = b > 0 ? (W + 16) * E.inQ(b) - 8 : (W + 16) * E.outQ(a) - 8;
    g.each((x, y) => {
      const inRoll = b > 0 ? (x < fx && x >= fx - 7) : (x >= fx && x < fx + 7);
      if (inRoll) { const k = b > 0 ? fx - x : x - fx; return roll[[0, 1, 2, 3, 2, 1, 0][Math.min(6, Math.floor(k))]]; }
      if (b > 0 ? x < fx : x >= fx) return 0;
      const coast = H * 0.5 + Math.sin(x * 0.06) * H * 0.18 + Math.sin(x * 0.17) * 4;
      if (Math.abs(y - coast) < 1) return ink;
      const path = H * 0.62 + Math.sin(x * 0.05 + 1) * H * 0.18;
      if (Math.abs(y - path) < 1 && (x % 5) < 3 && x > W * 0.12 && x < W * 0.8) return red;
      const xx = W * 0.8, xy = H * 0.62 + Math.sin(xx * 0.05 + 1) * H * 0.18;
      if ((Math.abs((x - xx) - (y - xy)) < 1 || Math.abs((x - xx) + (y - xy)) < 1) && Math.abs(x - xx) < 4) return red;
      const ccx = W * 0.14, ccy = H * 0.24, cr = Math.hypot(x - ccx, y - ccy);
      if (Math.abs(cr - 7) < 0.7 || (cr < 7 && (Math.abs(x - ccx) < 1 || Math.abs(y - ccy) < 1))) return ink;
      if (y > coast + 1) return g.noise2(x, y, 0.08, 9) > 0.62 ? stain : sea;
      return g.noise2(x, y, 0.08, 9) > 0.62 ? stain : parch;
    });
  } };

STG.noir = { name: 'Iris & frame slip', desc: 'A grainy silent-film iris closes to a pinpoint, then the black frame slips up the projector gate.', dur: 1360,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), Rm = Math.hypot(cx, cy * 1.15) + 3, fr = (p * 24) | 0;
    const black = g.c('#0a0a0a'), grain = g.c('#262626'), scr = g.c('#4a4a4a'), ring = g.c('#bdbdbd'), hole = g.c('#d8d8d8');
    const scx = (g.hash(fr, 1) * W) | 0;
    const tex = (x, y) => (x === scx || x === scx + 1 && g.hash(fr, 2) < 0.3) ? scr : g.hash(x, y, fr) < 0.06 ? grain : black;
    if (b > 0) {
      const edge = (H + 3) * (1 - E.inC(b)) - 3;
      g.each((x, y) => {
        if (y >= edge) return 0;
        if (edge - y < 2) return ring;
        const ly = (y - edge + H * 4) % 12;
        if (((x >= 2 && x <= 4) || (x >= W - 5 && x <= W - 3)) && ly > 3 && ly < 9) return hole;
        return tex(x, y);
      });
      return;
    }
    const rad = Rm * (1 - E.ioC(a));
    g.each((x, y) => {
      const d = Math.hypot(x - cx, (y - cy) * 1.15);
      if (d < rad) return 0;
      if (d - rad < 2.5 && rad > 0.5) return g.bay(x, y) < 0.5 ? ring : grain;
      return tex(x, y);
    });
  } };

STG.rainbow = { name: 'Rainbow arcs', desc: 'Rainbow bands spill out from the corner in growing arcs, then the colours roll off past the far edge.', dur: 1290,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), Rm = Math.hypot(W, H) + 2;
    const RB = ['#e8322e', '#ff8a1e', '#ffd83a', '#3ac84a', '#2a8aff', '#7a4ae0'].map(g.c), white = g.c('#ffffff');
    const fr = Rm * (b > 0 ? E.inC(b) : E.outC(a)), ph = p * 60;
    g.each((x, y) => {
      const d = Math.hypot(x, y - H);
      if (b > 0 ? d <= fr : d >= fr) return 0;
      if (Math.abs(d - fr) < 2) return white;
      const k = Math.floor((d - ph) / 6); return RB[((k % 6) + 6) % 6];
    });
  } };

STG.tokyo = { name: 'Neon signs', desc: 'A wall of neon sign tiles buzzes on in random order with flicker, then shorts out tile by tile.', dur: 1430,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), tw = 16, th = 12, fr = (p * 40) | 0;
    const bg = g.c('#120a24'), bg2 = g.c('#1c1036'), neon = ['#ff3aa8', '#3af0ff', '#ffe23a', '#a86aff'].map(g.c), glow = ['#6a1a4a', '#1a5a6a', '#6a5a1a', '#3a2a6a'].map(g.c);
    g.each((x, y) => {
      const i = Math.floor(x / tw), j = Math.floor(y / th), lx = x - i * tw, ly = y - j * th;
      let on;
      if (b > 0) { const t = g.hash(i, j, 3) * 0.75; on = b < t || (b < t + 0.12 && g.hash(i, j, fr) > 0.5); }
      else { const t = g.hash(i, j, 1) * 0.75; on = a >= t + 0.12 || (a >= t && g.hash(i, j, fr) > 0.45); }
      if (!on) return 0;
      const c = (g.hash(i, j, 5) * 4) | 0, N = neon[c], G = glow[c];
      if (lx === 0 || ly === 0) return bg;
      if ((lx === 1 || lx === tw - 1 || ly === 1 || ly === th - 1)) return G;
      const gs = g.hash(i, j, 6);
      const hz = ly === 4 || (ly === 8 && gs > 0.5), vt = lx === 4 + ((gs * 8) | 0) && ly > 2 && ly < 10, vt2 = lx === 11 && gs < 0.4 && ly > 4;
      if ((hz && lx > 2 && lx < 14) || vt || vt2) return N;
      if (((hz || vt) === false) && (Math.abs(ly - 4) === 1 || (ly === 7 || ly === 9) && gs > 0.5) && lx > 2 && lx < 14) return G;
      return (i + j) & 1 ? bg : bg2;
    });
  } };

const GLYPH = [['.#.', '###', '.#.', '.#.'], ['###', '#.#', '###', '...'], ['#..', '###', '..#', '...'], ['.#.', '#.#', '.#.', '###']];
STG.egypt = { name: 'Tomb slab', desc: 'A carved sandstone slab slams down with a burst of dust, then grinds aside like a tomb door.', dur: 1560,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const st = g.c('#d8b070'), st2 = g.c('#c89a58'), mort = g.c('#8a6a3a'), carve = g.c('#7a5226'), gold = g.c('#ffd24a'), lapis = g.c('#2a4ab8'), dust = g.c('#f0dca8');
    const slab = (lx, ly) => {
      if (ly > H - 6) return ((lx >> 2) & 1) ? gold : lapis;
      if (ly > H - 8) return gold;
      const row = Math.floor(ly / 16), bx = lx + (row & 1) * 12, col = Math.floor(bx / 24), ix = bx - col * 24, iy = ly - row * 16;
      if (ix === 0 || iy === 0) return mort;
      const gl = GLYPH[(g.hash(col, row) * 4) | 0], gx = ix - 10, gy = iy - 6;
      if (gx >= 0 && gx < 3 && gy >= 0 && gy < 4 && gl[gy][gx] === '#') return carve;
      return g.hash(lx, ly, 3) < 0.08 ? st2 : st;
    };
    if (b > 0) {
      const ox = (W + 2) * E.ioQ(b);
      g.each((x, y) => { const lx = Math.floor(x + ox); if (lx >= W) return 0; if (W - lx < 2) return mort; return slab(lx, y); });
      if (b < 0.92) for (let i = 0; i < 30; i++) g.px(W - ox + g.hash(i, 1) * 6, g.hash(i, 2) * H, dust);
      return;
    }
    const yb = (H + 6) * E.inC(a) - 2, shift = yb - H - 4;
    g.each((x, y) => y < yb ? slab(x, Math.floor(y - shift)) : 0);
    if (a > 0.8) { const k = (a - 0.8) / 0.2; for (let i = 0; i < 60; i++) { const s = g.hash(i, 1) < 0.5 ? -1 : 1, x = W / 2 + s * (g.hash(i, 2) * W * 0.5 + k * 30), y = H - 2 - g.hash(i, 3) * 10 * k; g.px(x, y, dust); } }
  } };

STG.abyss = { name: 'Sonar dive', desc: 'Layers of deep-sea darkness descend with glowing plankton, then a sonar ping clears the screen in a ring.', dur: 1620,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), Rm = Math.hypot(cx, cy) + 4;
    const layers = ['#0a3a6a', '#072a52', '#051c3a', '#030f24', '#020814'].map(g.c), bio = [g.c('#3af0d8'), g.c('#9a6aff')], ring = g.c('#3af0d8'), ring2 = g.c('#1a7a8a');
    const deep = (x, y, depth) => { if (g.hash(x >> 1, y >> 1, 41) < 0.006) return bio[(g.hash(x >> 1, y >> 1, 42) * 2) | 0]; const k = Math.min(4, depth / 9 + g.bay(x, y) * 0.9); return layers[k | 0]; };
    if (b > 0) {
      const r = Rm * E.outQ(b);
      g.each((x, y) => { const d = Math.hypot(x - cx, y - cy); if (d < r) return Math.abs(d - (r - 9)) < 0.8 && r > 12 && b < 0.85 ? ring2 : 0; if (d - r < 2) return ring; return deep(x, y, 40); });
      return;
    }
    g.each((x, y) => {
      const front = (H + 22) * E.outQ(a) - 12 + 3 * Math.sin(x * 0.12 + p * 8) + 2 * Math.sin(x * 0.31 - p * 5);
      if (y >= front) return 0; return deep(x, y, front - y);
    });
  } };

STG.sunrise = { name: 'Rising sun', desc: 'A blazing sun swells up over the horizon to fill the sky, then keeps climbing up and out of frame.', dur: 1530,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), cx = W / 2, cy0 = H + 10, Rm = Math.hypot(W / 2, H + 10) + 3;
    const core = g.c('#fff4c0'), y1 = g.c('#ffd23a'), o1 = g.c('#ff9a2a'), r1 = g.c('#ff5a3a'), ray = g.c('#ffe27a');
    const R = b > 0 ? Rm : Rm * E.outQ(a), cy = b > 0 ? cy0 - (cy0 + Rm + 8) * E.inQ(b) : cy0;
    g.each((x, y) => {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
      const spike = (Math.floor((th + p * 0.8) * 16 / Math.PI) & 1) ? 7 : 0;
      if (d > R + spike) return 0;
      if (d > R) return ray;
      const k = d / Math.max(R, 1) + (g.bay(x, y) - 0.5) * 0.08;
      return k < 0.35 ? core : k < 0.62 ? y1 : k < 0.85 ? o1 : r1;
    });
  } };

STG.fire = { name: 'Firestorm', desc: 'Flickering flames climb up and engulf the screen, then it burns away in holes with glowing ember edges.', dur: 1330,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), t = p * 9;
    const F = ['#fff4a0', '#ffd23a', '#ff8a1e', '#e8401a', '#8a1a0a'].map(g.c), ember = g.c('#ffb03a'), ember2 = g.c('#c83a14');
    const flame = (x, y, depth) => { const k = Math.min(depth, 6 + g.noise2(x, y + t * 14, 0.1, 5) * 20) + (g.noise2(x, y + t * 12, 0.18, 2) - 0.5) * 8; return k < 2 ? F[0] : k < 5 ? F[1] : k < 11 ? F[2] : k < 20 ? F[3] : F[4]; };
    if (b > 0) {
      const thr = E.inQ(b) * 1.15 - 0.06;
      g.each((x, y) => { const n = g.noise2(x, y, 0.09, 7) * 0.8 + g.noise2(x, y, 0.3, 8) * 0.2; if (n < thr) return 0; const e = n - thr; if (e < 0.03) return ember; if (e < 0.07) return ember2; return flame(x, y, 22); });
      return;
    }
    g.each((x, y) => {
      const lick = g.noise(x, 0.15, ((t * 3) | 0)) * 10 + g.noise(x, 0.45, 9) * 5;
      const front = H + 16 - (H + 44) * E.ioQ(a) - lick;
      if (y < front) return 0; return flame(x, y, y - front);
    });
    for (let i = 0; i < 24; i++) g.px(g.hash(i, 1) * W, H - ((g.hash(i, 2) + p * 2) % 1) * H * 1.2 * a, i % 2 ? ember : F[1]);
  } };

STG.storm = { name: 'Thunderhead', desc: 'Storm clouds billow down from the sky, lightning cracks at the cut, then the clouds split open along a bolt of light.', dur: 1405,
  draw(g, p) {
    const { W, H, cy } = g, a = inn(p), b = out(p);
    const C = ['#1a1e2e', '#2a3048', '#3e4662', '#5a6482'].map(g.c), bolt = g.c('#ffffff'), boltG = g.c('#bfe0ff');
    const flash = p > 0.44 && p < 0.52 && ((p * 100) | 0) % 3 !== 0;
    const cloud = (x, y) => { const n = g.noise2(x + p * 30, y, 0.06, 3) * 0.7 + g.noise2(x, y, 0.2, 4) * 0.3; const k = Math.min(3, (n * 3.6 + g.bay(x, y) * 0.5 + (flash ? 1 : 0)) | 0); return C[k]; };
    if (b > 0) {
      const gap = (H / 2 + 8) * E.outQ(b);
      g.each((x, y) => { const off = 4 * g.noise(x, 0.2, 5) - 2, d = Math.abs(y - cy - off); if (d < gap) return 0; if (d - gap < 1.5) return boltG; return cloud(x, y); });
      return;
    }
    const thr = 1.02 - 1.1 * E.inQ(a);
    g.each((x, y) => { const f = g.noise2(x + p * 30, y, 0.06, 3) * 0.55 + (1 - y / H) * 0.45; if (f < thr) return 0; return cloud(x, y); });
    if (p > 0.38) { let x = W * (0.3 + g.hash((p * 20) | 0, 1) * 0.4), y = 0; while (y < H) { const nx = x + (g.hash(x | 0, y | 0, 3) - 0.5) * 10, ny = y + 4 + g.hash(y | 0, 4) * 6; g.line(x, y, nx, ny, bolt, 2); g.line(x + 1, y, nx + 1, ny, boltG); x = nx; y = ny; } }
  } };

STG.stone = { name: 'Brick stack', desc: 'Stone bricks drop and stack row by row from the bottom up, then crumble to dust.', dur: 1600,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), bw = 16, bh = 8, nj = Math.ceil(H / bh);
    const S = ['#7a7068', '#8e847a', '#6a6058'].map(g.c), mort = g.c('#3a332c'), top = g.c('#a89c8e'), dust = g.c('#9a8a76');
    const brick = (x, y, i, j, lx, ly) => { if (ly === 0 || lx === 0) return mort; if (ly === 1) return top; return g.hash(x, y, 2) < 0.1 ? S[2] : S[(g.hash(i, j) * 2) | 0]; };
    if (b > 0) {
      g.each((x, y) => { const j = Math.floor(y / bh), o = (j & 1) * 8, i = Math.floor((x + o) / bw), t = g.hash(i, j, 7) * 0.6, k = cl((b - t) / 0.4);
        if (g.bay(x, y) < k) return 0; const yy = y; return k > 0.05 ? dust : brick(x, yy, i, j, (x + o) - i * bw, y - j * bh); });
      return;
    }
    g.each((x, y) => {
      for (let j = nj - 1; j >= 0; j--) {
        const o = (j & 1) * 8, i = Math.floor((x + o) / bw), rb = nj - 1 - j, t = rb / nj * 0.6 + g.hash(i, j) * 0.08;
        const f = E.outBounce(cl((a - t) / 0.32)); if (f <= 0) continue;
        const off = -(1 - f) * (H + bh), ly = y - off - j * bh;
        if (ly >= 0 && ly < bh) return brick(x, y, i, j, (x + o) - i * bw, Math.floor(ly));
      }
      return 0;
    });
  } };

STG.blackhole = { name: 'Event horizon', desc: 'Darkness spirals in from every edge behind a burning accretion ring, then collapses into a single point.', dur: 1490,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), R = Math.hypot(cx, cy) / 0.7 + 3;
    const black = g.c('#000000'), r1 = g.c('#ffd23a'), r2 = g.c('#ff9a2a'), r3 = g.c('#7a2a8a'), lens = g.c('#2a1040');
    g.each((x, y) => {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx), sh = 1 + 0.3 * Math.sin(2 * th - d * 0.12 + p * 14);
      if (b > 0) { const r = R * (1 - E.ioQ(b)) * sh; if (d >= r) return 0; const e = r - d; if (e < 1.5 && r > 2) return r1; if (e < 3) return r2; return d < r * 0.12 + 1 ? lens : black; }
      const r = R * (1 - E.ioC(a)) * sh; if (d < r) return 0; const e = d - r; if (e < 1.5 && r > 1) return r1; if (e < 3.5 && r > 1) return r2; if (e < 6 && r > 1) return r3;
      return (Math.abs(d - Math.max(r, 0) - 12) < 0.6 && r > 1) ? lens : black;
    });
  } };

STG.strawberry = { name: 'Berry pop', desc: 'Strawberry and cream polka dots boing in with an elastic wobble along the diagonal, then shrink away.', dur: 1445,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), s = 12, ni = Math.ceil(W / s), nj = Math.ceil(H / s);
    const red = g.c('#ff3a5a'), red2 = g.c('#d8203e'), seed = g.c('#ffe27a'), pink = g.c('#ffb7c8'), pink2 = g.c('#ff8fb0'), hl = g.c('#ffffff'), leaf = g.c('#3ac84a');
    g.each((x, y) => {
      const ci = Math.floor(x / s), cj = Math.floor(y / s);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        const t = (i + j) / (ni + nj) * 0.5; let k;
        if (b > 0) k = 1 - E.inBack(cl((b - t) / 0.5)); else k = E.outElastic(cl((a - t) / 0.5));
        const r = s * 0.75 * k; if (r <= 0.3) continue;
        const dx = x - (i * s + s / 2), dy = y - (j * s + s / 2), d2 = dx * dx + dy * dy; if (d2 > r * r) continue;
        const berry = ((i + j) & 1) === 0;
        if (dx < -r * 0.3 && dy < -r * 0.3 && d2 < r * r * 0.4 && d2 > r * r * 0.15) return hl;
        if (berry) { if (dy < -r * 0.7) return leaf; if (((x + (y >> 1)) % 4 === 1) && (y % 3 === 1)) return seed; return dx + dy > r * 0.6 ? red2 : red; }
        return dx + dy > r * 0.6 ? pink2 : pink;
      }
      return 0;
    });
  } };

STG.lemonade = { name: 'Lemon roll', desc: 'A giant lemon slice rolls in from the left, spinning juicy segments, then rolls off to the right.', dur: 1310,
  draw(g, p) {
    const { W, H, cy } = g, a = inn(p), b = out(p), R = Math.hypot(W / 2, H / 2) + 4;
    const peel = g.c('#e8c81e'), peel2 = g.c('#c8a40e'), pith = g.c('#fff8d8'), flesh = g.c('#ffe25a'), flesh2 = g.c('#ffd02a'), ves = g.c('#fff0a0'), drop = g.c('#fff3a0');
    const ccx = b > 0 ? W / 2 + (W / 2 + R + 2) * E.inQ(b) : -R + (W / 2 + R) * E.outQ(a), rot = ccx / R;
    g.each((x, y) => {
      const dx = x - ccx, dy = y - cy, d = Math.hypot(dx, dy);
      if (d >= R) return 0;
      if (d > R - 2) return peel2; if (d > R - 4) return peel; if (d > R - 6) return pith;
      if (d < 4) return pith;
      const th = Math.atan2(dy, dx) - rot, seg = ((th / 6.2832 * 10) % 1 + 1) % 1;
      if (seg < 0.035 * Math.max(1, 40 / d) || seg > 1 - 0.035 * Math.max(1, 40 / d)) return pith;
      if (g.hash(Math.round(d / 3), Math.round(seg * 12), 3) < 0.25) return ves;
      return seg < 0.5 ? flesh : flesh2;
    });
    const lead = b > 0 ? ccx - R : ccx + R;
    for (let i = 0; i < 14; i++) g.px(lead + (g.hash(i, 1) - 0.5) * 16, (g.hash(i, 2) * H + p * 30 * (1 + g.hash(i, 3))) % H, drop);
  } };

STG.rosegold = { name: 'Diamond ripple', desc: 'Rose-gold diamond tiles ripple in from the corner with glitter, then ripple out in the same direction.', dur: 1240,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), s = 14, hs = s / 2;
    const F = ['#f4c0b0', '#e8a090', '#c8786a'].map(g.c), line = g.c('#fff0e8'), gl = g.c('#ffffff');
    g.each((x, y) => {
      const ax = Math.round(x / s) * s, ay = Math.round(y / s) * s, bx = Math.floor(x / s) * s + hs, by = Math.floor(y / s) * s + hs;
      const da = Math.abs(x - ax) + Math.abs(y - ay), db = Math.abs(x - bx) + Math.abs(y - by);
      const [ccx, ccy, d] = da <= db ? [ax, ay, da] : [bx, by, db];
      const t = (ccx + ccy) / (W + H) * 0.5;
      const k = (b > 0 ? 1 - E.inQ(cl((b - t) / 0.5)) : E.outBack(cl((a - t) / 0.5))) * 1.08;
      const R = hs * k; if (d > R || R < 0.5) return 0;
      if (R - d < 1 && k > 0.9 && k < 1.2) return line;
      if (g.hash(x, y, (p * 16) | 0) < 0.01) return gl;
      const dx = x - ccx, dy = y - ccy; return dx + dy < 0 ? F[0] : dx - dy < 0 ? F[1] : F[2];
    });
  } };

STG.emerald = { name: 'Facet flip', desc: 'Emerald triangle facets flip over from the centre column outward, then flip away from the edges inward.', dur: 1455,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), sw = 18, sh = 16, ni = Math.ceil(W / sw), mid = (ni - 1) / 2;
    const front = ['#1ec878', '#12a060', '#0e7a4a', '#2ae08a'].map(g.c), flash = g.c('#c8ffe8'), flash2 = g.c('#6af0b0'), edge = g.c('#a8ffd8');
    g.each((x, y) => {
      const i = Math.floor(x / sw), j = Math.floor(y / sh), flipD = (i + j) & 1;
      const lx = (x - i * sw) / sw, ly = (y - j * sh) / sh;
      const upper = flipD ? lx + ly < 1 : ly < lx;
      const cd = Math.abs(i - mid) / Math.max(1, mid), lag = upper ? 0 : 0.04;
      const u = b > 0 ? cl((b - (1 - cd) * 0.45 - lag) / 0.5) : cl((a - cd * 0.45 - lag) / 0.5);
      if (b === 0 && u <= 0) return 0; if (b > 0 && u >= 1) return 0;
      const k = b > 0 ? Math.cos(E.inQ(u) * Math.PI / 2) : Math.sin(E.outQ(u) * Math.PI / 2);
      if (k < 0.04) return 0;
      const ty = upper ? 1 / 3 : 2 / 3, yy = ty + (ly - ty) / k;
      if (yy < 0 || yy > 1) return 0;
      const inside = flipD ? (upper ? lx + yy < 1 : lx + yy >= 1) : (upper ? yy < lx : yy >= lx);
      if (!inside) return 0;
      if (k < 0.55) return k < 0.3 ? flash : flash2;
      const ed = Math.min(lx * sw, (1 - lx) * sw, yy * sh, (1 - yy) * sh, Math.abs(flipD ? lx + yy - 1 : yy - lx) * sh * 0.7);
      if (ed < 1) return edge;
      return front[(g.hash(i, j, upper ? 1 : 2) * 4) | 0];
    });
  } };

const HOLO = ['#ff9ee8', '#b49eff', '#8ee8ff', '#a0ffd0', '#fff3a0'];
STG.holo = { name: 'Foil shimmer', desc: 'Louvred strips of iridescent foil slide along the diagonal with a travelling glare band.', dur: 1120,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), span = W + H * 0.7, Hc = HOLO.map(g.c), white = g.c('#ffffff');
    g.each((x, y) => {
      const u = (x + y * 0.7) / span, s = Math.floor((x - y * 1.4 + H * 2) / 7), d = g.hash(s, 3) * 0.3;
      const f = (b > 0 ? E.ioQ(cl((b - d) / 0.7)) : E.ioQ(cl((a - d) / 0.7))) * 1.25 - 0.1;
      if (b > 0 ? u <= f : u >= f) return 0;
      if (Math.abs(f - u) < 0.03 && f > -0.05 && f < 1.1) return white;
      const h = (x * 0.012 + y * 0.018 + p * 2.2 + (s & 1) * 0.3) % 1 * 5, i = h | 0;
      return g.bay(x, y) < h - i ? Hc[(i + 1) % 5] : Hc[i];
    });
  } };

STG.glitch = { name: 'Datamosh', desc: 'Corrupted scanline slices jump in at random offsets with RGB noise, then break apart into dropped blocks.', dur: 1050,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), fr = (p * 30) | 0;
    const base = g.c('#0a0a12'), C = ['#ff2a6a', '#2af0ff', '#f4f4f4', '#7a2aff', '#16161e'].map(g.c);
    const tex = (x, y, bi) => { const h = g.hash(x >> 3, bi, fr >> 1); if (h < 0.08) return C[(h * 50 | 0) % 4]; if ((y & 1) && g.hash(y, fr) < 0.1) return C[4]; return g.hash(bi, 11) < 0.25 ? C[(bi % 4)] : base; };
    if (b > 0) {
      const thr = E.inQ(b) * 1.02;
      g.each((x, y) => { const bx = x >> 3, by = y >> 2, h = g.hash(bx, by, 51); if (h < thr) return 0; const j = h < thr + 0.08 ? ((g.hash(bx, fr) - 0.5) * 12) | 0 : 0; return tex(x + j, y, by >> 1); });
      return;
    }
    g.each((x, y) => {
      const bi = Math.floor(y / 3) + (g.hash(y >> 3, 9) < 0.3 ? 1 : 0), t = g.hash(bi, 5) * 0.45, e = Math.floor(cl((a - t) / 0.5) * 8) / 8, dir = g.hash(bi, 6) < 0.5;
      if (e <= 0) return 0;
      const jit = e < 1 ? (g.hash(bi, fr) - 0.5) * W * 0.2 : 0, ex = e * W * 1.1 + jit;
      if (dir ? x >= ex : x < W - ex) return (g.hash(x >> 4, bi, fr) < 0.04 * a) ? C[0] : 0;
      return tex(x, y, bi);
    });
  } };

STG.blueprint = { name: 'Plotter sketch', desc: 'Drafting hatch lines sketch across from the left and fill in a technical drawing, then a plotter bar erases it.', dur: 1550,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p);
    const paper = g.c('#1d4f9e'), g1 = g.c('#2c62b4'), g2 = g.c('#4a80cc'), ink = g.c('#cfe4ff'), rail = g.c('#9ab8e8'), bar = g.c('#e8f0ff'), pen = g.c('#ff6a3a');
    const drawing = (x, y) => {
      const r = Math.hypot(x - cx, y - cy), R = Math.min(W, H) * 0.3;
      if (Math.abs(r - R) < 0.7 || Math.abs(r - R * 0.45) < 0.7) return ink;
      if ((Math.abs(x - cx) < 0.6 || Math.abs(y - cy) < 0.6) && r < R * 1.25) return ink;
      if (y === Math.round(cy + R + 6) && x > cx - R && x < cx + R && (x & 1)) return ink;
      if (x % 48 === 0 || y % 48 === 0) return g2; if (x % 12 === 0 || y % 12 === 0) return g1; return paper;
    };
    if (b > 0) {
      const bx = (W + 12) * E.ioQ(b) - 6, hy = cy + Math.sin(p * 30) * H * 0.4;
      g.each((x, y) => { if (x < bx - 4) return 0; if (x < bx) return (y % 6 === 0) ? rail : bar; if (x < bx + 1 && Math.abs(y - hy) < 3) return pen; return drawing(x, y); });
      g.rect(bx - 6, hy - 3, 6, 6, pen);
      return;
    }
    g.each((x, y) => {
      const k = cl(a * 1.6 - (x / W) * 0.6); if (k <= 0) return 0;
      const ph = (x + y) % 8;
      if (k >= 1) return drawing(x, y);
      if (ph < 8 * k - 1) return k > 0.75 ? drawing(x, y) : paper;
      if (ph < 8 * k) return ink;
      return 0;
    });
  } };

STG.arcade = { name: 'CRT power cycle', desc: 'The screen breaks into big arcade pixels in random order, then collapses into a line and a dot like a CRT switching off.', dur: 1270,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p);
    const dark = ['#120a2a', '#1a1040', '#22124e'].map(g.c), acc = ['#ff3a6a', '#3af0ff', '#ffe23a', '#7aff5a'].map(g.c), scan = g.c('#08061a'), glow = g.c('#e8f4ff'), glow2 = g.c('#9ad8ff');
    const tex = (x, y) => { if (y & 1) return scan; const bx = x >> 4, by = y >> 4, h = g.hash(bx, by, 3); return h < 0.14 ? acc[(h * 28 | 0) % 4] : dark[(h * 3 | 0) % 3]; };
    if (b > 0) {
      let hh, hw;
      if (b < 0.55) { hh = (H / 2 + 1) * (1 - E.inQ(b / 0.55)); hw = W / 2 + 1; } else { hh = 1; hw = (W / 2 + 1) * (1 - E.outQ((b - 0.55) / 0.45)); }
      g.each((x, y) => { const dy = Math.abs(y + 0.5 - cy), dx = Math.abs(x + 0.5 - cx); if (dy >= Math.max(hh, 0.6) || dx >= hw) return 0;
        if (b >= 0.55) return dx < hw * 0.3 ? glow : glow2; if (hh - dy < 1.5) return glow; const fade = 1 - hh / (H / 2); return g.bay(x, y) < fade ? glow2 : tex(x, y); });
      return;
    }
    const lvl = E.inQ(a) * 1.02;
    g.each((x, y) => { const s = a < 0.5 ? 16 : a < 0.8 ? 8 : 4, h = g.hash(x / s | 0, y / s | 0, s); if (h >= lvl) return 0; return tex(x, y); });
  } };


// ---------- Agentopia Office pack stingers ----------
STG.corporate = { name: 'Tower rise', desc: 'Isometric glass towers shoot up from the street and fill the skyline, then keep climbing out of the top.', dur: 1425,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), cw = 10;
    const fL = g.c('#1a4078'), fR = g.c('#2a5c9e'), frame = g.c('#102850'), lit = g.c('#ffe9a8'), teal = g.c('#8ae8f0'), roof = g.c('#5a8ad0'), edge = g.c('#bfe0ff');
    g.each((x, y) => {
      const i = Math.floor(x / cw), lx = x - i * cw + 0.5, side = lx < cw / 2, rl = Math.abs(lx - cw / 2) / 2;
      let wy;
      if (b > 0) { const bot = (H + 30) * (1 - E.inC(cl((b - g.hash(i, 2) * 0.35) / 0.65))); if (y >= bot) return 0; wy = y + (H + 30 - bot); }
      else { const top = H + 8 - (H + 34 + 8 * g.hash(i, 3)) * E.outC(cl((a - g.hash(i, 1) * 0.4) / 0.6)); if (y < top - (cw / 4 - rl)) return 0; if (y < top + rl) return y < top + rl - 1 ? roof : edge; wy = y - top; }
      if (Math.abs(lx - cw / 2) < 0.6) return frame;
      const r = Math.floor(wy / 4), lr = ((wy % 4) + 4) % 4;
      if (lr < 2 && Math.floor(lx) % 3 === 1) return g.hash(i, r, Math.floor(lx)) < 0.4 ? (g.hash(i, r, 5) < 0.75 ? lit : teal) : (side ? frame : fL);
      return side ? fL : fR;
    });
  } };

STG.loft = { name: 'Roller shutter', desc: 'A ribbed steel roller shutter with a coral stripe rattles down, then rolls back up.', dur: 1315,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const R = ['#9aa0a8', '#7a8088', '#6a7078', '#3a3e46'].map(g.c), stripe = g.c('#ff8a5a'), stripe2 = g.c('#c8603a'), bar = g.c('#2a2e34'), handle = g.c('#c8a050');
    const moving = (b > 0 ? b : 1 - a) > 0.02 ? Math.sin(p * 90) * 1 : 0;
    const edge = b > 0 ? (H + 10) * (1 - E.inQ(b)) - 6 + moving : (H + 10) * E.outQ(a) - 6 + moving;
    g.each((x, y) => {
      if (y >= edge) return 0;
      const ly = Math.floor(y - edge + H * 4), d = edge - y;
      if (d < 4) return (d < 2 && Math.abs(x - W / 2) < 8) ? handle : bar;
      const band = ((ly % (H)) + H) % H;
      if (Math.abs(band - H * 0.45) < 3) return (ly & 3) === 3 ? stripe2 : stripe;
      return R[ly & 3];
    });
  } };

STG.nightshift = { name: 'Lights out', desc: 'Ceiling panels flicker and switch off row by row, then the desk monitors blink on one by one to light the way back.', dur: 1475,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), cw = 20, ch = 12, nj = Math.ceil(H / ch);
    const dark = g.c('#05070f'), panel = g.c('#0c1020'), flick = g.c('#fff4d8'), amber = g.c('#ffb43a'), glow = g.c('#5a3a14'), mon = g.c('#14182c');
    g.each((x, y) => {
      const i = Math.floor(x / cw), j = Math.floor(y / ch), lx = x - i * cw, ly = y - j * ch;
      const inMon = lx > 4 && lx < cw - 4 && ly > 2 && ly < ch - 3;
      const base = (lx === 0 || ly === 0) ? panel : (inMon ? mon : dark);
      if (b > 0) {
        const t1 = g.hash(i, j, 4) * 0.6;
        if (b < t1) return base;
        if (b < t1 + 0.08) return inMon ? amber : base;
        if (b < t1 + 0.3) return inMon ? 0 : ((lx === 4 || lx === cw - 4 || ly === 2 || ly === ch - 3) && lx >= 4 && lx <= cw - 4 && ly >= 2 && ly <= ch - 3 ? glow : base);
        return 0;
      }
      const t = (j / nj) * 0.5 + g.hash(i, j) * 0.3;
      if (a < t) return 0;
      if (a < t + 0.06) return ((p * 60) | 0) & 1 ? flick : base;
      return base;
    });
  } };

STG.cowork = { name: 'Page turn', desc: 'A cream book page curls over from the corner with its shadow, then the next page turns to reveal what is underneath.', dur: 1370,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), k = W / H * 0.6, curl = 0.07;
    const paper = g.c('#f6ecd8'), ink = g.c('#b8a888'), margin = g.c('#e8a090'), back = g.c('#d8c8a8'), back2 = g.c('#c4b290'), shade = g.c('#3a2a1a');
    const f = (b > 0 ? E.ioQ(b) : E.ioQ(a)) * (1.2 + curl) - 0.08 - curl;
    const pageTex = (x, y) => { if (x === Math.round(W * 0.12)) return margin; const r = Math.floor(y / 4); if ((y & 3) === 2 && x > W * 0.15 && x < W * (0.35 + g.hash(r, 1) * 0.55)) return ink; return paper; };
    g.each((x, y) => {
      const s = ((W - x) + (H - y) * k) / (W + H * k);
      if (b > 0) {
        if (s < f) return 0;
        if (s < f + curl) { const q = (s - f) / curl; return q < 0.25 ? back2 : back; }
        if (s < f + curl + 0.012) return shade;
        return pageTex(x, y);
      }
      if (s < f) return pageTex(x, y);
      if (s < f + curl) { const q = (s - f) / curl; return q > 0.75 ? back2 : back; }
      if (s < f + curl + 0.015 && f > -curl) return shade;
      return 0;
    });
  } };

STG.command = { name: 'Screen wall boot', desc: 'Dashboard screens power on in a spiral from the centre, line first then picture, and shut down from the edges in.', dur: 1160,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), tw = 24, th = 14, ni = Math.ceil(W / tw), nj = Math.ceil(H / th), ci = (ni - 1) / 2, cj = (nj - 1) / 2;
    const bez = g.c('#0e2a3a'), bg = g.c('#03101a'), cy_ = g.c('#3ae8ff'), cy2 = g.c('#1a8a9a'), or = g.c('#ff9a3a'), line = g.c('#e8fdff');
    g.each((x, y) => {
      const i = Math.floor(x / tw), j = Math.floor(y / th), lx = x - i * tw, ly = y - j * th;
      const cheb = Math.max(Math.abs(i - ci) / Math.max(1, ci), Math.abs(j - cj) / Math.max(1, cj));
      let hgt, wid;
      if (b > 0) { const u = cl((b - (1 - cheb) * 0.55 - g.hash(i, j, 2) * 0.08) / 0.3); if (u >= 1) return 0; if (u < 0.6) { hgt = th * (1 - E.inQ(u / 0.6)); wid = tw; } else { hgt = 0; wid = tw * (1 - (u - 0.6) / 0.4); } }
      else { const u = cl((a - cheb * 0.55 - g.hash(i, j, 1) * 0.08) / 0.3); if (u <= 0) return 0; if (u < 0.3) { hgt = 0; wid = tw * u / 0.3; } else { hgt = th * E.outQ((u - 0.3) / 0.7); wid = tw; } }
      const dy = Math.abs(ly + 0.5 - th / 2), dx = Math.abs(lx + 0.5 - tw / 2);
      if (hgt < 1) return (dy < 1 && dx <= wid / 2) ? line : 0;
      if (dy > hgt / 2 + 0.01) return 0;
      if (lx === 0 || ly === 0 || lx === tw - 1 || ly === th - 1) return bez;
      if (ly === 2 && lx > 2 && lx < 8) return or;
      if (lx % 4 === 2 && ly > th - 3 - Math.round(g.hash(i, j, lx) * (th - 6))) return g.hash(i, j, 9) < 0.3 ? or : cy_;
      return ly === th - 2 ? cy2 : bg;
    });
  } };

STG.servers = { name: 'Blade rack', desc: 'Server blades slide into the rack slot by slot from the top, LEDs blinking, then eject from the bottom up.', dur: 1220,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), sh = 6, nk = Math.ceil(H / sh), fr = (p * 30) | 0;
    const face = g.c('#14191e'), hi = g.c('#2e3842'), lo = g.c('#06080a'), handle = g.c('#8a96a2'), vent = g.c('#0a0d10');
    const LED = ['#3aff7a', '#ffb43a', '#3ab8ff'].map(g.c), red = g.c('#ff3a3a');
    g.each((x, y) => {
      const k = Math.floor(y / sh), ly = y - k * sh;
      let lead, lx;
      if (b > 0) { const u = cl((b - (nk - 1 - k) / nk * 0.5 - g.hash(k, 3) * 0.05) / 0.45), right = (W + 10) * (1 - E.inC(u)) - 5; if (x >= right) return 0; lx = x - right + W; lead = right - x; }
      else { const u = cl((a - k / nk * 0.5 - g.hash(k, 1) * 0.05) / 0.45), left = W - (W + 10) * E.outC(u) + 5; if (x < left) return 0; lx = x - left; lead = lx; }
      if (ly === 0) return hi; if (ly === sh - 1) return lo;
      if (lead < 2) return handle;
      if (lx % 9 === 5 && ly === 2) return b > 0 ? (fr & 1 ? red : face) : (g.hash(k, lx, fr >> 2) < 0.7 ? LED[(g.hash(k, lx) * 3) | 0] : face);
      if (ly === 3 && lx % 3 === 0 && lx % 27 > 14) return vent;
      return face;
    });
  } };

STG.circuit = { name: 'Trace flood', desc: 'Gold copper traces flood in from pins on both edges, then a square power-on window opens from the centre chip.', dur: 1060,
  draw(g, p) {
    const { W, H, cx, cy } = g, a = inn(p), b = out(p), n = 5, Dm = W / 2 + H / 2 + 4;
    const gold = g.c('#c8a040'), gold2 = g.c('#ffe48a'), pcb = g.c('#0a2e18'), pcb2 = g.c('#0e3a20'), via = g.c('#ffd04a'), edge = g.c('#fff8d0');
    if (b > 0) {
      const r = E.ioC(b) * 1.08;
      g.each((x, y) => { const d = Math.max(Math.abs(x + 0.5 - cx) / (W / 2), Math.abs(y + 0.5 - cy) / (H / 2)); if (d < r) return 0; if (d < r + 0.03) return edge; return ((y & 3) < 2) ? gold : pcb; });
      return;
    }
    const f = Dm * E.ioQ(a) * 1.02;
    g.each((x, y) => {
      let d = 1e9;
      for (let k = 0; k < n; k++) { const sy = (k + 0.5) / n * H; d = Math.min(d, x + Math.abs(y - sy), (W - 1 - x) + Math.abs(y - sy)); }
      if (d >= f) return 0;
      if (f - d < 2) return gold2;
      if (x % 12 === 6 && y % 12 === 6) return via;
      return ((y & 3) < 2) ? gold : ((x + y) % 9 === 0 ? pcb2 : pcb);
    });
  } };

STG.robots = { name: 'Press stamp', desc: 'A factory press stamps riveted steel and hazard-stripe plates down in rows, then lifts them off in reverse.', dur: 1525,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), bs = 16, ni = Math.ceil(W / bs), nj = Math.ceil(H / bs), N = ni * nj;
    const steel = g.c('#4a5460'), steel2 = g.c('#5a6470'), hiC = g.c('#7a8490'), shad = g.c('#22282e'), rivet = g.c('#c8d4e0'), yel = g.c('#ffb81a'), blk = g.c('#1a1a1a'), flash = g.c('#fff0c8');
    g.each((x, y) => {
      const i = Math.floor(x / bs), j = Math.floor(y / bs), lx = x - i * bs, k = j * ni + i;
      let ly = y - j * bs, fresh = false;
      if (b > 0) { const u = cl((b - (N - 1 - k) / N * 0.7) / 0.12); if (u >= 1) return 0; const keep = bs * (1 - E.inQ(u)); if (ly >= keep) return 0; ly += bs - keep; }
      else { const u = cl((a - 0.02 - k / N * 0.68) / 0.12); if (u <= 0) return 0; fresh = u < 0.5; }
      if (lx === 0 || ly === 0) return fresh ? flash : hiC;
      if (lx === bs - 1 || ly === bs - 1) return shad;
      if ((lx === 3 || lx === bs - 4) && (ly === 3 || ly === bs - 4)) return rivet;
      if ((i + j) % 3 === 0 && ly > 5 && ly < bs - 5) return ((lx + ly) >> 2) & 1 ? yel : blk;
      return ly < bs / 2 ? steel2 : steel;
    });
  } };

STG.diorama = { name: 'Cube stack', desc: 'Pastel isometric cubes stack up column by column from the floor, then sink back down out of sight.', dur: 1265,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), cw = 12, step = 6, s = 6;
    const F = [['#f4ecff', '#c8b0ff', '#9a84e0'], ['#fff0e8', '#ffc8b0', '#e09a84'], ['#e8f8ff', '#9ad8ff', '#6aa8d8']].map(r => r.map(g.c));
    g.each((x, y) => {
      const i = Math.floor(x / cw);
      let off;
      if (b > 0) { const u = cl((b - g.hash(i, 2) * 0.4) / 0.6), drop = (H + 12) * E.inQ(u); if (y < drop - 6) return 0; off = drop; }
      else { const u = cl((a - g.hash(i, 1) * 0.45) / 0.55), n = Math.ceil((H + 14) / step), lv = Math.min(n, Math.floor(E.outBack(u) * n + 0.0001)); if (lv <= 0) return 0; const top = H - lv * step - (Math.abs(((x % cw) + 0.5) - cw / 2) / 2) + (u >= 1 ? -12 : 0); if (y < top) return 0; off = 0; }
      const yy = y - off, u2 = (x / 2 + yy) / s, v2 = (yy - x / 2) / s, ii = Math.floor(u2), jj = Math.floor(v2);
      const face = ((ii - jj) % 3 + 3) % 3, pal = F[((Math.floor((ii + jj) / 3) % 3) + 3) % 3];
      return pal[face];
    });
  } };

STG.retro90s = { name: 'Window cascade', desc: 'Retro desktop windows cascade down the screen until one maximises, then it minimises to the taskbar and the rest close.', dur: 1575,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), N = 8, ww = Math.round(W * 0.5), wh = Math.round(H * 0.5);
    const grey = g.c('#c0c0c0'), white = g.c('#ffffff'), dark = g.c('#404040'), mid = g.c('#808080'), text = g.c('#000000');
    const navy = [g.c('#000080'), g.c('#08389c'), g.c('#1060c0'), g.c('#1084d0')], body = g.c('#ffffff');
    const rects = [];
    for (let k = 0; k < N - 1; k++) rects.push([Math.round(W * 0.04 + k * W * 0.06), Math.round(H * 0.04 + k * H * 0.055), ww, wh, 0.03 + k * 0.77 / N]);
    rects.push([0, 0, W, H, 0.8]);
    let minRect = null, alive = N;
    if (b > 0) {
      const m = cl(b / 0.5), e = E.inQ(m), tx = 2, ty = H - 6, tw = Math.min(30, W * 0.2), th = 5;
      minRect = m < 1 ? [Math.round(e * tx), Math.round(e * ty), Math.max(2, Math.round(W + (tw - W) * e)), Math.max(2, Math.round(H + (th - H) * e))] : null;
      alive = N - 1 - Math.floor(cl((b - 0.5) / 0.48) * (N - 1));
    }
    g.each((x, y) => {
      let R = null;
      if (b > 0) { if (minRect && x >= minRect[0] && y >= minRect[1] && x < minRect[0] + minRect[2] && y < minRect[1] + minRect[3]) R = minRect; else for (let k = alive - 1; k >= 0; k--) { const r = rects[k]; if (x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]) { R = r; break; } } }
      else for (let k = N - 1; k >= 0; k--) { const r = rects[k]; if (a < r[4]) continue; if (a < r[4] + 0.04) { if ((x === r[0] || y === r[1] || x === r[0] + r[2] - 1 || y === r[1] + r[3] - 1) && x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]) return text; continue; } if (x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]) { R = r; break; } }
      if (!R) return 0;
      const lx = x - R[0], ly = y - R[1], w = R[2], h = R[3];
      if (lx === 0 || ly === 0) return white; if (lx === w - 1 || ly === h - 1) return dark; if (lx === w - 2 || ly === h - 2) return mid;
      if (ly >= 2 && ly < 8 && lx >= 2 && lx < w - 2) { if (lx > w - 10 && lx < w - 3 && ly > 2 && ly < 7) return lx === w - 10 || ly === 3 ? white : grey; if (ly === 4 && lx > 4 && lx < Math.min(w - 14, 30)) return white; return navy[Math.min(3, Math.floor(lx / w * 4))]; }
      if (lx < 3 || ly < 10 || lx > w - 4 || ly > h - 4) return grey;
      if ((ly - 10) % 4 === 2 && lx > 5 && lx < 5 + (w - 12) * (0.4 + g.hash(ly, R[0]) * 0.6)) return mid;
      return body;
    });
  } };

STG.kanban = { name: 'Sticky slap', desc: 'Sticky notes slap onto the board one after another until it is papered over, then peel off corner first.', dur: 1345,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), ns = Math.max(16, Math.round(Math.min(W, H) / 5));
    const C = [['#ffe04a', '#e8c030', '#b89a2a'], ['#ff8ac0', '#e86aa0', '#b84a7a'], ['#5ac0ff', '#3aa0e8', '#2a78b8'], ['#7ae08a', '#5ac06a', '#3a8a4a']].map(r => r.map(g.c)), backC = g.c('#fffbe0'), pin = g.c('#e83a3a');
    g.each((x, y) => {
      const ci = Math.floor(x / ns), cj = Math.floor(y / ns);
      let best = null, bt = -1;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        const t = g.hash(i, j, 1) * 0.7, mx = (i + 0.5 + (g.hash(i, j, 2) - 0.5) * 0.24) * ns, my = (j + 0.5 + (g.hash(i, j, 3) - 0.5) * 0.24) * ns;
        let k;
        if (b > 0) k = 1; else { const u = cl((a - t) / 0.25); if (u <= 0) continue; k = E.outBack(u); }
        const hs = ns * 0.64 * k, lx = x - (mx - hs), ly = y - (my - hs);
        if (lx < 0 || ly < 0 || lx >= hs * 2 || ly >= hs * 2) continue;
        let peel = 0;
        if (b > 0) { const t2 = g.hash(i, j, 4) * 0.7, u = cl((b - t2) / 0.25); if (u >= 1) continue; peel = u; if ((hs * 2 - lx) + (hs * 2 - ly) < hs * 4 * u) continue; }
        if (t > bt) { bt = t; best = [i, j, lx, ly, hs, peel]; }
      }
      if (!best) return 0;
      const [i, j, lx, ly, hs, peel] = best, col = C[(g.hash(i, j, 5) * 4) | 0];
      if (peel > 0 && (hs * 2 - lx) + (hs * 2 - ly) < hs * 4 * peel + 3) return backC;
      if (ly < 3) return Math.abs(lx - hs) < 1 && ly < 2 ? pin : col[1];
      if (lx >= hs * 2 - 1 || ly >= hs * 2 - 1) return col[2];
      if ((Math.floor(ly) % 4) === 1 && lx > 3 && lx < hs * 2 * (0.5 + g.hash(i, j, Math.floor(ly)) * 0.4)) return col[2];
      return col[0];
    });
  } };

STG.skycampus = { name: 'Cloud climb', desc: 'A puffy cloud bank billows up from below as if you are flying up through it, then drifts on past the top with a paper plane.', dur: 1140,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p);
    const c1 = g.c('#ffffff'), c2 = g.c('#e6f0ff'), c3 = g.c('#c8dcf0'), c4 = g.c('#9ab8e0'), plane = g.c('#ffffff'), plane2 = g.c('#c8dcf0');
    const tex = (x, y) => { const n = g.noise2(x, y + p * H * 1.6, 0.07, 5) * 0.7 + g.noise2(x, y + p * H, 0.18, 6) * 0.3 + (g.bay(x, y) - 0.5) * 0.08; return n > 0.6 ? c1 : n > 0.44 ? c2 : c3; };
    const bump = (x, sd) => { let m = 0; for (let k = Math.floor(x / 12) - 1; k <= Math.floor(x / 12) + 1; k++) { const r = 8 + g.hash(k, sd) * 7, c = k * 12 + 6, dx = x - c; if (Math.abs(dx) < r) m = Math.max(m, Math.sqrt(r * r - dx * dx)); } return m; };
    g.each((x, y) => {
      if (b > 0) {
        const base = (H + 44) * (1 - E.inQ(b)) - 22, e1 = base + bump(x, 1), e2 = base - 6 + bump(x + 5, 2);
        if (y < e2 && y >= e1) return c4; if (y >= e1) return 0;
        const d = e1 - y; return d < 2 ? c3 : d < 4 ? c2 : tex(x, y);
      }
      const base = H + 30 - (H + 62) * E.outQ(a), e1 = base - bump(x, 1), e2 = base - 8 - bump(x + 5, 2);
      if (y < e2) return 0;
      if (y < e1) return c4;
      const d = y - e1; return d < 2 ? c1 : d < 4 ? c2 : tex(x, y);
    });
    if (p > 0.18 && p < 0.82) { const k = (p - 0.18) / 0.64, px = -6 + (W + 12) * k, py = H * 0.7 - H * 0.45 * k; g.spr(['#....', '##...', '#####', '.##..'], plane, px - 2, py - 2); g.px(px - 1, py + 1, plane2); }
  } };

// ---------- app-matched office stingers ----------
STG.hq = { name: 'Floor painter', desc: 'Navy carpet tiles are painted on row by row behind a yellow paint roller, then the eraser lifts them off in the same order.', dur: 1085,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), s = 8, rows = 2 * H / s + 2;
    const n1 = g.c('#2c3570'), n2 = g.c('#323c80'), grout = g.c('#4a56a0'), cream = g.c('#f0e0b8'), pink = g.c('#ffc8d8'), roller = g.c('#f0c040'), rollerD = g.c('#b88a1a'), handle = g.c('#3a3a3a');
    g.each((x, y) => {
      const uu = (x / 2 + y) / s, vv = (y - x / 2) / s, iu = Math.floor(uu), iv = Math.floor(vv), fu = uu - iu, fv = vv - iv;
      const t = (iu + iv + 2) / rows * 0.66 + g.hash(iu, iv) * 0.08;
      if (b > 0) { if (b >= t + 0.2) return 0; if (b >= t + 0.14) return pink; }
      else { if (a < t) return 0; if (a < t + 0.05) return cream; }
      if (fu < 0.1 || fv < 0.1) return grout;
      return (iu + iv) & 1 ? n1 : n2;
    });
    const k = b > 0 ? (b - 0.14) / 0.66 : (a - 0.04) / 0.66;
    if (k > 0 && k < 1.05) { const ry = Math.round(k * H), rx = Math.round(W * (0.5 + 0.35 * Math.sin(p * 9))); g.rect(rx - 6, ry - 3, 12, 4, b > 0 ? pink : roller); g.rect(rx - 6, ry, 12, 1, rollerD); g.line(rx, ry - 3, rx + 3, ry - 9, handle); g.rect(rx + 3, ry - 12, 2, 4, handle); }
  } };

STG.library = { name: 'Shelf fill', desc: 'Colourful books are shelved one by one, row after row from the top, then pulled off the shelves again from the bottom row up.', dur: 1235,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), rh = 12, nj = Math.ceil(H / rh);
    const back = g.c('#3a1e0a'), plank = g.c('#8a4a22'), plankH = g.c('#c8803a'), BK = ['#c83a3a', '#3a8a5a', '#3a6ac8', '#e8b840', '#8a4ab8', '#e8e0c8', '#d86a2a', '#2a8a8a'].map(g.c), band = g.c('#f0d890');
    for (let j = 0; j < nj; j++) {
      const y0 = j * rh;
      let front;
      if (b > 0) front = (W + 8) * (1 - E.inQ(cl((b - (nj - 1 - j) / nj * 0.4) / 0.6))) - 4; else front = (W + 8) * E.outQ(cl((a - j / nj * 0.4) / 0.6)) - 4;
      let x = 0, k = 0;
      while (x < W && x < front) {
        const bw = 2 + ((g.hash(j, k, 1) * 3) | 0), bh = 7 + ((g.hash(j, k, 2) * 4) | 0), col = BK[(g.hash(j, k, 3) * BK.length) | 0];
        if (x + bw > front && b === 0) break;
        for (let yy = y0; yy < y0 + rh - 2; yy++) for (let xx = x; xx < Math.min(x + bw, b > 0 ? front : W); xx++) { const inBook = yy >= y0 + rh - 2 - bh; g.px(xx, yy, inBook ? ((yy === y0 + rh - bh + 1) ? band : col) : back); }
        x += bw; k++;
      }
      const fx = Math.min(W, b > 0 ? front : x);
      for (let xx = 0; xx < fx; xx++) { g.px(xx, y0 + rh - 2, plankH); g.px(xx, y0 + rh - 1, plank); }
      if (b === 0 && a >= 1) for (let xx = fx; xx < W; xx++) for (let yy = y0; yy < y0 + rh; yy++) g.px(xx, yy, yy >= y0 + rh - 2 ? plank : back);
    }
  } };

STG.lounge = { name: 'Rug unroll', desc: 'A terracotta lounge rug with a cream tile border unrolls down the screen, then is pulled away to the side by its fringe.', dur: 1395,
  draw(g, p) {
    const { W, H } = g, a = inn(p), b = out(p), P = 24;
    const field = g.c('#8a3220'), line = g.c('#c85a3a'), dark = g.c('#5a1e12'), cr1 = g.c('#e8dcc0'), cr2 = g.c('#c8bca0'), fringe = g.c('#f4ecd8'), R = ['#c8603a', '#a8462a', '#7a2c1a', '#4a1a0e'].map(g.c);
    const rug = (lx, ly, w) => {
      const e = Math.min(lx, w - 1 - lx);
      if (e < 2) return dark;
      if (e < 7) return ((Math.floor(lx / 3) + Math.floor(ly / 3)) & 1) ? cr1 : cr2;
      if (e < 9) return dark;
      const dx = Math.abs(lx - w / 2) / 2, dy = Math.abs(((ly % P) + P) % P - P / 2);
      return ((dx + dy) % 12 < 1.6) ? line : field;
    };
    if (b > 0) {
      const shift = (W + 10) * E.ioQ(b);
      g.each((x, y) => { const lx = x - shift; if (lx < -3) return 0; if (lx < 0) return (y & 1) ? fringe : 0; return rug(lx, y, W); });
      return;
    }
    const yf = (H + 14) * E.outQ(a) - 8;
    g.each((x, y) => { if (y < yf) return rug(x, y, W); if (y < yf + 7 && yf > -7) return R[Math.min(3, Math.abs(Math.floor(y - yf) - 3))]; return 0; });
  } };
// ---------- engine ----------
export const STINGERS = STG;
export const STINGER_NAMES = Object.keys(STG);
const KITS = new Map();
function kitFor(theme, W, H) {
  const key = theme + ':' + W + 'x' + H; let g = KITS.get(key);
  if (!g) { g = stingerKit(W, H, STG[theme] ? theme : 'golden'); if (KITS.size > 16) KITS.delete(KITS.keys().next().value); KITS.set(key, g); }
  return g;
}
// Renders one frame of a theme's stinger into a Uint32Array (RGBA, 0 = transparent) of W*H stinger pixels.
export function renderStinger(theme, p, W, H) {
  W = Math.max(4, W | 0); H = Math.max(4, H | 0);
  const g = kitFor(theme, W, H); g.clear();
  if (p > 0 && p < 1) (STG[theme] || STG.golden).draw(g, p);
  return g.buf;
}
// Draws a frame into a canvas (sized w x h stinger pixels); handy for thumbnails and previews.
export function drawStinger(canvas, theme, p, w = canvas.width, h = canvas.height) {
  if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(w, h);
  new Uint32Array(img.data.buffer).set(renderStinger(theme, p, w, h)); ctx.putImageData(img, 0, 0);
  return canvas;
}

// A player that lays a pixelated canvas over `host` (an element, or 'screen' for the whole window).
// play(theme, { onCut, onDone, speed, hold }) returns a Promise that resolves when the stinger finishes.
export function createStingerPlayer(host = 'screen', opts = {}) {
  const screen = host === 'screen' || host === document.body || host === document.documentElement;
  const cv = document.createElement('canvas');
  cv.className = 'agentopia-stinger'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: screen ? 'fixed' : 'absolute', left: '0', top: '0', width: '100%', height: '100%', imageRendering: 'pixelated',
    pointerEvents: 'none', zIndex: String(opts.zIndex ?? (screen ? 9999 : 30)), display: 'none' });
  if (!screen && getComputedStyle(host).position === 'static') host.style.position = 'relative';
  (screen ? document.body : host).appendChild(cv);
  const ctx = cv.getContext('2d');
  let run = null, raf = 0, img = null, u32 = null;
  const api = { canvas: cv, speed: opts.speed || 1, pixel: opts.pixel || 0, get playing() { return !!run; }, get theme() { return run && run.theme; }, get cutDone() { return !!(run && run.cut); } };
  function grid() {
    const r = cv.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    const px = api.pixel || Math.max(2, Math.round(Math.max(w, h) / (opts.grid || 300)));
    return [Math.max(8, Math.ceil(w / px)), Math.max(8, Math.ceil(h / px))];
  }
  function finish(cancelled) {
    const r = run; if (!r) return; run = null; cancelAnimationFrame(raf); cv.style.display = 'none';
    if (!r.cut) { r.cut = true; r.onCut && r.onCut(); }
    r.onDone && r.onDone(!!cancelled); r.resolve(!cancelled);
  }
  function frame(now) {
    const r = run; if (!r) return;
    const t = (now - r.t0) * r.speed, half = r.dur / 2;
    const p = t < half ? t / r.dur : t < half + r.hold ? 0.5 : Math.min(1, (t - r.hold) / r.dur);
    const [W, H] = grid();
    if (cv.width !== W || cv.height !== H || !img) { cv.width = W; cv.height = H; img = ctx.createImageData(W, H); u32 = new Uint32Array(img.data.buffer); }
    u32.set(renderStinger(r.theme, p, W, H)); ctx.putImageData(img, 0, 0);
    if (!r.cut && p >= 0.5) { r.cut = true; r.onCut && r.onCut(); }
    r.onFrame && r.onFrame(p);
    if (p >= 1) finish(false); else raf = requestAnimationFrame(frame);
  }
  api.play = (theme, o = {}) => {
    if (run) finish(true);
    const s = STG[theme] ? theme : 'golden';
    return new Promise((resolve) => {
      run = { theme: s, dur: o.duration || STG[s].dur, speed: o.speed || api.speed, hold: o.hold ?? opts.hold ?? 90, onCut: o.onCut, onDone: o.onDone, onFrame: o.onFrame, cut: false, resolve, t0: performance.now() };
      cv.style.display = 'block'; raf = requestAnimationFrame(frame);
    });
  };
  api.cancel = () => finish(true);
  api.destroy = () => { finish(true); cv.remove(); };
  return api;
}
