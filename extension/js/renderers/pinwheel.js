import {
  ctx,
  rand,
  choice,
  pick,
  times,
  rings,
  shape,
  circle,
  chance,
  shuffle,
} from '../utils.js';
export default function pinwheel() {
  const cx = ctx.W / 2 + rand(-0.06, 0.06) * ctx.W;
  const cy = ctx.H / 2 + rand(-0.06, 0.06) * ctx.H;
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const reps = choice([4, 5, 6, 8]);
  const R = ctx.S * rand(0.3, 0.46);
  const mk = pick([
    'triangle',
    'kite',
    'wedge',
    'diamond',
    'chevron',
    'trapezoid',
  ]);
  times(reps, i => {
    const ang = (i / reps) * 360;
    const rr = R * rand(0.5, 0.85);
    shape(
      cx + Math.cos((ang * Math.PI) / 180) * rr,
      cy + Math.sin((ang * Math.PI) / 180) * rr,
      R * rand(0.5, 0.8),
      ctx.POOL,
      {kind: mk, color: cs[i % cs.length], rot: ang + 90},
    );
  });
  if (chance(0.7))
    rings({x: cx, y: cy, r: R * rand(0.25, 0.4), colors: shuffle(cs)});
  if (chance(0.5))
    circle({
      x: cx,
      y: cy,
      w: R * rand(0.3, 0.5),
      h: R * rand(0.3, 0.5),
      color: ctx.P.accent,
      z: 50,
    });
}
