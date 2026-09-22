import {
  ctx,
  ri,
  clamp,
  times,
  shuffle,
  box,
  stripe,
  mix,
  pick,
  choice,
} from '../utils.js';
// Hatch cells: a grid of patches, each filled with parallel hatching at its own angle — engraving /
// pen-and-ink shading. Per-cell direction changes catch the light differently, like brushed metal.
export default function hatchCells() {
  const cols = ri(4, 9);
  const rows = clamp(Math.round((cols * ctx.H) / ctx.W), 3, 8);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const mode = pick(['incremental', 'alternate', 'random']);
  times(rows, r =>
    times(cols, c => {
      const x = (c + 0.5) * cw;
      const y = (r + 0.5) * ch;
      const col = pick(cs);
      const ang =
        mode === 'incremental'
          ? (c + r) * 22.5
          : mode === 'alternate'
            ? (c + r) % 2
              ? 0
              : 90
            : choice([0, 45, 90, 135]);
      box({x, y, w: cw + 1, h: ch + 1, color: mix(col, ctx.P.bg, 0.82)});
      stripe({
        x,
        y,
        w: cw * 0.92,
        h: ch * 0.92,
        rot: ang,
        color: col,
        lw: ri(3, 7),
        gap: ri(6, 14),
      });
    }),
  );
}
