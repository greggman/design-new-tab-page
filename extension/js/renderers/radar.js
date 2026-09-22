import {
  ctx,
  rand,
  ri,
  times,
  shuffle,
  ring,
  line,
  circle,
  el,
  mix,
  chance,
  thirds,
} from '../utils.js';
// Radar: a scope — concentric range rings, radial bearing lines, a fading conic sweep, and a few
// blips. Reads as an instrument display; the open scope lets the background through.
export default function radar() {
  const [cx, cy] = chance(0.5) ? [ctx.W / 2, ctx.H / 2] : thirds();
  const cs = shuffle([ctx.P.accent, ...ctx.POOL]);
  const col = cs[0];
  const maxR = ctx.S * rand(0.38, 0.55);
  const faint = mix(col, ctx.P.bg, 0.45);
  const t = Math.max(1.5, ctx.S * 0.0028);
  const rings = ri(3, 6);
  times(rings, i =>
    ring({
      x: cx,
      y: cy,
      d: ((i + 1) / rings) * maxR * 2,
      w: t,
      color: faint,
      z: 1,
    }),
  );
  const bear = ri(6, 12);
  times(bear, i =>
    line({
      x: cx,
      y: cy,
      len: maxR * 2,
      rot: (i * 360) / bear,
      thick: t,
      color: faint,
      z: 1,
    }),
  );
  const a0 = rand(0, 360);
  const d = maxR * 2;
  el(
    {
      left: `${cx}px`,
      top: `${cy}px`,
      width: `${d}px`,
      height: `${d}px`,
      borderRadius: '50%',
      background: `conic-gradient(from ${a0.toFixed(1)}deg, ${col} 0deg, transparent 70deg)`,
      opacity: 0.4,
      zIndex: 2,
    },
    'translate(-50%,-50%) scale(.8)',
    'translate(-50%,-50%)',
  );
  times(ri(3, 7), () => {
    const a = rand(0, 6.28);
    const r = rand(0.1, 1) * maxR;
    const s = ctx.S * rand(0.012, 0.026);
    circle({
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      w: s,
      h: s,
      color: ctx.P.accent,
      z: 5,
    });
  });
}
