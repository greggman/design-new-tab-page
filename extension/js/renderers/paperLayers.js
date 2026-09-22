import {
  ctx,
  rand,
  ri,
  chance,
  pick,
  wpick,
  clamp,
  svgRoot,
  smoothPath,
  labDist,
  readable,
  hexToOklch,
  oklchToHex,
  groundScheme,
} from '../utils.js';
// Paper layers: a landscape built like a layered paper-cut shadow box — five to nine sheets, each cut along a
// terrain line (rolling hills, pointed waves, or wind-shaped dunes), stacked back to front.
//
// What sells the stack as physical is the shadow each sheet throws onto the sheet behind it. Only the part of a
// shadow ABOVE the front sheet's edge can ever be seen, so the shadow is a blurred band hugging the cut edge,
// shifted up a touch, rather than a blurred copy of the whole sheet: the blur only has to cover a strip, and
// there is exactly one blurred element per layer.
//
// Colour follows atmospheric perspective relative to the sky: the far sheet sits a small step from the sky colour
// and each nearer sheet moves further away (darker under a light sky, lighter under a dark one), with chroma
// rising toward the front and the hue drifting between two palette hues. Adjacent sheets are held to a minimum
// OKLab distance so every cut edge reads even before its shadow does.

const f = v => v.toFixed(1);
const NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;
const lerpHue = (a, b, t) => {
  const d = ((b - a + 540) % 360) - 180;
  return (a + d * t + 360) % 360;
};

// Terrain profiles: x (px) -> height in -1..1 (up is positive). λ is the feature spacing.
const TERRAIN = {
  hills: (lam, W) => {
    const k = [
      [1, rand(0, TAU), 1],
      [rand(0.35, 0.6), rand(0, TAU), rand(1.8, 2.6)],
      [rand(0.1, 0.25), rand(0, TAU), rand(3.5, 5)],
    ];
    const norm = k.reduce((s, q) => s + q[0], 0);
    const big = [rand(0.3, 0.6), rand(0, TAU), W * rand(1.2, 2.2)];
    return x =>
      (k.reduce(
        (s, [a, p, m]) => s + a * Math.sin((TAU * x * m) / lam + p),
        0,
      ) /
        norm) *
        (1 - big[0]) +
      big[0] * Math.sin((TAU * x) / big[2] + big[1]);
  },
  // Pointed crests, round troughs, leaning downwind: 1-|sin| has a corner at every zero of sin.
  waves: lam => {
    const ph = rand(0, 1);
    const lean = rand(-0.5, 0.5);
    const sw = [rand(0, TAU), rand(2.5, 5)];
    const amp = [rand(0, TAU), rand(3, 6)];
    return x => {
      const u = x / lam + ph;
      const w = u + (lean * Math.sin(TAU * u)) / TAU;
      const h = 1 - Math.abs(Math.sin(Math.PI * w)) ** 0.85;
      return (
        (h * 2 - 1) *
          (0.75 + 0.25 * Math.sin((TAU * u) / amp[1] + amp[0])) *
          0.8 +
        0.2 * Math.sin((TAU * u) / sw[1] + sw[0])
      );
    };
  },
  // Long windward slope, sharp crest, short steep lee face.
  dunes: lam => {
    const ph = rand(0, 1);
    const q = rand(0.62, 0.8);
    const dir = pick([1, -1]);
    const var_ = [rand(0, TAU), rand(2, 4)];
    return x => {
      const u = (dir * x) / lam + ph;
      const fr = u - Math.floor(u);
      const h =
        fr < q
          ? Math.sin(((fr / q) * Math.PI) / 2) ** 1.6
          : (1 - (fr - q) / (1 - q)) ** 1.8;
      const size = 0.65 + 0.35 * Math.sin((u / var_[1]) * TAU + var_[0]); // varies smoothly: a per-dune size would step at every trough
      return (h * 2 - 1) * size;
    };
  },
};

export default function paperLayers() {
  let {ground: sky, gL} = groundScheme();
  const W = ctx.W;
  const H = ctx.H;
  const S = ctx.S;
  const pad = S * 0.1;
  const src = [...new Set([ctx.P.accent, ...ctx.P.colors])].map(hexToOklch);

  /* ---- depth structure. Layer count and heights come from H relative to S, so a portrait canvas gets more
     sheets rather than taller copies of the same ones. ---- */
  const terrain = wpick([
    ['hills', 4],
    ['waves', 2.5],
    ['dunes', 2.5],
  ]);
  const n = clamp(Math.round(H / (S * rand(0.13, 0.23))), 5, 9);
  const horizon = H * rand(0.28, 0.45);
  const front = H * rand(0.74, 0.86);
  const lam0 = {
    hills: W * rand(0.5, 1),
    waves: S * rand(0.16, 0.3),
    dunes: S * rand(0.45, 0.85),
  }[terrain];
  const amp0 = {
    hills: S * rand(0.05, 0.1),
    waves: S * rand(0.025, 0.05),
    dunes: S * rand(0.035, 0.07),
  }[terrain];
  const persp = rand(1, 1.3);

  /* ---- colour ---- */
  // Away from the sky: down under a light sky, up under a dark one. A mid sky goes whichever way has room for
  // every sheet to take a real step — crossing back over the sky's lightness would make two sheets collide.
  // If neither way has room — a mid-tone sky over many sheets — the sky itself moves (same hue and chroma) until
  // it does. Otherwise the front sheets pile up against a lightness bound and the ramp stops reading as depth.
  const room = d => (d < 0 ? gL - 0.2 : 0.95 - gL);
  const need = (n - 1) * 0.07 + 0.1;
  let dir = gL > 0.55 ? -1 : gL < 0.4 ? 1 : pick([1, -1]);
  if (room(dir) < need && room(-dir) > room(dir)) dir = -dir;
  if (room(dir) < need) {
    const [, sC, sH] = hexToOklch(sky);
    gL = dir < 0 ? Math.min(0.96, 0.2 + need) : Math.max(0.12, 0.95 - need);
    sky = oklchToHex(gL, sC, sH);
    ctx.root.style.background = sky;
  }
  // The ramp is rolled a few times and the one whose closest pair of neighbouring sheets is furthest apart wins:
  // near a lightness bound OKLab distance per step shrinks, and a single roll can crowd its front sheets together.
  const ramp = () => {
    // The hue drifts only between neighbouring palette hues: a drift across the wheel paints a rainbow, not distance.
    const hA = pick(src);
    const near = src.filter(
      c => Math.abs(((c[2] - hA[2] + 540) % 360) - 180) <= 70,
    );
    const hB = pick(near.length ? near : [hA]);
    const Cpal = clamp(Math.max(hA[1], hB[1]), 0.07, 0.17);
    const Lb = gL + dir * rand(0.07, 0.11);
    const span = clamp(
      Math.max((n - 1) * 0.07, rand(0.38, 0.6)),
      0.12,
      room(dir) - 0.09,
    );
    const gam = rand(0.85, 1.1);
    const cols = [];
    let worst = 9;
    let prevL = 0;
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const behind = k ? cols[k - 1] : sky;
      const C = Cpal * (0.4 + 0.7 * t);
      const Hh = lerpHue(hA[2], hB[2], t);
      // Never behind the previous sheet's lightness, even if that sheet had to be pushed past its planned value.
      let L = Lb + dir * span * t ** gam;
      if (k)
        L = dir < 0 ? Math.min(L, prevL - 0.03) : Math.max(L, prevL + 0.03);
      L = clamp(L, 0.17, 0.96);
      let c = oklchToHex(L, C, Hh);
      for (let i = 0; i < 20 && labDist(c, behind) < 0.075; i++) {
        L = clamp(L + dir * 0.015, 0.08, 0.97);
        c = oklchToHex(L, C, Hh);
      }
      // Pinned at a lightness bound: find the step in chroma and hue instead.
      if (labDist(c, behind) < 0.075)
        for (const [dc, dh] of [
          [1.6, 0],
          [1.6, 35],
          [1.6, -35],
          [2.2, 60],
          [2.2, -60],
          [0.3, 0],
        ]) {
          const v = oklchToHex(L, clamp(C * dc, 0.02, 0.2), Hh + dh);
          if (labDist(v, behind) > labDist(c, behind)) c = v;
        }
      cols.push(c);
      worst = Math.min(worst, labDist(c, behind));
      prevL = L;
    }
    return {cols, worst, hA};
  };
  let best = ramp();
  for (let i = 0; i < 12 && best.worst < 0.075; i++) {
    const r = ramp();
    if (r.worst > best.worst) best = r;
  }
  const {cols, hA} = best;

  const svg = svgRoot();
  const uid = Math.random().toString(36).slice(2, 8);
  const el = (tag, attrs, parent = svg) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };
  const reveal = (e, delay, rise) => {
    e.style.setProperty('--t0', `translateY(${f(rise)}px)`);
    e.style.setProperty('--t1', 'none');
    e.style.setProperty('--op', '1');
    e.style.animation = `fin .6s cubic-bezier(.2,.7,.25,1) ${delay.toFixed(2)}s both`;
  };
  const defs = el('defs', {});
  const blur = S * rand(0.006, 0.016);
  const shAlpha = rand(0.24, 0.4);
  const fl = el(
    'filter',
    {
      id: `pl-sh-${uid}`,
      x: '-5%',
      y: '-150%',
      width: '110%',
      height: '400%',
      'color-interpolation-filters': 'sRGB',
    },
    defs,
  );
  el('feGaussianBlur', {stdDeviation: f(blur)}, fl);
  const shadowCol = oklchToHex(Math.min(0.18, gL * 0.4), 0.03, hA[2]);

  /* ---- sky pieces: a sun or moon, some cut-paper clouds, a few birds ---- */
  const skyG = el('g', {});
  reveal(skyG, 0, -S * 0.02);
  if (chance(0.7)) {
    const r = S * rand(0.06, 0.13);
    const sx = W * rand(0.15, 0.85);
    const sy = clamp(horizon - r * rand(0.2, 1.6), r * 1.3, H);
    const rings = wpick([
      [1, 2],
      [2, 2],
      [3, 1],
    ]);
    // A sun reads as a light source: lighter than the sky unless the sky is already near white.
    const sunBase =
      gL > 0.78
        ? readable([ctx.P.accent], sky, 0.22)[0]
        : (() => {
            const [, C0, H0] = hexToOklch(
              pick([ctx.P.accent, ...ctx.P.colors]),
            );
            return oklchToHex(
              clamp(gL + rand(0.25, 0.4), 0.75, 0.96),
              Math.max(C0, 0.08),
              H0,
            );
          })();
    el(
      'circle',
      {
        cx: f(sx + blur * 0.6),
        cy: f(sy + blur * 0.6),
        r: f(r),
        fill: shadowCol,
        'fill-opacity': (shAlpha * 0.7).toFixed(2),
      },
      skyG,
    );
    for (let i = 0; i < rings; i++) {
      const [L0, C0, H0] = hexToOklch(sunBase);
      const rr = r * (1 + (rings - 1 - i) * rand(0.3, 0.45));
      el(
        'circle',
        {
          cx: f(sx),
          cy: f(sy),
          r: f(rr),
          fill:
            i === rings - 1
              ? sunBase
              : readable(
                  [
                    oklchToHex(
                      clamp(
                        L0 + (gL > 0.5 ? 1 : -1) * 0.06 * (rings - i),
                        0.05,
                        0.97,
                      ),
                      C0 * 0.7,
                      H0,
                    ),
                  ],
                  sky,
                  0.1,
                )[0],
        },
        skyG,
      );
    }
  }
  if (chance(0.55)) {
    const cloudCol = readable(
      [
        oklchToHex(
          clamp(gL + (gL > 0.8 ? -0.08 : 0.09), 0.05, 0.98),
          hexToOklch(sky)[1] * 0.6,
          hexToOklch(sky)[2],
        ),
      ],
      sky,
      0.08,
    )[0];
    let d = '';
    for (let c = ri(1, 3); c > 0; c--) {
      // Cloud: a union of overlapping discs, biggest in the middle, sitting on a flat base — one outline once
      // filled, since every piece winds the same way.
      const w = S * rand(0.16, 0.3);
      const x0 = rand(-0.1, 0.9) * W;
      const yb = Math.max(w * 0.45, rand(0.25, 0.85) * horizon);
      const flip = chance(0.5);
      const puffs = pick([
        [
          [0.2, 0.15],
          [0.45, 0.26],
          [0.72, 0.19],
        ],
        [
          [0.16, 0.12],
          [0.38, 0.22],
          [0.62, 0.27],
          [0.86, 0.14],
        ],
        [
          [0.25, 0.2],
          [0.6, 0.28],
          [0.85, 0.15],
        ],
      ]);
      for (const [px, pr] of puffs) {
        const r = pr * w * rand(0.9, 1.1);
        const x = x0 + (flip ? 1 - px : px) * w;
        d += `M${f(x - r)} ${f(yb - r)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`; // sits on the base line
      }
      const hb = w * 0.12;
      const xa = x0 + w * 0.08;
      const xb = x0 + w * 0.92;
      d += `M${f(xa)} ${f(yb - 2 * hb)}H${f(xb)}A${f(hb)} ${f(hb)} 0 0 1 ${f(xb)} ${f(yb)}H${f(xa)}A${f(hb)} ${f(hb)} 0 0 1 ${f(xa)} ${f(yb - 2 * hb)}Z`;
    }
    el(
      'path',
      {
        d,
        fill: shadowCol,
        'fill-opacity': (shAlpha * 0.6).toFixed(2),
        transform: `translate(${f(blur * 0.5)} ${f(blur * 0.8)})`,
      },
      skyG,
    );
    el('path', {d, fill: cloudCol}, skyG);
  }
  if (chance(0.35)) {
    const bc = readable([cols[n - 1]], sky, 0.3)[0];
    const fx = W * rand(0.2, 0.8);
    const fy = horizon * rand(0.25, 0.7);
    let d = '';
    for (let b = ri(3, 7); b > 0; b--) {
      const x = fx + rand(-1, 1) * S * 0.12;
      const y = fy + rand(-1, 1) * S * 0.06;
      const s = S * rand(0.012, 0.022);
      const lift = rand(0.2, 0.6);
      // Bird: two thin crescents meeting at the body — a gull glyph cut as a filled shape.
      d += `M${f(x - s)} ${f(y - s * lift)}Q${f(x - s * 0.5)} ${f(y - s * 0.7)} ${f(x)} ${f(y)}Q${f(x + s * 0.5)} ${f(y - s * 0.7)} ${f(x + s)} ${f(y - s * lift)}Q${f(x + s * 0.5)} ${f(y - s * 0.45)} ${f(x)} ${f(y + s * 0.25)}Q${f(x - s * 0.5)} ${f(y - s * 0.45)} ${f(x - s)} ${f(y - s * lift)}Z`;
    }
    el('path', {d, fill: bc}, skyG);
  }

  /* ---- the sheets, back to front ---- */
  const step = Math.max(
    3,
    Math.min(W / 180, (terrain === 'hills' ? lam0 : lam0 * 0.6) / 16),
  );
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1);
    const base = horizon + (front - horizon) * t ** persp;
    // Relief is capped by the spacing to the next sheet, so a big swell can't bury the sheet behind it.
    const gap =
      ((front - horizon) *
        Math.abs(
          (Math.min(n - 1, k + 1) / (n - 1)) ** persp -
            (Math.max(0, k - 1) / (n - 1)) ** persp,
        )) /
      (k > 0 && k < n - 1 ? 2 : 1);
    const lam = lam0 * (0.55 + 0.45 * t) * rand(0.85, 1.15);
    const amp = Math.min(amp0 * (0.5 + 0.9 * t) * rand(0.8, 1.2), gap * 1.05);
    const prof = TERRAIN[terrain](lam, W);
    const off = rand(-W, W);
    const pts = [];
    for (let x = -pad; x <= W + pad + step; x += step)
      pts.push([x, base - amp * prof(x + off)]);
    const top = smoothPath(pts);
    const lowest = Math.max(...pts.map(p => p[1]));
    const g = el('g', {});
    reveal(g, 0.1 + k * (0.8 / n), S * (0.03 + 0.02 * t));
    // Shadow band: the cut edge, shifted up a little, closed a few blur-widths below the lowest point.
    const lift = blur * rand(0.3, 0.9);
    const sd = smoothPath(pts.map(([x, y]) => [x + blur * 0.2, y - lift]));
    el(
      'path',
      {
        d: `${sd} L${f(W + pad)} ${f(lowest + blur * 4)} L${f(-pad)} ${f(lowest + blur * 4)}Z`,
        fill: shadowCol,
        'fill-opacity': clamp(shAlpha * (0.8 + 0.4 * t), 0, 0.8).toFixed(2),
        filter: `url(#pl-sh-${uid})`,
      },
      g,
    );
    const sheet = el(
      'path',
      {
        d: `${top} L${f(W + pad)} ${f(H + pad)} L${f(-pad)} ${f(H + pad)}Z`,
        fill: cols[k],
      },
      g,
    );
    sheet.dataset.layer = k;
  }
}
