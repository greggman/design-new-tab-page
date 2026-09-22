import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  line,
  circle,
  box,
  mix,
  chance,
} from '../utils.js';
// Circuit board: orthogonal traces walking a grid with pads and vias, plus a few chip rectangles —
// PCB artwork.
function trace(gx, gy, step, cols, rows, steps, th, col) {
  let x = gx;
  let y = gy;
  let dir = ri(0, 3);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  times(steps, () => {
    if (chance(0.5)) dir = ri(0, 3);
    const len = ri(1, 4);
    const nx = Math.max(0, Math.min(cols, x + dirs[dir][0] * len));
    const ny = Math.max(0, Math.min(rows, y + dirs[dir][1] * len));
    const ax = nx * step;
    const ay = ny * step;
    const bx = x * step;
    const by = y * step;
    if (ax !== bx || ay !== by)
      line({
        x: (ax + bx) / 2,
        y: (ay + by) / 2,
        len: Math.hypot(ax - bx, ay - by) + th,
        rot: (Math.atan2(ay - by, ax - bx) * 180) / Math.PI,
        thick: th,
        color: col,
        z: 2,
      });
    x = nx;
    y = ny;
  });
  return [x * step, y * step];
}
export default function circuitBoard() {
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const board = mix(ctx.P.bg, ctx.P.ink, 0.12);
  const pad = ctx.P.accent;
  box({x: ctx.W / 2, y: ctx.H / 2, w: ctx.W, h: ctx.H, color: board, z: -2});
  const step = ctx.S * rand(0.04, 0.06);
  const cols = Math.round(ctx.W / step);
  const rows = Math.round(ctx.H / step);
  const th = Math.max(2, step * 0.12);
  times(ri(10, 18), () => {
    const [ex, ey] = trace(
      ri(0, cols),
      ri(0, rows),
      step,
      cols,
      rows,
      ri(4, 9),
      th,
      pick(cs),
    );
    circle({x: ex, y: ey, w: step * 0.5, h: step * 0.5, color: pad, z: 3});
  });
  times(ri(3, 6), () => {
    const w = step * ri(2, 5);
    const h = step * ri(1, 3);
    box({
      x: rand(0.1, 0.9) * ctx.W,
      y: rand(0.1, 0.9) * ctx.H,
      w,
      h,
      color: mix(ctx.P.ink, board, 0.3),
      radius: 2,
      z: 4,
    });
  });
}
