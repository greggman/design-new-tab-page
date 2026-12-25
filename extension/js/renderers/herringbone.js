import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  clamp,
  shuffle,
  wpick,
  mix,
  lum,
  range,
  svgRoot,
  labDist,
  groundScheme,
  oneSide,
} from '../utils.js';
// Herringbone, two ways: planks, laid so that the end of each one butts against the side of the next; and tweed,
// columns of slanted stripes that change direction from one column to the next.

const NS = 'http://www.w3.org/2000/svg';
const f = v => v.toFixed(1);
const f2 = v => v.toFixed(2);
const shade = (c, t) => mix(c, lum(c) > 0.45 ? '#000000' : '#ffffff', t);

function add(parent, tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.append(e);
  return e;
}

function reveal(e, from, delay, dur = 0.5) {
  e.style.setProperty('--t0', from);
  e.style.setProperty('--t1', 'none');
  e.style.animation = `fin ${dur}s cubic-bezier(.2,.8,.3,1) ${delay.toFixed(3)}s both`;
}

// What is drawn on a plank, as [path, color, opacity] in its own coordinates: u along it from 0 to len, v across it
// from 0 to 1. `quad` makes a rectangle and `at` a point. `k` holds the choices shared by the whole design.
const TREATMENTS = {
  flat: () => [],
  // split lengthwise into strips
  strips: ({len, quad, c, mark, k}) => {
    const n = k.strips;
    return [
      [
        range(n >> 1, i => quad(0, (2 * i + 1) / n, len, (2 * i + 2) / n)).join(
          '',
        ),
        k.bold ? mark : shade(c, 0.2),
      ],
    ];
  },
  // wavering lines along the length
  grain: ({len, at, c}) => [
    [
      range(ri(3, 5), (i, n = 5) => {
        const v = (i + rand(0.6, 1.2)) / (n + 0.6);
        const a = rand(0, len * 0.25);
        const b = len - (chance(0.5) ? 0 : rand(0, len * 0.4));
        const p = t => a + (b - a) * t;
        const bend = rand(-0.09, 0.09);
        const [v0, v1, v2, v3] = [v, v + bend, v - bend, v].map(q =>
          f2(clamp(q, 0.08, 0.92)),
        );
        const w = 0.035;
        // a thin sliver, there and back, so it can be filled like everything else
        return (
          `M ${at(p(0), +v0)} C ${at(p(0.33), +v1)} ${at(p(0.66), +v2)} ${at(p(1), +v3)}` +
          ` L ${at(p(1), +v3 + w)} C ${at(p(0.66), +v2 + w)} ${at(p(0.33), +v1 + w)} ${at(p(0), +v0 + w)} Z`
        );
      }).join(''),
      shade(c, 0.3),
      0.75,
    ],
  ],
  // a line set in from the edge all round
  inlay: ({len, quad, c, mark, k}) => {
    const [a, b] = [0.2, 0.32];
    return [
      [quad(a, a, len - a, 1 - a), k.bold ? mark : shade(c, 0.3)],
      [quad(b, b, len - b, 1 - b), c],
    ];
  },
  // both ends in another color
  caps: ({len, quad, mark}) => [
    [quad(0, 0, 0.5, 1) + quad(len - 0.5, 0, len, 1), mark],
  ],
  // short bars across
  ticks: ({len, quad, mark, k}) => {
    const n = Math.round(len * k.ticks);
    return [
      [
        range(n, i =>
          quad(((i + 0.3) * len) / n, 0.2, ((i + 0.7) * len) / n, 0.8),
        ).join(''),
        mark,
      ],
    ];
  },
};

// How planks are colored. Each takes the design's colors and returns (plank) => color. A plank has `turned` (which
// of the two directions it runs), `chain` (which zigzag it belongs to) and its position x, y from 0 to 1.
const COLORINGS = {
  // one color, each plank a little lighter or darker, like wood
  tonal: ([c], ground) => {
    const other = mix(c, ground, 0.35);
    return p =>
      mix(mix(c, other, Math.random()), shade(c, 0.25), p.turned ? 0.55 : 0);
  },
  // a color for each direction, which reads as folded paper
  folded: ([a, b]) => {
    return p => (p.turned ? b : a);
  },
  // zigzag stripes
  zigzag: cs => {
    const n = cs.length;
    const wide = ri(1, 3);
    return p => {
      const i = Math.floor(p.chain / wide);
      return cs[((i % n) + n) % n];
    };
  },
  // zigzag stripes, darker on one side of each fold
  pleated: cs => {
    const at = COLORINGS.zigzag(cs);
    return p => (p.turned ? shade(at(p), 0.22) : at(p));
  },
  random: cs => () => pick(cs),
  // mostly one color
  accents: cs => p =>
    chance(0.13)
      ? pick(cs.slice(1))
      : p.turned
        ? shade(cs[0], 0.14)
        : shade(cs[0], 0.02),
  gradient: (cs, ground) => {
    const [a, b] = oneSide([cs[0], cs[1]], ground);
    const [dx, dy] = pick([
      [1, 0],
      [0, 1],
      [0.5, 0.5],
    ]);
    return p => {
      const t = clamp(p.x * dx + p.y * dy + rand(-0.08, 0.08), 0, 1);
      return p.turned ? shade(mix(a, b, t), 0.12) : mix(a, b, t);
    };
  },
};

function planks({ground, fg, ink}) {
  const {W, H, S} = ctx;
  const len = ri(3, 6); // in plank widths; it has to be whole for the planks to interlock
  const w = Math.max(
    S * rand(0.04, 0.1),
    Math.sqrt((W * H) / (len * 700)), // at most about 700 planks
  );
  // at 45° the zigzags run straight up or across; square on is the brick path version
  const angle = pick([45, 45, -45, -45, 0]);
  const gap = wpick([
    [rand(0.03, 0.05), 1.4],
    [rand(0.1, 0.2), 1],
  ]);
  const coloring = wpick([
    ['tonal', 0.9],
    ['folded', 0.8],
    ['zigzag', 1],
    ['pleated', 1.1],
    ['random', 0.7],
    ['accents', 0.8],
    ['gradient', 0.8],
  ]);
  const colorOf = COLORINGS[coloring](fg, ground);
  const treatment = wpick([
    ['flat', 0.9],
    ['strips', 1],
    ['grain', coloring === 'tonal' ? 3 : 0.7],
    ['inlay', 0.9],
    ['caps', 0.6],
    ['ticks', 0.6],
  ]);
  const k = {strips: pick([3, 3, 5]), ticks: rand(1, 1.8), bold: chance(0.5)};
  const marks = shuffle([ground, ink, ...fg]);
  // where the planks vary within one color their markings do too; a separate color would switch from plank to plank
  const own = ['tonal', 'gradient', 'accents'].includes(coloring);
  const contrasting = c =>
    marks.find(m => labDist(m, c) >= 0.25) ??
    marks.reduce((m, o) => (labDist(o, c) > labDist(m, c) ? o : m));

  // ---- lay them ----
  // Row i has a plank starting at x = i, then room for `len` planks standing on end, and repeats every 2·len. The
  // standing plank that the lying one runs into belongs to the same zigzag, as does the next one along.
  const rad = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
  const reach = Math.hypot(W, H) / 2 / w + len;
  const all = [];
  for (let i = Math.floor(-reach) - len; i <= reach + len; i++) {
    const first = Math.floor((-reach - i) / (2 * len)) - 1;
    for (let j = first; i + 2 * len * j <= reach; j++) {
      const x = i + 2 * len * j;
      const chain = i + (len - 1) * j;
      for (const p of [
        {x, y: i, turned: false},
        {x: x + len, y: i - len + 1, turned: true},
      ]) {
        const cx = (p.x + (p.turned ? 0.5 : len / 2)) * w;
        const cy = (p.y + (p.turned ? len / 2 : 0.5)) * w;
        const sx = W / 2 + cx * cos - cy * sin;
        const sy = H / 2 + cx * sin + cy * cos;
        const m = (len * w) / 2;
        if (sx > -m && sx < W + m && sy > -m && sy < H + m)
          all.push({
            left: p.x,
            top: p.y,
            turned: p.turned,
            chain,
            x: sx / W,
            y: sy / H,
          });
      }
    }
  }

  // ---- draw them ----
  const svg = svgRoot();
  const g = add(svg, 'g', {
    transform: `translate(${f(W / 2)} ${f(H / 2)}) rotate(${angle})`,
  });
  // in order along the zigzags, one zigzag after another, or out from a point
  const [px, py] = [rand(0, 1), rand(0, 1)];
  const [lo, hi] = [
    Math.min(...all.map(p => p.chain)),
    Math.max(...all.map(p => p.chain)),
  ];
  const when = pick([
    p => (p.chain - lo) / (hi - lo || 1),
    p => clamp(p.x, 0, 1),
    p => clamp(p.y, 0, 1),
    p => Math.hypot(p.x - px, p.y - py) / 1.42,
  ]);
  const size = 1 - gap;
  const inner = len - gap;
  for (const p of all) {
    // from plank coordinates to pixels
    const at = (u, v) => {
      const a = gap / 2 + (u / len) * inner;
      const b = gap / 2 + v * size;
      return p.turned
        ? `${f((p.left + b) * w)} ${f((p.top + a) * w)}`
        : `${f((p.left + a) * w)} ${f((p.top + b) * w)}`;
    };
    const quad = (u0, v0, u1, v1) =>
      `M ${at(u0, v0)} L ${at(u1, v0)} L ${at(u1, v1)} L ${at(u0, v1)} Z`;
    const c = colorOf(p);
    const e = add(g, 'g', {});
    add(e, 'path', {d: quad(0, 0, len, 1), fill: c});
    for (const [d, fill, opacity = 1] of TREATMENTS[treatment]({
      len,
      quad,
      at,
      c,
      mark: own ? shade(c, 0.4) : contrasting(c),
      k,
    }))
      add(e, 'path', {d, fill, opacity});
    // each slides into place along its length
    const from = f(w * len * 0.6);
    reveal(
      e,
      p.turned ? `translate(0, ${from}px)` : `translate(-${from}px, 0)`,
      when(p) * 0.9 + rand(0, 0.1),
    );
  }
}

function tweed({fg, ink}) {
  const {W, H, S} = ctx;
  const cols = Math.max(4, Math.round(W / (S * rand(0.06, 0.2))));
  const cw = W / cols;
  const pitch = cw / pick([1, 1.5, 2, 3]);
  const share = rand(0.42, 0.6); // of the pitch taken up by a stripe
  const steep = pick([1, 1, 1.6]);
  const rise = cw * steep;
  // broken twill: a stripe meets a space, rather than another stripe, where the direction changes
  const broken = chance(0.6);
  const coloring = wpick([
    ['one', 1],
    ['columns', 1],
    ['pairs', 0.8],
    ['stripes', 1.1],
  ]);
  const cs = [...fg.slice(0, 4), ...(chance(0.4) ? [ink] : [])];
  // now and then a colored thread among the stripes, as in real tweed
  const thread = chance(0.45) ? {every: ri(5, 9), c: pick([ink, ...fg])} : null;
  const svg = svgRoot();
  for (let i = 0; i < cols; i++) {
    const [x0, x1] = [i * cw - 0.3, (i + 1) * cw + 0.3];
    const up = i % 2 === 0;
    const n = Math.ceil((H + rise) / pitch) + 2;
    const byColor = new Map();
    for (let j = -1; j < n; j++) {
      let y = j * pitch + (broken && !up ? pitch * share : 0);
      const c =
        thread && j % thread.every === 0
          ? thread.c
          : coloring === 'columns'
            ? cs[i % cs.length]
            : coloring === 'pairs'
              ? cs[(i >> 1) % cs.length]
              : coloring === 'stripes'
                ? cs[(((j >> 1) % cs.length) + cs.length) % cs.length]
                : cs[0];
      y -= up ? 0 : rise;
      const [ya, yb] = up ? [y, y - rise] : [y, y + rise];
      const t = pitch * share;
      const d = `M ${f(x0)} ${f(ya)} L ${f(x1)} ${f(yb)} L ${f(x1)} ${f(yb + t)} L ${f(x0)} ${f(ya + t)} Z`;
      byColor.set(c, (byColor.get(c) ?? '') + d);
    }
    const g = add(svg, 'g', {});
    for (const [c, d] of byColor) add(g, 'path', {d, fill: c});
    // columns run in from the top and the bottom by turns
    reveal(
      g,
      `translateY(${f((up ? -1 : 1) * H * 0.6)}px)`,
      (i / cols) * 0.6,
      0.9,
    );
  }
}

export default function herringbone() {
  const scheme = groundScheme();
  if (chance(0.72)) planks(scheme);
  else tweed(scheme);
}
