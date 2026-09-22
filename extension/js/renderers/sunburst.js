import {
  ctx,
  thirds,
  shuffle,
  chance,
  rand,
  ri,
  line,
  rings,
  mix,
  rrange,
} from '../utils.js';
export default function sunburst() {
  const [fx, fy] = thirds();
  const cs = shuffle(ctx.POOL);
  const span = Math.hypot(ctx.W, ctx.H);
  const full = chance(0.6);
  const arc = full ? 360 : ri(70, 220);
  const off = full ? 0 : rand(0, 360);
  const rays = ri(22, 50);
  rrange(0, rays, i =>
    line({
      x: fx,
      y: fy,
      len: span,
      rot: off + (i * arc) / rays,
      thick: rand(2, 7),
      color: i % 2 ? cs[i % cs.length] : mix(ctx.P.ink, ctx.P.bg, 0.5),
      z: 1,
    }),
  );
  if (chance(0.75))
    rings({
      x: fx,
      y: fy,
      r: ctx.S * rand(0.18, 0.34),
      colors: shuffle([ctx.P.accent, ...cs]),
      rw: ri(8, 18),
    });
}
