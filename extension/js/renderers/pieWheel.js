import {
  ctx,
  thirds,
  shuffle,
  rand,
  ri,
  wedge,
  circle,
  chance,
  times,
} from '../utils.js';
export default function pieWheel() {
  const [fx, fy] = thirds();
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const seg = ri(5, 12);
  const r = ctx.S * rand(0.4, 0.6);
  const off = rand(0, 360);
  times(seg, i =>
    wedge({
      x: fx,
      y: fy,
      r,
      color: cs[i % cs.length],
      start: off + (i * 360) / seg,
      sweep: 360 / seg,
      z: i,
    }),
  );
  if (chance(0.6))
    circle({
      x: fx,
      y: fy,
      w: r * rand(0.3, 0.5),
      h: r * rand(0.3, 0.5),
      color: ctx.P.bg,
      z: seg + 1,
    });
}
