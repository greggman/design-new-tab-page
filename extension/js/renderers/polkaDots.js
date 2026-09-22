import {
  ctx,
  ri,
  rand,
  shuffle,
  circle,
  box,
  chance,
  mix,
  grid,
} from '../utils.js';
// Polka dots: a uniform hex-offset dot grid on a flat color field. The classic — even spacing and
// one or two colors make a calm, confident texture.
export default function polkaDots() {
  const cols = ri(5, 11);
  const cw = ctx.W / cols;
  const rows = Math.ceil(ctx.H / cw) + 1;
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const d = cw * rand(0.32, 0.56);
  const two = chance(0.45);
  const field = chance(0.6);
  if (field)
    box({
      x: ctx.W / 2,
      y: ctx.H / 2,
      w: ctx.W,
      h: ctx.H,
      color: mix(cs[0], ctx.P.bg, 0.25),
      z: -1,
    });
  const dot = field ? cs[1 % cs.length] : cs[0];
  grid(cols + 1, rows, (c, r) => {
    const x = c * cw + (r % 2 ? cw / 2 : 0);
    const y = (r + 0.5) * cw;
    circle({x, y, w: d, h: d, color: two ? cs[(r + c) % cs.length] : dot});
  });
}
