import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  chance,
  svgRoot,
  groundScheme,
} from '../utils.js';
// Constructivist: a vertical-column collage on a ground of any colour — blocks, pills (rounded-end bars), dot
// columns, thin/segmented/2-tone lines, and circles (some clipped by a ground rect), mostly running
// vertically with a few horizontal accents. Bauhaus / mid-century poster. SVG.
export default function constructivist() {
  // The ground used to be the palette's dark extreme, but that rect was only drawn a quarter of the time. The
  // rest of the time the ground on screen was setBg's P.bg — which on a light palette is the very colour that
  // was weighted DOUBLE in the shape pool as `light`, so a third of the shapes vanished into the ground. Now
  // the ground is any palette hue at any lightness (painted every time), and `light` becomes a single
  // high-contrast poster colour chosen against that ground.
  const {ground: bg, fg, ink: light} = groundScheme();
  const cs = shuffle([light, ...fg]);
  const col = () => pick(cs);
  const s = svgRoot();
  const f = v => (+v).toFixed(1);
  const rr = (x, y, w, h, fill, round = 0) =>
    s.node('rect', {
      x: f(x),
      y: f(y),
      width: f(Math.max(1, w)),
      height: f(Math.max(1, h)),
      rx: f(round),
      ry: f(round),
      fill,
    });
  const cc = (cx, cy, r, fill) =>
    s.node('circle', {cx: f(cx), cy: f(cy), r: f(Math.max(0.5, r)), fill});
  const ln = (x1, y1, x2, y2, w, stroke) =>
    s.node('line', {
      x1: f(x1),
      y1: f(y1),
      x2: f(x2),
      y2: f(y2),
      stroke,
      'stroke-width': f(w),
      'stroke-linecap': 'round',
    });
  const dotsV = (x, y0, y1, r, c) => {
    const gap = r * rand(2.2, 3.2);
    for (let y = y0; y <= y1; y += gap) cc(x, y, r, c);
  };
  const segV = (x, y0, y1, th, ca, cb) => {
    const t = (y1 - y0) / 3;
    rr(x - th / 2, y0, th, t, ca, th / 2);
    dotsV(x, y0 + t + th, y0 + 2 * t - th, th * 0.6, pick([cb, light, ca]));
    rr(x - th / 2, y0 + 2 * t, th, t, cb, th / 2);
  };

  const base = ctx.W / rand(7, 12);
  for (let x = 0; x < ctx.W;) {
    const w = Math.min(base * rand(0.35, 2.4), ctx.W - x);
    const cx = x + w / 2;
    const x0 = x;
    x += w;
    switch (
      pick(['block', 'block', 'pills', 'dots', 'lines', 'circles', 'segs'])
    ) {
      case 'block': {
        const y0 = rand(0, 0.3) * ctx.H;
        const y1 = rand(0.6, 1) * ctx.H;
        rr(
          x0 + w * 0.02,
          y0,
          w * rand(0.7, 0.98),
          y1 - y0,
          col(),
          chance(0.4) ? w / 2 : 0,
        );
        if (chance(0.35))
          rr(
            x0 + w * 0.04,
            y0,
            w * rand(0.4, 0.7),
            (y1 - y0) * rand(0.3, 0.6),
            col(),
          );
        break;
      }
      case 'pills': {
        let y = rand(0, 0.15) * ctx.H;
        while (y < ctx.H * rand(0.7, 1)) {
          const hh = ctx.S * rand(0.08, 0.2);
          const pw = w * rand(0.45, 0.8);
          rr(cx - pw / 2, y, pw, hh, col(), pw / 2);
          y += hh + ctx.S * rand(0.02, 0.05);
        }
        break;
      }
      case 'dots':
        dotsV(
          cx + rand(-w * 0.2, w * 0.2),
          rand(0, 0.1) * ctx.H,
          rand(0.7, 1) * ctx.H,
          w * rand(0.12, 0.22),
          col(),
        );
        break;
      case 'lines':
        times(ri(1, 3), i => {
          const lx = x0 + ((i + 1) / 4) * w + rand(-w * 0.08, w * 0.08);
          const y0 = rand(0, 0.25) * ctx.H;
          const y1 = rand(0.55, 1) * ctx.H;
          if (chance(0.4))
            segV(lx, y0, y1, ctx.S * rand(0.012, 0.022), col(), col());
          else ln(lx, y0, lx, y1, ctx.S * rand(0.008, 0.018), col());
        });
        break;
      case 'circles': {
        let y = rand(0, 0.12) * ctx.H;
        while (y < ctx.H * rand(0.7, 1)) {
          const r = w * rand(0.3, 0.48);
          cc(cx, y + r, r, col());
          if (chance(0.45)) cc(cx, y + r, r * rand(0.35, 0.55), col());
          y += r * 2 + ctx.S * rand(0.02, 0.06);
        }
        break;
      }
      case 'segs':
        segV(
          cx,
          rand(0, 0.2) * ctx.H,
          rand(0.6, 1) * ctx.H,
          ctx.S * rand(0.016, 0.03),
          col(),
          col(),
        );
        break;
    }
  }
  // big circles spanning columns, some sliced flat by a ground-coloured rect
  times(ri(2, 5), () => {
    const r = ctx.S * rand(0.12, 0.28);
    const bx = rand(0.1, 0.9) * ctx.W;
    const by = rand(0.12, 0.9) * ctx.H;
    cc(bx, by, r, col());
    if (chance(0.5)) cc(bx, by, r * rand(0.3, 0.55), col());
    if (chance(0.0005))
      rr(bx - r - 2, by + (chance(0.5) ? 0 : -r), r * 2 + 4, r, bg);
  });
  // horizontal pill-stack accents (the opposite-direction repeats)
  times(ri(1, 3), () => {
    const ax = rand(0.02, 0.55) * ctx.W;
    const ay = rand(0.05, 0.9) * ctx.H;
    const n = ri(3, 6);
    const th = ctx.S * rand(0.013, 0.026);
    const len = ctx.S * rand(0.1, 0.24);
    for (let i = 0; i < n; i++)
      rr(
        ax,
        ay + i * th * rand(1.7, 2.4),
        len * rand(0.7, 1.1),
        th,
        col(),
        th / 2,
      );
  });
}
