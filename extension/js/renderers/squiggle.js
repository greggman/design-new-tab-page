import {
  ctx,
  ri,
  rand,
  times,
  pick,
  svgRoot,
  mix,
  readable,
  groundScheme,
} from '../utils.js';
// Squiggle: thick, round-capped organic lines that wander and loop across a solid ground — even
// coverage, freehand feel. A serpentine backbone (points snaking row-by-row) guarantees the coverage;
// heavy jitter + a Catmull-Rom spline turn it into smooth, varied curves with the odd loop. Not a grid
// tiling — the loop sizes and curvature deliberately vary.
function smooth(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || pts[i + 1];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
export default function squiggle() {
  // This used to pick a `bg` and never paint it — it only tinted the second ribbon — so the ground on screen
  // was always setBg's P.bg, near-white or near-black. The ground is now any palette hue at any lightness,
  // and the ribbon colour reads against it.
  const {ground, fg} = groundScheme();
  const lc = pick(fg);
  // The second ribbon is a softer echo of the first: eased toward the ground, but not so far it disappears.
  const echo = readable([mix(lc, ground, 0.35)], ground, 0.15)[0];
  const s = svgRoot();
  const style = pick(['loopy', 'sweep', 'wavy']);
  const rows =
    style === 'sweep' ? ri(2, 3) : style === 'loopy' ? ri(4, 6) : ri(5, 8);
  const cols = ri(3, 6);
  const jx = style === 'sweep' ? 0.55 : 0.38;
  const jy = style === 'loopy' ? 0.85 : 0.55;
  const th = ctx.S * rand(0.022, 0.04);
  const ribbons = ri(1, 2);
  const rh = ctx.H / rows;
  const cw = ctx.W / cols;
  times(ribbons, rb => {
    const pts = [];
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 ? -1 : 1;
      for (let ci = 0; ci <= cols; ci++) {
        const col = dir > 0 ? ci : cols - ci;
        pts.push([
          (col / cols) * ctx.W * 1.2 - ctx.W * 0.1 + rand(-jx, jx) * cw,
          ((r + 0.5) / rows) * ctx.H + rand(-jy, jy) * rh,
        ]);
      }
    }
    s.node('path', {
      d: smooth(pts),
      fill: 'none',
      stroke: rb ? echo : lc,
      'stroke-width': th,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
  });
}
