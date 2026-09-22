import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  line,
  circle,
  mix,
  chance,
  pick,
  thirds,
} from '../utils.js';
// Zoom lines: ragged rays bursting from a focal point with a clear gap at the core, varied length
// and weight — manga speed-lines / warp-drive blur. Implies violent forward motion toward the eye.
export default function zoomLines() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const [fx, fy] = chance(0.5) ? [ctx.W / 2, ctx.H / 2] : thirds();
  const span = Math.hypot(ctx.W, ctx.H);
  const n = ri(60, 140);
  times(n, () => {
    const ang = rand(0, 360);
    const inner = ctx.S * rand(0.05, 0.22);
    const len = span * rand(0.3, 0.9);
    const mid = inner + len / 2;
    line({
      x: fx + Math.cos((ang * Math.PI) / 180) * mid,
      y: fy + Math.sin((ang * Math.PI) / 180) * mid,
      len,
      rot: ang,
      thick: rand(1, 4),
      color: chance(0.7) ? mix(ctx.P.ink, ctx.P.bg, rand(0.2, 0.6)) : pick(cs),
      z: 1,
    });
  });
  if (chance(0.6))
    circle({
      x: fx,
      y: fy,
      w: ctx.S * rand(0.06, 0.14),
      h: ctx.S * rand(0.06, 0.14),
      color: ctx.P.accent,
      z: 3,
    });
}
