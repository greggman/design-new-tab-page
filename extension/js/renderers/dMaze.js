import {
  ctx,
  ri,
  rand,
  shuffle,
  line,
  mix,
  chance,
  pick,
  CLIPS,
  grid,
} from "../utils.js";
export default function dMaze() {
  const cols = ri(40, 80),
    cw = ctx.W / cols,
    rows = Math.ceil(ctx.H / cw),
    cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const a = cs[0],
    b = cs[1] || mix(a, ctx.P.bg, 0.5);
  const solid = chance(0.4); // both colors, or leave one parity empty
  const diag = solid && chance(0.4); // multi-color diagonal banding (solid only)
  const parity = ri(0, 1); // which cells to keep when sparse
  const multi = !solid && chance(0.5); // sparse cells: one color, or cycle the palette
  const len = cw * Math.hypot(1, 1) * 1.01;
  const thick = len / pick([3, 4, 8, 8, 16, 16, 32]);
  grid(cols, rows, (c, r) => {
    const on = (r + c) % 2;
    const col = solid
      ? diag
        ? cs[(c + r) % cs.length]
        : on
          ? a
          : b
      : multi
        ? cs[(c + r) % cs.length]
        : a;
    line({
      x: (c + 0.5) * cw,
      y: (r + 0.5) * cw,
      len,
      thick,
      rot: chance(0.5) ? -45 : 45,
      color: col,
    });
  });
}
