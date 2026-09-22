import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  circle,
  mix,
  clamp,
  chance,
  pick,
  thirds,
} from '../utils.js';
// Stipple: pointillist dots scattered with a density-and-size gradient (denser/larger toward one
// region, sparser away), rendered by rejection sampling. Tone built from countless small marks.
export default function stipple() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const N = ri(600, 1100);
  const mode = pick(['linear', 'radial']);
  const dir = rand(0, 6.28);
  const [fx, fy] = thirds();
  const diag = Math.hypot(ctx.W, ctx.H);
  times(N, () => {
    const x = rand(0, 1) * ctx.W;
    const y = rand(0, 1) * ctx.H;
    const t =
      mode === 'linear'
        ? clamp((Math.cos(dir) * x + Math.sin(dir) * y) / diag + 0.3, 0, 1)
        : clamp(Math.hypot(x - fx, y - fy) / (diag * 0.5), 0, 1);
    if (chance(t)) return; // keep more dots where t is low
    const d = ctx.S * rand(0.004, 0.013) * (1.25 - t) * 2;
    circle({x, y, w: d, h: d, color: mix(cs[0], cs[cs.length - 1], t)});
  });
}
