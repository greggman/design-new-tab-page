import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  mix,
  range,
  svgRoot,
  labDist,
  groundScheme,
} from '../utils.js';
// Circuit board: not a picture of one, but a design in its manner. Ribbons of parallel lines turn at 45° and end in dots,
// among a few big plain shapes. Sometimes the whole is mirrored.

const SVGNS = 'http://www.w3.org/2000/svg';
const f = v => v.toFixed(1);
const DIRS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

// The grid the lines keep to, and which of its points are taken.
class Grid {
  constructor(cols, rows) {
    Object.assign(this, {cols, rows, used: new Uint8Array(cols * rows)});
  }
  inside([x, y]) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }
  free(p) {
    return this.inside(p) && !this.used[p[1] * this.cols + p[0]];
  }
  take(p) {
    if (this.inside(p)) this.used[p[1] * this.cols + p[0]] = 1;
  }
  // Follows the steps from a point for as long as the way is free.
  follow(start, steps) {
    const path = [start];
    let [x, y] = start;
    for (const d of steps) {
      const [dx, dy] = DIRS[d];
      const next = [x + dx, y + dy];
      if (!this.free(next)) break;
      // not between two points that are taken: that could be across a line
      if (d % 2 && !this.free([x + dx, y]) && !this.free([x, y + dy])) break;
      path.push(next);
      [x, y] = next;
    }
    return path;
  }
}

// Directions for a line that heads in direction d, with slanting stretches to either side of it.
function steps(d, length, bends) {
  const out = [];
  let slant = pick([1, 7]);
  while (out.length < length) {
    for (let i = ri(2, bends); i > 0; i--) out.push(d);
    for (let i = ri(1, bends); i > 0; i--) out.push((d + slant) % 8);
    if (chance(0.6)) slant = 8 - slant;
  }
  return out.slice(0, length);
}

export default function circuitBoard() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();

  const mirror = chance(0.18) ? pick(['x', 'x', 'y', 'both']) : 'none';
  const mx = mirror === 'x' || mirror === 'both';
  const my = mirror === 'y' || mirror === 'both';
  const u = S / ri(14, 28);
  // The grid reaches just beyond the canvas; a mirrored one starts at the mirror.
  const size = (l, mirrored) =>
    mirrored ? Math.ceil(l / 2 / u) + 2 : Math.ceil(l / u) + 3;
  const [cols, rows] = [size(W, mx), size(H, my)];
  const X = x => (x - (mx ? 0 : (cols - 1) / 2)) * u;
  const Y = y => (y - (my ? 0 : (rows - 1) / 2)) * u;
  const copies = [
    [1, 1],
    ...(mx ? [[-1, 1]] : []),
    ...(my ? [[1, -1]] : []),
    ...(mx && my ? [[-1, -1]] : []),
  ];
  const grid = new Grid(cols, rows);
  const short = Math.round(S / u);

  // ---- shapes ----
  const shapes = [];
  const kinds = pick([['disc'], ['square'], ['octagon'], ['disc', 'square']]);
  // r: how many points it covers to each side of its middle one
  const put = (x, y, r, room) => {
    // too close to the mirror, it would run into its reflection
    if (mx && x <= r + 1) x = 0;
    if (my && y <= r + 1) y = 0;
    for (let j = -r - room; j <= r + room; j++)
      for (let i = -r - room; i <= r + room; i++) {
        const p = [x + i, y + j];
        if (grid.inside(p) && !grid.free(p)) return;
      }
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) grid.take([x + i, y + j]);
    shapes.push({x, y, r, kind: pick(kinds)});
  };
  // on the mirror, or else well to one side of the middle
  const near = (n, mirrored, spread) =>
    mirrored
      ? 0
      : Math.round((n - 1) / 2 + pick([-1, 1]) * rand(0.4, 1) * spread * n);
  const layout = pick(['core', 'core', 'several', 'several', 'ribbons']);
  // from plenty of empty space to nearly none
  const density = layout === 'ribbons' ? ri(1, 2) : pick([0, 1, 1, 1, 2, 2]);
  // with nothing else there, a shape has to hold the canvas alone
  const alone = layout === 'core' && !density;
  if (layout === 'core') {
    put(
      near(cols, mx, 0.3),
      near(rows, my, 0.22),
      Math.round(short * (alone ? rand(0.2, 0.3) : rand(0.12, 0.22))),
      0,
    );
  }
  if (layout === 'several')
    for (let i = 0, n = Math.round((W * H) / S / S) * 3 + 3; i < n; i++) {
      const r = Math.round(short * pick([0.05, 0.08, 0.13, 0.17]));
      put(ri(0, cols - 1), ri(0, rows - 1), Math.max(1, r), 3);
    }

  // ---- ribbons ----
  // {paths, joined, d}: d is the way they head; those joined to a shape begin that many points under its edge
  const ribbons = [];
  const bends = ri(4, 9);
  const stagger = pick([0, 1, 1, 2]);
  // Parallel lines: the same steps from starting points side by side.
  const ribbon = (starts, d, length, joined, least) => {
    const way = steps(d, length, bends);
    const paths = [];
    starts.forEach((s, i) => {
      if (!joined && !grid.free(s)) return;
      let path = grid.follow(s, way);
      // those that end on the canvas don't all end level
      const end = path.at(-1);
      const off =
        !end[0] || !end[1] || end[0] === cols - 1 || end[1] === rows - 1;
      const cut = off ? 0 : (i % 2) * stagger;
      if (path.length - cut >= least) path = path.slice(0, path.length - cut);
      if (path.length >= least) paths.push(path);
    });
    if (paths.length < Math.min(2, starts.length)) return 0;
    for (const p of paths) p.forEach(q => grid.take(q));
    ribbons.push({paths, joined, d});
    return paths.length;
  };
  for (const {x, y, r} of shuffle(shapes)) {
    // unless mirrored, no two sides alike: one may be bare, and others have lines along only part of them
    const even = mirror !== 'none';
    const sides = shuffle([0, 2, 4, 6]).slice(
      0,
      even ? 4 : ri(alone ? 3 : 2, 4),
    );
    for (const d of sides) {
      const [dx, dy] = DIRS[d];
      const n = Math.max(1, r - (r > 2 ? 1 : 0));
      const all = 2 * n + 1;
      const some = even || chance(0.35) ? all : ri(Math.min(3, all), all);
      const first = pick([0, all - some]) - n;
      const starts = range(some, i => [
        x + dx * r + dy * (i + first),
        y + dy * r + dx * (i + first),
      ]).filter(p => grid.inside(p));
      if (!starts.length) continue;
      // in one ribbon, or parting into two
      const at = chance(0.5) ? starts.length : ri(1, starts.length);
      const length = alone || chance(0.7) ? cols + rows : ri(5, short);
      for (const part of [starts.slice(0, at), starts.slice(at)])
        if (part.length) ribbon(part, d, length, Math.ceil(r * 0.7), 3);
    }
  }
  const fill = (tries, wide, least, most) => {
    for (let i = 0; i < tries; i++) {
      const d = 2 * ri(0, 3);
      const [ax, ay] = DIRS[(d + 2) % 8];
      const s = [ri(0, cols - 1), ri(0, rows - 1)];
      if (!grid.free(s)) continue;
      const k = ri(...wide);
      ribbon(
        range(k, j => [s[0] + ax * j, s[1] + ay * j]),
        d,
        ri(least, most),
        0,
        least,
      );
    }
  };
  const area = (cols * rows) / 100;
  if (density || layout === 'several')
    fill(area * (density ? 14 : 5), [3, 9], 6, short * 1.5);
  if (density === 2) {
    fill(area * 60, [2, 4], 4, 12);
    fill(area * 90, [1, 1], 3, 8);
  }

  // ---- colors ----
  const colors = shuffle(fg).slice(0, ri(2, 4));
  const scheme = pick(['one', 'ribbon', 'ribbon', 'line', 'fade']);
  const quiet = mix(ground, ink, 0.3);
  const solid = shuffle([...colors, ink]);
  const width = u * pick([0.16, 0.28, 0.4, 0.5]);
  const varied = chance(0.35); // some ribbons light, some bold
  const tip = pick(['dot', 'ring', 'ring', 'square', 'plain']);

  // ---- draw ----
  const root = document.createElementNS(SVGNS, 'g');
  root.setAttribute('transform', `translate(${f(W / 2)} ${f(H / 2)})`);
  svg.appendChild(root);
  const el = (tag, attrs) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    root.appendChild(e);
    return e;
  };
  const at = ([x, y], [sx, sy]) => [X(x) * sx, Y(y) * sy];
  const DRAW = 0.9;
  // Draws lines all at once, each from its own beginning.
  const draw = (paths, stroke, w, delay) => {
    let d = '';
    let longest = 0;
    for (const path of paths) {
      longest = Math.max(longest, path.length * u * Math.SQRT2);
      const turns = path.filter((p, i) => {
        const [a, b] = [path[i - 1], path[i + 1]];
        return !a || !b || a[0] + b[0] !== 2 * p[0] || a[1] + b[1] !== 2 * p[1];
      });
      for (const c of copies)
        d += `M${turns.map(p => at(p, c).map(f).join(' ')).join('L')}`;
    }
    const e = el('path', {
      d,
      fill: 'none',
      stroke,
      'stroke-width': f(w),
      'stroke-linejoin': 'round',
      'stroke-linecap': 'round',
    });
    // Dashes start afresh on each stretch of a path, so one dash as long as the longest draws them side by side. It
    // starts out a little way back, or its round end would show before its time.
    const [dash, back] = [Math.ceil(longest), Math.ceil(w)];
    e.style.strokeDasharray = `${dash} ${dash + 2 * back}`;
    e.style.strokeDashoffset = dash + back;
    e.style.animation = `draw ${DRAW}s ease-in-out ${delay.toFixed(3)}s both`;
  };
  const tips = (points, color, w, delay) => {
    if (tip === 'plain' || !points.length) return;
    // clear of the next one along
    const r = Math.min(
      u * (tip === 'square' ? 0.36 : 0.42),
      Math.max(w * 0.95, u * 0.28),
    );
    let d = '';
    for (const p of points)
      for (const c of copies) {
        const [x, y] = at(p, c);
        d +=
          tip === 'square'
            ? `M${f(x - r)} ${f(y - r)}h${f(2 * r)}v${f(2 * r)}h${f(-2 * r)}Z`
            : `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
      }
    const ring = tip === 'ring';
    const e = el('path', {
      d,
      fill: ring ? ground : color,
      ...(ring && {stroke: color, 'stroke-width': f(r * 0.45)}),
    });
    e.style.animation = `fin .3s ease ${delay.toFixed(3)}s both`;
  };
  ribbons.forEach(({paths, joined, d}, i) => {
    const delay = joined ? rand(0.15, 0.35) : 0.35 + (i / ribbons.length) * 0.6;
    const w = varied ? pick([0.12, 0.3, 0.5]) * u : width;
    // by color, so that each is drawn in as few pieces as can be
    const sets = new Map();
    paths.forEach((p, j) => {
      const [a, b] = [colors[0], colors[1] ?? ink];
      const color = {
        one: joined || !shapes.length ? a : quiet,
        ribbon: colors[i % colors.length],
        line: colors[j % colors.length],
        fade: mix(a, b, paths.length > 1 ? j / (paths.length - 1) : 0),
      }[scheme];
      if (!sets.has(color)) sets.set(color, []);
      // from well under the shape, whose sides may slope away
      const [dx, dy] = DIRS[d];
      const under = [p[0][0] - dx * joined, p[0][1] - dy * joined];
      sets.get(color).push(joined ? [under, ...p] : p);
    });
    for (const [color, set] of sets) {
      draw(set, color, w, delay);
      const ends = set.flatMap(p => (joined ? [p.at(-1)] : [p[0], p.at(-1)]));
      // a line that reaches the mirror carries on in its reflection
      const open = ends.filter(([x, y]) => !(mx && !x) && !(my && !y));
      tips(open, color, w, delay + DRAW * 0.7);
    }
  });

  const filling = pick(['plain', 'nested', 'nested', 'dots', 'core']);
  shapes.forEach(({x, y, r, kind}, i) => {
    const color = solid[i % solid.length];
    const other =
      shuffle([...solid, ground]).find(c => labDist(c, color) > 0.2) ?? ground;
    for (const c of copies) {
      if ((c[0] < 0 && !x) || (c[1] < 0 && !y)) continue; // on the mirror already
      const [cx, cy] = at([x, y], c);
      const g = document.createElementNS(SVGNS, 'g');
      root.appendChild(g);
      g.style.transformBox = 'fill-box';
      g.style.transformOrigin = 'center';
      g.style.setProperty('--t0', 'scale(0)');
      g.style.animation = `fin .5s cubic-bezier(.3,1.3,.5,1) ${((i / shapes.length) * 0.25).toFixed(3)}s both`;
      const layer = (k, fill) => {
        const cut = {disc: 0, square: 0, octagon: k * 0.586}[kind];
        const e =
          kind === 'disc'
            ? el('circle', {cx: f(cx), cy: f(cy), r: f(k), fill})
            : el('path', {
                d: `M${f(cx - k + cut)} ${f(cy - k)}H${f(cx + k - cut)}L${f(cx + k)} ${f(cy - k + cut)}V${f(cy + k - cut)}L${f(cx + k - cut)} ${f(cy + k)}H${f(cx - k + cut)}L${f(cx - k)} ${f(cy + k - cut)}V${f(cy - k + cut)}Z`,
                fill,
              });
        g.appendChild(e);
      };
      const R = (r + 0.5) * u;
      layer(R, color);
      if (filling === 'nested') {
        const n = r > 2 ? 4 : 2;
        for (let k = 1; k < n; k++)
          layer(R * (1 - k / n), k % 2 ? other : color);
      }
      if (filling === 'core') layer(R * 0.42, other);
      if (filling === 'dots') {
        const inner = kind === 'square' ? r - 0.4 : r * 0.82;
        let d = '';
        const q = u * 0.2;
        for (let b = -r; b <= r; b++)
          for (let a = -r; a <= r; a++) {
            const l =
              kind === 'square'
                ? Math.max(Math.abs(a), Math.abs(b))
                : Math.hypot(a, b);
            if (l <= inner)
              d += `M${f(cx + a * u - q)} ${f(cy + b * u)}a${f(q)} ${f(q)} 0 1 0 ${f(2 * q)} 0a${f(q)} ${f(q)} 0 1 0 ${f(-2 * q)} 0Z`;
          }
        if (d) g.appendChild(el('path', {d, fill: other}));
      }
    }
  });
}
