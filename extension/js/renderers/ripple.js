import {
  ctx,
  rand,
  times,
  shuffle,
  ring,
  circle,
  chance,
  choice,
} from '../utils.js';
// Ripple: full-bleed concentric rings spreading from an off-center point. Either open rings or
// solid alternating discs — the off-center origin makes the radial field feel dynamic, not static.
export default function ripple() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const x = choice([0.15, 0.3, 0.5, 0.7, 0.85]) * ctx.W;
  const y = choice([0.15, 0.3, 0.5, 0.7, 0.85]) * ctx.H;
  const maxR =
    Math.hypot(Math.max(x, ctx.W - x), Math.max(y, ctx.H - y)) * 1.05;
  const gap = ctx.S * rand(0.035, 0.065);
  const n = Math.ceil(maxR / gap) + 1;
  const filled = chance(0.5);
  if (filled)
    for (let i = n; i >= 1; i--)
      circle({
        x,
        y,
        w: i * gap * 2,
        h: i * gap * 2,
        color: cs[i % cs.length],
        z: n - i,
      });
  else
    times(n, i =>
      ring({
        x,
        y,
        d: (i + 1) * gap * 2,
        w: Math.max(2, gap * rand(0.3, 0.5)),
        color: cs[i % cs.length],
      }),
    );
}
