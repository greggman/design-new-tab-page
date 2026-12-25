export const ctx = {
  stage: null,
  label: null,
  root: null,
  W: 0,
  H: 0,
  S: 0,
  idx: 0,
  P: null,
  POOL: [],
};

/* ---------- random ---------- */
export const rand = (a, b) => a + Math.random() * (b - a);
export const ri = (a, b) => Math.floor(rand(a, b + 1));
export const chance = p => Math.random() < p;
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const choice = pick;
export const wpick = pairs => {
  const t = pairs.reduce((s, x) => s + x[1], 0);
  let r = Math.random() * t;
  for (const [v, w] of pairs) if ((r -= w) <= 0) return v;
  return pairs[0][0];
};
export const shuffle = a => {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = ri(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const times = (n, f) => {
  for (let i = 0; i < n; i++) f(i);
};
// Reveal orders for grid(). Each maps a cell's centre to a key, and cells reveal in increasing key. X, Y are the
// centre's offset from the middle of the canvas in pixels (W, H the canvas size), so rings and quadrant bursts come
// out round rather than stretched to the grid's aspect. "H" orders sweep along x — whole columns move toward or away
// from the vertical centre line; "V" orders do the same row by row.
const Q = (X, Y, W, H) => Math.hypot(Math.abs(X) - W / 4, Math.abs(Y) - H / 4); // distance to the nearest quadrant centre
export const GRID_ORDERS = {
  random: () => Math.random(),
  edgesInH: (X, Y, W) => W / 2 - Math.abs(X),
  edgesInV: (X, Y, W, H) => H / 2 - Math.abs(Y),
  centreOutH: X => Math.abs(X),
  centreOutV: (X, Y) => Math.abs(Y),
  radialOut: (X, Y) => Math.hypot(X, Y),
  radialIn: (X, Y) => -Math.hypot(X, Y),
  // edges and centre start together and meet halfway between — at the quarter lines, or the mid-ring
  bothH: (X, Y, W) => Math.min(Math.abs(X), W / 2 - Math.abs(X)),
  bothV: (X, Y, W, H) => Math.min(Math.abs(Y), H / 2 - Math.abs(Y)),
  bothRadial: (X, Y, W, H) => {
    const d = Math.hypot(X, Y);
    return Math.min(d, Math.hypot(W / 2, H / 2) - d);
  },
  // four bursts, one per quadrant: out from each quadrant's centre, or in to it
  quadrantsOut: Q,
  quadrantsIn: (X, Y, W, H) => -Q(X, Y, W, H),
};
const GRID_ORDER_WEIGHTS = Object.keys(GRID_ORDERS).map(k => [
  k,
  k === 'random' ? 3 : 1,
]);

// Visit every cell of a cols×rows grid in reveal order, as fn(c, r, rank, t): rank 0…n−1 in visiting order, t 0…1 the
// cell's reveal time. The order is picked at random per call from GRID_ORDERS (random scatter; edges→centre,
// centre→edges or both at once, along either axis or radially; bursts out of or into each quadrant) unless `order`
// names one. While fn runs, ctx.cellDelay holds
// t × dur, and el()/box() and svgRoot's node() use it in place of their own creation-count stagger — needed because
// those counters cap out (0.4s after 67 shapes, 0.5s after 167), so a big grid would otherwise sprinkle its first few
// dozen cells and pop the rest in at once. Renderers that animate by hand can use `t`.
//
// Timing follows the key, not the rank, so a radial reveal grows at a steady speed rather than slowing as the rings
// get longer. A little jitter is mixed in so a column or ring doesn't land as one hard-edged block.
//
// Cells are CREATED in key order — the jitter shifts only their timing — so an order like forward/backward is also a
// dependable paint order (later on top). Ties (a whole column in edgesInH, say) keep reading order.
//
// Two limits: creation order is also PAINT order, so cells must not overlap unless you rely on the key order; and state carried from one cell to the
// next (neighbour-aware colouring, a cell claiming its neighbour) must be computed in reading order beforehand, with
// only the drawing done here.
export function grid(
  cols,
  rows,
  fn,
  {dur = 0.8, order = wpick(GRID_ORDER_WEIGHTS), jitter = 0.12} = {},
) {
  const key = GRID_ORDERS[order];
  const W = ctx.W || 1;
  const H = ctx.H || 1;
  const cells = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c + 0.5) / cols;
      const y = (r + 0.5) / rows;
      cells.push({c, r, k: key((x - 0.5) * W, (y - 0.5) * H, W, H)});
    }
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of cells) {
    lo = Math.min(lo, e.k);
    hi = Math.max(hi, e.k);
  }
  const span = hi - lo || 1;
  for (const e of cells)
    e.t = ((e.k - lo) / span) * (1 - jitter) + Math.random() * jitter;
  cells.sort((a, b) => a.k - b.k); // create (= paint) in key order; jitter moves only the timing
  const outer = ctx.cellDelay;
  const base = outer ?? 0; // nested inside another grid()/rrange(): start at the outer cell's delay
  try {
    cells.forEach((e, rank) => {
      ctx.cellDelay = base + e.t * dur;
      fn(e.c, e.r, rank, e.t);
    });
  } finally {
    ctx.cellDelay = outer;
  }
}
// Reveal orders for rrange(). Each maps a value's position u (0…1 from start to end) to a key; values reveal in
// increasing key.
export const RANGE_ORDERS = {
  random: () => Math.random(),
  forward: u => u,
  backward: u => -u,
  edgesIn: u => 0.5 - Math.abs(u - 0.5),
  centreOut: u => Math.abs(u - 0.5),
};
const RANGE_ORDER_WEIGHTS = Object.keys(RANGE_ORDERS).map(k => [
  k,
  k === 'random' ? 2 : 1,
]);

// grid()'s 1-D sibling: a drop-in for `for (let i = start; i < end; i++)` that visits every i in reveal order, as
// fn(i, rank, t) — random, start→end, end→start, edges→centre or centre→edges, picked per call unless `order` names
// one. Sets ctx.cellDelay the same way grid() does, and has the same limits: creation order is paint order, so
// overlapping shapes will stack differently, and nothing may depend on the previous iteration having run.
export function rrange(
  start,
  end,
  fn,
  {dur = 0.8, order = wpick(RANGE_ORDER_WEIGHTS), jitter = 0.12} = {},
) {
  const key = RANGE_ORDERS[order];
  const n = end - start;
  const items = [];
  for (let i = start; i < end; i++)
    items.push({i, k: key(n > 1 ? (i - start) / (n - 1) : 0.5)});
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of items) {
    lo = Math.min(lo, e.k);
    hi = Math.max(hi, e.k);
  }
  const span = hi - lo || 1;
  for (const e of items)
    e.t = ((e.k - lo) / span) * (1 - jitter) + Math.random() * jitter;
  items.sort((a, b) => a.k - b.k); // create (= paint) in key order; jitter moves only the timing
  const outer = ctx.cellDelay;
  const base = outer ?? 0; // nested inside another grid()/rrange(): start at the outer cell's delay
  try {
    items.forEach((e, rank) => {
      ctx.cellDelay = base + e.t * dur;
      fn(e.i, rank, e.t);
    });
  } finally {
    ctx.cellDelay = outer;
  }
}
export const safe = fn => {
  try {
    fn();
  } catch (e) {
    console.warn('layer skipped:', e);
  }
};
export const range = (n, fn) => Array.from({length: n}, (_, i) => fn(i));

/* ---------- color ---------- */
export function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s /= 100;
  l /= 100;
  l = clamp(l, 0, 1);
  s = clamp(s, 0, 1);
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = x =>
    Math.round(255 * x)
      .toString(16)
      .padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}
export const hexToRgb = h => {
  h = h.replace('#', '');
  if (h.length === 3)
    h = h
      .split('')
      .map(c => c + c)
      .join('');
  return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16));
};
export const mix = (a, b, t) =>
  `#${hexToRgb(a)
    .map((v, i) => Math.round(v + (hexToRgb(b)[i] - v) * t))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('')}`;
export const lum = hex => {
  const [r, g, b] = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};
// Two colors from `colors` (random, for variety) guaranteed to contrast; returns [lighter, darker].
// If the random pair is too close in value, push them apart so two-tone patterns stay legible.
export function contrastPair(colors) {
  const s = shuffle(colors);
  const c1 = s[0];
  const c2 = s[1] || s[0];
  let a = lum(c1) >= lum(c2) ? c1 : c2;
  let b = a === c1 ? c2 : c1;
  if (lum(a) - lum(b) < 0.3) {
    a = mix(a, '#ffffff', 0.4);
    b = mix(b, '#000000', 0.4);
  }
  return [a, b];
}

// Draw pool for renderers that would otherwise treat the palette's extremes as ordinary members. P.ink and
// P.bg sit at the two ends of the value ramp — in practice near-black and near-white — so listing them beside
// two or three chromatic colours makes a quarter or more of everything drawn black or white. Roll for them
// ONCE per composition instead: when they're in they're a deliberate part of the scheme, and the rest of the
// time the design is carried by its actual colours.
// A smooth SVG path through a list of points. Each point becomes a quadratic CONTROL point and the curve
// passes through the midpoints between them, so the result is continuous instead of a chain of corners.
// Sampling a curve and joining the samples with `L` draws a visible polygon — the reason flow field's
// streamlines and Blobs' spirals both read as vector segments rather than curves.
export function smoothPath(pts) {
  const f = v => v.toFixed(1);
  if (pts.length < 3)
    return pts.map((q, i) => `${i ? 'L' : 'M'}${f(q[0])} ${f(q[1])}`).join(' ');
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++)
    d += ` Q ${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
  const e = pts[pts.length - 1];
  return d + ` L ${f(e[0])} ${f(e[1])}`;
}

/* ---------- grounds that can be any colour ----------
   P.bg is generated at OKLCH lightness 0.13–0.19 or 0.93–0.97 — near-black or near-white by construction —
   and P.ink is the opposite end. A renderer that takes either as its ground can only ever produce a light
   version or a dark version of itself, however the rest of its colours vary. groundScheme() instead picks the
   ground from the palette's own hues at ANY lightness, then rebuilds the foreground colours so every one of
   them reads against it. Staying inside the palette's hues is what keeps it within the base colour. */

// OKLab distance between two colours. It counts a lightness difference and a hue/chroma difference together,
// so contrast can come from either — a mid-grey ground can carry a colour of the same lightness if the hue
// is different enough, and a muted ground can carry its own hue if the lightness is.
const _lab = hex => {
  const [L, C, H] = hexToOklch(hex);
  const h = (H * Math.PI) / 180;
  return [L, C * Math.cos(h), C * Math.sin(h)];
};
export const labDist = (x, y) => {
  const a = _lab(x);
  const b = _lab(y);
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
};

// Make every colour read against `base`. A colour that's already far enough away is left alone; one that
// isn't keeps its hue and chroma and has its LIGHTNESS moved away from the base — on its own side first, so
// the palette's light/dark relationships survive, and across only if there's no room. Near-duplicates that
// the move creates are dropped.
export function readable(colors, base, minDist = 0.2) {
  const [bL] = hexToOklch(base);
  const fix = c => {
    if (labDist(c, base) >= minDist) return c;
    const [L, C, H] = hexToOklch(c);
    const toward = dir => {
      for (let s = 0.04; s <= 1; s += 0.03) {
        const nL = bL + dir * s;
        if (nL < 0.04 || nL > 0.985) return null;
        const t = oklchToHex(nL, C, H);
        if (labDist(t, base) < minDist) continue;
        // A little past the threshold so the moved colours don't all pile up at one lightness — re-checked,
        // because gamut mapping at the new lightness can pull chroma in and lose some of the distance.
        const u = oklchToHex(
          clamp(nL + dir * rand(0, 0.08), 0.04, 0.985),
          C,
          H,
        );
        return labDist(u, base) >= minDist ? u : t;
      }
      return null;
    };
    const side = L === bL ? (bL < 0.55 ? 1 : -1) : Math.sign(L - bL);
    return toward(side) || toward(-side) || (bL < 0.55 ? '#ffffff' : '#000000');
  };
  const out = [];
  for (const c of colors.map(fix))
    if (out.every(o => labDist(o, c) >= 0.06)) out.push(c);
  return out;
}

// Colours for a GRADIENT over `base`: every one on the same side of the base in lightness, at least `minL`
// away. readable() isn't enough for this — it lets a colour pass on hue alone, and keeps colours on both sides —
// so mixing two of its colours can walk straight through the base's lightness, or blend two opposite hues to a
// grey that matches it, and a stretch of the gradient vanishes into the ground. The side taken is the one that
// needs the least lightness moved (among sides with room), and a colour already clear on that side is kept
// exactly: pushing everything into a fixed band crushed whole palettes to near-black on a mid ground.
// Nothing is dropped: the result is index-for-index with the input.
export function oneSide(colors, base, minL = 0.2) {
  const [bL] = hexToOklch(base);
  const lch = colors.map(hexToOklch);
  const sides = [
    [1, 0.97 - bL],
    [-1, bL - 0.06],
  ].filter(([, room]) => room >= minL + 0.08);
  const cost = s =>
    lch.reduce((t, [L]) => t + Math.max(0, minL - s * (L - bL)), 0);
  const [s, room] =
    sides.sort((p, q) => cost(p[0]) - cost(q[0]))[0] ??
    (bL < 0.5 ? [1, 0.97 - bL] : [-1, bL - 0.06]);
  return lch.map(([L, C, H], i) =>
    s * (L - bL) >= minL
      ? colors[i]
      : oklchToHex(
          clamp(
            bL +
              s *
                (minL +
                  0.02 +
                  rand(0, Math.max(0, Math.min(0.12, room - minL - 0.04)))),
            0.04,
            0.985,
          ),
          C,
          H,
        ),
  );
}

// { ground, fg, ink, soft, gL }
//   ground — one of the palette's hues at a lightness drawn uniformly across the range, chroma anywhere from a
//            muted tint to the palette colour's own strength. Painted onto ctx.root unless paint:false.
//   fg     — the palette's chromatic colours made readable against the ground (at least two).
//   ink    — a line colour. Thin strokes need LIGHTNESS contrast specifically — a hue difference that carries
//            a filled shape vanishes in a one-pixel line — so this is always far from the ground in lightness.
//   soft   — ink eased a little toward the ground, for outlines that shouldn't shout.
export function groundScheme({minDist = 0.2, paint = true} = {}) {
  const src = [...new Set([ctx.P.accent, ...ctx.P.colors])];
  const [, C0, H] = hexToOklch(pick(src));
  // uniform over the whole range, except for dark-mode users: mostly the darker half (see prefersDark)
  const gL = !prefersDark()
    ? rand(0.13, 0.95)
    : chance(DARK_LEAN)
      ? rand(0.13, 0.6)
      : rand(0.6, 0.95);
  const ground = oklchToHex(gL, C0 * rand(0.3, 1.1), H);
  let fg = readable(shuffle(src), ground, minDist);
  if (fg.length < 2)
    fg = readable(
      [
        ...fg,
        oklchToHex(
          gL < 0.55 ? rand(0.82, 0.94) : rand(0.16, 0.3),
          C0 * rand(0.3, 0.9),
          hexToOklch(pick(src))[2],
        ),
      ],
      ground,
      minDist,
    );
  const ink = oklchToHex(
    gL < 0.5 ? rand(0.86, 0.96) : rand(0.1, 0.24),
    C0 * rand(0.08, 0.3),
    H,
  );
  if (paint && ctx.root) ctx.root.style.background = ground;
  return {ground, fg, ink, soft: mix(ink, ground, 0.3), gL};
}

/* ---------- translucent inks ---------- */
// Riso ink families as [OKLCH hue, lightness].
const FAMILIES = [
  [0, 0.7],
  [28, 0.64],
  [55, 0.77],
  [100, 0.9],
  [150, 0.72],
  [195, 0.7],
  [255, 0.58],
  [305, 0.56],
];
const hueGap = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const blendRGB = (a, b, mode) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return `#${x
    .map((v, i) => {
      const p = v / 255;
      const q = y[i] / 255;
      const r = mode === 'multiply' ? p * q : p + q - p * q;
      return Math.round(r * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
};

// { paper, mode, inks } for flat spot colours overprinted on paper. Draw each ink with mix-blend-mode `mode`
// (multiply on light paper, screen on dark) and wherever two cross a third colour appears; the two or three inks
// are chosen so that every one, and every overlap, stays distinct. Paints the paper onto ctx.root.
export function overprintScheme() {
  const {ground, fg, gL} = groundScheme();
  // Riso stock is paper, not a painted colour: keep the ground's hue and light/dark side, but bring it to what
  // paper actually comes in — white to cream, a pale tinted stock, or black stock for the screen-printed look.
  const [, gC, gH] = hexToOklch(ground);
  const dark = gL < 0.3;
  const paper = dark
    ? oklchToHex(rand(0.17, 0.25), Math.min(gC, 0.025), gH)
    : wpick([
        [oklchToHex(rand(0.93, 0.97), Math.min(gC, 0.025), gH), 3],
        [oklchToHex(rand(0.86, 0.91), Math.min(gC, 0.06), gH), 1],
      ]);
  if (ctx.root) ctx.root.style.background = paper;
  const mode = dark ? 'screen' : 'multiply';
  const print = c => blendRGB(c, paper, mode);

  const nInk = wpick([
    [2, 4],
    [3, 5],
  ]);
  const inks = [];
  const hues = shuffle(
    [...new Set([ctx.P.accent, ...fg, ...ctx.P.colors])].map(
      c => hexToOklch(c)[2],
    ),
  );
  const tryInk = (H0, pull, strict = true) => {
    const [fh, fl] = FAMILIES.reduce((b, fam) =>
      hueGap(fam[0], H0) < hueGap(b[0], H0) ? fam : b,
    );
    const d = ((fh - H0 + 540) % 360) - 180;
    const Hh = (H0 + d * pull + 360) % 360;
    let L = clamp(fl + rand(-0.04, 0.04), 0.3, 0.92);
    // Move lightness until the printed ink clears the paper — darker under multiply, lighter under screen.
    const C = rand(0.16, 0.22);
    let c = oklchToHex(L, C, Hh);
    for (let k = 0; k < 20 && labDist(print(c), paper) < 0.2; k++) {
      L += mode === 'multiply' ? -0.03 : 0.03;
      c = oklchToHex(L, C, Hh);
    }
    if (labDist(print(c), paper) < 0.2) return null;
    // Distinct from every ink so far, and distinct once overprinted on it.
    for (const o of inks) {
      const both = blendRGB(c, print(o), mode);
      if (
        labDist(print(c), print(o)) < 0.16 ||
        labDist(both, print(c)) < 0.13 ||
        labDist(both, print(o)) < 0.13
      )
        return null;
      // Complementary inks multiply to near-black, and the charm of an overprint is the NEW colour it makes.
      if (strict && mode === 'multiply' && hexToOklch(both)[0] < 0.3)
        return null;
    }
    return c;
  };
  for (const H0 of hues) {
    if (inks.length >= nInk) break;
    const c = tryInk(H0, 0.5);
    if (c) inks.push(c);
  }
  // A palette with too little hue spread still gets a second ink: its hue, snapped all the way to a family
  // on the far side of the wheel. That's how real two-colour riso jobs are specced anyway.
  for (const [fh] of shuffle(FAMILIES)) {
    if (inks.length >= 2) break;
    if (inks.every(o => hueGap(hexToOklch(o)[2], fh) > 60)) {
      const c = tryInk(fh, 1);
      if (c) inks.push(c);
    }
  }
  for (const [fh] of shuffle(FAMILIES)) {
    if (inks.length >= 2) break;
    const c = tryInk(fh, 1, false);
    if (c) inks.push(c);
  }
  if (inks.length < 2)
    inks.push(
      oklchToHex(
        mode === 'multiply' ? 0.45 : 0.85,
        0.15,
        (hexToOklch(inks[0] || paper)[2] + 180) % 360,
      ),
    );
  return {paper, mode, inks};
}

export const CURATED = [
  {
    name: 'BAUHAUS',
    bg: '#ece6d6',
    ink: '#1c1a17',
    colors: ['#d6402c', '#1f4e9b', '#e8b923'],
    accent: '#d6402c',
    dark: false,
  },
  {
    name: 'MID-CENTURY',
    bg: '#efe7d3',
    ink: '#2a2620',
    colors: ['#d98b3a', '#2f7e7e', '#c75b39', '#3c5a4a'],
    accent: '#c75b39',
    dark: false,
  },
  {
    name: 'SWISS',
    bg: '#f3f1ec',
    ink: '#111111',
    colors: ['#e0301e', '#111111', '#8a8a8a'],
    accent: '#e0301e',
    dark: false,
  },
  {
    name: 'RISO',
    bg: '#f4ece4',
    ink: '#33312e',
    colors: ['#ef6ea0', '#3f72c9', '#f2c14e'],
    accent: '#ef6ea0',
    dark: false,
  },
  {
    name: 'MIDNIGHT',
    bg: '#10172a',
    ink: '#e7ecf5',
    colors: ['#e8b04b', '#ef6f5b', '#39a8a0', '#6f7fd1'],
    accent: '#e8b04b',
    dark: true,
  },
  {
    name: 'FOREST',
    bg: '#1d2620',
    ink: '#e8ead8',
    colors: ['#9bbf6a', '#3f7d56', '#e0b13e', '#cf7d4a'],
    accent: '#e0b13e',
    dark: true,
  },
  {
    name: 'SUNSET',
    bg: '#2a1430',
    ink: '#f6e7d8',
    colors: ['#ff7a59', '#ffb347', '#d34b8f', '#7b4fb0'],
    accent: '#ffb347',
    dark: true,
  },
  {
    name: 'CORAL/TEAL',
    bg: '#f0ece2',
    ink: '#22302f',
    colors: ['#ff6f61', '#0d8a8a', '#ffc14d', '#1f3b3a'],
    accent: '#ff6f61',
    dark: false,
  },
  {
    name: 'PLUM',
    bg: '#f2e9ee',
    ink: '#2c1d2a',
    colors: ['#7a3b69', '#c9617e', '#e8a05a', '#3d5a80'],
    accent: '#c9617e',
    dark: false,
  },
  {
    name: 'COBALT',
    bg: '#0e1b3a',
    ink: '#e6ecff',
    colors: ['#ffd23f', '#ff5964', '#3ad0c8', '#ffffff'],
    accent: '#ffd23f',
    dark: true,
  },
  {
    name: 'EMBER',
    bg: '#1a1413',
    ink: '#f3e3d0',
    colors: ['#e8552d', '#f2a541', '#7a9e7e', '#d8c39a'],
    accent: '#e8552d',
    dark: true,
  },
  {
    name: 'ICE',
    bg: '#eef3f6',
    ink: '#1f2d3a',
    colors: ['#3a6ea5', '#6fb1c4', '#c0d6df', '#27384a'],
    accent: '#ef8354',
    dark: false,
  },
];

// Dark-mode users get dark grounds more often — never exclusively, since plenty of designs are at their best on
// light paper — so a new tab mostly doesn't flash bright at them. Light-mode users stay unbiased.
export const prefersDark = () =>
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
const DARK_LEAN = 0.78; // share of dark grounds for dark-mode users

export function generatedPalette() {
  const baseH = ri(0, 359);
  const scheme = pick(['analog', 'comp', 'triad', 'split', 'tetrad']);
  const hues = {
    analog: [baseH, baseH + 30, baseH - 30, baseH + 60],
    comp: [baseH, baseH + 180, baseH + 20, baseH + 200],
    triad: [baseH, baseH + 120, baseH + 240],
    split: [baseH, baseH + 150, baseH + 210],
    tetrad: [baseH, baseH + 90, baseH + 180, baseH + 270],
  }[scheme];
  const cfg = {
    vibrant: [
      [72, 90],
      [48, 60],
    ],
    muted: [
      [30, 48],
      [46, 62],
    ],
    pastel: [
      [45, 65],
      [64, 76],
    ],
    earthy: [
      [38, 55],
      [42, 56],
    ],
    deep: [
      [60, 80],
      [34, 46],
    ],
  };
  const mood = pick(Object.keys(cfg));
  const m = cfg[mood];
  const dark = chance(prefersDark() ? DARK_LEAN : 0.45);
  return {
    name: `${scheme.toUpperCase()}·${mood.toUpperCase()}`,
    bg: dark
      ? hslToHex(baseH + ri(-20, 20), rand(18, 35), rand(8, 14))
      : hslToHex(baseH + ri(-20, 20), rand(12, 28), rand(91, 96)),
    ink: dark ? hslToHex(baseH, 12, 90) : hslToHex(baseH, 20, 12),
    colors: hues.map(h => hslToHex(h, rand(...m[0]), rand(...m[1]))),
    accent: hslToHex(baseH + 180, rand(78, 92), dark ? 58 : 52),
    dark,
  };
}
const curated = () => {
  if (!prefersDark()) return pick(CURATED);
  const dark = chance(DARK_LEAN);
  return pick(CURATED.filter(p => p.dark === dark));
};
export const makePalette = () =>
  chance(0.5) ? {...curated()} : generatedPalette();

/* ---------- OKLCH (perceptually-uniform color) ----------
   OKLCH is what CSS Color 4 exposes as oklch(L C H). We generate palettes in this space because, unlike
   HSL, equal lightness reads as equal brightness across hues (so a hue shift never randomly turns muddy
   or blows out), and a hue at fixed L/C stays the same apparent value (no mid-lightness "olive"). We do
   the math here and emit sRGB hex so the rest of the code (mix/lum/renderers) is unchanged. Coefficients
   are Björn Ottosson's. Out-of-gamut colors are mapped in by reducing chroma at constant L and H — the
   same strategy the CSS engine uses for oklch(). */
const _srgbToLinear = c =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const _linearToSrgb = c =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
function _linearToOklab(r, g, b) {
  const l = Math.cbrt(
    0.412221469470763 * r + 0.5363325372617348 * g + 0.0514459932675022 * b,
  );
  const m = Math.cbrt(
    0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * b,
  );
  const s = Math.cbrt(
    0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * b,
  );
  return [
    0.210454268309314 * l + 0.7936177747023054 * m - 0.0040720430116193 * s,
    1.9779985324311684 * l - 2.4285922420485799 * m + 0.450593709617411 * s,
    0.0259040424655478 * l + 0.7827717124575296 * m - 0.8086757549230774 * s,
  ];
}
function _oklabToLinear(L, a, b) {
  const l_ = (L + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3;
  const m_ = (L - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3;
  const s_ = (L - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3;
  return [
    4.0767416360759574 * l_ - 3.3077115392580616 * m_ + 0.2309699031821044 * s_,
    -1.2684379732850317 * l_ +
      2.6097573492876887 * m_ -
      0.3413193760026573 * s_,
    -0.0041960761386756 * l_ -
      0.7034186179359362 * m_ +
      1.7076146940746117 * s_,
  ];
}
// hex → [L (0–1), C (≈0–0.37), H (0–360°)]
export function hexToOklch(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => _srgbToLinear(v / 255));
  const [L, a, bb] = _linearToOklab(r, g, b);
  const H = (Math.atan2(bb, a) * 180) / Math.PI;
  return [L, Math.hypot(a, bb), H < 0 ? H + 360 : H];
}
const _inGamut = ([r, g, b]) =>
  r >= -1e-4 &&
  r <= 1.0001 &&
  g >= -1e-4 &&
  g <= 1.0001 &&
  b >= -1e-4 &&
  b <= 1.0001;
// [L, C, H] → sRGB hex, reducing chroma (keeping L and H) until the color fits the sRGB gamut.
export function oklchToHex(L, C, H) {
  L = clamp(L, 0, 1);
  const hr = (H * Math.PI) / 180;
  const lin = c => _oklabToLinear(L, c * Math.cos(hr), c * Math.sin(hr));
  let lo = 0;
  let hi = Math.max(0, C);
  if (!_inGamut(lin(hi))) {
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (_inGamut(lin(mid))) lo = mid;
      else hi = mid;
    }
  } else lo = hi;
  const to = x =>
    Math.round(clamp(_linearToSrgb(clamp(x, 0, 1)), 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  const [r, g, b] = lin(lo);
  return `#${to(r)}${to(g)}${to(b)}`;
}

// Inverse of hslToHex: returns [h(0-360), s(0-100), l(0-100)] for a hex color.
export function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h =
      (max === r
        ? (g - b) / d + (g < b ? 6 : 0)
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4) * 60;
  }
  return [h, s * 100, l * 100];
}

// Build a palette that *harmonizes* with a user-supplied base color (e.g. the browser's theme color)
// so designs sit well next to the surrounding chrome (toolbar / vertical-tab strip) without clashing.
// The base color is treated as an anchor HUE, not a literal background: every call re-rolls a color
// scheme (complementary / triadic / analogous / …), a mood, and light-vs-dark, all rooted at that
// hue. This mirrors generatedPalette() but seeded from the base hue, so a batch sharing one base
// color spans a wide, coordinated range instead of looking identical. The literal base color is
// dropped into the mix some of the time so the theme color itself shows up.
export function paletteFromBase(hex) {
  const [, bC0, bH] = hexToOklch(hex);
  const sat = clamp(bC0 < 0.05 ? 0.15 : bC0, 0.08, 0.2) * rand(0.7, 1.15); // per-palette vibrancy

  // ColorHunt-style palettes get their variety from genuinely different HUES — analogous sweeps AND
  // complementary / split / triadic jumps (purple+teal, purple+gold, purple+green). So we pick a hue
  // SCHEME of offsets from the base hue that includes those jumps; the value ramp + chroma modulation
  // below is what keeps a multi-hue scheme looking curated rather than like a clown palette.
  const fan = (a, b, k) =>
    Array.from(
      {length: k},
      (_, i) => a + (b - a) * (k === 1 ? 0.5 : i / (k - 1)),
    );
  const d = () => choice([1, -1]);
  const [schemeName, schemeFn] = wpick([
    [['ANALOG', () => fan(-rand(20, 40), rand(20, 55), ri(3, 5))], 3], // tight arc
    [
      [
        'SWEEP',
        () => {
          const s = d() * rand(70, 150);
          const o = rand(0, 1);
          return fan(-o * s, (1 - o) * s, ri(3, 5));
        },
      ],
      3,
    ], // wide arc through base
    [
      [
        'COMPLEMENT',
        () => [0, d() * rand(15, 35), d() * rand(20, 50), rand(155, 200)],
      ],
      2.5,
    ], // 3 near-base + a teal/green jump
    [
      ['SPLIT', () => [0, d() * rand(18, 40), rand(150, 172), rand(188, 212)]],
      1.6,
    ], // base + green + teal
    [['WARM', () => [0, rand(35, 70), rand(75, 110), rand(115, 150)]], 2], // purple→red→orange→gold
    [
      ['TRIAD', () => [0, d() * rand(18, 40), rand(110, 140), rand(225, 250)]],
      1.2,
    ], // base + green + orange
  ]);
  const hues = schemeFn().map(o => bH + o);
  const n = hues.length;

  // value ramp — a light (cream/pastel), a dark, and mids — SHUFFLED across the hues so brightness
  // isn't tied to a fixed hue. This value hierarchy is what makes multi-hue schemes read as designed.
  const Ls = shuffle(fan(rand(0.86, 0.95), rand(0.26, 0.4), n));
  // green gate: across ColorHunt tags the complement is used freely (red+cyan, orange+blue ~30%), so
  // we DON'T suppress it. What curated palettes lean on least is the green-leaning arc — pure green plus
  // the turquoise/sea-green on one side and, critically, OLIVE on the other. Two cases get nudged out:
  //   1. greens/teals NOT analogous to the base (a stray complement landing in green) → clean cyan/blue
  //      or orange; skipped when within 34° of the base so a green/teal base keeps its family.
  //   2. olive — i.e. a yellow/yellow-green hue that's been DARKENED (dark yellow reads khaki/green, no
  //      matter the base, including a yellow base whose own dark shades go olive). These snap warm so
  //      they darken to clean brown/amber instead. Bright (light) yellows are untouched.
  // Pale low-chroma yellow-greens (creams) pass through either way.
  const colors = hues
    .map((H0, i) => {
      const L = clamp(Ls[i] + rand(-0.03, 0.03), 0.16, 0.96);
      let C =
        sat *
        (L > 0.82
          ? rand(0.3, 0.6)
          : L < 0.42
            ? rand(0.6, 0.95)
            : rand(0.95, 1.3));
      if (chance(0.14)) C *= 0.4;
      C = clamp(C, 0.015, 0.26);
      let H = ((H0 % 360) + 360) % 360;
      let dh = Math.abs(H - bH) % 360;
      if (dh > 180) dh = 360 - dh; // angular distance to base hue
      const lightCream = L >= 0.82;
      const muddy =
        (H > 95 && H < 138 && L < 0.8) || // olive / dark-yellow (any base: dark yellow reads khaki)
        (H > 100 && H < 192 && dh > 32 && L < 0.82) || // green/teal not in the base family
        (H > 116 && H < 190 && dh > 20 && lightCream); // pale mint/chartreuse cream not in family
      if (C > 0.04 && muddy && chance(0.9)) {
        if (lightCream)
          H = H < 150 ? rand(98, 112) : rand(216, 246); // → pale yellow or pale blue cream
        else H = H < 147 ? rand(38, 74) : rand(212, 250); // → clean rust/orange or cyan/blue
      }
      return oklchToHex(L, C, H);
    })
    .sort((a, b) => hexToOklch(b)[0] - hexToOklch(a)[0]); // order light → dark for a clean card

  // design ground + accent derived from the palette (kept clean for legibility, not shown in the grid)
  const dark = chance(prefersDark() ? DARK_LEAN : 0.42);
  const accent = colors.reduce(
    (m, c) => (hexToOklch(c)[1] > hexToOklch(m)[1] ? c : m),
    colors[0],
  );
  return {
    name: `BASE·${schemeName}`,
    bg: dark
      ? oklchToHex(rand(0.13, 0.19), clamp(sat * 0.4, 0.02, 0.08), bH)
      : oklchToHex(rand(0.93, 0.97), clamp(sat * 0.28, 0.008, 0.045), bH),
    ink: dark
      ? oklchToHex(0.95, 0.02, bH)
      : oklchToHex(0.2, clamp(sat * 0.5, 0.02, 0.1), bH),
    colors,
    accent,
    dark,
  };
}

// Accept a hex color with or without '#', 3 or 6 digits (URL fragments drop the '#', so callers
// typically pass it bare). Returns a normalized '#rrggbb' string, or null if not a valid hex.
export function normalizeHex(v) {
  if (!v) return null;
  let h = v.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h))
    h = h
      .split('')
      .map(c => c + c)
      .join('');
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toLowerCase()}` : null;
}

/* ---------- clip-path shapes ---------- */
export const CLIPS = {
  triangle: 'polygon(50% 0%,100% 100%,0% 100%)',
  diamond: 'polygon(50% 0%,100% 50%,50% 100%,0% 50%)',
  pentagon: 'polygon(50% 0%,100% 38%,82% 100%,18% 100%,0% 38%)',
  hexagon: 'polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%)',
  octagon:
    'polygon(30% 0%,70% 0%,100% 30%,100% 70%,70% 100%,30% 100%,0% 70%,0% 30%)',
  star: 'polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)',
  cross:
    'polygon(35% 0%,65% 0%,65% 35%,100% 35%,100% 65%,65% 65%,65% 100%,35% 100%,35% 65%,0% 65%,0% 35%,35% 35%)',
  chevron: 'polygon(0% 0%,50% 50%,100% 0%,100% 35%,50% 85%,0% 35%)',
  kite: 'polygon(50% 0%,100% 40%,50% 100%,0% 40%)',
  parallelogram: 'polygon(25% 0%,100% 0%,75% 100%,0% 100%)',
  trapezoid: 'polygon(20% 0%,80% 0%,100% 100%,0% 100%)',
};
export const POLY = [
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'octagon',
  'star',
  'cross',
  'chevron',
  'kite',
  'parallelogram',
  'trapezoid',
];

/* ---------- focal points ---------- */
export const thirds = () => [
  choice([1 / 3, 2 / 3]) * ctx.W,
  choice([1 / 3, 2 / 3]) * ctx.H,
];
export const loosePt = () => [
  choice([0.25, 0.33, 0.5, 0.67, 0.75]) * ctx.W,
  choice([0.25, 0.33, 0.5, 0.67, 0.75]) * ctx.H,
];
export const blendMode = () => (ctx.P && ctx.P.dark ? 'screen' : 'multiply');

/* ---------- element factory ---------- */
export function el(style, t0, t1, anim = true) {
  const d = document.createElement('div');
  d.className = 'piece';
  Object.assign(d.style, style);
  if (anim && t1) {
    d.style.setProperty('--t0', t0 || 'scale(.85)');
    d.style.setProperty('--t1', t1);
    d.style.setProperty('--op', String(style.opacity ?? 1));
    d.style.transform = t1;
    d.style.animation = `fin .55s cubic-bezier(.2,.7,.25,1) ${(ctx.cellDelay ?? Math.min(ctx.idx * 0.006, 0.4)).toFixed(3)}s both`;
  } else if (t1) d.style.transform = t1;
  ctx.root.appendChild(d);
  ctx.idx++;
  return d;
}

export function group(style, t0, t1, fn) {
  const g = el(style, t0, t1);
  const origRoot = ctx.root;
  ctx.root = g;
  fn();
  ctx.root = origRoot;
  return g;
}

/* ---------- SVG ---------- SVG renderers get true curves/strokes (paths, round caps) that divs can't
   do well. svgRoot() appends a full-canvas <svg> that scales with #art; node(tag, attrs) adds a child.
   Each visual child reveals with its own staggered fade (via the `fin` keyframe, opacity only) so the
   design cascades in like the div renderers instead of appearing whole. */
const SVGNS = 'http://www.w3.org/2000/svg';
const SVG_VIS = {
  path: 1,
  circle: 1,
  ellipse: 1,
  line: 1,
  polygon: 1,
  polyline: 1,
  rect: 1,
};
const SVG_DRAW = {path: 1, line: 1, polyline: 1, polygon: 1}; // shapes that support a stroke draw-on
export function svgRoot() {
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('class', 'piece'); // compose() counts .piece to tell whether a renderer drew anything
  s.setAttribute('viewBox', `0 0 ${ctx.W} ${ctx.H}`);
  s.setAttribute('preserveAspectRatio', 'none');
  Object.assign(s.style, {
    position: 'absolute',
    left: '0px',
    top: '0px',
    width: `${ctx.W}px`,
    height: `${ctx.H}px`,
    overflow: 'visible',
  });
  ctx.root.appendChild(s);
  ctx.idx++;
  // A dashed stroke never JOINS where its dash begins and ends: the closing vertex of a polygon or closed path
  // is drawn as two butt ends — a V-notch at the corner the outline started from — instead of a mitred corner.
  // The dash exists only to animate the draw-on below, so strip it once that animation has finished and the
  // shape closes properly. One delegated listener on the root rather than one per shape.
  s.addEventListener('animationend', ev => {
    if (ev.animationName !== 'draw') return;
    const t = ev.target;
    t.style.animation = '';
    t.style.strokeDasharray = '';
    t.style.strokeDashoffset = '';
    t.removeAttribute('pathLength');
  });
  let n = 0;
  s.node = (tag, attrs, parent = s) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    if (SVG_VIS[tag]) {
      const delay = (ctx.cellDelay ?? Math.min(n * 0.003, 0.5)).toFixed(3);
      n++;
      // stroked line art (no fill) draws itself on; everything else fades in — both staggered.
      const stroked =
        attrs.stroke &&
        (tag === 'line' || tag === 'polyline' || attrs.fill === 'none') &&
        SVG_DRAW[tag];
      if (stroked) {
        e.setAttribute('pathLength', '1');
        e.style.strokeDasharray = '1 1';
        e.style.strokeDashoffset = '1';
        e.style.animation = `draw .6s ease ${delay}s both`;
      } else {
        e.style.setProperty('--t0', 'none');
        e.style.setProperty('--t1', 'none');
        e.style.setProperty(
          '--op',
          attrs.opacity != null ? String(attrs.opacity) : '1',
        );
        e.style.animation = `fin .45s cubic-bezier(.2,.7,.25,1) ${delay}s both`;
      }
    }
    return e;
  };
  return s;
}

export function box({
  x,
  y,
  w,
  h,
  color,
  rot = 0,
  radius = 0,
  opacity = 1,
  blend,
  z = 0,
  clip,
  border,
}) {
  return el(
    {
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
      background: color || 'transparent',
      borderRadius: typeof radius === 'number' ? `${radius}px` : radius,
      opacity,
      mixBlendMode: blend || 'normal',
      zIndex: z,
      clipPath: clip || 'none',
      border: border || 'none',
    },
    `translate(-50%,-50%) rotate(${rot}deg) scale(.82)`,
    `translate(-50%,-50%) rotate(${rot}deg)`,
  );
}
export const circle = o => box({...o, radius: '50%'});
export const ring = ({x, y, d, w, color, z = 1}) =>
  box({x, y, w: d, h: d, radius: '50%', border: `${w}px solid ${color}`, z});
export const wedge = ({x, y, r, color, start = 0, sweep = 90, z = 1}) =>
  el(
    {
      left: `${x}px`,
      top: `${y}px`,
      width: `${r * 2}px`,
      height: `${r * 2}px`,
      borderRadius: '50%',
      zIndex: z,
      background: `conic-gradient(from ${start}deg, ${color} 0 ${sweep}deg, transparent ${sweep}deg)`,
    },
    'translate(-50%,-50%) scale(.8)',
    'translate(-50%,-50%)',
  );
export const halfDisc = ({x, y, r, color, rot = 0, z = 1}) =>
  el(
    {
      left: `${x}px`,
      top: `${y}px`,
      width: `${r * 2}px`,
      height: `${r}px`,
      background: color,
      borderRadius: `${r}px ${r}px 0 0`,
      zIndex: z,
    },
    `translate(-50%,-50%) rotate(${rot}deg) scale(.8)`,
    `translate(-50%,-50%) rotate(${rot}deg)`,
  );
export const line = ({x, y, len, rot, thick, color, z = 2}) =>
  box({x, y, w: len, h: thick, color, rot, z});
export const stripe = ({x, y, w, h, rot, color, lw, gap}) =>
  el(
    {
      left: `${x}px`,
      top: `${y}px`,
      width: `${w}px`,
      height: `${h}px`,
      background: `repeating-linear-gradient(90deg, ${color} 0 ${lw}px, transparent ${lw}px ${lw + gap}px)`,
    },
    `translate(-50%,-50%) rotate(${rot}deg) scale(.85)`,
    `translate(-50%,-50%) rotate(${rot}deg)`,
  );
// Concentric rings around (x, y): a solid centre disc plus stroked SVG bands, each band one circle (or square)
// whose stroke spans exactly that band — so nothing is stacked or overdrawn. The bands reveal via rrange(), so
// they come in inside-out, outside-in, from the middle band, or scattered.
export function rings({x, y, r, colors, rw = null, square = false}) {
  const inner = Math.max(6, Math.round(r * rand(0.08, 0.16)));
  const bands = [];
  let cur = inner;
  let i = 0;
  let g = 0;
  while (cur < r && g++ < 80) {
    const w = Math.max(3, rw || Math.round(r * rand(0.04, 0.1)));
    bands.push({mid: cur + w / 2, w, color: colors[i % colors.length]});
    cur += w;
    i++;
  }
  const R = cur;
  const rot = square ? choice([0, 45]) : 0;
  const svg = svgRoot();
  // shrink the full-canvas svg down to the rings' bounding square (√2 larger when a square is turned 45°)
  const B = rot ? R * Math.SQRT2 : R;
  svg.setAttribute('viewBox', `${x - B} ${y - B} ${B * 2} ${B * 2}`);
  Object.assign(svg.style, {
    left: `${x - B}px`,
    top: `${y - B}px`,
    width: `${B * 2}px`,
    height: `${B * 2}px`,
    zIndex: 1,
  });
  const g0 = rot ? svg.node('g', {transform: `rotate(${rot} ${x} ${y})`}) : svg;
  // strokes are 1px wider than their band so neighbours overlap by ½px, hiding anti-aliasing seams
  const draw = (rad, attrs) =>
    square
      ? svg.node(
          'rect',
          {x: x - rad, y: y - rad, width: rad * 2, height: rad * 2, ...attrs},
          g0,
        )
      : svg.node('circle', {cx: x, cy: y, r: rad, ...attrs}, g0);
  rrange(
    0,
    bands.length + 1,
    k => {
      if (k === 0) return draw(inner + 0.5, {fill: colors[i % colors.length]});
      const b = bands[k - 1];
      draw(b.mid, {fill: 'none', stroke: b.color, 'stroke-width': b.w + 1});
    },
    {dur: 0.5},
  );
  return svg;
}
export function nested({x, y, r, clip, colors, layers = 4, rot = 0}) {
  times(layers, i => {
    const s = r * 2 * (1 - i / (layers + 0.5));
    box({
      x,
      y,
      w: s,
      h: s,
      color: colors[i % colors.length],
      rot: rot + i * choice([0, 12, -12, 24]),
      clip,
      z: i,
    });
  });
}

export function shape(x, y, size, pool, opts = {}) {
  const col = opts.color || pick(pool);
  const rot = opts.rot ?? choice([0, 15, 30, 45, 60, 90, 120, 180, 270]);
  const r = size / 2;
  const k =
    opts.kind ||
    pick([
      'circle',
      'ring',
      'donut',
      'square',
      'half',
      'wedge',
      'rings',
      ...POLY,
    ]);
  switch (k) {
    case 'circle':
      return circle({
        x,
        y,
        w: size,
        h: size,
        color: col,
        blend: opts.blend,
        opacity: opts.opacity,
      });
    case 'ring':
      return ring({x, y, d: size, w: size * rand(0.1, 0.2), color: col});
    case 'donut':
      circle({x, y, w: size, h: size, color: col, blend: opts.blend});
      return circle({
        x,
        y,
        w: size * rand(0.38, 0.55),
        h: size * rand(0.38, 0.55),
        color: ctx.P.bg,
        z: 2,
      });
    case 'square':
      return box({
        x,
        y,
        w: size,
        h: size,
        color: col,
        rot,
        blend: opts.blend,
        opacity: opts.opacity,
      });
    case 'half':
      return halfDisc({x, y, r, color: col, rot});
    case 'wedge':
      return wedge({
        x,
        y,
        r,
        color: col,
        start: rot,
        sweep: choice([60, 90, 120, 180, 270]),
      });
    case 'rings':
      return rings({
        x,
        y,
        r,
        colors: shuffle([col, ...pool]),
        rw: Math.max(3, size * 0.08),
      });
    case 'nested':
      return nested({
        x,
        y,
        r,
        clip: CLIPS[pick(['triangle', 'diamond', 'hexagon', 'pentagon'])],
        colors: shuffle([col, ...pool]),
        layers: ri(3, 5),
        rot,
      });
    default:
      return box({
        x,
        y,
        w: size,
        h: size,
        color: col,
        rot,
        clip: CLIPS[k],
        blend: opts.blend,
        opacity: opts.opacity,
      });
  }
}

/* ---------- backgrounds (clean; no harsh patterns) ---------- */
export const bgFull = style =>
  el(
    {
      left: 0,
      top: 0,
      width: `${ctx.W}px`,
      height: `${ctx.H}px`,
      zIndex: -5,
      ...style,
    },
    null,
    null,
    false,
  );
export function setBg(forceSolid = false) {
  const kind = forceSolid
    ? 'solid'
    : wpick([
        ['solid', 4],
        ['split', 2],
        ['bands', 2],
        ['gradient', 2.5],
        ['quadrants', 1.5],
      ]);
  ctx.root.style.background = chance(0.7)
    ? ctx.P.bg
    : mix(ctx.P.bg, pick(ctx.POOL), 0.1);
  if (kind === 'solid') return 0;
  // Background treatments are always MUTED toward bg. The foreground renderer draws from the same POOL
  // colours at full strength, so a full-strength patterned background would swallow thin/sparse marks that
  // land on a matching band. Mixing every treatment ~halfway to bg keeps it a legible ground, not a rival.
  const mute = c => mix(c, ctx.P.bg, 0.5);
  if (kind === 'split') {
    const [a, b] = shuffle(
      ctx.POOL.length > 1 ? ctx.POOL : [ctx.POOL[0], ctx.P.ink],
    ).map(mute);
    const at = ri(35, 65);
    bgFull({
      background: `linear-gradient(${pick(['90deg', '0deg', '45deg', '135deg'])}, ${a} 0 ${at}%, ${b} ${at}% 100%)`,
    });
    return 0.25;
  }
  if (kind === 'bands') {
    const horiz = chance(0.5);
    const n = ri(3, 7);
    const cs = shuffle([...ctx.POOL, ctx.POOL[0]]).map(mute);
    const st = [];
    let p = 0;
    times(n, i => {
      const seg = rand(0.6, 1.6);
      st.push([p, p + seg, cs[i % cs.length]]);
      p += seg;
    });
    const css = st
      .map(
        ([s, e, c]) =>
          `${c} ${((s / p) * 100).toFixed(1)}% ${((e / p) * 100).toFixed(1)}%`,
      )
      .join(',');
    bgFull({
      background: `linear-gradient(${horiz ? '0deg' : '90deg'}, ${css})`,
    });
    return 0.4;
  }
  if (kind === 'gradient') {
    const cs = shuffle(ctx.POOL)
      .slice(0, ri(2, 3))
      .map(c => mix(c, ctx.P.bg, 0.35));
    bgFull({
      background: chance(0.5)
        ? `linear-gradient(${ri(0, 360)}deg, ${cs.join(',')})`
        : `radial-gradient(circle at ${ri(20, 80)}% ${ri(20, 80)}%, ${cs.join(',')})`,
    });
    return 0.2;
  }
  const c = ri(2, 3);
  const r = ri(2, 3);
  const cw = ctx.W / c;
  const ch = ctx.H / r;
  const cs = shuffle([...ctx.POOL, ctx.P.accent]).map(mute);
  let k = 0;
  times(r, ry =>
    times(c, cx =>
      box({
        x: (cx + 0.5) * cw,
        y: (ry + 0.5) * ch,
        w: cw,
        h: ch,
        color: cs[k++ % cs.length],
        z: -4,
      }),
    ),
  );
  return 0.45;
}

export function overlay() {
  //
}

export const coverScale = deg => {
  const r = (Math.abs(deg) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return (
    Math.max((ctx.W * c + ctx.H * s) / ctx.W, (ctx.W * s + ctx.H * c) / ctx.H) *
    1.02
  );
};

export function isoCube(x, y, s, base) {
  box({
    x,
    y,
    w: s,
    h: s,
    color: mix(base, '#ffffff', 0.18),
    clip: 'polygon(50% 0%,100% 25%,50% 50%,0% 25%)',
  });
  box({
    x,
    y,
    w: s,
    h: s,
    color: mix(base, '#000000', 0.28),
    clip: 'polygon(0% 25%,50% 50%,50% 100%,0% 75%)',
  });
  box({
    x,
    y,
    w: s,
    h: s,
    color: mix(base, '#000000', 0.08),
    clip: 'polygon(50% 50%,100% 25%,100% 75%,50% 100%)',
  });
}

export function rawCornerArc(px, py, R, color, corner, z) {
  const br = ['0 0 100% 0', '0 0 0 100%', '100% 0 0 0', '0 100% 0 0'][corner];
  const lt = [
    [px, py],
    [px - R, py],
    [px - R, py - R],
    [px, py - R],
  ][corner];
  el(
    {
      left: `${lt[0]}px`,
      top: `${lt[1]}px`,
      width: `${R}px`,
      height: `${R}px`,
      background: color,
      borderRadius: br,
      zIndex: z || 0,
    },
    'scale(.9)',
    'none',
  );
}
