import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  box,
  mix,
  chance,
  pick,
} from '../utils.js';
// Waveform: a row of bars mirrored about a center axis, heights shaped by summed sines so it reads
// as a captured audio signal / equalizer. The mirror symmetry is the spectrum-analyzer signature.
export default function waveform() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const n = ri(26, 64);
  const cy = ctx.H * rand(0.4, 0.6);
  const gap = ctx.W * 0.002;
  const bw = (ctx.W - gap * (n + 1)) / n;
  const f1 = rand(1, 4);
  const f2 = rand(2, 7);
  const ph = rand(0, 6.28);
  const grad = chance(0.5);
  times(n, i => {
    const t = i / n;
    const env = Math.sin(t * Math.PI);
    const raw =
      Math.sin(t * Math.PI * 2 * f1 + ph) * 0.55 +
      Math.sin(t * Math.PI * 2 * f2) * 0.3 +
      rand(-0.12, 0.12);
    const h = Math.max(
      bw * 0.5,
      Math.abs(raw) * env * ctx.H * rand(0.6, 0.85) + bw * 0.4,
    );
    box({
      x: gap + bw / 2 + i * (bw + gap),
      y: cy,
      w: bw,
      h,
      color: grad ? mix(cs[0], cs[cs.length - 1], t) : pick(cs),
    });
  });
  box({
    x: ctx.W / 2,
    y: cy,
    w: ctx.W,
    h: Math.max(2, ctx.S * 0.003),
    color: ctx.P.accent,
    z: 5,
  });
}
