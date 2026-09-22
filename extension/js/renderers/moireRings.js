import {ctx, rand, ri, times, shuffle, ring} from '../utils.js';
// Moiré rings: two or three sets of evenly-spaced concentric rings with offset centers. Where the
// sets overlap they interfere, generating emergent secondary patterns from pure repetition.
export default function moireRings() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const sets = ri(2, 3);
  times(sets, s => {
    const x = rand(0.28, 0.72) * ctx.W;
    const y = rand(0.28, 0.72) * ctx.H;
    const n = ri(9, 18);
    const gap = ctx.S * rand(0.028, 0.05);
    const lw = Math.max(2, gap * rand(0.28, 0.5));
    const col = cs[s % cs.length];
    times(n, i => ring({x, y, d: (i + 1) * gap * 2, w: lw, color: col, z: s}));
  });
}
