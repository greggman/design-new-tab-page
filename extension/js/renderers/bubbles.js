import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  ring,
  circle,
  mix,
  pick,
  chance,
  blendMode,
} from '../utils.js';
// Bubbles: overlapping soap-bubble outlines of varied size, each with a faint translucent fill and a
// small specular highlight. Free-floating and transparent, so they layer without hiding the ground.
export default function bubbles() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const n = ri(10, 22);
  const bl = blendMode();
  times(n, () => {
    const d = ctx.S * rand(0.06, 0.34);
    const x = rand(0, 1) * ctx.W;
    const y = rand(0, 1) * ctx.H;
    const col = pick(cs);
    if (chance(0.6))
      circle({
        x,
        y,
        w: d,
        h: d,
        color: col,
        opacity: rand(0.08, 0.2),
        blend: bl,
        z: 0,
      });
    ring({x, y, d, w: Math.max(2, d * rand(0.03, 0.07)), color: col, z: 1});
    circle({
      x: x - d * 0.2,
      y: y - d * 0.2,
      w: d * 0.12,
      h: d * 0.12,
      color: mix(col, '#ffffff', 0.6),
      opacity: 0.7,
      z: 2,
    });
  });
}
