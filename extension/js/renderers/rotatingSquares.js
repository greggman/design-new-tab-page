import {
  ctx,
  ri,
  clamp,
  rand,
  shuffle,
  box,
  mix,
  chance,
  grid,
} from '../utils.js';
// Rotating squares: a grid where each square's rotation grows with distance from center, producing
// an op-art swirl. Systematic deformation of a regular grid — order bending into motion.
export default function rotatingSquares() {
  const cols = ri(5, 10);
  const rows = clamp(Math.round((cols * ctx.H) / ctx.W), 4, 12);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const base = rand(0, 45);
  const spin = rand(2, 8);
  const cx = ctx.W / 2;
  const cy = ctx.H / 2;
  const maxD = Math.hypot(cx, cy);
  const grad = chance(0.6);
  grid(cols, rows, (c, r) => {
    const x = (c + 0.5) * cw;
    const y = (r + 0.5) * ch;
    const d = Math.hypot(x - cx, y - cy) / maxD;
    box({
      x,
      y,
      w: Math.min(cw, ch) * rand(0.6, 0.82),
      h: Math.min(cw, ch) * rand(0.6, 0.82),
      color: grad ? mix(cs[0], cs[cs.length - 1], d) : cs[(c + r) % cs.length],
      rot: base + d * spin * 90,
    });
  });
}
