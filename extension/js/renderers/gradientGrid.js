import {
  ctx,
  ri,
  clamp,
  rand,
  box,
  mix,
  groundScheme,
  oneSide,
  grid,
} from '../utils.js';
// Gradient grid: a field of flat tiles bilinearly interpolated between four corner colors. A pure
// color study — adjacent low-contrast steps blend into a smooth wash while staying crisply gridded.
// The ground between the tiles is any palette hue at any lightness. The corners all sit on one side of its
// lightness (oneSide), so no stretch of the wash can pass through the ground's colour and drop out.
export default function gradientGrid() {
  const h = ri(4, 10) / 10;
  const w = ri(4, 10) / 10;
  const rot = rand(0, 9) * 10;
  const cols = ri(6, 14);
  const rows = clamp(Math.round((cols * ctx.H) / ctx.W), 5, 12);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const {ground, fg} = groundScheme();
  const cs = oneSide(fg, ground);
  const c00 = cs[0];
  const c10 = cs[1 % cs.length];
  const c01 = cs[2 % cs.length] || cs[0];
  const c11 = cs[3 % cs.length] || cs[1 % cs.length];
  grid(cols, rows, (c, r) => {
    const u = cols > 1 ? c / (cols - 1) : 0;
    const v = rows > 1 ? r / (rows - 1) : 0;
    const col = mix(mix(c00, c10, u), mix(c01, c11, u), v);
    box({
      x: (c + 0.5) * cw,
      y: (r + 0.5) * ch,
      w: cw * w + 1,
      h: ch * h + 1,
      color: col,
      rot,
    });
  });
}
