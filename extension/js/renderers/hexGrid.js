import {
  ctx,
  rand,
  ri,
  times,
  box,
  ring,
  line,
  CLIPS,
  pick,
  mix,
  chance,
  groundScheme,
  readable,
  grid,
} from '../utils.js';
// Hex grid: a honeycomb of dim cells with a scatter of lit ones and targeting reticles — the
// sci-fi HUD / interface look. Near-ground fills with gaps imply a glowing wireframe overlay.
//
// The ground (showing in the gaps) is any palette hue at any lightness; the dim cells are the ground nudged a
// step toward ink so the honeycomb still reads, and everything drawn over them is checked against THAT.
export default function hexGrid() {
  const {ground, fg, ink} = groundScheme();
  const base = mix(ground, ink, 0.12);
  const cs = readable(fg, base, 0.22);
  // The reticle is a thin stroke crossing both dim and lit cells, so it needs lightness contrast, not just hue.
  const reticle = readable([ctx.P.accent], base, 0.38)[0];
  const w = ctx.S * rand(0.08, 0.13);
  const h = w * 1.1547;
  const sy = h * 0.75;
  const C = Math.ceil(ctx.W / w) + 2;
  const R = Math.ceil(ctx.H / sy) + 2;
  grid(C, R, (c, r) => {
    const x = c * w + (r % 2 ? w / 2 : 0);
    const y = r * sy;
    const hot = chance(0.08);
    box({
      x,
      y,
      w: w * 0.9,
      h: h * 0.9,
      color: hot ? pick(cs) : base,
      clip: CLIPS.hexagon,
      opacity: hot ? 1 : 0.92,
    });
  });
  times(ri(1, 3), () => {
    const x = rand(0.2, 0.8) * ctx.W;
    const y = rand(0.2, 0.8) * ctx.H;
    const d = ctx.S * rand(0.12, 0.22);
    const t = Math.max(2, ctx.S * 0.004);
    ring({x, y, d, w: t, color: reticle, z: 6});
    line({x, y, len: d * 1.4, rot: 0, thick: t, color: reticle, z: 6});
    line({x, y, len: d * 1.4, rot: 90, thick: t, color: reticle, z: 6});
  });
}
