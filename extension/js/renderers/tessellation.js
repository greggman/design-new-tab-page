import {
  ctx,
  pick,
  shuffle,
  mix,
  CLIPS,
  chance,
  box,
  rand,
  clamp,
  grid,
} from '../utils.js';
export default function tessellation() {
  const mode = pick(['hex', 'triangle', 'diamond', 'square']);
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const cA = cs[0];
  const cB = cs[1] || ctx.P.accent;
  const cC = cs[2] || ctx.P.ink;
  const pol = pick(['gradient', 'random', 'banded']);
  const col = (cx, cy, nx, ny) =>
    pol === 'random'
      ? pick(cs)
      : pol === 'banded'
        ? cs[(cx + cy) % cs.length]
        : mix(
            mix(cA, cB, clamp((cx / nx + cy / ny) / 2, 0, 1)),
            cC,
            chance(0.2) ? rand(0, 0.35) : 0,
          );
  if (mode === 'hex') {
    const w = ctx.S * rand(0.09, 0.15);
    const h = w * 1.1547;
    const sy = h * 0.75;
    const C = Math.ceil(ctx.W / w) + 2;
    const R = Math.ceil(ctx.H / sy) + 2;
    grid(C, R, (c, r) => {
      if (chance(0.08)) return;
      box({
        x: c * w + (r % 2 ? w / 2 : 0),
        y: r * sy,
        w: w * 0.96,
        h: h * 0.96,
        color: col(c, r, C, R),
        clip: CLIPS.hexagon,
      });
    });
  } else if (mode === 'triangle') {
    const w = ctx.S * rand(0.11, 0.18);
    const h = w * 0.9;
    const R = Math.ceil(ctx.H / h) + 1;
    const C = Math.ceil(ctx.W / w) * 2 + 2;
    grid(C, R, (c, r) => {
      if (chance(0.06)) return;
      box({
        x: c * (w / 2),
        y: (r + 0.5) * h,
        w,
        h,
        color: col(c, r, C, R),
        clip: CLIPS.triangle,
        rot: c % 2 ? 180 : 0,
      });
    });
  } else if (mode === 'diamond') {
    const w = ctx.S * rand(0.11, 0.17);
    const R = Math.ceil(ctx.H / (w / 2)) + 2;
    const C = Math.ceil(ctx.W / w) + 2;
    grid(C, R, (c, r) => {
      if (chance(0.08)) return;
      box({
        x: c * w + (r % 2 ? w / 2 : 0),
        y: r * (w / 2),
        w,
        h: w,
        color: col(c, r, C, R),
        clip: CLIPS.diamond,
      });
    });
  } else {
    const w = ctx.S * rand(0.08, 0.14);
    const R = Math.ceil(ctx.H / w) + 1;
    const C = Math.ceil(ctx.W / w) + 1;
    grid(C, R, (c, r) =>
      box({
        x: (c + 0.5) * w,
        y: (r + 0.5) * w,
        w: w * 0.98,
        h: w * 0.98,
        color: col(c, r, C, R),
      }),
    );
  }
}
