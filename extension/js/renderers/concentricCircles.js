import {
  ctx,
  shuffle,
  thirds,
  rings,
  times,
  ri,
  rand,
  line,
  choice,
  chance,
} from '../utils.js';
export default function concentricCircles() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const [fx, fy] = thirds();
  rings({x: fx, y: fy, r: ctx.S * rand(0.36, 0.58), colors: cs});
  times(ri(1, 3), () =>
    rings({
      x: rand(0.12, 0.88) * ctx.W,
      y: rand(0.12, 0.88) * ctx.H,
      r: ctx.S * rand(0.08, 0.22),
      colors: shuffle(cs),
      rw: ri(5, 12),
    }),
  );
  if (chance(0.5))
    times(ri(1, 2), () =>
      line({
        x: rand(0.3, 0.7) * ctx.W,
        y: rand(0.3, 0.7) * ctx.H,
        len: Math.hypot(ctx.W, ctx.H),
        rot: choice([0, 90, 45, -45]),
        thick: ri(4, 9),
        color: ctx.P.ink,
        z: 5,
      }),
    );
}
