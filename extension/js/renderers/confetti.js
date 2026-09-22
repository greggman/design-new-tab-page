import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  choice,
  shape,
  chance,
  blendMode,
} from '../utils.js';
// Confetti: small shapes scattered with generous negative space. Controlled randomness — even
// dispersion and a limited palette keep it festive rather than noisy.
export default function confetti() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const n = ri(22, 46);
  const kinds = ['circle', 'square', 'triangle', 'diamond', 'cross', 'star'];
  const bl = blendMode();
  const kit = chance(0.4) ? [pick(kinds), pick(kinds)] : kinds;
  times(n, () => {
    const x = rand(0.04, 0.96) * ctx.W;
    const y = rand(0.05, 0.95) * ctx.H;
    const sz = ctx.S * rand(0.02, 0.08);
    shape(x, y, sz, ctx.POOL, {
      kind: pick(kit),
      color: pick(cs),
      rot: choice([0, 15, 30, 45, 90, 180]),
      blend: chance(0.3) ? bl : null,
    });
  });
}
