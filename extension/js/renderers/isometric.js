import {
  ctx,
  shuffle,
  rand,
  times,
  ri,
  chance,
  isoCube,
  pick,
} from "../utils.js";
export default function isometric() {
  const cs = shuffle([...ctx.POOL, ctx.P.accent]),
    s = ctx.S * rand(0.1, 0.17),
    C = Math.ceil(ctx.W / (s * 0.7)) + 1,
    R = Math.ceil(ctx.H / (s * 0.55)) + 1,
    floaty = chance(0.5);
  times(R, (r) =>
    times(C, (c) => {
      if (floaty && chance(0.4)) return;
      isoCube(
        (c + 0.5) * s * 0.7,
        (r + 0.5) * s * 0.55 + (c % 2 ? s * 0.27 : 0),
        s,
        pick(cs),
      );
    }),
  );
}
