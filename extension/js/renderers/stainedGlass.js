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
  range,
  svgRoot,
  labDist,
  hexToOklch,
  oklchToHex,
} from '../utils.js';
// Stained glass: a rose window, a row of Gothic lancets, a straight-lined Prairie window, or a sunrise.
//
// Every pane is a path filled with glass and outlined in lead, painted back to front, so a medallion simply goes on
// top of the lattice behind it and its lead covers the cut edges. Each is drawn twice, unlit and then lit: the window
// starts out dark and the light spreads across it.

const TAU = Math.PI * 2;
const NS = 'http://www.w3.org/2000/svg';
const f = v => v.toFixed(1);
const poly = pts => `M${pts.map(p => p.map(f).join(' ')).join('L')}Z`;
const circle = (x, y, r) =>
  `M${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x - r)} ${f(y)}Z`;
const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
const at = (...a) =>
  polar(...a)
    .map(f)
    .join(' ');

function add(parent, tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.append(e);
  return e;
}

/* ---------- glass ---------- */

// The palette as glass: nothing so dark that no light would come through, and enough colors to go round.
function glassColors() {
  const lit = c => {
    const [L, C, H] = hexToOklch(c);
    return oklchToHex(clamp(L, 0.45, 0.88), C, H);
  };
  const out = [];
  const take = c => {
    if (out.every(o => labDist(o, c) >= 0.09)) out.push(c);
  };
  for (const c of shuffle([ctx.P.accent, ...ctx.P.colors])) take(lit(c));
  for (const c of [...out]) {
    if (out.length >= 4) break;
    const [L, C, H] = hexToOklch(c);
    take(oklchToHex(L > 0.66 ? L - 0.22 : L + 0.22, C, H));
  }
  return out;
}

// Returns pane(d, color, x, y, parent), where x, y is about where the pane is.
//
// There can be over a thousand panes, too many to animate one by one, so those that light up together share a group.
// That would let a pane end up over one drawn after it, so call pane.layer() before drawing on top of what is there.
// Panes at the same x, y always light together, and so can be stacked without it.
function glazier(svg, lead, width, light) {
  const defs = add(svg, 'defs', {});
  const uid = `gl${((Math.random() * 1e9) | 0).toString(36)}`;
  const sheets = new Map();
  // Handmade glass is uneven: each color comes in a few sheets, lighter at one side than the other
  const sheet = color => {
    const key = `${color}${ri(0, 4)}`;
    if (!sheets.has(key)) {
      const id = `${uid}${sheets.size}`;
      sheets.set(key, id);
      const a = rand(0, TAU);
      const [dx, dy] = [Math.cos(a) / 2, Math.sin(a) / 2];
      const g = add(defs, 'linearGradient', {
        id,
        x1: (0.5 - dx).toFixed(2),
        y1: (0.5 - dy).toFixed(2),
        x2: (0.5 + dx).toFixed(2),
        y2: (0.5 + dy).toFixed(2),
      });
      add(g, 'stop', {
        offset: 0,
        'stop-color': mix(color, '#ffffff', rand(0.08, 0.34)),
      });
      add(g, 'stop', {
        offset: 1,
        'stop-color': mix(color, '#000000', rand(0, 0.2)),
      });
    }
    return `url(#${sheets.get(key)})`;
  };
  const far = Math.max(
    ...[
      [0, 0],
      [ctx.W, 0],
      [0, ctx.H],
      [ctx.W, ctx.H],
    ].map(([x, y]) => Math.hypot(x - light[0], y - light[1])),
  );
  let layer = null;
  const pane = (d, color, x, y, parent = svg) => {
    if (layer?.parent !== parent) {
      const g = add(parent, 'g', {
        stroke: lead,
        'stroke-width': f(width),
        'stroke-linejoin': 'round',
      });
      layer = {parent, g, unlit: add(g, 'g', {}), lit: new Map()};
    }
    add(layer.unlit, 'path', {d, fill: mix(color, lead, 0.82)});
    const t = Math.min(1, Math.hypot(x - light[0], y - light[1]) / far);
    const flicker = Math.abs(Math.sin(x * 12.99 + y * 78.23) * 437.58) % 1;
    const when = (0.1 + t * 0.9 + flicker * 0.3).toFixed(1);
    if (!layer.lit.has(when)) {
      const g = add(layer.g, 'g', {});
      g.style.setProperty('--t0', 'none');
      g.style.setProperty('--t1', 'none');
      g.style.animation = `fin .6s ease ${when}s both`;
      layer.lit.set(when, g);
    }
    add(layer.lit.get(when), 'path', {d, fill: sheet(color)});
  };
  pane.layer = () => (layer = null);
  return pane;
}

// a lattice of diamonds, mostly pale, over a box
function quarries(pane, [x0, y0, x1, y1], w, colors, parent) {
  pane.layer();
  const h = w * 1.45;
  const [main, other, accent] = colors;
  for (let j = 0; j * (h / 2) < y1 - y0 + h; j++)
    for (let i = 0; i * w < x1 - x0 + w; i++) {
      const x = x0 + (i + (j % 2 ? 0.5 : 0)) * w;
      const y = y0 + (j * h) / 2;
      const c = chance(0.09) ? accent : j % 4 < 2 ? main : other;
      pane(
        poly([
          [x, y - h / 2],
          [x + w / 2, y],
          [x, y + h / 2],
          [x - w / 2, y],
        ]),
        c,
        x,
        y,
        parent,
      );
    }
}
const pale = (c, t = 0.6) => mix(c, '#ffffff', t);

/* ---------- roundels ---------- */

// One ring of a rose: n panes between two radii, with something set in each. `turn` offsets it by half a pane.
function ring(pane, [x, y], r0, r1, n, kind, [a, b, c, d], turn, parent) {
  const step = TAU / n;
  const start = -Math.PI / 2 - (turn ? 0 : step / 2);
  const mid = (r0 + r1) / 2;
  pane.layer();
  for (let i = 0; i < n; i++) {
    const [p, q] = [start + i * step, start + (i + 1) * step];
    pane(
      `M${at(x, y, r0, p)}L${at(x, y, r1, p)}A${f(r1)} ${f(r1)} 0 0 1 ${at(x, y, r1, q)}L${at(x, y, r0, q)}A${f(r0)} ${f(r0)} 0 0 0 ${at(x, y, r0, p)}Z`,
      i % 2 && n % 2 === 0 ? b : a,
      ...polar(x, y, mid, (p + q) / 2),
      parent,
    );
  }
  pane.layer();
  for (let i = 0; i < n; i++) {
    const m = start + (i + 0.5) * step;
    const [mx, my] = polar(x, y, mid, m);
    const half = Math.min((r1 - r0) / 2, mid * Math.sin(step / 2));
    if (kind === 'foils') {
      pane(circle(mx, my, half * 0.86), c, mx, my, parent);
      if (half > ctx.S * 0.02)
        pane(circle(mx, my, half * 0.42), d, mx, my, parent);
    } else if (kind === 'petals') {
      // pointed at both ends, widest two thirds of the way out
      const petal = (k0, k1, w) => {
        const s0 = r0 + (r1 - r0) * k0;
        const s1 = r0 + (r1 - r0) * k1;
        const wide = s0 + (s1 - s0) * 0.72;
        const g = step * w;
        return `M${at(x, y, s0, m)}Q${at(x, y, wide, m - g)} ${at(x, y, s1, m)}Q${at(x, y, wide, m + g)} ${at(x, y, s0, m)}Z`;
      };
      pane(petal(0, 1, 0.86), i % 2 && n % 2 === 0 ? d : c, mx, my, parent);
      if (half > ctx.S * 0.03) pane(petal(0.25, 0.85, 0.42), a, mx, my, parent);
    } else if (kind === 'lozenges') {
      const g = step * 0.36;
      pane(
        poly([
          polar(x, y, r1 - half * 0.15, m),
          polar(x, y, mid, m + g),
          polar(x, y, r0 + half * 0.15, m),
          polar(x, y, mid, m - g),
        ]),
        c,
        mx,
        my,
        parent,
      );
    }
  }
}

function roundel(pane, o, R, n, colors, rings, parent) {
  const [x, y] = o;
  // radii, thinner toward the rim and split unevenly
  const w = range(rings, i => (i === 0 ? 0.45 : rand(0.8, 1.6)));
  const total = w.reduce((s, q) => s + q, 0) + 0.9;
  let r = R;
  let last = '';
  w.forEach((q, i) => {
    const inner = r - (q / total) * R;
    const kind =
      i === 0
        ? 'plain'
        : pick(
            ['foils', 'petals', 'petals', 'lozenges'].filter(k => k !== last),
          );
    last = kind;
    const count = i === 0 ? n * 2 : i === rings - 1 && n > 8 ? n / 2 : n;
    // the colors move round from ring to ring
    const cs = range(4, k => colors[(k + i) % colors.length]);
    ring(pane, o, inner, r, count, kind, cs, chance(0.5), parent);
    r = inner;
  });
  pane.layer();
  pane(circle(x, y, r), colors[rings % colors.length], x, y, parent);
  if (r > ctx.S * 0.02)
    pane(
      circle(x, y, r * 0.5),
      colors[(rings + 1) % colors.length],
      x,
      y,
      parent,
    );
}

/* ---------- windows ---------- */

const WINDOWS = {
  rose({W, H, S, colors, glaze}) {
    // whole, or too big for the canvas
    const whole = chance(0.55);
    const o = whole
      ? [W / 2, H / 2]
      : [W * pick([0.5, 0.25, 0.75]), H * pick([0.5, 1, 0])];
    const R = whole ? S * 0.47 : S * rand(0.75, 1);
    const pane = glaze(o);
    const [a, b, c] = shuffle(colors);
    if (chance(0.5))
      quarries(pane, [0, 0, W, H], S * rand(0.07, 0.11), [
        pale(a, 0.5),
        pale(a, 0.68),
        b,
      ]);
    else {
      // rays out to the corners
      const n = 2 * ri(12, 20);
      const far = W + H;
      const breaks = [R * 0.97, R * rand(1.2, 1.35), R * rand(1.6, 1.8), far];
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 3; j++) {
          const [p, q] = [(i * TAU) / n, ((i + 1) * TAU) / n];
          const m = polar(
            ...o,
            (breaks[j] + Math.min(breaks[j + 1], S)) / 2,
            p,
          );
          pane(
            poly([
              polar(...o, breaks[j], p),
              polar(...o, breaks[j + 1], p),
              polar(...o, breaks[j + 1], q),
              polar(...o, breaks[j], q),
            ]),
            [a, b, c][(i + j) % 2 ? 2 : j % 2],
            ...m,
          );
        }
    }
    roundel(
      pane,
      o,
      R,
      pick([8, 10, 12, 16]),
      shuffle(colors),
      whole ? ri(3, 4) : ri(4, 5),
    );
  },

  lancets({W, H, S, svg, colors, glaze, uid}) {
    const n = Math.max(2, Math.round(W / (S * rand(0.34, 0.58))));
    const gap = S * rand(0.03, 0.05);
    const w = (W - gap * (n + 1)) / n;
    const pane = glaze([W / 2, -H * 0.1], 0.7);
    const [a, b, c, d] = range(4, i => shuffle(colors)[i % colors.length]);
    const border = w * rand(0.07, 0.1);
    const size = w / ri(4, 6);
    const rings = w > S * 0.38 ? 3 : 2;
    const count = pick([6, 8]);
    const order = shuffle(colors);
    // windows step up to the middle, or are all one height
    const stepped = chance(0.5);
    const defs = add(svg, 'defs', {});
    const arch = (x, top, width, foot) => {
      // struck from the opposite springing point, which makes the usual equilateral arch
      const spring = top + width * 0.866;
      return `M${f(x)} ${f(foot)}V${f(spring)}A${f(width)} ${f(width)} 0 0 1 ${f(x + width / 2)} ${f(top)}A${f(width)} ${f(width)} 0 0 1 ${f(x + width)} ${f(spring)}V${f(foot)}Z`;
    };
    for (let i = 0; i < n; i++) {
      const x = gap + i * (w + gap);
      const off = Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2);
      const top = gap + (stepped ? off * H * 0.16 : 0);
      const foot = H - gap;
      const clip = (id, d) => {
        add(add(defs, 'clipPath', {id: `${uid}${id}${i}`}), 'path', {d});
        return add(svg, 'g', {'clip-path': `url(#${uid}${id}${i})`});
      };
      // the border: strips right across, all but their ends hidden by what goes on top
      const outer = clip('o', arch(x, top, w, foot));
      const tall = (foot - top) / Math.round((foot - top) / (border * 1.7));
      for (let j = 0; top + (j + 0.5) * tall < foot; j++) {
        const y = top + j * tall;
        for (const s of [0, 1])
          pane(
            `M${f(x + (s * w) / 2)} ${f(y)}h${f(w / 2)}v${f(tall)}h${f(-w / 2)}Z`,
            (j + s) % 2 ? a : b,
            x + s * w,
            y,
            outer,
          );
      }
      const [ix, iw, it, ib] = [
        x + border,
        w - 2 * border,
        top + border * 1.5,
        foot - border,
      ];
      const shape = arch(ix, it, iw, ib);
      const inner = clip('i', shape);
      quarries(
        pane,
        [ix, it, ix + iw, ib],
        size,
        [pale(c, 0.45), pale(c, 0.65), d],
        inner,
      );
      const r = iw * 0.42;
      const from = it + iw * 0.7;
      const room = ib - from - r * 0.15;
      const m = Math.max(1, Math.floor(room / (2.1 * r)));
      for (let j = 0; j < m; j++) {
        const y = from + (room * (j + 0.5)) / m;
        const o = [ix + iw / 2, y];
        // every other one the other way about
        const cs = (i + j) % 2 ? order : [...order].reverse();
        roundel(pane, o, r, count, cs, rings, inner);
      }
      add(svg, 'path', {
        d: shape,
        fill: 'none',
        stroke: ctx.root.style.background,
        'stroke-width': f(S * 0.009),
      });
    }
  },

  // clear glass ruled with straight lines, and small bright pieces in stacked chevrons
  prairie({W, H, S, colors, glaze}) {
    const n = Math.max(1, Math.round(W / (S * rand(0.45, 0.8))));
    const m = W / n;
    const pane = glaze([W / 2, H]);
    const clear = pale(pick(colors), 0.8);
    const cs = shuffle(colors);
    const tint = pale(cs[0], 0.45);
    const rect = (x, y, w, h, c) =>
      pane(
        `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`,
        c,
        x + w / 2,
        y + h / 2,
      );
    const u = m / 24;
    const rows = [0, rand(0.05, 0.09), rand(0.5, 0.62), rand(0.86, 0.91), 1];
    const cols = [0, 2, 3, 7, 8.5, 15.5, 17, 21, 22, 24];
    const stacks = [
      [12, ri(6, 9), 3.5, rand(0.12, 0.16)],
      [5, ri(3, 5), 2, rand(0.2, 0.3)],
      [19, 0, 2, 0],
    ];
    stacks[2] = [19, ...stacks[1].slice(1)];
    for (let i = 0; i < n; i++) {
      const x0 = i * m;
      pane.layer();
      for (let r = 0; r < 4; r++)
        for (let k = 0; k < cols.length - 1; k++) {
          const narrow = cols[k + 1] - cols[k] <= 1.5;
          const c = narrow
            ? r % 2
              ? tint
              : cs[1 % cs.length]
            : r === 0 || r === 3
              ? tint
              : clear;
          rect(
            x0 + cols[k] * u,
            rows[r] * H,
            (cols[k + 1] - cols[k]) * u,
            (rows[r + 1] - rows[r]) * H,
            c,
          );
        }
      for (const [cx, count, half, top] of stacks) {
        pane.layer();
        const x = x0 + cx * u;
        const w = half * u;
        const h = Math.min(w * 0.75, (H * (rows[2] - top)) / (count + 1));
        for (let k = 0; k < count; k++) {
          const y = top * H + k * h;
          const c = cs[k % cs.length];
          for (const s of [-1, 1])
            pane(
              poly([
                [x, y + w * 0.7],
                [x + s * w, y],
                [x + s * w, y + h * 0.8],
                [x, y + w * 0.7 + h * 0.8],
              ]),
              k % 3 === 2 ? clear : c,
              x,
              y,
            );
        }
        // the stem, down to a square at the bottom
        const y = top * H + count * h + w * 0.7 - h * 0.2;
        const end = rows[3] * H;
        pane.layer();
        rect(x - u * 0.35, y, u * 0.7, end - y, cs[2 % cs.length]);
        const q = half * 0.32 * u;
        pane.layer();
        for (let k = 0; k < 3; k++) {
          const yy = end - (k * 2.6 + 1.4) * q * 1.3;
          pane(
            poly([
              [x, yy - q * 1.5],
              [x + q * 1.5, yy],
              [x, yy + q * 1.5],
              [x - q * 1.5, yy],
            ]),
            cs[k % cs.length],
            x,
            yy,
          );
        }
      }
    }
  },

  sunrise({W, H, S, colors, glaze}) {
    const sun = [W * pick([0.3, 0.5, 0.7]), H * rand(0.4, 0.58)];
    const pane = glaze(sun);
    const R = S * rand(0.1, 0.17);
    const [glow, ...rest] = [...colors].sort(
      (a, b) => hexToOklch(b)[0] - hexToOklch(a)[0],
    );
    const sky = shuffle(rest).slice(0, 2);
    const stops = [pale(glow, 0.35), glow, ...sky];
    const tone = t => {
      const k = clamp(t, 0, 0.999) * (stops.length - 1);
      return mix(stops[Math.floor(k)], stops[Math.floor(k) + 1], k % 1);
    };
    // rays, broken into panes at uneven distances
    const n = ri(16, 26);
    const far = Math.hypot(W, H);
    const angles = range(n, i => ((i + rand(-0.22, 0.22)) / n) * TAU);
    for (let i = 0; i < n; i++) {
      const [p, q] = [angles[i], i === n - 1 ? angles[0] + TAU : angles[i + 1]];
      let r = R * 0.9;
      while (r < far) {
        const next = r + S * rand(0.1, 0.26);
        const o = polar(...sun, (r + next) / 2, (p + q) / 2);
        if (
          o[0] > -S * 0.2 &&
          o[0] < W + S * 0.2 &&
          o[1] > -S * 0.2 &&
          o[1] < H
        )
          pane(
            poly([
              polar(...sun, r, p),
              polar(...sun, next, p),
              polar(...sun, next, q),
              polar(...sun, r, q),
            ]),
            tone((r - R) / (far * 0.62) + rand(-0.1, 0.1)),
            ...o,
          );
        r = next;
      }
    }
    pane.layer();
    pane(circle(...sun, R), pale(glow, 0.55), ...sun);
    // hills, each cut into pieces and banded along its slope
    const layers = ri(3, 4);
    const land = shuffle(colors.filter(c => c !== glow));
    for (let l = 0; l < layers; l++) {
      const base =
        sun[1] + R * 0.35 + ((H - sun[1] - R * 0.35) * l) / (layers - 0.3);
      const amp = S * rand(0.04, 0.09);
      const [k, ph] = [(rand(0.7, 1.6) * TAU) / W, rand(0, TAU)];
      const top = x =>
        base + amp * (Math.sin(x * k + ph) + 0.4 * Math.sin(x * k * 2.3 + ph));
      const color = mix(
        land[l % land.length],
        '#000000',
        0.05 + (0.25 * l) / layers,
      );
      const bands = ri(2, 3);
      const thick = (H / layers) * 0.42;
      for (let b = 0; b < bands; b++) {
        pane.layer();
        const cuts = [-S * 0.1];
        while (cuts.at(-1) < W + S * 0.1)
          cuts.push(cuts.at(-1) + S * rand(0.16, 0.42));
        const lean = S * rand(-0.12, 0.12);
        for (let i = 0; i < cuts.length - 1; i++) {
          const [p, q] = [cuts[i], cuts[i + 1]];
          const edge = range(9, j => {
            const x = p + ((q - p) * j) / 8;
            return [x, top(x) + b * thick];
          });
          pane(
            poly([...edge, [q + lean, H + S * 0.1], [p + lean, H + S * 0.1]]),
            mix(color, b % 2 ? '#ffffff' : '#000000', rand(0, 0.16)),
            (p + q) / 2,
            base + b * thick,
          );
        }
      }
    }
  },
};

export default function stainedGlass() {
  const {W, H, S} = ctx;
  const colors = glassColors();
  // lead is near black, with a trace of the palette in it
  const lead = mix('#0b0b0e', pick(colors), 0.07);
  ctx.root.style.background = lead;
  const svg = svgRoot();
  const width = S * rand(0.005, 0.0085);
  const kind = wpick([
    ['rose', 1.2],
    ['lancets', 1],
    ['prairie', 0.8],
    ['sunrise', 1],
  ]);
  WINDOWS[kind]({
    W,
    H,
    S,
    svg,
    colors,
    uid: `sw${((Math.random() * 1e9) | 0).toString(36)}`,
    // `fine` thins the lead, for windows made of small pieces
    glaze: (light, fine = 1) => glazier(svg, lead, width * fine, light),
  });
}
