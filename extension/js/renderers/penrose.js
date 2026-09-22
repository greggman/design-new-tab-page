import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  box,
  mix,
  chance,
  CLIPS,
} from '../utils.js';
// Penrose sun: concentric decagonal rings of alternating "thick" and "thin" rhombi radiating from a
// centre — the 5-/10-fold aperiodic look of a Penrose P3 vertex. (Rhombi are approximated with scaled
// diamonds rather than a true de Bruijn tiling.)
export default function penrose() {
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const cx = rand(0, ctx.W);
  const cy = rand(0, ctx.H);
  const maxR = Math.hypot(ctx.W, ctx.H) * 1.02;
  const rings = ri(6, 14);
  const sym = 10;
  const rw = maxR / rings;
  times(rings, k => {
    const rr = (maxR * (k + 0.6)) / rings;
    const n = sym * (k + 1);
    times(n, i => {
      const a = (i / n) * Math.PI * 2 + (k % 2 ? Math.PI / n : 0);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      const thin = i % 2 === 0;
      box({
        x,
        y,
        w: rw * (thin ? 0.52 : 0.9),
        h: rw * rand(0.72, 0.92),
        rot: (a * 180) / Math.PI + 90,
        clip: CLIPS.diamond,
        color: thin
          ? mix(cs[k % cs.length], ctx.P.bg, 0.12)
          : cs[(k + 1) % cs.length],
      });
    });
  });
  if (chance(0.6))
    box({
      x: cx,
      y: cy,
      w: rw * 0.8,
      h: rw * 0.8,
      color: ctx.P.accent,
      rot: 45,
      clip: CLIPS.pentagon,
    });
}
