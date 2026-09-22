import {
  ctx,
  ri,
  clamp,
  rand,
  times,
  shuffle,
  rings,
  chance,
  circle,
} from '../utils.js';
// Bullseye grid: a regular grid of concentric-ring targets. Strong repetition of a single radial
// motif; one cell optionally swapped for a solid disc to break the pattern and create a focal point.
export default function bullseyeGrid() {
  const cols = ri(3, 7);
  const rows = clamp(Math.round((cols * ctx.H) / ctx.W), 2, 7);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const fc = chance(0.55) ? [ri(0, cols - 1), ri(0, rows - 1)] : null;
  times(rows, r =>
    times(cols, c => {
      const x = (c + 0.5) * cw;
      const y = (r + 0.5) * ch;
      const R = Math.min(cw, ch) * rand(0.36, 0.48);
      if (fc && c === fc[0] && r === fc[1]) {
        circle({x, y, w: R * 2, h: R * 2, color: ctx.P.accent, z: 3});
        return;
      }
      rings({x, y, r: R, colors: shuffle(cs), rw: R * rand(0.18, 0.3)});
    }),
  );
}
