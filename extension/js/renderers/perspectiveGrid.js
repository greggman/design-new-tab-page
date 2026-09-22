import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  line,
  box,
  circle,
  mix,
  chance,
} from '../utils.js';
// Perspective grid: the synthwave floor — verticals converging to a vanishing point on the horizon,
// horizontals compressing toward it, optional setting sun. One-point perspective = instant depth.
export default function perspectiveGrid() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const horizon = ctx.H * rand(0.42, 0.56);
  const vx = ctx.W / 2 + rand(-0.12, 0.12) * ctx.W;
  const grid = cs[0];
  const thick = Math.max(1.5, ctx.S * 0.0032);
  box({
    x: ctx.W / 2,
    y: (horizon + ctx.H) / 2,
    w: ctx.W,
    h: ctx.H - horizon + 1,
    color: mix(ctx.P.bg, ctx.P.ink, 0.18),
    z: 0,
  });
  if (chance(0.65)) {
    const r = ctx.S * rand(0.16, 0.26);
    const sy = horizon - r * rand(0.05, 0.45);
    circle({x: vx, y: sy, w: r * 2, h: r * 2, color: ctx.P.accent, z: 0});
    times(ri(4, 8), i =>
      box({
        x: vx,
        y: sy + r * (0.1 + i * 0.22),
        w: r * 2.2,
        h: r * rand(0.04, 0.1),
        color: mix(ctx.P.bg, ctx.P.ink, 0.18),
        z: 1,
      }),
    );
  }
  const nV = ri(9, 17);
  times(nV + 1, i => {
    const bx = (i / nV) * ctx.W * 2 - ctx.W * 0.5;
    const dx = bx - vx;
    const dy = ctx.H - horizon;
    line({
      x: (vx + bx) / 2,
      y: (horizon + ctx.H) / 2,
      len: Math.hypot(dx, dy),
      rot: Math.atan2(dy, dx) * 57.2958,
      thick,
      color: grid,
      z: 2,
    });
  });
  const nH = ri(7, 12);
  times(nH, k =>
    line({
      x: ctx.W / 2,
      y: horizon + (ctx.H - horizon) * Math.pow((k + 1) / nH, 2.2),
      len: ctx.W,
      rot: 0,
      thick,
      color: grid,
      z: 3,
    }),
  );
}
