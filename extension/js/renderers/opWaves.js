import {ctx, rand, shuffle, circle, labDist, chance} from '../utils.js';
// Op waves: concentric bands whose widths swell and shrink by a sine of the radius, so a flat target
// appears to pulse and bulge. Bridget-Riley op-art rendered as a hypnotic rave-floor ring pattern.
export default function opWaves() {
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const a = cs[0];
  // The accent is often in the pool as well, so the next color along can be the same one, which draws a blank
  // canvas. Take the first that stands apart from `a`, or failing that whatever is furthest from it.
  const others = [...cs.slice(1), ctx.P.bg, ctx.P.ink];
  const apart = c => labDist(a, c);
  const b =
    others.find(c => apart(c) >= 0.15) ??
    others.reduce((best, c) => (apart(c) > apart(best) ? c : best));
  const cx = ctx.W / 2 + (chance(0.5) ? rand(-0.2, 0.2) * ctx.W : 0);
  const cy = ctx.H / 2 + (chance(0.5) ? rand(-0.2, 0.2) * ctx.H : 0);
  const maxR =
    Math.hypot(Math.max(cx, ctx.W - cx), Math.max(cy, ctx.H - cy)) * 1.05;
  const baseW = ctx.S * rand(0.02, 0.035);
  const amp = baseW * rand(0.45, 0.85);
  const freq = rand(2, 5);
  const radii = [];
  let r = baseW;
  while (r < maxR && radii.length < 200) {
    radii.push(r);
    r += Math.max(
      baseW * 0.35,
      baseW + amp * Math.sin((r / maxR) * freq * Math.PI * 2),
    );
  }
  for (let k = radii.length - 1; k >= 0; k--)
    circle({
      x: cx,
      y: cy,
      w: radii[k] * 2,
      h: radii[k] * 2,
      color: k % 2 ? a : b,
      z: radii.length - k,
    });
}
