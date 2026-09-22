import {
  ctx,
  rand,
  ri,
  shuffle,
  line,
  chance,
  mix,
  rings,
  rrange,
} from '../utils.js';
// Quarter fan: rays sweeping 90° out of one corner, anchored by concentric arcs. A corner-pinned
// radial burst — the asymmetry pulls focus to the origin point.
export default function quarterFan() {
  const corner = ri(0, 3);
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const [px, py] = [
    [0, 0],
    [ctx.W, 0],
    [ctx.W, ctx.H],
    [0, ctx.H],
  ][corner];
  const start = [0, 90, 180, 270][corner];
  const span = Math.hypot(ctx.W, ctx.H) * 2.2;
  const n = ri(8, 18);
  rrange(0, n, i =>
    line({
      x: px,
      y: py,
      len: span,
      rot: start + ((i + 0.5) / n) * 90,
      thick: rand(3, 11),
      color: i % 2 ? cs[i % cs.length] : mix(ctx.P.ink, ctx.P.bg, 0.5),
      z: 1,
    }),
  );
  if (chance(0.6))
    rings({
      x: px,
      y: py,
      r: ctx.S * rand(0.2, 0.34),
      colors: shuffle(cs),
      rw: ctx.S * rand(0.03, 0.05),
    });
}
