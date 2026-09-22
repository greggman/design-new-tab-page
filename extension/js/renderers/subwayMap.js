import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  line,
  circle,
  mix,
  lum,
  chance,
} from '../utils.js';
// Subway map: a handful of coloured routes running in straight 45°/90° segments with interchange dots,
// in the style of a transit diagram.
export default function subwayMap() {
  // A thin rail line vanishes completely if its colour matches the ground, so force EVERY route colour to
  // clearly contrast with bg — nudge any near-bg one hard toward ink (accent included; it skips the pool nudge).
  const bg = ctx.P.bg;
  const legible = c =>
    Math.abs(lum(c) - lum(bg)) >= 0.22 ? c : mix(c, ctx.P.ink, 0.55);
  const cs = shuffle([...ctx.POOL, ctx.P.accent].map(legible));
  const th = ctx.S * rand(0.012, 0.02);
  const dirs = [0, 45, 90, 135, 180, 225, 270, 315];
  const routes = ri(3, 6);
  times(routes, ri_ => {
    const col = cs[ri_ % cs.length];
    let x = rand(0.05, 0.95) * ctx.W;
    let y = rand(0.05, 0.95) * ctx.H;
    const joints = [[x, y]];
    times(ri(4, 8), () => {
      const a = (pick(dirs) * Math.PI) / 180;
      const len = ctx.S * rand(0.12, 0.28);
      const nx = x + Math.cos(a) * len;
      const ny = y + Math.sin(a) * len;
      line({
        x: (x + nx) / 2,
        y: (y + ny) / 2,
        len: Math.hypot(nx - x, ny - y) + th,
        rot: (a * 180) / Math.PI,
        thick: th,
        color: col,
        z: 2,
      });
      x = nx;
      y = ny;
      joints.push([x, y]);
    });
    joints.forEach(([jx, jy]) => {
      if (chance(0.6))
        circle({
          x: jx,
          y: jy,
          w: th * 1.5,
          h: th * 1.5,
          color: ctx.P.bg,
          border: `${th * 0.35}px solid ${mix(col, ctx.P.ink, 0.3)}`,
          z: 3,
        });
    });
  });
}
