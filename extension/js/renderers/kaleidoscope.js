import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  clamp,
  shuffle,
  mix,
  range,
  labDist,
  groundScheme,
} from '../utils.js';
// Kaleidoscope: pieces of colored glass between mirrors. What lies in one triangle is reflected in its sides, and the
// reflections in theirs, until the canvas is full. Two mirrors make a single great star about the point where they
// meet; three make a pattern that goes on for ever. The triangle is always filled: bands of color right across it,
// then larger pieces, many of them lying on a mirror so that they and their reflections make one figure, then beads.
// For the reveal the tube is turned, and the pieces tumble into place.

const TAU = Math.PI * 2;
const ROUND = 72; // points on a curved outline
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- mirrors ---------- */

// Transforms are [a, b, c, d, e, f] as for a canvas: x' = ax + cy + e, y' = bx + dy + f.
const apply = ([a, b, c, d, e, g], [x, y]) => [
  a * x + c * y + e,
  b * x + d * y + g,
];
const times = (m, n) => {
  const [e, g] = apply(m, [n[4], n[5]]);
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    e,
    g,
  ];
};
// the reflection in the line through p and q
function reflection(p, q) {
  const t = 2 * Math.atan2(q[1] - p[1], q[0] - p[0]);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  return [c, s, s, -c, p[0] - c * p[0] - s * p[1], p[1] - s * p[0] + c * p[1]];
}
// Every reflection of the triangle that shows on a W × H canvas, starting from the one placed by `first`.
function reflections(triangle, mirrors, first, W, H) {
  const middle = [0, 1].map(k => triangle.reduce((s, p) => s + p[k], 0) / 3);
  const seen = new Set();
  const out = [];
  const queue = [first];
  while (queue.length && out.length < 900) {
    const m = queue.shift();
    const key = apply(m, middle).map(Math.round).join();
    if (seen.has(key)) continue;
    seen.add(key);
    const pts = triangle.map(p => apply(m, p));
    const [xs, ys] = [pts.map(p => p[0]), pts.map(p => p[1])];
    if (
      Math.max(...xs) < 0 ||
      Math.max(...ys) < 0 ||
      Math.min(...xs) > W ||
      Math.min(...ys) > H
    )
      continue;
    out.push(m);
    for (const r of mirrors) queue.push(times(m, r));
  }
  return out;
}

// The part of a polygon inside a triangle, whose sides are given as [nx, ny, c]: inside is nx·x + ny·y ≤ c.
function clip(points, sides) {
  let pts = points;
  for (const [nx, ny, c] of sides) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const [p, q] = [pts[i], pts[(i + 1) % pts.length]];
      const [a, b] = [nx * p[0] + ny * p[1] - c, nx * q[0] + ny * q[1] - c];
      if (a <= 0) out.push(p);
      if (a < 0 !== b < 0 && a !== b) {
        const t = a / (a - b);
        out.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
      }
    }
    pts = out;
    if (pts.length < 3) return [];
  }
  return pts;
}

/* ---------- pieces ---------- */

// Outlines about the origin, about r in radius; the long ones lie along x.
const SHAPES = {
  disc: r => range(ROUND, i => polar(r, (i / ROUND) * TAU)),
  petal: r => {
    const fat = rand(0.3, 0.55);
    return range(ROUND, i => {
      const t = (i / ROUND) * TAU;
      return [r * Math.cos(t), r * fat * Math.sin(t) * Math.abs(Math.sin(t))];
    });
  },
  drop: r => {
    const fat = rand(0.45, 0.7);
    return range(ROUND, i => {
      const t = (i / ROUND) * TAU;
      return [r * Math.cos(t), r * fat * Math.sin(t) * Math.sin(t / 2) * 1.2];
    });
  },
  kite: r => {
    const [k, w] = [rand(-0.3, 0.4) * r, rand(0.3, 0.6) * r];
    return [
      [r, 0],
      [k, w],
      [-r, 0],
      [k, -w],
    ];
  },
  shard: r => {
    const n = pick([3, 3, 4, 5]);
    return range(n, i =>
      polar(r * rand(0.7, 1.15), ((i + rand(-0.28, 0.28)) / n) * TAU),
    );
  },
  sliver: r => [
    [-r * 1.3, -r * rand(0.05, 0.25)],
    [r * 1.3, -r * rand(0.02, 0.12)],
    [r * rand(0.7, 1.2), r * rand(0.1, 0.3)],
  ],
  block: r => {
    const h = r * rand(0.35, 0.8);
    return [
      [-r * 0.8, -h],
      [r * 0.8, -h],
      [r * 0.8, h],
      [-r * 0.8, h],
    ];
  },
};
const polar = (r, t) => [r * Math.cos(t), r * Math.sin(t)];

export default function kaleidoscope() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();

  // ---- the mirrors: a triangle with one corner at the origin and one side along x ----
  const kind = pick([
    'star',
    'star',
    'star',
    'hexagon',
    'hexagon',
    'square',
    'triangle',
  ]);
  const star = kind === 'star';
  const n = star
    ? pick([5, 6, 6, 7, 8, 8, 9, 10, 12])
    : {hexagon: 6, square: 4, triangle: 3}[kind];
  const wedge = Math.PI / n;
  const center =
    star && chance(0.3)
      ? [W * rand(0.15, 0.85), H * rand(0.15, 0.85)]
      : [W / 2, H / 2];
  // for a star, as far as the furthest corner
  const reach = star
    ? (Math.hypot(
        Math.max(center[0], W - center[0]),
        Math.max(center[1], H - center[1]),
      ) *
        1.03) /
      Math.cos(wedge)
    : S * rand(0.42, 0.75) * (kind === 'triangle' ? 1.15 : 1);
  const triangle = [
    [0, 0],
    [reach, 0],
    // the right angle of the half hexagon and half square is at the third corner
    polar(star || kind === 'triangle' ? reach : reach * Math.cos(wedge), wedge),
  ];
  const [A, B, C] = triangle;
  const mirrors = [
    reflection(A, B),
    reflection(A, C),
    ...(star ? [] : [reflection(B, C)]),
  ];
  const turn = pick([0, 0, wedge, rand(0, TAU)]) + (star ? -Math.PI / 2 : 0);
  const [tc, ts] = [Math.cos(turn), Math.sin(turn)];
  const copies = reflections(
    triangle,
    mirrors,
    [tc, ts, -ts, tc, ...center],
    W,
    H,
  );
  // Neighbors overlap by a hair, or the ground would show between them.
  const sides = [
    [A, B],
    [B, C],
    [C, A],
  ].map(([p, q]) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, ny] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    return [nx, ny, nx * p[0] + ny * p[1] + 0.6];
  });

  // ---- colors ----
  const colors = shuffle(fg).slice(0, ri(3, 5));
  const all = [...colors, ground, ink, mix(ground, colors[0], 0.5)];
  const unlike = (c, from = all) =>
    pick(from.filter(e => labDist(e, c) > 0.16)) ?? ink;

  // ---- the pieces, in the coordinates of the triangle ----
  const pieces = []; // {points, x, y, turn, spin, color, alpha}
  const glass = chance(0.4); // some of it seen through
  const add = (points, x, y, angle, color, more = {}) =>
    pieces.push({points, x, y, turn: angle, spin: 0, color, alpha: 1, ...more});
  const size = star ? S * 0.42 : reach * 0.5; // what everything is measured by
  const pivot = star
    ? polar(Math.min(reach * 0.45, S * 0.4), wedge / 2)
    : [0, 1].map(k => (A[k] + B[k] + C[k]) / 3);

  // bands right across, which the mirrors fold into stars and polygons within one another
  const far = reach * 1.6;
  const bands = (angle, widths, paints) => {
    let at = -far;
    for (let i = 0; at < far; i++) {
      const w = widths[i % widths.length];
      const c = paints[i % paints.length];
      if (c)
        add(
          [
            [at, -far],
            [at + w + 0.7, -far],
            [at + w + 0.7, far],
            [at, far],
          ],
          ...pivot,
          angle,
          c,
        );
      at += w;
    }
  };
  const width = () => size * pick([0.1, 0.16, 0.24, 0.36]) * rand(0.8, 1.2);
  const first = shuffle([ground, ground, ...colors]);
  const paints = [first[0]];
  while (paints.length < ri(3, 5)) paints.push(unlike(paints.at(-1), first));
  const slant = rand(0, Math.PI);
  bands(slant, range(paints.length, width), paints);
  if (chance(0.45)) {
    // and thin ones across those
    const c = unlike(ground);
    bands(
      slant + rand(0.6, 2.4),
      [size * rand(0.02, 0.06), width()],
      [c, null],
    );
  }

  // A piece with smaller ones of the same shape set in it.
  const figure = (shape, r, x, y, angle) => {
    const points = SHAPES[shape](r);
    const spin = rand(-1.6, 1.6);
    const depth = pick([1, 2, 3, 3, 4]);
    let color = pick(all);
    for (let i = 0; i < depth; i++) {
      const k = 1 - i / depth;
      add(
        points.map(([a, b]) => [a * k, b * k]),
        x,
        y,
        angle,
        color,
        {spin, alpha: glass && !i ? 0.75 : 1},
      );
      color = unlike(color);
    }
  };
  const sorts = pick([
    ['shard', 'shard', 'sliver', 'kite'],
    ['petal', 'petal', 'drop', 'disc'],
    ['kite', 'block', 'shard', 'disc'],
    ['petal', 'kite', 'disc', 'shard', 'drop'],
  ]);
  if (star) {
    // ring after ring from the outside in, each as large as there is room for between the mirrors
    const rings = [];
    for (let r = S * rand(0.05, 0.1); r < reach;) {
      const room = clamp(r * Math.tan(wedge), S * 0.035, S * 0.2);
      const s = room * rand(0.9, 1.7);
      rings.push([r + s * 0.5, s]);
      r += s * rand(0.9, 1.5);
    }
    for (const [r, s] of rings.reverse()) {
      const on = pick([0, wedge, 0, wedge, rand(0, wedge)]);
      figure(
        pick(sorts),
        s,
        ...polar(r, on),
        on + pick([0, 0, 0, Math.PI / 2]),
      );
    }
    figure(pick(['disc', 'petal', 'kite']), S * rand(0.05, 0.12), 0, 0, 0);
  } else {
    const spot = () => {
      const [p, q] = pick([
        [A, B],
        [B, C],
        [C, A],
      ]);
      const t = pick([0, 0.5, 1, rand(0, 1)]);
      const angle = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const at = [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
      if (chance(0.7)) return [...at, angle + pick([0, 0, Math.PI / 2])];
      return [
        lerp(at[0], pivot[0], 0.7),
        lerp(at[1], pivot[1], 0.7),
        rand(0, TAU),
      ];
    };
    const count = ri(6, 10);
    for (let i = 0; i < count; i++)
      figure(
        pick(sorts),
        size * lerp(0.62, 0.16, i / count) * rand(0.8, 1.2),
        ...spot(),
      );
  }
  // beads in rows
  const inside = () => {
    const [a, b] = [Math.sqrt(rand(0, 1)), rand(0, 1)];
    const most = star ? Math.min(1, (S * 0.75) / reach) : 1;
    return [0, 1].map(
      k => (A[k] * (1 - a) + B[k] * a * (1 - b) + C[k] * a * b) * most,
    );
  };
  for (let i = ri(1, star ? 5 : 3); i > 0; i--) {
    const [x, y] = inside();
    const r = size * rand(0.018, 0.04);
    const step = polar(r * rand(2.6, 3.6), rand(0, TAU));
    const c = pick(all);
    range(ri(3, 8), j =>
      add(SHAPES.disc(r), x + step[0] * j, y + step[1] * j, 0, c),
    );
  }

  // ---- draw, with `left` of the turning still to go ----
  const canvas = document.createElement('canvas');
  const page = canvas.getContext('2d');
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.className = 'piece';
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0px',
    top: '0px',
    width: `${W}px`,
    height: `${H}px`,
  });
  canvas.style.setProperty('--t0', 'none');
  canvas.style.setProperty('--t1', 'none');
  canvas.style.animation = 'fin .5s ease both';
  ctx.root.append(canvas);
  ctx.idx++;
  const around = pick([-1, 1]) * rand(1.4, 2.4);
  const mirrored = copies.map(m => m[0] * m[3] - m[1] * m[2] < 0);
  const draw = left => {
    page.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    const [c, s] = [Math.cos(around * left), Math.sin(around * left)];
    for (const p of pieces) {
      // carried round with the tube, and turning over by itself besides
      const [dx, dy] = [p.x - pivot[0], p.y - pivot[1]];
      const [x, y] = [pivot[0] + dx * c - dy * s, pivot[1] + dx * s + dy * c];
      const angle = p.turn + (around + p.spin) * left;
      const [pc, ps] = [Math.cos(angle), Math.sin(angle)];
      const pts = clip(
        p.points.map(([a, b]) => [x + a * pc - b * ps, y + a * ps + b * pc]),
        sides,
      );
      if (!pts.length) continue;
      page.beginPath();
      copies.forEach((m, i) => {
        // Reflected outlines run the other way round. Reversed, they add to their neighbors where they overlap
        // instead of cancelling out.
        for (let j = 0; j < pts.length; j++) {
          const [a, b] = apply(m, pts[mirrored[i] ? pts.length - 1 - j : j]);
          if (j) page.lineTo(a, b);
          else page.moveTo(a, b);
        }
        page.closePath();
      });
      page.globalAlpha = p.alpha;
      page.fillStyle = p.color;
      page.fill();
    }
  };

  // timed from the first frame, so a slow start doesn't skip any of it
  let start = null;
  const frame = now => {
    if (!canvas.isConnected) return; // another design has replaced this one
    start ??= now;
    const time = Math.min(1, (now - start) / 2200);
    draw((1 - time) ** 3);
    if (time < 1) requestAnimationFrame(frame);
  };
  draw(1);
  requestAnimationFrame(frame);
}
