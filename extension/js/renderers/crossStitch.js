import {
  ctx,
  ri,
  rand,
  shuffle,
  line,
  mix,
  pick,
  chance,
  grid,
} from '../utils.js';
// Cross-stitch: a grid of little X's, like an embroidery sampler. Random dropouts and color banding
// keep the field from reading as solid, so the hand-stitched texture comes through.
export default function crossStitch() {
  const cols = ri(8, 18);
  const cw = ctx.W / cols;
  const rows = Math.ceil(ctx.H / cw);
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const cpol = pick(['random', 'gradient', 'checker', 'rowband']);
  const thick = Math.max(2, cw * rand(0.12, 0.2));
  const len = cw * rand(0.72, 0.94);
  grid(cols, rows, (c, r) => {
    if (chance(0.12)) return;
    const x = (c + 0.5) * cw;
    const y = (r + 0.5) * cw;
    const col =
      cpol === 'gradient'
        ? mix(cs[0], cs[cs.length - 1], (c / cols + r / rows) / 2)
        : cpol === 'checker'
          ? cs[(c + r) % cs.length]
          : cpol === 'rowband'
            ? cs[r % cs.length]
            : pick(cs);
    line({x, y, len, rot: 45, thick, color: col, z: 1});
    line({x, y, len, rot: -45, thick, color: col, z: 1});
  });
}
