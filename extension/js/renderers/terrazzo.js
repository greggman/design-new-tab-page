import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  wpick,
  mix,
  lum,
  range,
  svgRoot,
  labDist,
  groundScheme,
} from '../utils.js';
// Terrazzo: chips of broken stone set in cement and ground flat. Chips are placed largest first, then smaller and
// smaller ones in the gaps that are left, none of them touching. Some floors are divided into panels by thin metal
// strips, with a different mix in each.

const TAU = Math.PI * 2;
const f = v => v.toFixed(1);
const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

/* ---------- chips ---------- */

// A convex polygon of about radius r. `long` stretches it, for splinters.
function chip(x, y, r, long) {
  const n = ri(4, 7);
  const a0 = rand(0, TAU);
  const turn = rand(0, TAU);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  // points round an ellipse are always convex, however unevenly they are spaced
  const pts = range(n, i => {
    const a = a0 + ((i + rand(-0.38, 0.38)) / n) * TAU;
    const u = Math.cos(a) * r * long;
    const v = (Math.sin(a) * r) / long;
    return [x + u * c - v * s, y + u * s + v * c];
  });
  return {x, y, r: r * long, pts};
}

// Whether two convex polygons are at least `gap` apart: true if some edge of either has the whole of the other
// that far outside it.
function apart(a, b, gap) {
  for (const [p, q] of [
    [a, b],
    [b, a],
  ])
    for (let i = 0; i < p.length; i++) {
      const [x0, y0] = p[i];
      const [x1, y1] = p[(i + 1) % p.length];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (y1 - y0) / len;
      const ny = (x0 - x1) / len;
      if (q.every(([x, y]) => (x - x0) * nx + (y - y0) * ny >= gap))
        return true;
    }
  return false;
}

// Fill the canvas. Each tier is [smallest radius, largest, tries]; `fits` can turn a chip down.
function pack(tiers, gap, longest, fits) {
  const {W, H} = ctx;
  const cell = Math.max(...tiers.map(t => t[1])) * longest;
  const bins = new Map();
  const near = (c, fn) => {
    const [i, j] = [Math.floor(c.x / cell), Math.floor(c.y / cell)];
    for (let y = j - 2; y <= j + 2; y++)
      for (let x = i - 2; x <= i + 2; x++)
        for (const o of bins.get(`${x},${y}`) ?? []) if (fn(o)) return true;
    return false;
  };
  const out = [];
  tiers.forEach(([lo, hi, tries], tier) => {
    for (let t = 0; t < tries; t++) {
      const [x, y] = [rand(-0.02, 1.02) * W, rand(-0.02, 1.02) * H];
      // later tries are smaller, since the bigger gaps have gone by then
      const r = hi + (lo - hi) * Math.min(1, (t / tries) * rand(0.7, 1.3));
      const c = chip(x, y, r, rand(1, longest));
      if (!fits(c)) continue;
      const hit = near(
        c,
        o =>
          Math.hypot(o.x - x, o.y - y) < o.r + c.r + gap &&
          !apart(o.pts, c.pts, gap),
      );
      if (hit) continue;
      c.tier = tier;
      out.push(c);
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
      if (!bins.has(key)) bins.set(key, []);
      bins.get(key).push(c);
    }
  });
  return out;
}

// The outline with its corners rounded off by t: 0 is sharp, .5 a pebble.
const outline = (pts, t) =>
  `${pts
    .map((p, i) => {
      const a = lerp(p, pts.at(i - 1), t);
      const b = lerp(p, pts[(i + 1) % pts.length], t);
      return `${i ? 'L' : 'M'}${a.map(f).join(' ')}Q${p.map(f).join(' ')} ${b.map(f).join(' ')}`;
    })
    .join('')}Z`;

/* ---------- panels ---------- */

// Ways of dividing the floor. Each returns {n, at, fills, strips}: which panel a point is in, a path to paint for
// each panel (painted in order, so later ones can overlap earlier) and the paths of the strips between them.
const PANELS = {
  none: () => ({n: 1, at: () => 0, fills: [], strips: []}),

  bands({W, H}) {
    const a = pick([0, 0.5, 0.25, -0.25, rand(-0.4, 0.4)]) * Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = (Math.abs(W * c) + Math.abs(H * s)) / 2;
    const far = W + H;
    const n = ri(3, 5);
    const cuts = range(
      n - 1,
      i => (((i + 1 + rand(-0.25, 0.25)) / n) * 2 - 1) * reach,
    );
    const at = (d, e) =>
      `${f(W / 2 + d * c - e * s)} ${f(H / 2 + d * s + e * c)}`;
    return {
      n,
      at: (x, y) => {
        const d = (x - W / 2) * c + (y - H / 2) * s;
        return cuts.filter(q => q < d).length;
      },
      fills: [
        `M0 0H${W}V${H}H0Z`,
        ...cuts.map(
          d =>
            `M${at(d, -far)}L${at(d, far)}L${at(far, far)}L${at(far, -far)}Z`,
        ),
      ],
      strips: cuts.map(d => `M${at(d, -far)}L${at(d, far)}`),
    };
  },

  tiles({W, H, S}) {
    const size = S / pick([1.5, 2, 2.5, 3]);
    const cols = Math.max(2, Math.round(W / size));
    const rows = Math.max(1, Math.round(H / size));
    const [w, h] = [W / cols, H / rows];
    return {
      n: cols * rows,
      at: (x, y) => {
        const i = Math.min(Math.max(Math.floor(x / w), 0), cols - 1);
        const j = Math.min(Math.max(Math.floor(y / h), 0), rows - 1);
        return j * cols + i;
      },
      // a checkerboard: neighbors never get the same mix
      mixOf: i => ((i % cols) + Math.floor(i / cols)) % 2,
      fills: range(
        cols * rows,
        i =>
          `M${f((i % cols) * w)} ${f(Math.floor(i / cols) * h)}h${f(w + 0.5)}v${f(h + 0.5)}h${f(-w - 0.5)}Z`,
      ),
      strips: [
        ...range(cols - 1, i => `M${f((i + 1) * w)} 0V${H}`),
        ...range(rows - 1, i => `M0 ${f((i + 1) * h)}H${W}`),
      ],
    };
  },

  rings({W, H, S}) {
    const x0 = W * pick([0, 0.5, 1, rand(0.25, 0.75)]);
    const y0 = H * pick([0, 1, 1, rand(0.3, 0.7)]);
    const far = Math.hypot(Math.max(x0, W - x0), Math.max(y0, H - y0));
    const n = Math.min(6, Math.max(3, Math.round(far / (S * rand(0.3, 0.5)))));
    const radii = range(n - 1, i => (far * (n - 1 - i)) / n); // outermost first
    const disc = r =>
      `M${f(x0 - r)} ${f(y0)}A${f(r)} ${f(r)} 0 1 1 ${f(x0 + r)} ${f(y0)}A${f(r)} ${f(r)} 0 1 1 ${f(x0 - r)} ${f(y0)}Z`;
    return {
      n,
      at: (x, y) => {
        const d = Math.hypot(x - x0, y - y0);
        return radii.filter(r => r > d).length;
      },
      fills: [`M0 0H${W}V${H}H0Z`, ...radii.map(disc)],
      strips: radii.map(disc),
    };
  },

  waves({W, H}) {
    const n = ri(3, 4);
    const amp = (H / n) * rand(0.2, 0.42);
    const k = (rand(0.8, 1.8) * TAU) / W;
    const phase = rand(0, TAU);
    const drift = rand(-0.9, 0.9);
    const edge = (i, x) =>
      ((i + 1) / n) * H + amp * Math.sin(x * k + phase + i * drift);
    const line = i =>
      `M${range(61, q => {
        const x = -5 + ((W + 10) * q) / 60;
        return `${f(x)} ${f(edge(i, x))}`;
      }).join('L')}`;
    return {
      n,
      at: (x, y) => range(n - 1, i => i).filter(i => edge(i, x) < y).length,
      fills: [
        `M0 0H${W}V${H}H0Z`,
        ...range(n - 1, i => `${line(i)}V${H + 5}H-5Z`),
      ],
      strips: range(n - 1, line),
    };
  },
};

/* ---------- the floor ---------- */

export default function terrazzo() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();

  const layout = wpick([
    ['none', 2],
    ['bands', 0.8],
    ['tiles', 0.6],
    ['rings', 0.7],
    ['waves', 0.7],
  ]);
  const panel = PANELS[layout]({W, H, S});

  // Mixes: a cement and the stones that go in it. Every stone has to show against its own cement.
  const stones = [...fg.slice(0, 5), ink];
  const mixOn = cement => {
    const ok = shuffle(stones.filter(c => labDist(c, cement) >= 0.2));
    if (cement !== ground && labDist(ground, cement) >= 0.2) ok.push(ground);
    if (ok.length < 3)
      ok.push(mix(cement, '#ffffff', 0.55), mix(cement, '#000000', 0.55));
    // the first is the most common, and so on down
    return {
      cement,
      stones: ok.slice(0, ri(3, 5)).map((c, i) => [c, 1 / (i + 1.3)]),
    };
  };
  const cements = [ground, ...shuffle([...fg, mix(ground, ink, 0.8)])];
  const mixes = cements.slice(0, layout === 'tiles' ? 2 : 3).map(mixOn);
  const mixAt = i => mixes[(panel.mixOf?.(i) ?? i) % mixes.length];

  // ---- sizes ----
  const u = S * rand(0.85, 1.2);
  const [tiers, gap] = wpick([
    // every size, tightly packed
    [
      [
        [
          [0.045, 0.1, 500],
          [0.018, 0.045, 2200],
          [0.006, 0.016, 4000],
        ],
        0.006,
      ],
      1.3,
    ],
    // slabs, with small stuff between
    [
      [
        [
          [0.1, 0.22, 500],
          [0.02, 0.06, 1800],
          [0.006, 0.014, 4000],
        ],
        0.009,
      ],
      1.1,
    ],
    // even chips with some cement showing
    [
      [
        [
          [0.035, 0.05, 1500],
          [0.006, 0.012, 1200],
        ],
        0.016,
      ],
      0.8,
    ],
    // a few big ones in a fine grit
    [
      [
        [
          [0.08, 0.15, 14],
          [0.012, 0.028, 1300],
          [0.004, 0.01, 4000],
        ],
        0.008,
      ],
      0.9,
    ],
  ]);
  const [corner, longest] = wpick([
    [[0.04, 1.35], 1.4], // broken
    [[0.02, 1.9], 0.7], // splinters
    [[0.5, 1.25], 0.7], // pebbles
  ]);
  const strip = S * rand(0.005, 0.009);

  // a chip stays inside one panel, clear of the strip
  const fits = c => {
    if (panel.n === 1) return true;
    const home = panel.at(c.x, c.y);
    c.panel = home;
    return c.pts.every(([x, y]) => {
      const len = Math.hypot(x - c.x, y - c.y) || 1;
      const k = 1 + (strip * 0.5 + gap * u) / len;
      return panel.at(c.x + (x - c.x) * k, c.y + (y - c.y) * k) === home;
    });
  };
  const chips = pack(
    tiers.map(([lo, hi, n]) => [lo * u, hi * u, n]),
    gap * u,
    longest,
    fits,
  );

  // ---- draw ----
  ctx.root.style.background = mixAt(0).cement;
  panel.fills.forEach((d, i) => {
    ctx.cellDelay = (i / panel.fills.length) * 0.2;
    svg.node('path', {d, fill: mixAt(i).cement});
  });
  // a thread of lighter or darker stone across the bigger chips
  const veined = chance(0.4);
  // the ones worth animating one at a time; the grit goes on in handfuls
  const big = chips.filter(c => c.r > S * 0.016);
  const grit = chips.filter(c => c.r <= S * 0.016);
  big.forEach((c, i) => {
    const color = wpick(mixAt(c.panel ?? 0).stones);
    ctx.cellDelay = 0.15 + (i / big.length) * 0.75 + rand(0, 0.1);
    const g = svg.node('g', {});
    const add = attrs => {
      const e = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      g.append(e);
    };
    add({d: outline(c.pts, corner), fill: color});
    if (veined && corner < 0.5 && c.r > S * 0.03 && chance(0.75)) {
      const n = c.pts.length;
      const tone = mix(
        color,
        lum(color) > 0.4 ? '#000000' : '#ffffff',
        rand(0.18, 0.35),
      );
      // a band from one side to another; the chip is convex, so it can't stray outside
      const from = ri(0, n - 1);
      const to = from + ri(2, n - 2);
      const side = (i, t) => lerp(c.pts[i % n], c.pts[(i + 1) % n], t);
      const [t, t2] = [rand(0.25, 0.6), rand(0.25, 0.6)];
      const [a, b] = [side(from, t), side(from, t + rand(0.08, 0.2))];
      const [y, z] = [side(to, t2), side(to, t2 + rand(0.05, 0.2))];
      const bend = rand(0, 0.6);
      const m = lerp(lerp(a, z, 0.5), [c.x, c.y], bend);
      const m2 = lerp(lerp(b, y, 0.5), [c.x, c.y], bend);
      const at = p => p.map(f).join(' ');
      add({
        d: `M${at(a)}Q${at(m)} ${at(z)}L${at(y)}Q${at(m2)} ${at(b)}Z`,
        fill: tone,
      });
    }
    // each is dropped in, turning as it lands
    g.style.transformBox = 'fill-box';
    g.style.transformOrigin = 'center';
    g.style.setProperty(
      '--t0',
      `scale(.2) rotate(${pick([-1, 1]) * ri(20, 90)}deg)`,
    );
    g.style.setProperty('--t1', 'none');
    g.style.animation = `fin .45s cubic-bezier(.2,.8,.3,1) ${ctx.cellDelay.toFixed(3)}s both`;
  });
  const HANDFULS = 12;
  const paths = new Map();
  for (const c of grit) {
    const key = `${ri(0, HANDFULS - 1)} ${wpick(mixAt(c.panel ?? 0).stones)}`;
    paths.set(key, (paths.get(key) ?? '') + outline(c.pts, corner));
  }
  for (const [key, d] of paths) {
    const [i, fill] = key.split(' ');
    ctx.cellDelay = 0.6 + (i / HANDFULS) * 0.6;
    svg.node('path', {d, fill});
  }
  const metal = shuffle([ink, ...fg]).find(c =>
    mixes.every(m => labDist(c, m.cement) >= 0.2),
  );
  panel.strips.forEach((d, i) => {
    ctx.cellDelay = 0.1 + (i / panel.strips.length) * 0.4;
    svg.node('path', {
      d,
      fill: 'none',
      stroke: metal ?? ink,
      'stroke-width': f(strip),
    });
  });
  ctx.cellDelay = undefined;
}
