import {
  ctx,
  rand,
  ri,
  shuffle,
  box,
  mix,
  chance,
  circle,
  rings,
  rrange,
} from '../utils.js';
// Radial bars: a polar bar chart — equal-angle spokes of varying length around a center.
// Radial symmetry plus length variation reads as data made ornamental.
export default function radialBars() {
  const cx = rand(-0.05, 1.05) * ctx.W;
  const cy = rand(-0.05, 1.05) * ctx.H;
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const n = ri(18, 44);
  const inner = ctx.S * rand(0.05, 0.12);
  const maxLen = ctx.S * rand(0.26, 0.42);
  const bw = ctx.S * rand(0.012, 0.026);
  rrange(0, n, i => {
    const ang = (i / n) * 360;
    const len = maxLen * rand(0.32, 1);
    const rr = inner + len / 2;
    box({
      x: cx + Math.cos((ang * Math.PI) / 180) * rr,
      y: cy + Math.sin((ang * Math.PI) / 180) * rr,
      w: bw,
      h: len,
      color: mix(cs[i % cs.length], cs[(i + 1) % cs.length], (i % 2) * 0.4),
      rot: ang + 90,
    });
  });
  if (chance(0.6))
    rings({
      x: cx,
      y: cy,
      r: inner * rand(0.7, 1),
      colors: shuffle(cs),
      rw: inner * 0.4,
    });
  else
    circle({
      x: cx,
      y: cy,
      w: inner * 1.4,
      h: inner * 1.4,
      color: ctx.P.accent,
      z: 5,
    });
}
