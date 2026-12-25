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
  hexToOklch,
  groundScheme,
} from '../utils.js';
import {noise, trace, areaOf, loopD} from '../fields.js';
// Topographic: contours of a made-up landscape. The land is a height for every point; each contour is traced at one
// height, and is drawn as a line on a map, as the edge of a flat band of color, as a sheet of cut paper, or lit from
// one corner so that the bands look like terraces.

const f = v => v.toFixed(1);
const lerp = (a, b, t) => a + (b - a) * t;
const lightness = c => hexToOklch(c)[0];

/* ---------- landscapes ---------- */

// Noise with finer noise on top, pushed about a little so the hills aren't round.
function rough(size, detail) {
  const layers = [1, 0.45, 0.2].map((k, i) => [
    k * (i ? detail : 1),
    noise(size / 2.1 ** i),
  ]);
  const [px, py] = [noise(size * 0.8), noise(size * 0.8)];
  return (x, y) => {
    const a = x + px(x, y) * size * 0.25;
    const b = y + py(x, y) * size * 0.25;
    return layers.reduce((t, [k, n]) => t + k * n(a, b), 0);
  };
}

const LANDS = {
  hills({S}) {
    return rough(S * rand(0.45, 0.85), rand(0.3, 0.9));
  },
  // sharp crests with valleys between
  ridges({S}) {
    const n = rough(S * rand(0.6, 0.95), rand(0.25, 0.6));
    const h = noise(S * 0.9);
    return (x, y) => 1 - Math.abs(n(x, y)) * 2 + h(x, y) * 0.5;
  },
  // one or two mountains, off center
  peaks({W, H, S}) {
    const n = rough(S * 0.4, 0.8);
    const tops = range(ri(1, 3), i => {
      const a = rand(0, Math.PI);
      return {
        x: W * rand(0.15, 0.85),
        y: H * rand(0.2, 0.8),
        r: S * (i ? rand(0.25, 0.4) : rand(0.45, 0.65)),
        k: i ? rand(0.4, 0.8) : 1,
        c: Math.cos(a),
        s: Math.sin(a),
        long: rand(1, 1.8),
      };
    });
    return (x, y) => {
      let t = n(x, y) * 0.16;
      for (const {x: tx, y: ty, r, k, c, s, long} of tops) {
        const u = ((x - tx) * c + (y - ty) * s) / long;
        const v = (y - ty) * c - (x - tx) * s;
        t += k * Math.exp(-Math.hypot(u, v) / r);
      }
      return t;
    };
  },
  // land in the middle, falling away to sea on every side
  island({W, H, S}) {
    const n = rough(S * rand(0.35, 0.55), 0.9);
    return (x, y) => {
      const d = Math.hypot((x / W - 0.5) * 2, (y / H - 0.5) * 2);
      return n(x, y) * 0.7 - d ** 2;
    };
  },
};

/* ---------- drawing ---------- */

function rise(e, from, delay, dur = 0.6) {
  e.style.setProperty('--t0', from);
  e.style.setProperty('--t1', 'none');
  e.style.animation = `fin ${dur}s cubic-bezier(.2,.8,.3,1) ${delay.toFixed(3)}s both`;
}

const NS = 'http://www.w3.org/2000/svg';
function add(parent, tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.append(e);
  return e;
}

// n colors from low ground to high
function ramp(n, {ground, fg, ink}) {
  const kind = wpick([
    ['blend', 1.3],
    ['steps', 0.9],
    ['alternate', 0.7],
  ]);
  // in order of lightness, either way up, so height reads as light or dark
  const stops = shuffle(fg).slice(0, ri(2, 3));
  if (stops.length < 3) stops.push(chance(0.5) ? ink : ground);
  const spread = () => {
    stops.sort((a, b) => lightness(a) - lightness(b));
    return labDist(stops[0], stops.at(-1));
  };
  // too alike to tell the bands apart: add whichever extreme is further off
  if (spread() < 0.4) {
    const off = c => labDist(c, stops[0]) + labDist(c, stops.at(-1));
    stops.push(off(ink) > off(ground) ? ink : ground);
    spread();
  }
  if (chance(0.5)) stops.reverse();
  if (kind === 'blend')
    return range(n, i => {
      const t = (i / (n - 1)) * (stops.length - 1);
      const j = Math.min(Math.floor(t), stops.length - 2);
      return mix(stops[j], stops[j + 1], t - j);
    });
  if (kind === 'steps') return range(n, i => stops[i % stops.length]);
  const a = stops[0];
  const b = stops.reduce((m, c) => (labDist(c, a) > labDist(m, a) ? c : m));
  return range(n, i => (i % 2 ? b : a));
}

const STYLES = {
  // flat bands, some with a line along every edge
  bands({svg, levels, colors, S}) {
    const line = chance(0.45) ? pick([0.35, 0.6]) : 0;
    levels.forEach(({d}, i) => {
      const c = colors[i + 1];
      rise(
        add(svg, 'path', {
          d,
          fill: c,
          ...(line && {
            stroke: mix(c, lum(c) > 0.4 ? '#000000' : '#ffffff', line),
            'stroke-width': f(Math.max(1, S * 0.0018)),
          }),
        }),
        `translateY(${f(S * 0.05)}px)`,
        (i / levels.length) * 0.9,
      );
    });
  },

  // sheets of paper stacked up, each throwing a shadow on the one below
  paper({svg, levels, colors, S}) {
    const drop = S * rand(0.007, 0.012);
    levels.forEach(({d}, i) => {
      const g = add(svg, 'g', {});
      // a few offset copies stand in for a blur, which would be redone on every frame of the reveal
      for (const k of [1, 0.66, 0.33])
        add(g, 'path', {
          d,
          fill: '#000000',
          opacity: '.13',
          transform: `translate(${f(drop * k * 0.7)} ${f(drop * k)})`,
        });
      add(g, 'path', {d, fill: colors[i + 1]});
      rise(
        g,
        `translate(${f(-S * 0.03)}px, ${f(-S * 0.08)}px)`,
        (i / levels.length) * 1,
      );
    });
  },

  // Tanaka's method: contours white on the side facing the light and black on the side away from it, and thicker the
  // more squarely they face, which makes the bands look like steps
  lit({svg, levels, colors, S}) {
    const a = pick([-0.75, -0.25]) * Math.PI;
    const [lx, ly] = [Math.cos(a), Math.sin(a)];
    const most = S * rand(0.006, 0.01);
    const STEPS = 5;
    levels.forEach(({d, loops}, i) => {
      const g = add(svg, 'g', {});
      add(g, 'path', {d, fill: colors[i + 1]});
      const runs = new Map();
      for (const pts of loops) {
        let last = null;
        for (let j = 0; j <= pts.length; j++) {
          const p = pts[j % pts.length];
          const q = pts[(j + 1) % pts.length];
          const r = pts[(j + 2) % pts.length];
          const [dx, dy] = [r[0] - p[0], r[1] - p[1]];
          // loops run with the higher ground on their left, so this is how far the slope faces the light
          const face = (-dy * lx + dx * ly) / (Math.hypot(dx, dy) || 1);
          const key = Math.round(face * STEPS);
          const from = `${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
          const to = `Q${f(q[0])} ${f(q[1])} ${f((q[0] + r[0]) / 2)} ${f((q[1] + r[1]) / 2)}`;
          if (key)
            runs.set(
              key,
              (runs.get(key) ?? '') + (key === last ? to : `M${from}${to}`),
            );
          last = key;
        }
      }
      for (const [key, path] of runs)
        add(g, 'path', {
          d: path,
          fill: 'none',
          stroke: key > 0 ? '#ffffff' : '#000000',
          'stroke-opacity': key > 0 ? '.8' : '.6',
          'stroke-width': f((most * Math.abs(key)) / STEPS),
          'stroke-linecap': 'round',
        });
      rise(g, `translateY(${f(S * 0.05)}px)`, (i / levels.length) * 0.9);
    });
  },

  // a surveyor's map: lines only, every fifth one heavier and marked with its height
  map({svg, levels, ground, fg, ink, S, W, H, height}) {
    const far = c => Math.abs(lightness(c) - lightness(ground));
    const line = shuffle(fg).find(c => far(c) >= 0.3) ?? ink;
    const heavy = chance(0.5) ? ink : line;
    const thin = Math.max(1, S * 0.0018);
    const step = pick([10, 20, 25, 50]);
    const base = step * 5 * ri(1, 20);
    const size = S * 0.022;
    const phase = ri(0, 4);
    const names = [];
    // Text with a rim in the paper's color, to break the lines behind it. The rim is a second copy underneath, since
    // `paint-order` isn't reliable. The outer group places it: the reveal animates `transform`, which would override
    // one on the group being revealed.
    const text = (x, y, turn, s, fill, rim, weight) => {
      const place = add(svg, 'g', {
        transform: `translate(${f(x)} ${f(y)}) rotate(${f(turn)})`,
      });
      const g = add(place, 'g', {
        'font-family': 'system-ui, sans-serif',
        'font-size': f(size),
        'font-weight': weight,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
      });
      add(g, 'text', {
        fill: ground,
        stroke: ground,
        'stroke-width': f(size * rim),
        'stroke-linejoin': 'round',
      }).textContent = s;
      add(g, 'text', {fill}).textContent = s;
      rise(g, 'none', 1.2);
    };

    // a grid of small crosses
    if (chance(0.5)) {
      const every = S * rand(0.16, 0.26);
      const k = size * 0.4;
      let d = '';
      for (let x = every / 2; x < W; x += every)
        for (let y = every / 2; y < H; y += every)
          d += `M${f(x - k)} ${f(y)}h${f(2 * k)}M${f(x)} ${f(y - k)}v${f(2 * k)}`;
      rise(
        add(svg, 'path', {
          d,
          fill: 'none',
          stroke: mix(ground, ink, 0.45),
          'stroke-width': f(thin),
        }),
        'none',
        0,
      );
    }

    levels.forEach(({loops}, i) => {
      const index = i % 5 === phase;
      ctx.cellDelay = (i / levels.length) * 0.8;
      for (const pts of loops)
        svg.node('path', {
          d: loopD(pts),
          fill: 'none',
          stroke: index ? heavy : line,
          'stroke-width': f(index ? thin * 2.4 : thin),
        });
      ctx.cellDelay = undefined;
      if (!index) return;
      // number the longest line, in the straightest stretch that is clear of the edges and the other numbers
      const pts = loops.reduce((m, l) => (l.length > m.length ? l : m), []);
      const reach = 4;
      let best = null;
      for (let j = 0; j < pts.length; j += 3) {
        const [x, y] = pts[j];
        if (x < W * 0.06 || x > W * 0.94 || y < H * 0.08 || y > H * 0.92)
          continue;
        if (names.some(q => Math.hypot(q[0] - x, q[1] - y) < S * 0.13))
          continue;
        const p = pts[(j - reach + pts.length) % pts.length];
        const q = pts[(j + reach) % pts.length];
        const bend = Math.hypot((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - y);
        if (!best || bend < best.bend) best = {bend, x, y, p, q};
      }
      if (!best || pts.length < 40) return;
      const {x, y, p, q} = best;
      let a = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      if (a > 90) a -= 180;
      if (a < -90) a += 180;
      names.push([x, y]);
      text(x, y, a, base + (i - phase) * step, heavy, 0.6, 500);
    });

    // triangles on the summits
    const mark =
      shuffle(fg).find(c => labDist(c, line) >= 0.2 && far(c) >= 0.35) ?? ink;
    const cell = S / 24;
    const tops = [];
    for (let y = 2 * cell; y < H - 2 * cell; y += cell)
      for (let x = 2 * cell; x < W - 2 * cell; x += cell) {
        const h = height(x, y);
        const above = range(8, k => {
          const t = (k * Math.PI) / 4;
          return height(x + Math.cos(t) * cell, y + Math.sin(t) * cell);
        });
        if (above.every(o => o < h)) tops.push([h, x, y]);
      }
    tops.sort((p, q) => q[0] - p[0]);
    let left = ri(3, 6);
    for (const [h, x, y] of tops) {
      if (!left) break;
      if (names.some(q => Math.hypot(q[0] - x, q[1] - y) < S * 0.12)) continue;
      const i = levels.filter(l => l.h < h).length;
      if (i < levels.length * 0.5) break;
      names.push([x, y]);
      left--;
      const k = size * 0.55;
      rise(
        add(svg, 'path', {
          d: `M${f(x)} ${f(y - k)}L${f(x + k)} ${f(y + k * 0.75)}H${f(x - k)}Z`,
          fill: mark,
        }),
        `translateY(${f(-S * 0.05)}px)`,
        1.1,
      );
      const h2 = base + (i - 1 - phase) * step + ri(1, step - 1);
      text(x, y + size * 1.15, 0, h2, mark, 0.4, 600);
    }
  },
};

export default function topographic() {
  const {W, H, S} = ctx;
  const scheme = groundScheme();
  const svg = svgRoot();
  const style = wpick([
    ['bands', 1],
    ['paper', 1.1],
    ['lit', 1],
    ['map', 1.1],
  ]);
  const land = LANDS[pick(Object.keys(LANDS))]({W, H, S});

  // the height at every grid point, once, since every contour needs them all
  const cell = S / 120;
  // well past the edges, so that a band sliding into place doesn't show where it was cut off
  const m = S * 0.1;
  const nx = Math.ceil((W + 2 * m) / cell) + 5;
  const ny = Math.ceil((H + 2 * m) / cell) + 5;
  const grid = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      grid[j * nx + i] = land((i - 2) * cell - m, (j - 2) * cell - m);
  const height = (x, y) =>
    grid[
      clamp(Math.round((y + m) / cell) + 2, 0, ny - 1) * nx +
        clamp(Math.round((x + m) / cell) + 2, 0, nx - 1)
    ];

  // Contours at even heights, eased toward an even share of the canvas each: evenly spaced ones alone can crowd
  // together on one slope and leave the rest bare.
  const n = {
    bands: ri(6, 14),
    paper: ri(5, 10),
    lit: ri(8, 15),
    map: ri(16, 30),
  }[style];
  const sorted = Float32Array.from(grid).sort();
  const at = t => sorted[Math.round(t * (sorted.length - 1))];
  const [lo, hi] = [at(0.01), at(0.995)];
  const levels = range(n, i => {
    const t = (i + 1) / (n + 1);
    const h = lerp(lo + (hi - lo) * t, at(t), 0.4);
    const loops = trace(
      {x: -m, y: -m, w: W + 2 * m, h: H + 2 * m},
      cell,
      (x, y) => height(x, y) - h,
    ).filter(l => Math.abs(areaOf(l)) > (S * 0.015) ** 2);
    return {h, loops, d: loops.map(loopD).join('')};
  }).filter(l => l.loops.length);

  const colors = ramp(n + 1, scheme);
  if (style !== 'map') ctx.root.style.background = colors[0];
  STYLES[style]({svg, levels, colors, S, W, H, height, ...scheme});
}
