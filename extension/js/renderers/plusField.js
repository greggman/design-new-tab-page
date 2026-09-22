import {
  ctx,
  ri,
  clamp,
  rand,
  shuffle,
  box,
  CLIPS,
  pick,
  mix,
  choice,
  chance,
  grid,
} from '../utils.js';
// Plus field: a grid of plus/cross marks. The cross's negative space lets the background breathe,
// so the grid reads as texture rather than a solid block.
export default function plusField() {
  const cols = ri(4, 9);
  const rows = clamp(Math.round((cols * ctx.H) / ctx.W), 3, 9);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const cpol = pick(['random', 'checker', 'gradient', 'mono']);
  const mono = pick(cs);
  const rotInc = chance(0.4);
  grid(cols, rows, (c, r) => {
    const x = (c + 0.5) * cw;
    const y = (r + 0.5) * ch;
    const sz = Math.min(cw, ch) * rand(0.62, 0.94);
    const col =
      cpol === 'mono'
        ? mono
        : cpol === 'checker'
          ? cs[(c + r) % cs.length]
          : cpol === 'gradient'
            ? mix(cs[0], cs[cs.length - 1], (c / cols + r / rows) / 2)
            : pick(cs);
    box({
      x,
      y,
      w: sz,
      h: sz,
      color: col,
      clip: CLIPS.cross,
      rot: rotInc ? (c + r) * 15 : choice([0, 0, 45]),
    });
  });
}
