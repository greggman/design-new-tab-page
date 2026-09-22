import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  el,
  group,
  CLIPS,
  POLY,
} from '../utils.js';
// Drop shapes: one or two big bold shapes placed at random, each with a soft blurred drop-shadow.
// The shadow must live on a WRAPPER, not the shape itself: CSS applies clip-path AFTER filter, so a
// drop-shadow on the clipped element gets clipped away. Wrapper holds the filter, child holds the clip.
export default function dropShapes() {
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const kinds = shuffle(['circle', 'square', ...POLY]).slice(0, ri(1, 2));
  const n = ri(1, 4);
  const dark = ctx.P.dark;
  times(n, () => {
    const kind = pick(kinds);
    const size = ctx.S * rand(0.22, 0.5);
    const x = rand(0.22, 0.78) * ctx.W;
    const y = rand(0.24, 0.76) * ctx.H;
    const col = pick(cs);
    const rot = rand(0, 360);
    const clip = kind === 'circle' || kind === 'square' ? 'none' : CLIPS[kind];
    const radius = kind === 'circle' ? '50%' : 0;
    const blur = size * rand(0.07, 0.15);
    const sdx = size * rand(0.03, 0.1);
    const sdy = size * rand(0.06, 0.14);
    group(
      {
        filter: `drop-shadow(${sdx}px ${sdy}px ${blur}px rgba(0,0,0,${dark ? 0.55 : 0.35}))`,
        zIndex: 2,
      },
      null,
      null,
      () => {
        el(
          {
            left: `${x}px`,
            top: `${y}px`,
            width: `${size}px`,
            height: `${size}px`,
            background: col,
            clipPath: clip,
            borderRadius: radius,
          },
          `translate(-50%,-50%) rotate(${rot}deg) scale(.8)`,
          `translate(-50%,-50%) rotate(${rot}deg)`,
        );
      },
    );
  });
}
