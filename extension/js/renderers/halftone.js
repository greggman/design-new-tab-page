import {
  ctx,
  ri,
  rand,
  pick,
  circle,
  chance,
  clamp,
  grid,
  groundScheme,
} from '../utils.js';
// Halftone: a regular dot grid whose dot size ramps along a gradient (linear or radial).
// The size gradient creates implied tone and depth from a single flat color — a print-shop staple.
// The paper is any palette hue at any lightness (groundScheme), with the dot colours made readable against it.
export default function halftone() {
  const cols = ri(14, 26);
  const cw = ctx.W / cols;
  const rows = Math.ceil(ctx.H / cw) + 1;
  const cs = groundScheme().fg;
  const mode = pick(['linear', 'radial']);
  const invert = chance(0.5);
  const ang = rand(0, Math.PI * 2);
  const dir = [Math.cos(ang), Math.sin(ang)];
  const [fx, fy] = [rand(0.2, 0.8) * ctx.W, rand(0.2, 0.8) * ctx.H];
  const maxD = Math.hypot(ctx.W, ctx.H);
  const mono = chance(0.6) ? cs[0] : null;
  grid(cols, rows, (c, r) => {
    const x = (c + 0.5) * cw;
    const y = (r + 0.5) * cw;
    let t =
      mode === 'linear'
        ? clamp((x * dir[0] + y * dir[1]) / maxD + 0.5, 0, 1)
        : clamp(Math.hypot(x - fx, y - fy) / (maxD * 0.55), 0, 1);
    if (invert) t = 1 - t;
    const rad = cw * (0.08 + (1 - t) * 0.56);
    if (rad < 1) return;
    circle({
      x,
      y,
      w: rad * 2,
      h: rad * 2,
      color: mono || cs[(r + c) % cs.length],
    });
  });
}
