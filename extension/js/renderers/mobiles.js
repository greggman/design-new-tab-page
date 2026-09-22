import {
  ctx,
  ri,
  rand,
  pick,
  chance,
  svgRoot,
  lum,
  mix,
  readable,
  groundScheme,
} from "../utils.js";
// Mobiles: a 1950s atomic "beads on strings" print. Loosely vertical columns of INDEPENDENT motifs —
// each a lopsided gray oval with a contrasting lopsided inner oval, and its own tapering spike up and one
// down (attached at random points across the oval). Spikes carry stacks of 0/3/4/5 thin stroked rings;
// bigger inner ovals hold a narrow shell-fan of rays. Motifs just overlap; they aren't linked.
const K = 0.5523;
export default function mobiles() {
  // Ground: any palette hue at any lightness (it used to be P.bg, so every render was cream or near-black).
  const { ground, fg, ink } = groundScheme();
  // Body colour of the ovals + spikes — ONE per composition: sometimes a neutral between ink and the ground,
  // otherwise a palette tone. It is made to read against the ground; the inner ovals and the rings are then
  // made to read against the BODY, because that's what they actually sit on.
  const body = readable(
    [chance(0.4) ? mix(ink, ground, rand(0.42, 0.52)) : pick(fg)],
    ground,
    0.24,
  )[0];
  const ringCol = readable([mix(body, ink, 0.5)], body, 0.15)[0]; // thin rings on the spikes
  let inks = readable(
    fg.filter((c) => c !== body),
    body,
    0.2,
  );
  if (inks.length < 2) inks = readable([...inks, ground, ink], body, 0.2);
  const s = svgRoot(),
    f = (v) => (+v).toFixed(1);
  // lopsided OVAL: a real ellipse whose 4 cardinal anchors each slide tangentially (top/bottom sideways,
  // left/right up-down), joined by κ béziers — smooth and oval, just asymmetric.
  const oval = (cx, cy, rx, ry, amp) => {
    const T = [cx + rand(-amp, amp) * rx, cy - ry],
      R = [cx + rx, cy + rand(-amp, amp) * ry],
      B = [cx + rand(-amp, amp) * rx, cy + ry],
      L = [cx - rx, cy + rand(-amp, amp) * ry],
      kx = K * rx,
      ky = K * ry;
    return (
      `M ${f(T[0])} ${f(T[1])}` +
      ` C ${f(T[0] + kx)} ${f(T[1])} ${f(R[0])} ${f(R[1] - ky)} ${f(R[0])} ${f(R[1])}` +
      ` C ${f(R[0])} ${f(R[1] + ky)} ${f(B[0] + kx)} ${f(B[1])} ${f(B[0])} ${f(B[1])}` +
      ` C ${f(B[0] - kx)} ${f(B[1])} ${f(L[0])} ${f(L[1] + ky)} ${f(L[0])} ${f(L[1])}` +
      ` C ${f(L[0])} ${f(L[1] - ky)} ${f(T[0] - kx)} ${f(T[1])} ${f(T[0])} ${f(T[1])} Z`
    );
  };
  const spike = (bx, by, ax, ay, hw) =>
    s.node("polygon", {
      points: `${f(bx - hw)},${f(by)} ${f(bx + hw)},${f(by)} ${f(ax)},${f(ay)}`,
      fill: body,
    });
  const rings = (x0, y0, x1, y1, w) => {
    const n = pick([0, 3, 4, 5]),
      sw = Math.max(1, ctx.S * 0.003);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        ew = w * rand(0.8, 1.1);
      s.node("ellipse", {
        cx: f(x0 + (x1 - x0) * t),
        cy: f(y0 + (y1 - y0) * t),
        rx: f(ew),
        ry: f(ew * rand(0.28, 0.4)),
        fill: "none",
        stroke: ringCol,
        "stroke-width": f(sw),
      });
    }
  };
  const fan = (cx, cy, rx, ry, col) => {
    // narrow (~70°) shell-fan of rays
    const spread = (rand(50, 92) * Math.PI) / 180,
      mid = Math.PI / 2 + rand(-0.35, 0.35);
    const ax = cx + rand(-0.18, 0.18) * rx,
      ay = cy - ry * rand(0.4, 0.72),
      Kn = ri(16, 24),
      sw = Math.max(0.6, ctx.S * 0.0016);
    for (let k = 0; k < Kn; k++) {
      const a = ((k + rand(-0.25, 0.25)) * Math.PI * 2) / Kn;
      s.node("line", {
        x1: f(ax),
        y1: f(ay),
        x2: f(cx + Math.cos(a) * rx * 0.92),
        y2: f(cy + Math.sin(a) * ry * 0.92),
        stroke: col,
        "stroke-width": f(sw),
      });
    }
  };
  const spacing = ctx.S * rand(0.15, 0.2),
    N = Math.round((ctx.W * ctx.H) / (spacing * spacing)),
    hw = ctx.S * rand(0.012, 0.022);
  const motifs = [];
  for (let i = 0; i < N; i++) {
    // independent motifs at random positions
    const big = chance(0.5),
      rx = ctx.S * (big ? rand(0.08, 0.13) : rand(0.035, 0.06)),
      ry = rx * rand(0.55, 0.72);
    const x = rand(-0.03, 1.03) * ctx.W,
      y = rand(-0.03, 1.03) * ctx.H;
    motifs.push({
      x,
      y,
      rx,
      ry,
      big,
      topX: x + rand(-0.25, 0.25) * rx,
      botX: x + rand(-0.25, 0.25) * rx,
    }); // spikes attach independently
  }
  for (const b of motifs) {
    // pass 1: each motif's own spikes + rings (under)
    const uy = b.y - b.ry * 0.55,
      dy = b.y + b.ry * 0.55,
      upLen = ctx.S * rand(0.08, 0.22),
      dnLen = ctx.S * rand(0.07, 0.2);
    spike(b.topX, uy, b.topX, uy - upLen, hw); // straight up (apex x = base x)
    rings(
      b.topX,
      uy - upLen * 0.92,
      b.topX,
      uy - upLen * 0.1,
      ctx.S * rand(0.014, 0.026),
    );
    spike(b.botX, dy, b.botX, dy + dnLen, hw); // straight down
    rings(
      b.botX,
      dy + dnLen * 0.1,
      b.botX,
      dy + dnLen * 0.92,
      ctx.S * rand(0.014, 0.026),
    );
  }
  for (const b of motifs) {
    // pass 2: ovals on top
    s.node("path", {
      d: oval(b.x, b.y, b.rx, b.ry, rand(0.16, 0.32)),
      fill: body,
    });
    const inner = pick(inks);
    s.node("path", {
      d: oval(
        b.x,
        b.y,
        b.rx * rand(0.55, 0.72),
        b.ry * rand(0.55, 0.72),
        rand(0.18, 0.36),
      ),
      fill: inner,
    });
    if (b.big && chance(0.7))
      fan(
        b.x,
        b.y,
        b.rx * 0.58,
        b.ry * 0.58,
        lum(inner) > 0.5
          ? mix(inner, "#000000", 0.5)
          : mix(inner, "#ffffff", 0.55),
      );
  }
}
