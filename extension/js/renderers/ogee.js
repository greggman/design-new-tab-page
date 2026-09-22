import {
  ctx,
  ri,
  rand,
  shuffle,
  pick,
  chance,
  svgRoot,
  mix,
  groundScheme,
} from '../utils.js';
// Ogee: the mid-century "onion" pattern. An interlocking grid of a repeated cell shape — a pointed oval,
// a sharp-tipped tear/ogee, a rounded diamond or a rounded hexagon — columns offset by half so they
// interlock, colours cycling per column, on a ground that shows through as the wavy negative
// space. One motif per render fills every cell: plain, nested outline + dot, concentric bullseye, or
// nested shapes. Covers the classic reference variants.
export default function ogee() {
  // The ground is any palette hue at any lightness, and the cell colours are made to read against it — see
  // groundScheme(). Taking P.bg here meant every ogee was either a light design or a dark one.
  const {ground: bg, fg: cs} = groundScheme();
  const s = svgRoot();
  const f = v => (+v).toFixed(1);
  const stype = pick(['oval', 'oval', 'tear', 'diamond', 'hex']);
  const cols = ri(4, 9);
  const sw = ctx.W / cols;
  const sh = sw * rand(1.4, 2.0);
  const hh = sh / 2;
  const hw = sw * (stype === 'diamond' || stype === 'hex' ? 0.62 : 0.55);
  const mode = pick([
    'solid',
    'ring',
    'ring',
    'target',
    'target',
    'nested',
    'dot',
  ]);
  // A TINTED cream rather than the flat ground colour. As a motif ring it reads the same — the onion's
  // negative-space band — but prepending bg itself guaranteed near-white in every single design.
  const mp = [
    ...new Set([mix(bg, cs[0], rand(0.12, 0.3)), ...shuffle(cs)]),
  ].slice(0, 4);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const roundPoly = pts => {
    const n = pts.length;
    const s0 = mid(pts[n - 1], pts[0]);
    let d = `M ${f(s0[0])} ${f(s0[1])}`;
    for (let i = 0; i < n; i++) {
      const m = mid(pts[i], pts[(i + 1) % n]);
      d += ` Q ${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`;
    }
    return `${d} Z`;
  };
  const path = (cx, cy, W, H) => {
    const t = cy - H;
    const b = cy + H;
    const l = cx - W;
    const r = cx + W;
    if (stype === 'oval' || stype === 'tear') {
      const k = stype === 'tear' ? H * 0.03 : H * 0.2;
      return `M ${f(cx)} ${f(t)} C ${f(cx + W)} ${f(t + k)} ${f(cx + W)} ${f(b - k)} ${f(cx)} ${f(b)} C ${f(cx - W)} ${f(b - k)} ${f(cx - W)} ${f(t + k)} ${f(cx)} ${f(t)} Z`;
    }
    if (stype === 'diamond')
      return roundPoly([
        [cx, t],
        [r, cy],
        [cx, b],
        [l, cy],
      ]);
    const e = H * 0.42;
    return roundPoly([
      [cx, t],
      [r, cy - e],
      [r, cy + e],
      [cx, b],
      [l, cy + e],
      [l, cy - e],
    ]);
  };
  const cc = (x, y, rr, fill) =>
    s.node('circle', {cx: f(x), cy: f(y), r: f(Math.max(0.5, rr)), fill});
  const shape = (cx, cy, col) => {
    s.node('path', {d: path(cx, cy, hw, hh), fill: col});
    if (mode === 'ring') {
      s.node('path', {d: path(cx, cy, hw * 0.66, hh * 0.66), fill: mp[1]});
      s.node('path', {d: path(cx, cy, hw * 0.36, hh * 0.36), fill: col});
      if (chance(0.7)) cc(cx, cy, hw * 0.16, mp[2] || bg);
    } else if (mode === 'target') {
      const n = ri(3, 5);
      for (let k = 0; k < n; k++)
        cc(cx, cy, hw * 0.58 * (1 - k / n), mp[k % mp.length]);
    } else if (mode === 'nested') {
      [0.7, 0.46, 0.24].forEach((v, k) =>
        s.node('path', {
          d: path(cx, cy, hw * v, hh * v),
          fill: mp[(k + 1) % mp.length],
        }),
      );
    } else if (mode === 'dot') {
      cc(cx, cy, hw * 0.3, mp[1]);
      if (chance(0.6)) cc(cx, cy, hw * 0.13, mp[2] || bg);
    }
  };
  for (let i = -1; i <= cols; i++) {
    const cx = (i + 0.5) * sw;
    const colColor = cs[((i % cs.length) + cs.length) % cs.length];
    const off = i % 2 ? sh / 2 : 0;
    for (let cy = off - sh; cy < ctx.H + sh; cy += sh) shape(cx, cy, colColor);
  }
}
