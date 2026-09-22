import {ctx, rand, ri, shuffle, svgRoot, mix} from '../utils.js';
// Lissajous: a harmonograph ribbon. One oscilloscope figure (sines at an integer frequency ratio) is
// redrawn many times with the phase creeping between copies, so the family fans out into a woven moiré
// envelope — string-art of a figure turning through itself. Thin flat lines, a colour gradient across the
// sweep, centred with margin so the whole figure reads as one clean shape rather than clipping the frame.
export default function lissajous() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const s = svgRoot();
  const f = v => (+v).toFixed(1);
  const cx = ctx.W / 2;
  const cy = ctx.H / 2;
  const A = ctx.W * rand(0.33, 0.4);
  const B = ctx.H * rand(0.33, 0.4); // margin: never reaches the edges
  const a = ri(1, 4);
  let b = ri(1, 4);
  if (a === b) b = (b % 4) + 1; // avoid a==b (degenerate ellipse/line)
  const delta0 = rand(0, Math.PI);
  const K = ri(16, 30);
  const spread = (Math.PI * rand(0.5, 1)) / Math.max(a, b);
  const c1 = cs[0];
  const c2 = cs[1 % cs.length] || cs[0];
  const w = Math.max(1.2, ctx.S * rand(0.0026, 0.0044));
  const N = 360;
  for (let kk = 0; kk < K; kk++) {
    const u = kk / (K - 1 || 1);
    const delta = delta0 + (u - 0.5) * spread; // phase creeps across the family
    let d = '';
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * 2 * Math.PI;
      d += `${(i ? ' L ' : 'M ') + f(cx + A * Math.sin(a * t + delta))} ${f(cy + B * Math.sin(b * t))}`;
    }
    s.node('path', {
      d: `${d} Z`,
      fill: 'none',
      stroke: mix(c1, c2, u),
      'stroke-width': f(w),
      'stroke-linecap': 'round',
      opacity: 0.9,
    });
  }
}
