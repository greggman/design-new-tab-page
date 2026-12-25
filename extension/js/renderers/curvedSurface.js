import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  wpick,
  clamp,
  mix,
  range,
  svgRoot,
  labDist,
  hexToOklch,
  groundScheme,
  rrange,
} from '../utils.js';
// Curved surface: stripes, checks or dots printed on a real 3-D surface — rolling or folded cloth, a well, a ring, a
// knotted tube, a blob, a row of turned columns. The surface is cut into small quads that are projected and painted
// back to front, so folds hide what is behind them.
//
// A surface is {at, cells: [nu, nv]}: at(u, v) gives a 3-D point, and one unit of u or v is one cell of the pattern.
// World axes: x right, y down the screen, z toward the viewer; the origin is the middle of the canvas.

const TAU = Math.PI * 2;
const f1 = v => v.toFixed(1);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = a => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp = (a, b, t) => a + (b - a) * t;
const even = n => Math.max(2, 2 * Math.round(n / 2));
const lightness = c => hexToOklch(c)[0];

// turn about x, then about z
const turner = (ax, az) => {
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  const cz = Math.cos(az);
  const sz = Math.sin(az);
  return ([x, y, z]) => {
    const b = y * cx - z * sx;
    const c = y * sx + z * cx;
    return [x * cz - b * sz, x * sz + b * cz, c];
  };
};

/* ---------- sheets: cloth that fills the canvas ---------- */

// Displacement of a flat sheet at (x, y), as [dx, dy, dz]. `L` is the size of a feature.
const RELIEFS = {
  // a few long waves crossing
  rolling(L) {
    const waves = range(3, i => {
      const a = rand(0, TAU);
      const k = TAU / (L * rand(0.9, 1.7));
      const amp = L * (i ? 0.09 : 0.17);
      return [Math.cos(a) * k, Math.sin(a) * k, rand(0, TAU), amp];
    });
    return (x, y) => [
      0,
      0,
      waves.reduce(
        (s, [kx, ky, p, amp]) => s + Math.sin(x * kx + y * ky + p) * amp,
        0,
      ),
    ];
  },
  // waves whose crests lean over and hide the trough behind, with a wander so the folds aren't ruled lines
  folds(L) {
    const a = Math.PI / 2 + rand(-0.5, 0.5);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = TAU / (L * 0.9);
    const amp = L * rand(0.17, 0.24);
    const bend = rand(0.5, 1.2);
    const p = rand(0, TAU);
    const long = TAU / (L * rand(2, 3.2));
    return (x, y) => {
      const across = x * c + y * s;
      const along = -x * s + y * c;
      const ph = across * k + bend * Math.sin(along * long + p);
      const swell = amp * (0.75 + 0.25 * Math.sin(along * long * 1.7 + p));
      const lean = swell * 0.8 * Math.cos(ph);
      return [lean * c, lean * s, swell * Math.sin(ph)];
    };
  },
  // smooth hills and hollows
  bumps(L) {
    const {W, H} = ctx;
    const hills = [];
    for (let k = 0; k < 400 && hills.length < 30; k++) {
      const h = {
        x: rand(-0.8, 0.8) * W,
        y: rand(-0.9, 0.7) * H,
        r: L * rand(0.26, 0.42),
        up: chance(0.75) ? 1 : -1,
      };
      if (
        hills.every(q => Math.hypot(q.x - h.x, q.y - h.y) > (q.r + h.r) * 1.3)
      )
        hills.push(h);
    }
    return (x, y) => [
      0,
      0,
      hills.reduce((s, h) => {
        const q = ((x - h.x) ** 2 + (y - h.y) ** 2) / (h.r * h.r);
        return q > 9 ? s : s + h.up * h.r * 1.15 * Math.exp(-q);
      }, 0),
    ];
  },
  // the sheet drawn down into a deep hole or pulled up into a peak
  well(L) {
    const x0 = rand(-0.2, 0.2) * ctx.W;
    const y0 = rand(-0.15, 0.15) * ctx.H;
    const r = L * rand(0.28, 0.42);
    const depth = r * rand(2.2, 3.4) * (chance(0.7) ? -1 : 0.8);
    const swirl = chance(0.5) ? rand(0.8, 2) * pick([-1, 1]) : 0;
    return (x, y) => {
      const dx = x - x0;
      const dy = y - y0;
      const q = (dx * dx + dy * dy) / (r * r);
      const a = swirl / (1 + q * 0.6);
      return [
        dx * Math.cos(a) - dy * Math.sin(a) - dx,
        dx * Math.sin(a) + dy * Math.cos(a) - dy,
        depth / (1 + q),
      ];
    };
  },
};

function sheet(kind, cell, far) {
  const {W, H, S} = ctx;
  const relief = RELIEFS[kind](S * rand(0.6, 1));
  const pitch = kind === 'well' ? rand(0.45, 0.85) : rand(0.6, 0.98);
  const yaw = rand(0, Math.PI);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // how much of the flat sheet the canvas sees, with a margin for the relief to move things around in
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  const m = 0.4 * S + 0.12 * Math.max(W, H);
  for (const px of [-W / 2 - m, W / 2 + m])
    for (const py of [-H / 2 - m, H / 2 + m]) {
      const y = (py * far) / (cp * far + py * sp);
      const x = (px * (far - y * sp)) / far;
      const u = (x * cy + y * sy) / cell;
      const v = (-x * sy + y * cy) / cell;
      u0 = Math.min(u0, Math.floor(u));
      u1 = Math.max(u1, Math.ceil(u));
      v0 = Math.min(v0, Math.floor(v));
      v1 = Math.max(v1, Math.ceil(v));
    }
  return {
    cells: [u1 - u0, v1 - v0],
    at(u, v) {
      const a = (u + u0) * cell;
      const b = (v + v0) * cell;
      const x = a * cy - b * sy;
      const y = a * sy + b * cy;
      const [dx, dy, dz] = relief(x, y);
      const Y = y + dy;
      return [x + dx, Y * cp - dz * sp, Y * sp + dz * cp];
    },
  };
}

/* ---------- solids: an object on a plain ground ---------- */

// a tube of radius r round a closed curve; `out(t)` is any direction not along the curve, to hang the tube's angle on
function tube(curve, out, r, cell) {
  let len = 0;
  const N = 240;
  for (let i = 0; i < N; i++)
    len += Math.hypot(...sub(curve((i + 1) / N), curve(i / N)));
  const nu = even(len / cell);
  const nv = even((TAU * r) / cell);
  const twist = ri(-1, 1); // whole turns, so the pattern still meets itself
  const memo = new Map();
  const frame = t => {
    let q = memo.get(t);
    if (!q) {
      const c = curve(t);
      const T = unit(sub(curve(t + 1e-4), curve(t - 1e-4)));
      const o = out(t);
      const k = dot(o, T);
      const N1 = unit([o[0] - T[0] * k, o[1] - T[1] * k, o[2] - T[2] * k]);
      memo.set(t, (q = {c, N1, N2: cross(T, N1)}));
    }
    return q;
  };
  return {
    cells: [nu, nv],
    closed: true,
    loop: true, // v joins up as well as u
    at(u, v) {
      const {c, N1, N2} = frame(u / nu);
      const a = (v / nv + (twist * u) / nu) * TAU;
      const p = Math.cos(a) * r;
      const q = Math.sin(a) * r;
      return [0, 1, 2].map(i => c[i] + N1[i] * p + N2[i] * q);
    },
  };
}

const SOLIDS = {
  ring(D, cell) {
    const R = D * rand(0.27, 0.36);
    const r = R * rand(0.4, 0.62);
    const turn = turner(rand(0.4, 1.1) * pick([-1, 1]), rand(0, TAU));
    const s = tube(
      t => [Math.cos(t * TAU) * R, Math.sin(t * TAU) * R, 0],
      t => [Math.cos(t * TAU), Math.sin(t * TAU), 0],
      r,
      cell,
    );
    return [{...s, at: (u, v) => turn(s.at(u, v))}];
  },
  knot(D, cell) {
    const [p, q] = pick([
      [2, 3],
      [2, 3],
      [3, 2],
      [2, 5],
      [3, 4],
    ]);
    const R = D * 0.27;
    const b = R * rand(0.42, 0.52);
    const r = (R * rand(0.75, 0.95)) / Math.max(p, q * 0.8);
    const turn = turner(rand(-0.6, 0.6), rand(0, TAU));
    const s = tube(
      t => {
        const m = R + b * Math.cos(q * t * TAU);
        return [
          m * Math.cos(p * t * TAU),
          m * Math.sin(p * t * TAU),
          b * 1.2 * Math.sin(q * t * TAU),
        ];
      },
      t => {
        const c = Math.cos(q * t * TAU);
        return [
          c * Math.cos(p * t * TAU),
          c * Math.sin(p * t * TAU),
          Math.sin(q * t * TAU),
        ];
      },
      r,
      cell,
    );
    return [{...s, at: (u, v) => turn(s.at(u, v))}];
  },
  // a ball pushed in and out of round
  blob(D, cell) {
    const R = D * rand(0.32, 0.4);
    const nu = even((TAU * R * 0.8) / cell);
    const nv = even((Math.PI * R) / cell);
    const lumps = range(4, () => ({
      d: unit([rand(-1, 1), rand(-1, 1), rand(-1, 1)]),
      k: rand(2, 4.5),
      p: rand(0, TAU),
      a: rand(0.05, 0.12),
    }));
    const turn = turner(rand(0.3, 1.2) * pick([-1, 1]), rand(0, TAU));
    return [
      {
        cells: [nu, nv],
        closed: true,
        at(u, v) {
          const a = (u / nu) * TAU;
          const b = (v / nv) * Math.PI;
          const n = [
            Math.sin(b) * Math.cos(a),
            Math.sin(b) * Math.sin(a),
            Math.cos(b),
          ];
          const r =
            R *
            lumps.reduce(
              (s, l) => s + l.a * Math.sin(dot(n, l.d) * l.k + l.p),
              1,
            );
          return turn([n[0] * r, n[1] * r, n[2] * r]);
        },
      },
    ];
  },
  // turned columns side by side, each one's waist against its neighbours' bulges
  columns(D, cell) {
    const {W, H, S} = ctx;
    const upright = chance(0.7);
    const wide = upright ? W : H;
    const tall = (upright ? H : W) * 1.12;
    const n = Math.max(2, Math.round(wide / (S * rand(0.24, 0.45))));
    const pitch = wide / n;
    const k = (TAU * ri(1, 3)) / tall;
    const p0 = rand(0, TAU);
    const depth = rand(0.25, 0.42);
    const twist = pick([0, 0, 1, -1]);
    const nu = even((TAU * pitch * 0.5) / cell);
    const nv = Math.round(tall / cell);
    return range(n + 2, i => ({
      cells: [nu, nv],
      closed: true,
      at(u, v) {
        const t = (v / nv - 0.5) * tall;
        const r =
          (pitch / 2) * (1 + depth * Math.sin(t * k + p0 + (i % 2) * Math.PI));
        const a = (u / nu + (twist * v) / nv) * TAU;
        const x = (i - 0.5 - n / 2) * pitch + Math.cos(a) * r;
        const z = Math.sin(a) * r;
        return upright ? [x, t, z] : [t, x, z];
      },
    }));
  },
};

/* ---------- patterns ---------- */

// color(i, j) is the index of a cell's colour; `dot` is the radius of a spot in each cell, in cells, if there is one.
const PATTERNS = {
  checks: () => ({color: (i, j) => (i + j) & 1}),
  stripes: n => {
    const lengthwise = chance(0.5);
    return {color: (i, j) => (lengthwise ? i : j) % n, plain: true};
  },
  // the same stripes on a sheared lattice
  slanted: n => ({
    color: (i, j, loop) => (loop ? j : i) % n,
    shear: pick([-1, 1]),
    plain: true,
  }),
  dots: () => ({color: () => 0, dot: rand(0.28, 0.42), stagger: chance(0.6)}),
  // checks with a spot of the opposite colour in each
  spotted: () => ({color: (i, j) => (i + j) & 1, dot: rand(0.2, 0.3)}),
};

// Clip a convex polygon to a rectangle.
function clipTo(poly, x0, y0, x1, y1) {
  for (const [k, lim, s] of [
    [0, x0, 1],
    [0, x1, -1],
    [1, y0, 1],
    [1, y1, -1],
  ]) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const a = (p[k] - lim) * s;
      const b = (q[k] - lim) * s;
      if (a >= 0) out.push(p);
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        out.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]);
      }
    }
    poly = out;
    if (poly.length < 3) return null;
  }
  return poly;
}
const ROUND = range(20, i => [
  Math.cos((i / 20) * TAU),
  Math.sin((i / 20) * TAU),
]);

export default function curvedSurface() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();

  // The two main colours have to be far apart in lightness, since the pattern is what describes the shape; stripes
  // may take a third or fourth.
  const pool = shuffle([...fg, ground]);
  const first = pool[0];
  const gap = c => Math.abs(lightness(c) - lightness(first));
  const second =
    pool.find(c => gap(c) >= 0.35) ??
    [ink, ...pool, '#ffffff', '#101010'].find(c => gap(c) >= 0.35) ??
    ink;
  const colors = [first, second];
  for (const c of pool)
    if (colors.length < 4 && colors.every(o => labDist(o, c) >= 0.2))
      colors.push(c);

  const kind = wpick([
    ['folds', 1.6],
    ['rolling', 1.3],
    ['bumps', 1.2],
    ['well', 1.1],
    ['ring', 0.9],
    ['knot', 1.1],
    ['blob', 0.8],
    ['columns', 1],
  ]);
  const isSheet = kind in RELIEFS;
  const far = S * (isSheet ? 2.6 : 3.4); // distance from the eye to the origin
  const cell = S * (isSheet ? rand(0.05, 0.11) : rand(0.035, 0.07));
  const nColors = pick([2, 2, ri(2, colors.length)]);
  const pat =
    PATTERNS[
      wpick([
        ['checks', 1.3],
        ['stripes', 1.3],
        ['slanted', 0.7],
        ['dots', 1.2],
        ['spotted', 0.4],
      ])
    ](nColors);
  const surfaces = isSheet
    ? [sheet(kind, cell, far)]
    : SOLIDS[kind]((W + H) / 2, cell);

  // shading: sometimes none on a sheet, for flat op art, otherwise a ladder of tones for each colour
  const depth = isSheet && chance(0.3) ? 0 : rand(0.35, 0.7);
  const TONES = depth ? 20 : 1;
  const tones = colors.map(c =>
    range(TONES, i => {
      const t = TONES > 1 ? i / (TONES - 1) : 1;
      return t < 0.75
        ? mix(c, '#05060c', depth * (1 - t / 0.75))
        : mix(c, '#ffffff', depth * 0.25 * ((t - 0.75) / 0.25));
    }),
  );
  // laid under everything, so a join between two colours shows a blend of them and not the ground
  const seam = mix(tones[0][TONES >> 1], tones[1][TONES >> 1], 0.5);
  const light = unit([rand(-0.7, 0.7), -0.7, 0.8]);

  // ---- cut into quads
  const quads = [];
  const fine = Math.max(3, S / 95); // the size of quad to aim for
  const n = Math.max(2, Math.ceil(cell / fine));
  const project = p => {
    const k = far / Math.max(far * 0.15, far - p[2]);
    return [W / 2 + p[0] * k, H / 2 + p[1] * k];
  };
  for (const s of surfaces) {
    const own = [];
    let [nu, nv] = s.cells;
    // a closed surface has to hold a whole number of repeats
    if (s.closed && pat.plain) {
      nu = Math.max(1, Math.round(nu / nColors)) * nColors;
      nv = Math.max(1, Math.round(nv / nColors)) * nColors;
    }
    const ku = s.cells[0] / nu;
    const kv = s.cells[1] / nv;
    // Shear by about 45°. On a closed surface it has to come to a whole number of turns; a tube is far longer than
    // it is round, so there the turns go round the tube rather than along it.
    let shear = pat.shear ?? 0;
    if (s.loop) shear *= (Math.max(1, Math.round(nu / nv)) * nv) / nu;
    else if (s.closed) shear *= (Math.max(1, Math.round(nv / nu)) * nu) / nv;
    const extra = s.closed ? 0 : Math.ceil(Math.abs(shear) * nv);
    const i0 = shear > 0 ? -extra : 0;
    const i1 = nu + (shear < 0 ? extra : 0);
    const at = s.loop
      ? (u, v) => s.at(u * ku, (v + shear * u) * kv)
      : (u, v) => s.at((u + shear * v) * ku, v * kv);
    const cols = (i1 - i0) * n + 1;
    let above = null;
    for (let b = 0; b <= nv * n; b++) {
      const row = range(cols, a => {
        const p = at(i0 + a / n, b / n);
        return {p, q: project(p)};
      });
      if (above)
        for (let a = 0; a < cols - 1; a++) {
          const c = [above[a], above[a + 1], row[a + 1], row[a]];
          const xs = c.map(o => o.q[0]);
          const ys = c.map(o => o.q[1]);
          if (
            Math.max(...xs) < -4 ||
            Math.min(...xs) > W + 4 ||
            Math.max(...ys) < -4 ||
            Math.min(...ys) > H + 4
          )
            continue;
          own.push({
            c,
            at,
            loop: s.loop,
            nrm: unit(cross(sub(c[2].p, c[0].p), sub(c[3].p, c[1].p))),
            a: a + i0 * n,
            b: b - 1,
            z: c[0].p[2] + c[1].p[2] + c[2].p[2] + c[3].p[2],
          });
        }
      above = row;
    }
    // Drop everything facing away. A sheet is seen from above, so its quads wind one way; for a solid that depends
    // on how it is built, but its nearest quad is always seen from the front.
    if (!own.length) continue;
    const nearest = own.reduce((m, q) => (q.z > m.z ? q : m));
    const side = s.closed ? Math.sign(nearest.nrm[2]) || 1 : 1;
    for (const q of own) {
      const [a, b] = [0, 1].map(k =>
        sub([...q.c[k + 2].q, 0], [...q.c[k].q, 0]),
      );
      if ((a[0] * b[1] - a[1] * b[0]) * side <= 0) continue;
      q.nrm = q.nrm.map(v => v * side);
      quads.push(q);
    }
  }

  // ---- paint, far to near. One path per quad would be tens of thousands, so the sorted quads are taken in thin
  // slices of depth and each slice is one path per tone.
  quads.sort((p, q) => p.z - q.z);
  const slices = Math.min(100, Math.ceil(quads.length / 40));
  const per = quads.length / slices;
  const mod = (i, m) => ((i % m) + m) % m;
  rrange(
    0,
    slices,
    k => {
      const under = new Map();
      const main = new Map();
      const over = new Map();
      const put = (map, color, pts) =>
        map.set(
          color,
          `${map.get(color) ?? ''}M${pts.map(p => `${f1(p[0])} ${f1(p[1])}`).join('L')}Z`,
        );
      const end = Math.floor((k + 1) * per);
      for (let m = Math.floor(k * per); m < end; m++) {
        const {c, a, b, at, nrm, loop} = quads[m];
        const tone = Math.round(
          clamp(0.5 + 0.5 * dot(nrm, light), 0, 1) ** 1.4 * (TONES - 1),
        );
        const i = Math.floor(a / n);
        const j = Math.floor(b / n);
        const colorOf = (ci, cj) =>
          mod(pat.color(ci + 1e4 * nColors, cj + 1e4 * nColors, loop), nColors);
        const base = colorOf(i, j);
        const q = c.map(o => o.q);
        put(under, seam, q);
        // Reach a pixel over the neighbours of the same colour, which hides the joins; where the colour changes
        // the edge stays exact, so stripes and checks keep clean outlines.
        const same = (da, db) =>
          colorOf(Math.floor((a + da) / n), Math.floor((b + db) / n)) === base;
        const w0 = same(-1, 0);
        const w1 = same(1, 0);
        const h0 = same(0, -1);
        const h1 = same(0, 1);
        const reach = (from, to) => {
          const dx = to[0] - from[0];
          const dy = to[1] - from[1];
          const k = Math.min(0.25, 0.9 / (Math.hypot(dx, dy) || 1));
          return [dx * k, dy * k];
        };
        const grown = q.map(o => o.slice());
        const push = (at, by) => {
          grown[at][0] += by[0];
          grown[at][1] += by[1];
        };
        if (w0) {
          push(0, reach(q[1], q[0]));
          push(3, reach(q[2], q[3]));
        }
        if (w1) {
          push(1, reach(q[0], q[1]));
          push(2, reach(q[3], q[2]));
        }
        if (h0) {
          push(0, reach(q[3], q[0]));
          push(1, reach(q[2], q[1]));
        }
        if (h1) {
          push(3, reach(q[0], q[3]));
          push(2, reach(q[1], q[2]));
        }
        put(main, tones[base][tone], grown);
        if (!pat.dot) continue;
        // the part of each nearby spot that falls on this quad, and enough over to cover the reach of the next quad's base
        const lap = 0.4 / n;
        const u0 = a / n;
        const v0 = b / n;
        const off = pat.stagger && mod(j, 2) ? 0.5 : 0;
        for (const ci of off ? [i, i + 1] : [i + 0.5]) {
          const piece = clipTo(
            ROUND.map(([x, y]) => [ci + x * pat.dot, j + 0.5 + y * pat.dot]),
            u0 - lap,
            v0 - lap,
            u0 + 1 / n + lap,
            v0 + 1 / n + lap,
          );
          if (piece)
            put(
              over,
              tones[1 - base][tone],
              piece.map(([x, y]) => project(at(x, y))),
            );
        }
      }
      // the slice fades in as one group: animating its paths one by one means thousands of animations at once
      const g = document.createElementNS(svg.namespaceURI, 'g');
      for (const map of [under, main, over])
        for (const [color, d] of map) {
          const e = document.createElementNS(svg.namespaceURI, 'path');
          e.setAttribute('d', d);
          e.setAttribute('fill', color);
          g.append(e);
        }
      g.style.setProperty('--t0', 'none');
      g.style.setProperty('--t1', 'none');
      g.style.animation = `fin .35s ease ${ctx.cellDelay.toFixed(3)}s both`;
      svg.append(g);
    },
    {order: 'forward', jitter: 0},
  );
}
