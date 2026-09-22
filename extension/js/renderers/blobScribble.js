import {
  ctx,
  ri,
  rand,
  times,
  pick,
  chance,
  box,
  svgRoot,
  smoothPath,
  mix,
  groundScheme,
} from '../utils.js';
// Blobs + scribbles: scattered organic blobs (smooth closed bézier shapes) on a ground of any palette hue and lightness, some
// with a concentric inner outline, plus single-line spiral scribbles and little dash clusters. SVG.
function blob(cx, cy, r, wob, n) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI;
    const rr = r * (1 + rand(-wob, wob));
    p.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2];
  let d = `M ${mid(p[n - 1], p[0])
    .map(v => v.toFixed(1))
    .join(' ')}`;
  for (let i = 0; i < n; i++) {
    const m = mid(p[i], p[(i + 1) % n]);
    d += ` Q ${p[i][0].toFixed(1)} ${p[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  return `${d} Z`;
}
export default function blobScribble() {
  // paint:false — the ground goes on as an opaque box so it also covers any setBg() treatment underneath
  const {ground: bg, fg: cs, ink} = groundScheme({paint: false});
  box({x: ctx.W / 2, y: ctx.H / 2, w: ctx.W, h: ctx.H, color: bg, z: -2});
  const s = svgRoot();
  times(ri(6, 14), () => {
    const cx = rand(0.1, 0.9) * ctx.W;
    const cy = rand(0.1, 0.9) * ctx.H;
    const r = ctx.S * rand(0.06, 0.16);
    const col = pick(cs);
    s.node('path', {
      d: blob(cx, cy, r, rand(0.12, 0.28), ri(6, 9)),
      fill: col,
    });
    if (chance(0.4))
      s.node('path', {
        d: blob(cx, cy, r * rand(0.5, 0.7), rand(0.1, 0.2), ri(6, 9)),
        fill: 'none',
        stroke: mix(col, ink, 0.3),
        'stroke-width': Math.max(1, r * 0.04),
      });
  });
  times(ri(3, 7), () => {
    // spiral scribbles
    const cx = rand(0.1, 0.9) * ctx.W;
    const cy = rand(0.1, 0.9) * ctx.H;
    const r = ctx.S * rand(0.04, 0.1);
    const turns = rand(1.5, 3);
    // Sample the spiral, then smooth it. Forty straight L segments across up to three turns is barely
    // thirteen a turn, which draws a polygon; a path costs the same whatever it carries, so sample densely
    // and curve through the points.
    const n = Math.max(64, Math.round(turns * 56));
    const P = [[cx, cy]];
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const a = t * turns * 2 * Math.PI;
      const rr = r * t;
      P.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    s.node('path', {
      d: smoothPath(P),
      fill: 'none',
      stroke: ink,
      'stroke-width': Math.max(1, ctx.S * 0.003),
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
  });
  if (chance(0.6))
    times(ri(1, 3), () => {
      // dash clusters
      const cx = rand(0.1, 0.9) * ctx.W;
      const cy = rand(0.1, 0.9) * ctx.H;
      times(ri(6, 14), () => {
        const a = rand(0, 6.28);
        const rr = ctx.S * rand(0, 0.06);
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        s.node('line', {
          x1: x.toFixed(1),
          y1: y.toFixed(1),
          x2: (x + rand(-6, 6)).toFixed(1),
          y2: (y + rand(4, 10)).toFixed(1),
          stroke: ink,
          'stroke-width': Math.max(1, ctx.S * 0.002),
          'stroke-linecap': 'round',
        });
      });
    });
}
