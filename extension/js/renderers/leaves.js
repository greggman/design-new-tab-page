import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  wpick,
  clamp,
  range,
  svgRoot,
  labDist,
  hexToOklch,
  groundScheme,
  overprintScheme,
  grid,
  rrange,
} from '../utils.js';
// Leaves: flat silhouettes of ONE kind of leaf, in three colours or fewer counting the ground. Each leaf is
// drawn one of three ways — solid, a thin outline, or solid with a pattern of tiny leaves of the same kind
// inside — and the whole composition uses one arrangement (see LAYOUTS).
//
// A leaf is a list of closed loops, a loop is a list of runs, and a run is a list of points joined by a smooth
// curve; runs meet at sharp corners. The outline style strokes the same path the solid style fills, so the stem
// is part of the blade's contour rather than a second shape overlapping it.

const SVGNS = 'http://www.w3.org/2000/svg';
const add = (parent, tag, attrs) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.appendChild(e);
  return e;
};
const f1 = v => v.toFixed(1);
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPt = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
const R = 100; // a leaf's own coordinates run about -R…R

/* ---------- outlines ---------- */

// Catmull-Rom through each run, as cubic beziers.
function pathD(loops, tf = p => p) {
  let d = '';
  for (const runs of loops) {
    runs.forEach((run, ri) => {
      const p = run.map(tf);
      if (!ri) d += `M${f1(p[0][0])} ${f1(p[0][1])}`;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i - 1] ?? p[i];
        const b = p[i];
        const c = p[i + 1];
        const e = p[i + 2] ?? c;
        d += `C${f1(b[0] + (c[0] - a[0]) / 6)} ${f1(b[1] + (c[1] - a[1]) / 6)} ${f1(c[0] - (e[0] - b[0]) / 6)} ${f1(c[1] - (e[1] - b[1]) / 6)} ${f1(c[0])} ${f1(c[1])}`;
      }
    });
    d += 'Z';
  }
  return d;
}

// Join two halves and a stem into one loop. `half()` returns the runs of the RIGHT half from the stem to the
// tip, stem at the origin and tip toward -y; it is called once per side so the two never quite mirror. It must
// start at x = w (half the stem's width) and end on x = 0.
function assemble(half, w, len) {
  const right = half();
  const left = half()
    .map(run => run.map(([x, y]) => [-x, y]).reverse())
    .reverse();
  // the sides roll their own tip/notch depth, so meet halfway
  const end = right.at(-1);
  const start = left[0];
  const m = lerpPt(end.at(-1), start[0], 0.5);
  end[end.length - 1] = m;
  start[0] = m;
  const bend = rand(0.08, 0.28) * len * pick([-1, 1]);
  const y0 = right[0][0][1];
  const c = t => [bend * t * t, y0 + len * t];
  const ts = [0, 0.35, 0.7, 1];
  const hw = t => w * (1 + 0.5 * t * t); // a stem flares a little where it left the twig
  const down = ts.map(t => [c(t)[0] - hw(t), c(t)[1]]);
  const up = ts.map(t => [c(t)[0] + hw(t), c(t)[1]]).reverse();
  return [...right, ...left, down, [down.at(-1), up[0]], up];
}

const SPECIES = {
  // a fan on a long stem, wavy along the top and split down the middle
  ginkgo(w) {
    const A = rand(1.2, 1.5);
    const split = rand(0.42, 0.75);
    const half = () => {
      const a = A + rand(-0.08, 0.08);
      const tip = [Math.sin(a) * 0.95, -Math.cos(a) * 0.95];
      const lift = rand(0.1, 0.16);
      const k = rand(9, 13);
      const ph = rand(0, 6);
      const side = [0.18, 0.42, 0.68, 0.9].map(t => [
        lerp(w, tip[0], t),
        tip[1] * t - lift * Math.sin(Math.PI * t ** 0.7),
      ]);
      const top = range(9, i => {
        const th = lerp(a * 0.97, 0.13, i / 8);
        const r = 1 + 0.018 * Math.sin(th * k + ph) - (i ? 0 : 0.03);
        return [Math.sin(th) * r, -Math.cos(th) * r];
      });
      return [
        [[w, 0], ...side, ...top, [0.055, -0.95], [0.02, -0.8], [0, -split]],
      ];
    };
    return [assemble(half, w, rand(0.7, 0.95))];
  },

  // five pointed lobes with a few teeth; every edge bows in slightly
  maple(w) {
    const half = () => {
      const j = (x, y) => [x + rand(-0.02, 0.02), y + rand(-0.02, 0.02)];
      const pts = [
        [w, 0],
        j(0.5, 0.1),
        j(0.42, -0.06),
        j(0.72, -0.2),
        j(0.92, -0.3),
        j(0.78, -0.42),
        j(0.93, -0.72),
        j(0.62, -0.66),
        j(0.52, -0.78),
        j(0.25, -0.55),
        j(0.33, -0.98),
        j(0.17, -0.96),
        [0, -1.32],
      ];
      return pts.slice(1).map((q, i) => {
        const p = pts[i];
        const m = lerpPt(p, q, 0.5);
        return [p, lerpPt(m, [0, -0.45], 0.05), q];
      });
    };
    return [assemble(half, w, rand(0.5, 0.65))];
  },

  // long, with round lobes that are widest past the middle
  oak(w) {
    const n = ri(3, 4);
    const half = () => {
      const run = [
        [w, 0],
        [0.07, -0.12],
      ];
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const y = -0.2 - 1.42 * ((i + rand(-0.05, 0.05)) / n);
        const h = 1.42 / n;
        const reach =
          (0.26 + 0.34 * Math.sin(Math.PI * u ** 1.15)) * rand(0.93, 1.07);
        run.push(
          [reach * 0.72, y - h * 0.18],
          [reach, y - h * 0.44],
          [reach * 0.86, y - h * 0.72],
          [0.13 + 0.07 * Math.sin(Math.PI * u), y - h * 0.86],
        );
      }
      run.push([0.17, -1.74], [0.11, -1.87], [0, -1.92]);
      return [run];
    };
    return [assemble(half, w, rand(0.3, 0.42))];
  },

  // a heart cut from the margin toward the midrib, with a few holes beside it
  monstera(w) {
    const holes = [];
    const n = ri(3, 4);
    const half = () => {
      const side = holes.length ? -1 : 1;
      const heart = [
        [w, 0],
        [0.16, 0.17],
        [0.42, 0.2],
        [0.68, 0.06],
        [0.83, -0.22],
        [0.82, -0.54],
        [0.68, -0.86],
        [0.46, -1.14],
        [0.22, -1.36],
        [0, -1.52],
      ];
      const at = t => {
        const s = clamp(t, 0, 1) * (heart.length - 1);
        const i = Math.min(heart.length - 2, Math.floor(s));
        const u = s - i;
        const [a, b, c, d] = [
          heart[i - 1] ?? heart[i],
          heart[i],
          heart[i + 1],
          heart[i + 2] ?? heart[i + 1],
        ];
        return [0, 1].map(
          k =>
            b[k] +
            0.5 *
              u *
              (c[k] -
                a[k] +
                u *
                  (2 * a[k] -
                    5 * b[k] +
                    4 * c[k] -
                    d[k] +
                    u * (3 * (b[k] - c[k]) + d[k] - a[k]))),
        );
      };
      const runs = [];
      let from = 0;
      const smooth = (t0, t1) =>
        range(9, i =>
          t0 + i * (t1 - t0) < 1e-6 ? heart[0] : at(lerp(t0, t1, i / 8)),
        );
      for (let i = 0; i < n; i++) {
        const t = lerp(0.45, 0.82, i / (n - 1)) + rand(-0.012, 0.012);
        const g = 0.02;
        const a = at(t - g);
        const b = at(t + g);
        runs.push(smooth(from, t - g));
        // the cut runs back down toward the stem, as the side veins do
        const m = lerpPt(a, b, 0.5);
        const deep = rand(0.22, 0.32) * (1 - 0.35 * (i / n));
        const q = [deep, m[1] + (m[0] - deep) * 0.32];
        const e = 0.028;
        runs.push([
          a,
          lerpPt(a, [q[0], q[1] + e], 0.6),
          [q[0] + 0.02, q[1] + e],
          [q[0] - 0.02, q[1]],
          [q[0] + 0.02, q[1] - e],
          lerpPt(b, [q[0], q[1] - e], 0.6),
          b,
        ]);
        from = t + g;
        if (i < n - 1) {
          const hx = side * 0.15;
          const hy = q[1] - 0.15;
          const o = range(8, k => {
            const th = (k / 8) * Math.PI * 2;
            const u = Math.cos(th) * 0.065;
            const v = Math.sin(th) * 0.026;
            return [hx + side * (u * 0.9 + v * 0.42), hy - u * 0.42 + v * 0.9];
          });
          holes.push([[...o, o[0]]]);
        }
      }
      runs.push(smooth(from, 1));
      return runs;
    };
    const body = assemble(half, w, rand(0.55, 0.75));
    return [body, ...holes];
  },
};

// One leaf, centred on its bounding box and scaled so the farther half-side is R. `w` is half the stem's width.
function makeLeaf(kind, w = 0.022) {
  const loops = SPECIES[kind](w);
  const all = loops.flat(2);
  const xs = all.map(p => p[0]);
  const ys = all.map(p => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const k = (2 * R) / Math.max(x1 - x0, y1 - y0);
  const out = loops.map(runs =>
    runs.map(run =>
      run.map(([x, y]) => [(x - (x0 + x1) / 2) * k, (y - (y0 + y1) / 2) * k]),
    ),
  );
  return {
    loops: out,
    d: pathD(out),
    hw: ((x1 - x0) / 2) * k,
    hh: ((y1 - y0) / 2) * k,
  };
}

/* ---------- drawing ---------- */

const lightness = c => hexToOklch(c)[0];

// Opaque colours: a ground and one or two others.
function flatColors() {
  const {ground, fg, ink} = groundScheme({minDist: 0.25});
  // The first colour has to carry thin outlines, which takes lightness contrast; the second only has to be
  // distinct from the other two.
  const main =
    shuffle(fg).find(c => Math.abs(lightness(c) - lightness(ground)) >= 0.32) ??
    ink;
  const second = shuffle(fg).find(
    c => labDist(c, main) >= 0.22 && labDist(c, ground) >= 0.25,
  );
  return {ground, cols: second && chance(0.75) ? [main, second] : [main]};
}

// Translucent inks on paper, blended the way Riso misprint does it. The `ground` handed to leaf() is the blend's
// neutral colour, which prints as nothing: whatever is underneath shows through an outline leaf, and through the
// tiny leaves inside a patterned one.
function inkColors(svg) {
  const {paper, mode, inks} = overprintScheme();
  // the sheet itself, so blending has something to land on
  add(svg, 'rect', {
    x: -20,
    y: -20,
    width: ctx.W + 40,
    height: ctx.H + 40,
    fill: paper,
  });
  // two inks, the one that can carry an outline first
  const gap = c => Math.abs(lightness(c) - lightness(paper));
  const cols = inks.sort((a, b) => gap(b) - gap(a)).slice(0, 2);
  return {
    ground: mode === 'multiply' ? '#ffffff' : '#000000',
    cols,
    blend: mode,
  };
}

// Everything a layout needs: the colours, a handful of leaf variants, and leaf() to draw one.
function studio(kind, blended) {
  const svg = svgRoot();
  const defs = add(svg, 'defs', {});
  const {ground, cols, blend} = blended ? inkColors(svg) : flatColors();
  const variants = range(5, () => makeLeaf(kind));
  const minis = range(4, () => makeLeaf(kind, 0.045).d); // sturdier stems, or they vanish at this size
  const lw = Math.max(1.2, ctx.S * rand(0.0018, 0.0034) * (blended ? 1.5 : 1));
  const patScale = rand(0.85, 1.2);
  const uid = `lv${Math.random().toString(36).slice(2)}`;
  const pats = new Map();

  // tiny leaves of colour `b` on colour `a`: a half-drop repeat in the leaf's own coordinates, so it turns
  // with the leaf. `p` is the spacing.
  const turns = pick([
    () => ri(0, 359),
    i => (i % 2) * 180,
    () => 0,
    i => (i % 2 ? 35 : -35),
  ]);
  const pattern = (a, b, p) => {
    const key = `${a}${b}${p}`;
    if (!pats.has(key)) {
      const id = `${uid}${pats.size}`;
      const pat = add(defs, 'pattern', {
        id,
        width: 2 * p,
        height: 2 * p,
        patternUnits: 'userSpaceOnUse',
      });
      add(pat, 'rect', {width: 2 * p, height: 2 * p, fill: a});
      const s = (p * 0.47) / R;
      minis.forEach((d, i) => {
        const row = i >> 1;
        const a0 = turns(i);
        const x = ((i % 2) + 0.5 + row * 0.5) * p;
        const y = (row + 0.5) * p;
        for (const dx of [0, -2 * p])
          add(pat, 'path', {
            d,
            fill: b,
            transform: `translate(${f1(x + dx)} ${f1(y)}) rotate(${a0}) scale(${s.toFixed(4)})`,
          });
      });
      pats.set(key, id);
    }
    return `url(#${pats.get(key)})`;
  };

  // `on` is the colour behind the leaf. `gap` puts a line of it round filled leaves, so overlapping leaves of
  // one colour stay separate.
  const leaf = (x, y, r, rot, style, {on = ground, col = 0, gap = 0} = {}) => {
    const v = pick(variants);
    const s = r / R;
    // each leaf turns and grows a little into place as it appears
    const t0 = `rotate(${f1(rand(-25, 25))}deg) scale(.8)`;
    const settle = e => e.style.setProperty('--t0', t0);
    const g = add(svg, 'g', {
      transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${(s * pick([-1, 1])).toFixed(4)} ${s.toFixed(4)})`,
    });
    const avail = on === ground ? cols : [ground, ...cols.slice(1)];
    // over a coloured tile the second colour may not stand out enough for a line
    const c = style === 'line' ? avail[0] : avail[col % avail.length];
    const attrs = {d: v.d, 'stroke-linejoin': 'round'};
    if (style === 'line')
      Object.assign(attrs, {fill: on, stroke: c, 'stroke-width': f1(lw / s)});
    else {
      attrs.fill = c;
      if (style === 'leafy' && r > 34) {
        const other = avail.find(o => o !== c);
        const b = other && chance(0.4) ? other : on;
        // spacing in leaf units: the same size on every leaf where it can be, but coarse enough on a big one that
        // the tiny leaves read as leaves, and fine enough on a small one that a few fit whole
        const p = Math.round(clamp((6 * ctx.S * patScale) / r, 40, 60) / 4);
        attrs.fill = pattern(c, b, p * 4);
      }
      // a rim of the leaf's own colour, or the tiny leaves bite pieces out of the silhouette and the stem
      const rim = attrs.fill === c ? 0 : lw * 1.6;
      if (rim) Object.assign(attrs, {stroke: c, 'stroke-width': f1(rim / s)});
      if (gap)
        settle(
          svg.node(
            'path',
            {
              d: v.d,
              fill: on,
              stroke: on,
              'stroke-width': f1((rim + gap) / s),
              'stroke-linejoin': 'round',
            },
            g,
          ),
        );
    }
    if (blend) g.style.mixBlendMode = blend;
    settle(svg.node('path', attrs, g));
  };
  return {kind, svg, ground, cols, variants, lw, leaf};
}

const STYLES = ['solid', 'line', 'leafy'];
// a style for each leaf, leaning differently from one composition to the next but always using all three
const styleMix = () => {
  const w = shuffle([1, 1.6, 2.4]);
  return () => wpick(STYLES.map((s, i) => [s, w[i]]));
};

/* ---------- arrangements ---------- */

// one leaf per cell, with the style and the direction each following a rule; sometimes on alternating tiles
function gridLayout(st) {
  const {W, H, S} = ctx;
  const {leaf, cols, ground, svg} = st;
  const c = S / rand(2.6, 6.5);
  const nx = Math.ceil(W / c);
  const ny = Math.ceil(H / c);
  const ox = (W - nx * c) / 2;
  const oy = (H - ny * c) / 2;
  const tiled = chance(0.45);
  const seq = shuffle(STYLES);
  const mixed = styleMix();
  const styleAt = pick([
    (i, j) => seq[(i + j) % 3],
    (i, j) => seq[(i + 2 * j) % 3],
    (i, j) => seq[j % 3],
    mixed,
    mixed,
  ]);
  const quarter = ri(0, 3);
  const turnAt = pick([
    () => 0,
    () => rand(-18, 18),
    (i, j) => ((i + j) % 2) * 180,
    (i, j) => ((i % 2) + (j % 2 ? 3 - 2 * (i % 2) : 0) + quarter) * 90,
    () => ri(0, 3) * 90,
    () => rand(0, 360),
  ]);
  grid(nx, ny, (i, j) => {
    const alt = tiled && (i + j) % 2 === 1;
    const x = ox + i * c;
    const y = oy + j * c;
    if (alt)
      svg.node('rect', {
        x: f1(x),
        y: f1(y),
        width: f1(c + 0.5),
        height: f1(c + 0.5),
        fill: cols[0],
      });
    leaf(x + c / 2, y + c / 2, c * 0.42, turnAt(i, j), styleAt(i, j), {
      on: alt ? cols[0] : ground,
      col: ri(0, 1),
    });
  });
}

// scattered without touching, big ones first and small ones filling in between
function tossLayout(st) {
  const {W, H, S} = ctx;
  const style = styleMix();
  const placed = [];
  const big = S * rand(0.13, 0.24);
  const small = big * rand(0.22, 0.5);
  for (let r = big; r >= small; r *= 0.86)
    for (let k = 0; k < 160; k++) {
      const x = rand(-r * 0.4, W + r * 0.4);
      const y = rand(-r * 0.4, H + r * 0.4);
      if (placed.every(q => Math.hypot(q.x - x, q.y - y) > (q.r + r) * 0.93))
        placed.push({x, y, r});
    }
  const order = shuffle(placed);
  rrange(0, order.length, i => {
    const {x, y, r} = order[i];
    st.leaf(x, y, r, rand(0, 360), style(), {col: ri(0, 1)});
  });
}

// a deep pile, edge to edge
function pileLayout(st) {
  const {W, H, S} = ctx;
  const style = styleMix();
  const r = S * rand(0.13, 0.26);
  const d = r * rand(0.8, 1.05);
  const spots = [];
  for (let j = -1; j * d * 0.87 < H + d; j++)
    for (let i = -1; i * d < W + d; i++)
      spots.push([
        (i + (j & 1) / 2 + rand(-0.25, 0.25)) * d,
        (j * 0.87 + rand(-0.25, 0.25)) * d,
      ]);
  const order = shuffle(spots);
  rrange(
    0,
    order.length,
    i =>
      st.leaf(...order[i], r * rand(0.8, 1.15), rand(0, 360), style(), {
        col: ri(0, 1),
        gap: st.lw * 2,
      }),
    {order: 'forward'},
  );
}

// just a few big translucent leaves, each overlapping its neighbours so the crossings make new colours
function overprintLayout(st) {
  const {W, H, S} = ctx;
  const r = S * rand(0.27, 0.42);
  const n = clamp(Math.round((W * H) / (r * r * 1.9)), 4, 9);
  // how far apart two leaves can be and still overlap depends on how narrow they are
  const reach = (r * (st.variants[0].hw + st.variants[0].hh)) / (2 * R);
  const spots = [[rand(0.3, 0.7) * W, rand(0.3, 0.7) * H]];
  while (spots.length < n) {
    // each new leaf hangs off one already placed; of many tries, keep one well clear of all the others
    let best = null;
    for (let k = 0; k < 40; k++) {
      const from = pick(spots);
      const a = rand(0, Math.PI * 2);
      const d = reach * rand(0.8, 1.25);
      const x = from[0] + Math.cos(a) * d;
      const y = from[1] + Math.sin(a) * d;
      if (Math.abs(x - W / 2) > W * 0.4 || Math.abs(y - H / 2) > H * 0.36)
        continue;
      // (past a certain distance farther is no better, or the leaves all run for the edges)
      const score =
        spots.reduce(
          (m, q) =>
            q === from ? m : Math.min(m, Math.hypot(q[0] - x, q[1] - y)),
          reach * 1.2,
        ) + rand(0, reach * 0.2);
      if (!best || score > best.score) best = {score, at: [x, y]};
    }
    if (!best) break;
    spots.push(best.at);
  }
  const xs = spots.map(p => p[0]);
  const ys = spots.map(p => p[1]);
  const dx = (W - Math.min(...xs) - Math.max(...xs)) / 2;
  const dy = (H - Math.min(...ys) - Math.max(...ys)) / 2;
  const seq = shuffle(STYLES);
  rrange(0, spots.length, i =>
    st.leaf(
      spots[i][0] + dx,
      spots[i][1] + dy,
      r * rand(0.85, 1.15),
      rand(0, 360),
      seq[i % 3],
      {col: i},
    ),
  );
}

// overlapping rows like roof tiles, each row covering the stems of the one above
function rowsLayout(st) {
  const {W, H, S} = ctx;
  const r = S * rand(0.1, 0.2);
  const {hw, hh} = st.variants[0];
  const dx = ((2 * hw * r) / R) * 0.9;
  const dy = ((hh * r) / R) * rand(0.62, 0.85);
  const seq = shuffle(STYLES);
  const mixed = styleMix();
  const styleAt = pick([
    (i, j) => seq[j % 3],
    (i, j) => seq[(i + (j >> 1)) % 3],
    mixed,
  ]);
  rrange(
    0,
    Math.ceil(H / dy) + 3,
    j => {
      for (let i = 0; i <= Math.ceil(W / dx) + 1; i++)
        st.leaf(
          (i - 0.5 + (j % 2) / 2) * dx,
          (j - 0.5) * dy,
          r,
          rand(-4, 4),
          styleAt(i, j),
          {col: j, gap: st.lw * 2},
        );
    },
    {order: 'forward', jitter: 0},
  );
}

// wheels of leaves with their stems meeting in the middle, and a single leaf in each space between
function wheelLayout(st) {
  const {W, H, S} = ctx;
  const {leaf, variants} = st;
  const {hw, hh} = variants[0];
  // as many leaves as fit round the wheel without much overlap at their widest
  const n = clamp(Math.round((Math.PI * 1.25 * hh) / hw), 5, 9);
  const c = S / rand(1.3, 2.6);
  const r = c * 0.235;
  const nx = Math.ceil(W / c) + 1;
  const ny = Math.ceil(H / c) + 1;
  const ox = (W - (nx - 1) * c) / 2;
  const oy = (H - (ny - 1) * c) / 2;
  const seq = shuffle(STYLES);
  const alternate = n % 2 === 0 && chance(0.5);
  const spin = rand(0, 360 / n);
  grid(nx, ny, (i, j) => {
    const x = ox + i * c;
    const y = oy + j * c;
    for (let k = 0; k < n; k++) {
      const a = spin + (k * 360) / n;
      const t = (a * Math.PI) / 180;
      const m = r * 1.04 * (hh / R);
      leaf(
        x + Math.sin(t) * m,
        y - Math.cos(t) * m,
        r,
        a,
        seq[(alternate ? k % 2 : 0) + ((i + j) % 2)],
        {col: i + j + (alternate ? k : 0), gap: st.lw * 1.5},
      );
    }
    leaf(x + c / 2, y + c / 2, c * 0.17, rand(0, 360), seq[2], {col: i});
  });
}

// overlaps swap colour: every leaf is part of one even-odd path, so two layers cancel back to the ground
function swapLayout(st) {
  const {W, H, S} = ctx;
  // a monstera's cuts and holes are already busy, so those get more room
  const r = S * (st.kind === 'monstera' ? rand(0.3, 0.4) : rand(0.18, 0.34));
  const d = r * (st.kind === 'monstera' ? 1.6 : rand(1.2, 1.4));
  let all = '';
  for (let j = 0; j * d * 0.87 < H + d; j++)
    for (let i = 0; i * d < W + d; i++) {
      const x = (i + (j & 1) / 2 + rand(-0.2, 0.2)) * d;
      const y = (j * 0.87 + rand(-0.2, 0.2)) * d;
      const a = rand(0, Math.PI * 2);
      const s = (r / R) * rand(0.85, 1.15);
      const cs = Math.cos(a) * s;
      const sn = Math.sin(a) * s;
      all += pathD(pick(st.variants).loops, ([u, v]) => [
        x + u * cs - v * sn,
        y + u * sn + v * cs,
      ]);
    }
  st.svg.node('path', {d: all, fill: st.cols[0], 'fill-rule': 'evenodd'});
}

// [layout, weight, uses translucent inks]
const LAYOUTS = [
  [overprintLayout, 2.4, true],
  [gridLayout, 1.3],
  [tossLayout, 0.6],
  [pileLayout, 0.7],
  [rowsLayout, 0.9],
  [wheelLayout, 0.9],
  [swapLayout, 0.5],
];

export default function leaves() {
  const [layout, , blended] = wpick(LAYOUTS.map(l => [l, l[1]]));
  layout(studio(pick(Object.keys(SPECIES)), blended));
}
