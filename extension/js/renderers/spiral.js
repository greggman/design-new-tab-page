import {
  ctx,
  rand,
  ri,
  choice,
  pick,
  times,
  shape,
  chance,
  shuffle,
  mix,
} from '../utils.js';
export default function spiral() {
  const [cx, cy] = [
    ctx.W / 2 + rand(-0.08, 0.08) * ctx.W,
    ctx.H / 2 + rand(-0.08, 0.08) * ctx.H,
  ];
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const arms = choice([1, 1, 2, 3, 4]);
  const per = ri(16, 30);
  const turns = rand(2, 5);
  const maxR = ctx.S * rand(0.42, 0.6);
  const grow = pick(['grow', 'shrink', 'const']);
  const kinds = chance(0.5)
    ? [pick(['circle', 'square', 'diamond', 'triangle', 'hexagon'])]
    : ['circle', 'square', 'diamond', 'triangle'];
  const cpol = pick(['arm', 'gradient', 'random']);
  times(arms, arm => {
    const a0 = (arm / arms) * Math.PI * 2;
    times(per, i => {
      const t = i / per;
      const ang = a0 + t * turns * Math.PI * 2;
      const rad = maxR * Math.pow(t, 0.62);
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      const sz =
        ctx.S *
        (grow === 'grow'
          ? 0.025 + t * 0.075
          : grow === 'shrink'
            ? 0.1 - t * 0.07
            : 0.055);
      const col =
        cpol === 'arm'
          ? cs[arm % cs.length]
          : cpol === 'gradient'
            ? mix(cs[0], cs[cs.length - 1], t)
            : pick(cs);
      shape(x, y, Math.max(8, sz), ctx.POOL, {
        kind: pick(kinds),
        color: col,
        rot: ang * 57.3,
      });
    });
  });
  if (chance(0.5))
    shape(cx, cy, ctx.S * rand(0.08, 0.16), cs, {
      kind: pick(['circle', 'rings', 'donut', 'star', 'hexagon']),
      color: ctx.P.accent,
    });
}
