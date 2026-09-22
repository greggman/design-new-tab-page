import {
  ctx,
  rand,
  box,
  mix,
  clamp,
  chance,
  groundScheme,
  oneSide,
  grid,
} from '../utils.js';
// Herringbone: planks laid at alternating ±45°, offset row to row so the courses interlock.
// The ground showing in the joints is any palette hue at any lightness, with the planks made to read against it;
// a gradient mixes between colours, so those go to one side of its lightness — see oneSide().
export default function herringbone() {
  const {ground, fg} = groundScheme();
  const w = ctx.S * rand(0.035, 0.055);
  const L = w * rand(2.6, 3.4);
  const cell = L / Math.SQRT2;
  const grad = chance(0.5);
  const cs = grad ? oneSide(fg, ground) : fg;
  // one extra course past every edge, as before: the planks lean out of their cells and odd rows are shifted
  const R = Math.ceil((ctx.H + 2 * cell) / cell);
  const C = Math.ceil((ctx.W + 2 * cell) / cell);
  grid(C, R, (c, r) => {
    const x = -cell + c * cell;
    const y = -cell + r * cell;
    const off = r % 2 ? cell : 0;
    const up = c % 2 === 0;
    const col = grad
      ? mix(cs[0], cs[cs.length - 1], clamp((x / ctx.W + y / ctx.H) / 2, 0, 1))
      : cs[(r + c) % cs.length];
    box({
      x: x + off,
      y,
      w: L * 0.94,
      h: w * 0.9,
      color: col,
      rot: up ? 45 : -45,
    });
  });
}
