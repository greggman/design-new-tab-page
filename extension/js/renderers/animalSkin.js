import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  clamp,
  mix,
  range,
  svgRoot,
  labDist,
  hexToOklch,
  groundScheme,
  rrange,
} from '../utils.js';
// Animal skin: zebra, tiger, leopard, jaguar, cheetah, giraffe, cow and snake, in the palette's colours; now and
// then a patchwork of several.
//
// Except for the snake (which is drawn scale by scale) a skin is one or more FIELDS, functions of position that
// are positive inside the marking. The field is sampled on a grid and its zero contour traced as smooth closed
// paths. That suits coats: markings swell, merge, break and taper as the field drifts, rather than being the same
// stamp repeated.

const TAU = Math.PI * 2;
const f1 = v => v.toFixed(1);

/* ---------- noise ---------- */

// Smooth gradient noise, roughly -1…1, one feature per `size` pixels.
function noise(size) {
  const N = 64;
  const g = range(N * N, () => {
    const a = rand(0, TAU);
    return [Math.cos(a), Math.sin(a)];
  });
  const ox = rand(0, N);
  const oy = rand(0, N);
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (px, py) => {
    const x = px / size + ox;
    const y = py / size + oy;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const dot = (a, b) => {
      const q = g[((((j + b) % N) + N) % N) * N + ((((i + a) % N) + N) % N)];
      return q[0] * (u - a) + q[1] * (v - b);
    };
    const s = fade(u);
    const top = dot(0, 0) + (dot(1, 0) - dot(0, 0)) * s;
    const bot = dot(0, 1) + (dot(1, 1) - dot(0, 1)) * s;
    return (top + (bot - top) * fade(v)) * 1.5;
  };
}

/* ---------- contours ---------- */

// Trace where `field` crosses zero over `area`. Returns closed loops of points, always with the inside on the same
// hand, so a hole winds the opposite way to an outline.
function trace(area, cell, field) {
  const nx = Math.ceil(area.w / cell) + 5;
  const ny = Math.ceil(area.h / cell) + 5;
  const X = i => area.x + (i - 2) * cell;
  const Y = j => area.y + (j - 2) * cell;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      // the outermost samples (off the canvas) are forced outside, which closes every loop
      v[j * nx + i] =
        i && j && i < nx - 1 && j < ny - 1 ? field(X(i), Y(j)) || -1e-6 : -1;
  // an edge is named by the sample it starts from: 2k runs right from sample k, 2k+1 runs down
  const next = new Map();
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      const c = [v[k], v[k + 1], v[k + nx + 1], v[k + nx]]; // clockwise from the top left
      const e = [2 * k, 2 * (k + 1) + 1, 2 * (k + nx), 2 * k + 1]; // the edge after each corner
      const ins = [];
      const outs = [];
      for (let q = 0; q < 4; q++) {
        const a = c[q] > 0;
        if (a === c[(q + 1) % 4] > 0) continue;
        (a ? outs : ins).push(q);
      }
      if (!ins.length) continue;
      if (ins.length === 1) next.set(e[ins[0]], e[outs[0]]);
      else {
        // two opposite corners inside: the middle decides whether they join up
        const joined = c[0] + c[1] + c[2] + c[3] > 0;
        for (const q of ins) next.set(e[q], e[(q + (joined ? 3 : 1)) % 4]);
      }
    }
  const at = e => {
    const k = e >> 1;
    const m = e & 1 ? k + nx : k + 1;
    const t = v[k] / (v[k] - v[m]);
    const i = k % nx;
    const j = Math.floor(k / nx);
    return e & 1 ? [X(i), Y(j + t)] : [X(i + t), Y(j)];
  };
  const loops = [];
  while (next.size) {
    const loop = [];
    let e = next.keys().next().value;
    while (next.has(e)) {
      loop.push(at(e));
      const n = next.get(e);
      next.delete(e);
      e = n;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}

const areaOf = pts => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
};
const contains = (loop, [x, y]) => {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      c = !c;
  }
  return c;
};
// a smooth closed curve: each point is a control point and the curve runs through the midpoints
const loopD = pts => {
  const mid = (p, q) => `${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`;
  let d = `M${mid(pts.at(-1), pts[0])}`;
  pts.forEach((p, i) => {
    d += `Q${f1(p[0])} ${f1(p[1])} ${mid(p, pts[(i + 1) % pts.length])}`;
  });
  return `${d}Z`;
};

// Fill where `field` is positive. Each separate marking is its own path, holes included, so they can appear one
// after another.
function paint(skin, color, cell, field, delay = 0) {
  const loops = trace(skin.area, cell, field).map(pts => ({
    pts,
    a: -areaOf(pts), // positive for an outline, negative for a hole
  }));
  const min = cell * cell * 0.6; // specks
  const solid = loops.filter(l => l.a > min).sort((p, q) => p.a - q.a);
  for (const l of solid) l.d = loopD(l.pts);
  for (const h of loops)
    if (h.a < -min) {
      const home = solid.find(l => l.a > -h.a && contains(l.pts, h.pts[0]));
      if (home) home.d += loopD(h.pts);
    }
  const order = shuffle(solid);
  rrange(0, order.length, i => {
    ctx.cellDelay += delay;
    skin.svg.node('path', {d: order[i].d, fill: color}, skin.g);
  });
}

/* ---------- stripes ---------- */

// Stripes grown out of random noise: the noise is filtered over and over with a small wavy kernel turned to the
// local stripe direction, and bands condense out of it. Where the direction bends they have to fork or stop, which
// gives the Y-shapes of a real coat. `dir(x, y)` is the direction stripes run; `reach` how strongly they line up
// along their length. Returns a field, about -1…1.
function stripes(area, period, dir, reach) {
  const T = 9; // samples per stripe period
  const cell = period / T;
  const M = Math.ceil(T * 0.8);
  const nx = Math.ceil(area.w / cell) + 2 * M + 2;
  const ny = Math.ceil(area.h / cell) + 2 * M + 2;
  const TURNS = 36;
  const kernels = range(TURNS, t => {
    const a = (t * Math.PI) / TURNS;
    const k = [];
    for (let y = -M; y <= M; y++)
      for (let x = -M; x <= M; x++) {
        const along = x * Math.cos(a) + y * Math.sin(a);
        const across = -x * Math.sin(a) + y * Math.cos(a);
        const env = Math.exp(
          -((along / reach) ** 2 + across ** 2) / (2 * (T * 0.36) ** 2),
        );
        k.push([env * Math.cos((TAU * across) / T), env]);
      }
    // balanced, so an even area gives nothing, then scaled so a fully formed stripe comes back at about 1
    const bias =
      k.reduce((s, q) => s + q[0], 0) / k.reduce((s, q) => s + q[1], 0);
    const w = k.map(q => q[0] - bias * q[1]);
    const sum = w.reduce((s, q) => s + Math.abs(q), 0);
    return Float32Array.from(w, q => q / sum);
  });
  const X = i => area.x + (i - M) * cell;
  const Y = j => area.y + (j - M) * cell;
  const turn = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const t = Math.round((dir(X(i), Y(j)) / Math.PI) * TURNS);
      turn[j * nx + i] = ((t % TURNS) + TURNS) % TURNS;
    }
  let v = Float32Array.from({length: nx * ny}, () => rand(-1, 1));
  const steps = 14;
  for (let step = 0; step < steps; step++) {
    const out = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = kernels[turn[j * nx + i]];
        let s = 0;
        let q = 0;
        for (let y = -M; y <= M; y++) {
          const row = clamp(j + y, 0, ny - 1) * nx;
          for (let x = -M; x <= M; x++, q++)
            s += k[q] * v[row + clamp(i + x, 0, nx - 1)];
        }
        // left unclipped the last time, so the stripes have rounded profiles a threshold can thin or fatten
        out[j * nx + i] = step < steps - 1 ? clamp(s * 5, -1, 1) : s * 1.3;
      }
    v = out;
  }
  return (px, py) => {
    const x = clamp((px - area.x) / cell + M, 0, nx - 1.001);
    const y = clamp((py - area.y) / cell + M, 0, ny - 1.001);
    const i = Math.floor(x);
    const j = Math.floor(y);
    const k = j * nx + i;
    const u = x - i;
    const top = v[k] + (v[k + 1] - v[k]) * u;
    const bot = v[k + nx] + (v[k + nx + 1] - v[k + nx]) * u;
    return top + (bot - top) * (y - j);
  };
}

// Which way stripes run: drifting about one direction, or mirrored either side of a spine and leaning into it.
function stripeDir({x, y, w, h}, wander) {
  const S = Math.min(w, h);
  const n = noise(S * rand(0.5, 0.9));
  if (chance(0.35)) {
    const upright = chance(0.5);
    const lean = rand(0.5, 0.9) * pick([-1, 1]);
    return (px, py) => {
      const t = upright ? (px - x) / w - 0.5 : (py - y) / h - 0.5;
      const side = Math.tanh(t * 9);
      return (
        (upright ? 0 : Math.PI / 2) + side * lean + n(px, py) * wander * 0.35
      );
    };
  }
  const base = pick([Math.PI / 2, Math.PI / 2, 0, rand(0, Math.PI)]);
  return (px, py) => base + n(px, py) * wander;
}

/* ---------- spots ---------- */

// Jittered seeds about `d` apart, and a lookup of the nearest two from any point: {a, b} are the distances and
// `s` the nearest seed. `rho` runs 0 at a seed to 1 on the border with the next.
function seeds(d, jitter, make = () => ({})) {
  const cache = new Map();
  const ox = rand(0, d);
  const oy = rand(0, d);
  const rowH = d * 0.866;
  const get = (i, j) => {
    const key = `${i},${j}`;
    let s = cache.get(key);
    if (!s) {
      s = {
        x: ox + (i + (j & 1 ? 0.5 : 0) + rand(-jitter, jitter)) * d,
        y: oy + (j + rand(-jitter, jitter)) * rowH,
        ...make(),
      };
      cache.set(key, s);
    }
    return s;
  };
  return (x, y) => {
    const j0 = Math.round((y - oy) / rowH);
    const i0 = Math.round((x - ox) / d);
    let a = Infinity;
    let b = Infinity;
    let near = null;
    for (let j = j0 - 2; j <= j0 + 2; j++)
      for (let i = i0 - 2; i <= i0 + 2; i++) {
        const s = get(i, j);
        const q = Math.hypot(s.x - x, s.y - y);
        if (q < a) {
          b = a;
          a = q;
          near = s;
        } else if (q < b) b = q;
      }
    return {a, b, s: near, rho: (2 * a) / (a + b)};
  };
}
// Push positions around by noise before looking them up, so nothing comes out geometric.
const wobble = (size, amt) => {
  const nx = noise(size);
  const ny = noise(size);
  return (x, y) => [x + nx(x, y) * amt, y + ny(x, y) * amt];
};

/* ---------- the skins ---------- */

// Each draws over an already painted ground. `S` is the size to scale markings by.
const SKINS = {
  zebra(skin) {
    const {S, area, mark} = skin;
    const period = S * rand(0.075, 0.15);
    const v = stripes(area, period, stripeDir(area, rand(0.7, 1.5)), 1);
    const n = noise(S * 0.4);
    paint(skin, mark, period / 9, (x, y) => v(x, y) + 0.1 + n(x, y) * 0.3);
  },

  // slimmer stripes that break off into points, some split open around a paler middle
  tiger(skin) {
    const {S, area, mark, mid} = skin;
    const period = S * rand(0.1, 0.17);
    const v = stripes(area, period, stripeDir(area, rand(0.4, 0.8)), 1.15);
    const n = noise(period * 1.3);
    const field = (x, y) => v(x, y) - 0.42 + n(x, y) * 0.95;
    paint(skin, mark, period / 10, field);
    if (chance(0.6))
      paint(skin, mid, period / 14, (x, y) => field(x, y) - 0.72, 0.5);
  },

  // rosettes: a dark ring broken into two to four pieces around a deeper patch of coat
  leopard(skin) {
    const {S, mark, mid} = skin;
    const d = S * rand(0.085, 0.14);
    const at = seeds(d, 0.3, () => ({solid: chance(0.16)}));
    const warp = wobble(d * 0.7, d * 0.22);
    const n = noise(d * 0.42);
    const look = (x, y) => at(...warp(x, y));
    const cell = d / 14;
    paint(skin, mid, cell, (x, y) => {
      const q = look(x, y);
      return q.s.solid ? -1 : 0.55 - q.rho;
    });
    paint(
      skin,
      mark,
      cell,
      (x, y) => {
        const q = look(x, y);
        return q.s.solid
          ? 0.36 - q.rho
          : 0.1 + n(x, y) * 0.4 - Math.abs(q.rho - 0.6);
      },
      0.2,
    );
  },

  // bigger, more angular rosettes, nearly closed, with specks inside
  jaguar(skin) {
    const {S, mark, mid} = skin;
    const d = S * rand(0.17, 0.26);
    const at = seeds(d, 0.26);
    const warp = wobble(d * 0.5, d * 0.14);
    const n = noise(d * 0.3);
    const look = (x, y) => at(...warp(x, y));
    const speck = seeds(d * 0.23, 0.3, () => ({
      r: chance(0.5) ? 0 : rand(0.6, 1),
    }));
    const cell = d / 24;
    paint(skin, mid, cell, (x, y) => 0.7 - look(x, y).rho);
    paint(
      skin,
      mark,
      cell,
      (x, y) => {
        const {rho} = look(x, y);
        const ring = 0.1 + n(x, y) * 0.19 - Math.abs(rho - 0.72);
        if (rho > 0.42) return ring;
        const p = speck(x, y);
        return Math.max(ring, p.s.r * 0.36 - p.a / (d * 0.23));
      },
      0.2,
    );
  },

  // plain spots, close and even, or larger and looser like a dalmatian's
  cheetah(skin) {
    const {S, mark} = skin;
    const loose = chance(0.4);
    const d = S * (loose ? rand(0.09, 0.15) : rand(0.045, 0.08));
    const at = seeds(d, loose ? 0.34 : 0.24, () => ({
      r: loose ? rand(0.1, 0.37) : rand(0.24, 0.36),
    }));
    const warp = wobble(d * 0.8, d * (loose ? 0.35 : 0.2));
    paint(skin, mark, d / 14, (x, y) => {
      const q = at(...warp(x, y));
      return q.s.r - q.a / d;
    });
  },

  // big close-set patches with narrow pale lines between, sometimes frayed toward the middle
  giraffe(skin) {
    const {S, mark, mid} = skin;
    const d = S * rand(0.15, 0.27);
    const at = seeds(d, 0.34);
    const warp = wobble(d * 0.5, d * rand(0.06, 0.2));
    const line = rand(0.09, 0.16);
    const field = (x, y) => {
      const q = at(...warp(x, y));
      return (q.b - q.a) / d - line;
    };
    paint(skin, mark, d / 22, field);
    if (chance(0.55)) {
      const n = noise(d * 0.16);
      paint(
        skin,
        mid,
        d / 26,
        (x, y) => field(x, y) - 0.34 + n(x, y) * 0.3,
        0.4,
      );
    }
  },

  // a few large rounded patches
  cow(skin) {
    const {S, mark} = skin;
    const size = S * rand(0.26, 0.42);
    const n = noise(size);
    const warp = wobble(size * 0.45, size * 0.2);
    const bias = rand(-0.08, 0.06);
    paint(skin, mark, S * 0.011, (x, y) => n(...warp(x, y)) + bias);
  },

  // rows of overlapping scales coloured to make a chain of diamonds or a netting of them
  snake(skin) {
    const {S, area, mark, mid, ground} = skin;
    const w = S * rand(0.024, 0.036);
    const h = w * rand(1.3, 1.7);
    const pw = w * 2 * ri(5, 8); // the diamond repeat, in whole scales
    const ph = h * ri(6, 10);
    const n = noise(w * 5);
    const tri = t => Math.abs((((t % 1) + 1) % 1) - 0.5) * 2; // 1…0…1 over a repeat
    const rim = rand(0.16, 0.26);
    const netted = chance(0.5);
    const cx = area.x + area.w / 2;
    const cy = area.y + area.h / 2;
    const colorAt = (x, y) => {
      const a = tri((x - cx) / pw + 0.5);
      const b = tri((y - cy) / ph + 0.5);
      let q = a + b + n(x, y) * 0.12;
      if (q > 1 && netted) q = 2 - q; // the same diamond again in the spaces between
      if (q < 0.26) return mark;
      if (q < 0.78 - rim) return mid;
      if (q < 0.78) return mark;
      return ground;
    };
    skin.svg.node('rect', {...box(area), fill: skin.seam}, skin.g);
    const bands = new Map();
    for (let j = -1; j * (h / 2) < area.h + h; j++)
      for (let i = -1; i * w < area.w + w; i++) {
        const x = area.x + (i + (j & 1 ? 0.5 : 0)) * w;
        const y = area.y + (j * h) / 2;
        const rx = w * 0.46;
        const ry = h * 0.46;
        // a rhombus with bowed sides
        const d = `M${f1(x)} ${f1(y - ry)}Q${f1(x + rx * 0.75)} ${f1(y - ry * 0.55)} ${f1(x + rx)} ${f1(y)}Q${f1(x + rx * 0.75)} ${f1(y + ry * 0.55)} ${f1(x)} ${f1(y + ry)}Q${f1(x - rx * 0.75)} ${f1(y + ry * 0.55)} ${f1(x - rx)} ${f1(y)}Q${f1(x - rx * 0.75)} ${f1(y - ry * 0.55)} ${f1(x)} ${f1(y - ry)}Z`;
        const key = `${Math.floor((x - area.x) / (w * 3))},${colorAt(x, y)}`;
        bands.set(key, (bands.get(key) ?? '') + d);
      }
    // thousands of scales, so one path per colour per narrow band, sweeping along the body
    const list = [...bands];
    rrange(
      0,
      list.length,
      i =>
        skin.svg.node(
          'path',
          {d: list[i][1], fill: list[i][0].split(',')[1]},
          skin.g,
        ),
      {order: 'forward'},
    );
  },
};

const box = ({x, y, w, h}) => ({
  x: f1(x),
  y: f1(y),
  width: f1(w),
  height: f1(h),
});
const lightness = c => hexToOklch(c)[0];

// ground, marking, and an in-between for the second tone. Markings are what make a coat, so they always stand
// well clear of the ground in lightness.
function coat(ground, others, ink) {
  const gap = c => Math.abs(lightness(c) - lightness(ground));
  const mark = shuffle(others).find(c => gap(c) >= 0.42) ?? ink;
  const mid =
    shuffle(others).find(
      c => labDist(c, mark) >= 0.2 && labDist(c, ground) >= 0.12,
    ) ?? mix(ground, mark, 0.4);
  return {ground, mark, mid, seam: mix(ground, ink, 0.75)};
}

export default function animalSkin() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();
  const names = Object.keys(SKINS);

  if (chance(0.85)) {
    const area = {x: 0, y: 0, w: W, h: H};
    SKINS[pick(names)]({
      svg,
      area,
      S,
      ...coat(ground, fg, ink),
    });
    return;
  }

  // patchwork: side-by-side panels cut on a slant, a different animal in each
  const long = Math.max(W, H);
  const wide = W >= H;
  const n = ri(3, 5);
  const slant = rand(-0.18, 0.18) * Math.min(W, H);
  const cuts = range(n + 1, i =>
    i === 0
      ? -Math.abs(slant)
      : i === n
        ? long + Math.abs(slant)
        : ((i + rand(-0.15, 0.15)) * long) / n,
  );
  const animals = shuffle(names);
  const defs = svg.node('defs', {});
  const uid = `as${Math.random().toString(36).slice(2)}`;
  const grounds = shuffle([ground, ...fg]);
  range(n, i => {
    const [a, b] = [cuts[i], cuts[i + 1]];
    const k = Math.abs(slant);
    const pts = [
      [a - slant, 0],
      [b - slant, 0],
      [b + slant, 1],
      [a + slant, 1],
    ].map(([p, q]) => (wide ? `${f1(p)},${q * H}` : `${q * W},${f1(p)}`));
    const clip = svg.node('clipPath', {id: `${uid}${i}`}, defs);
    clip.innerHTML = `<polygon points="${pts.join(' ')}"/>`;
    const g = svg.node('g', {'clip-path': `url(#${uid}${i})`});
    const area = wide
      ? {x: a - k, y: 0, w: b - a + 2 * k, h: H}
      : {x: 0, y: a - k, w: W, h: b - a + 2 * k};
    const base = grounds[i % grounds.length];
    const others = [ground, ...fg].filter(c => c !== base);
    const contrast = lightness(base) < 0.55 ? '#ffffff' : '#000000';
    const skin = coat(base, others, mix(base, contrast, 0.82));
    svg.node('rect', {...box(area), fill: base}, g);
    SKINS[animals[i]]({svg, g, area, S: S * 0.8, ...skin});
  });
}
