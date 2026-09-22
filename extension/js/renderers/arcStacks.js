import {ctx, ri, times, shuffle, rand, choice, halfDisc} from '../utils.js';
export default function arcStacks() {
  const groups = ri(1, 3);
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  times(groups, () => {
    const x = rand(0.2, 0.8) * ctx.W;
    const y = rand(0.25, 0.9) * ctx.H;
    const R = ctx.S * rand(0.22, 0.42);
    const n = ri(3, 6);
    const rot = choice([0, 90, 180, 270, 45]);
    times(n, i =>
      halfDisc({
        x,
        y,
        r: R * (1 - i / (n + 0.4)),
        color: cs[i % cs.length],
        rot,
        z: i,
      }),
    );
  });
}
