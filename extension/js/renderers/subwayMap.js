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
  svgRoot,
  labDist,
  hexToOklch,
  oklchToHex,
  groundScheme,
} from '../utils.js';
import {placeNames} from '../placeNames.js';
// Subway map: a transit diagram. Lines are routed over a grid, straight or at 45°, from one side of town to the other
// by way of a few hubs. Where lines take the same track they run side by side; where they meet there is an
// interchange; and stations get names where there is room for one, in the language of wherever the town is.

const f = v => v.toFixed(1);
const lerp = (a, b, t) => a + (b - a) * t;

// the eight directions, clockwise from east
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
const unit = ([x, y]) => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/* ---------- routing ---------- */

class Heap {
  a = [];
  push(k, v) {
    const {a} = this;
    let i = a.push([k, v]) - 1;
    while (i && a[(i - 1) >> 1][0] > a[i][0]) {
      const p = (i - 1) >> 1;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const {a} = this;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2])
          if (c < a.length && a[c][0] < a[m][0]) m = c;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

// The grid and the track laid on it so far.
class Town {
  constructor(cols, rows) {
    Object.assign(this, {cols, rows, track: new Map()});
    this.whim = range(cols * rows * 4, () => rand(0, 0.7));
  }
  inside([x, y]) {
    return x >= 0 && y >= 0 && x < this.cols && y < this.rows;
  }
  // the same key from either end
  edge([x, y], d) {
    if (d >= 4) return this.edge([x + DIRS[d][0], y + DIRS[d][1]], d - 4);
    return (y * this.cols + x) * 4 + d;
  }
  lay(path, id) {
    for (let i = 0; i < path.length - 1; i++) {
      const e = this.edge(path[i], dirOf(path[i], path[i + 1]));
      if (!this.track.has(e)) this.track.set(e, []);
      const on = this.track.get(e);
      if (!on.includes(id)) on.push(id);
    }
  }
  cost(p, d) {
    const e = this.edge(p, d);
    const on = this.track.get(e)?.length ?? 0;
    let c = (d % 2 ? Math.SQRT2 : 1) + this.whim[e];
    // sharing track is welcome, up to three lines
    if (on) c = on >= 3 ? c + 30 : c * 0.75;
    // two diagonals crossing between stations look like a mistake
    if (d % 2) {
      const [dx, dy] = DIRS[d];
      const other = this.edge([p[0] + dx, p[1]], dirOf([dx, 0], [0, dy]));
      if (this.track.has(other)) c += 6;
    }
    return c;
  }
  // The cheapest way through the given stops in order, never turning by more than 45° at once.
  route(stops) {
    let path = [stops[0]];
    let heading = null;
    for (let s = 1; s < stops.length; s++) {
      const [tx, ty] = stops[s];
      const best = new Map();
      const from = new Map();
      const heap = new Heap();
      const key = (x, y, d) => (y * this.cols + x) * 8 + d;
      const [x0, y0] = path.at(-1);
      if (x0 === tx && y0 === ty) continue;
      for (let d = 0; d < 8; d++)
        if (heading === null || turnOf(d, heading) <= 1) {
          best.set(key(x0, y0, d), 0);
          heap.push(0, [x0, y0, d]);
        }
      let end = null;
      while (heap.a.length) {
        const [c, [x, y, d]] = heap.pop();
        const k = key(x, y, d);
        if (c > best.get(k)) continue;
        if (x === tx && y === ty) {
          end = k;
          break;
        }
        for (const turn of [0, 1, 7]) {
          const e = (d + turn) % 8;
          // a turn is made on arriving, except right at the start
          const n = [x + DIRS[e][0], y + DIRS[e][1]];
          if (!this.inside(n)) continue;
          const c2 = c + this.cost([x, y], e) + (turn ? 1.1 : 0);
          const k2 = key(n[0], n[1], e);
          if (c2 < (best.get(k2) ?? Infinity)) {
            best.set(k2, c2);
            from.set(k2, k);
            heap.push(c2, [n[0], n[1], e]);
          }
        }
      }
      if (end === null) return null;
      heading = end % 8;
      const leg = [];
      for (let k = end; k !== undefined; k = from.get(k)) {
        const n = k >> 3;
        leg.push([n % this.cols, Math.floor(n / this.cols)]);
      }
      path = path.concat(leg.reverse().slice(1));
    }
    return path;
  }
}
const turnOf = (a, b) => Math.min((a - b + 8) % 8, (b - a + 8) % 8);
function dirOf(p, q) {
  const [dx, dy] = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])];
  return DIRS.findIndex(d => d[0] === dx && d[1] === dy);
}

/* ---------- drawing ---------- */

// An SVG path through the points with its corners rounded by up to r.
function rounded(pts, r, closed) {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!closed && (i === 0 || i === n - 1)) {
      d += `${i ? 'L' : 'M'}${p.map(f).join(' ')}`;
      continue;
    }
    const [a, b] = [pts[(i - 1 + n) % n], pts[(i + 1) % n]];
    const cut = q => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const t = Math.min(0.5, r / l);
      return `${f(lerp(p[0], q[0], t))} ${f(lerp(p[1], q[1], t))}`;
    };
    d += `${i ? 'L' : 'M'}${cut(a)}Q${p.map(f).join(' ')} ${cut(b)}`;
  }
  return closed ? `${d}Z` : d;
}

const FONT = 'system-ui, sans-serif';
let pen;
// The width of some text and how far it reaches above and below its baseline.
function measure(text, px, weight, lang) {
  pen ??= document.createElement('canvas').getContext('2d');
  // the browser may choose the font by the language
  pen.canvas.lang = lang;
  if ('lang' in pen) pen.lang = lang;
  pen.font = `${weight} ${px}px ${FONT}`;
  const m = pen.measureText(text);
  return {
    w: m.width,
    up: Math.max(px * 0.9, m.actualBoundingBoxAscent),
    down: Math.max(px * 0.2, m.actualBoundingBoxDescent),
  };
}

// Enough colors for n lines, each clear of the ground and of the others.
function lineColors(n, ground, fg) {
  const out = [];
  const take = (c, gap) => {
    if (labDist(c, ground) >= 0.25 && out.every(o => labDist(o, c) >= gap))
      out.push(c);
  };
  for (const c of fg) take(c, 0.1);
  for (const by of [0.2, -0.2, 0.34, -0.34])
    for (const c of fg) {
      if (out.length >= n) break;
      const [L, C, H] = hexToOklch(c);
      take(oklchToHex(clamp(L + by, 0.2, 0.95), C, H), 0.13);
    }
  return out.length ? out : [fg[0]];
}

export default function subwayMap() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();

  const u = S / ri(9, 13);
  // two cells beyond the canvas on every side, for lines that run off it
  const cols = 2 * Math.ceil(W / u / 2) + 5;
  const rows = 2 * Math.ceil(H / u / 2) + 5;
  const X = x => W / 2 + (x - (cols - 1) / 2) * u;
  const Y = y => H / 2 + (y - (rows - 1) / 2) * u;
  const town = new Town(cols, rows);
  const mid = [(cols - 1) / 2, (rows - 1) / 2];
  const snap = (x, y) => [
    clamp(Math.round(x), 0, cols - 1),
    clamp(Math.round(y), 0, rows - 1),
  ];

  // ---- plan the lines ----
  const lines = [];
  const build = (path, closed = false) => {
    if (!path || path.length < 4) return;
    town.lay(path, lines.length);
    lines.push({path, closed});
  };
  const [ax, ay] = [W / u / 2, H / u / 2]; // half the canvas, in cells
  if (chance(0.55)) {
    // the loop: a box with its corners cut off
    const a = Math.max(2, Math.round(ax * rand(0.38, 0.6)));
    const b = Math.max(2, Math.round(ay * rand(0.42, 0.62)));
    const c = ri(1, Math.max(1, Math.min(a, b) - 1));
    const [x, y] = [mid[0] + ri(-1, 1), mid[1]];
    const corners = [
      [x - a + c, y - b],
      [x + a - c, y - b],
      [x + a, y - b + c],
      [x + a, y + b - c],
      [x + a - c, y + b],
      [x - a + c, y + b],
      [x - a, y + b - c],
      [x - a, y - b + c],
      [x - a + c, y - b],
    ];
    const path = [corners[0]];
    for (const q of corners)
      while (path.at(-1)[0] !== q[0] || path.at(-1)[1] !== q[1]) {
        const [px, py] = path.at(-1);
        path.push([px + Math.sign(q[0] - px), py + Math.sign(q[1] - py)]);
      }
    build(path, true);
  }
  const hubs = range(ri(2, 4), i =>
    snap(
      mid[0] + (i ? rand(-0.5, 0.5) * ax : 0),
      mid[1] + (i ? rand(-0.5, 0.5) * ay : 0),
    ),
  );
  const total = clamp(Math.round((W / S) * rand(3.2, 5.2)), 4, 10);
  const spin = rand(0, Math.PI);
  const rim = a => {
    // where the direction leaves the canvas, then a little short of that or beyond it
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const r = Math.min(ax / Math.abs(c), ay / Math.abs(s));
    const k = chance(0.45) ? r + 2 : r - rand(0.8, 1.8);
    return snap(mid[0] + c * k, mid[1] + s * k);
  };
  for (let i = 0; i < total; i++) {
    const a = spin + ((i + rand(-0.3, 0.3)) / total) * Math.PI;
    const via = shuffle(hubs).slice(0, chance(0.35) ? 2 : 1);
    const ends = [rim(a), rim(a + Math.PI + rand(-0.5, 0.5))];
    // in order from one end to the other
    via.sort(
      (p, q) =>
        Math.hypot(p[0] - ends[0][0], p[1] - ends[0][1]) -
        Math.hypot(q[0] - ends[0][0], q[1] - ends[0][1]),
    );
    build(town.route([ends[0], ...via, ends[1]]));
  }

  // ---- place side-by-side lines ----
  const lw = u * rand(0.15, 0.23);
  const pitch = lw * 1.18;
  // How far a line sits to the side of its track. The lines on a stretch are ordered across it as seen by the first of
  // them going its own way, so they keep their places round bends.
  const first = new Map();
  lines.forEach(({path}, id) => {
    for (let i = 0; i < path.length - 1; i++) {
      const d = dirOf(path[i], path[i + 1]);
      const e = town.edge(path[i], d);
      if (town.track.get(e)[0] === id && !first.has(e)) first.set(e, d);
    }
  });
  const shift = (p, d, id) => {
    const e = town.edge(p, d);
    const on = town.track.get(e);
    const k = (on.indexOf(id) - (on.length - 1) / 2) * pitch;
    const [nx, ny] = unit(DIRS[first.get(e)]);
    return [-ny * k, nx * k];
  };
  const taken = []; // points on lines, for names to keep off
  lines.forEach((line, id) => {
    const {path, closed} = line;
    const n = path.length - 1;
    const segs = range(n, i => {
      const d = dirOf(path[i], path[i + 1]);
      const [sx, sy] = shift(path[i], d, id);
      return {
        d,
        a: [X(path[i][0]) + sx, Y(path[i][1]) + sy],
        b: [X(path[i + 1][0]) + sx, Y(path[i + 1][1]) + sy],
      };
    });
    const pts = [];
    const join = (s, t) => {
      const [ux, uy] = DIRS[s.d];
      const [vx, vy] = DIRS[t.d];
      const cross = ux * vy - uy * vx;
      const [ex, ey] = [t.a[0] - s.b[0], t.a[1] - s.b[1]];
      if (cross) {
        const k = (ex * vy - ey * vx) / cross;
        pts.push([s.b[0] + ux * k, s.b[1] + uy * k]);
      } else if (Math.hypot(ex, ey) > 0.1) {
        // straight on, but moving over to make room
        const [wx, wy] = unit(DIRS[s.d]);
        const k = u * 0.22;
        pts.push([s.b[0] - wx * k, s.b[1] - wy * k]);
        pts.push([t.a[0] + wx * k, t.a[1] + wy * k]);
      }
    };
    if (!closed) pts.push(segs[0].a);
    for (let i = 0; i < n - 1; i++) join(segs[i], segs[i + 1]);
    if (closed) join(segs[n - 1], segs[0]);
    else pts.push(segs[n - 1].b);
    line.d = rounded(pts, u * 0.4, closed);
    for (const {a, b} of segs)
      for (let t = 0; t < 1; t += 0.125)
        taken.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  });

  // ---- the ground: water and zones ----
  const quiet = labDist(ground, ink) > 0.5 ? 0.12 : 0.16;
  if (chance(0.3)) {
    const c = mix(ground, ink, quiet * 0.45);
    for (const [k, fill] of [
      [0.86, c],
      [0.5, mix(ground, ink, quiet * 0.9)],
    ])
      svg.node('rect', {
        x: f(W / 2 - (W / 2) * k),
        y: f(H / 2 - (H / 2) * k),
        width: f(W * k),
        height: f(H * k),
        rx: f(u * 1.4),
        fill,
      });
  }
  if (chance(0.7)) {
    // a river, found its own way across an empty town
    const wild = new Town(cols, rows);
    const across = W > H;
    const [p, q] = [rand(0.2, 0.8), rand(0.2, 0.8)];
    const course = wild.route(
      across
        ? [
            snap(0, p * rows),
            snap(mid[0], rand(0.25, 0.75) * rows),
            snap(cols, q * rows),
          ]
        : [
            snap(p * cols, 0),
            snap(rand(0.25, 0.75) * cols, mid[1]),
            snap(q * cols, rows),
          ],
    );
    const water = shuffle(fg).find(c => labDist(c, ground) >= 0.2) ?? ink;
    // half a cell off the grid, so that it doesn't follow the tracks
    if (course) {
      const e = svg.node('path', {
        d: rounded(
          course.map(([x, y]) => [X(x + 0.5), Y(y + 0.5)]),
          u * 0.5,
        ),
        fill: 'none',
        stroke: mix(ground, water, 0.28),
        'stroke-width': f(u * rand(0.55, 0.95)),
      });
      e.style.animationDuration = '1s';
    }
  }

  // ---- lines ----
  const colors = lineColors(lines.length, ground, shuffle(fg));
  const DRAW = 1.1;
  lines.forEach((line, i) => {
    line.color = colors[i % colors.length];
    line.start = 0.15 + (i / lines.length) * 0.5;
    ctx.cellDelay = line.start;
    const draw = (stroke, width) => {
      const e = svg.node('path', {
        d: line.d,
        fill: 'none',
        stroke,
        'stroke-width': f(width),
        'stroke-linejoin': 'round',
      });
      e.style.animationDuration = `${DRAW}s`;
      e.style.animationTimingFunction = 'ease-in-out';
    };
    draw(line.color, lw);
    // out of colors: a stripe down the middle tells a repeat from the original
    if (i >= colors.length) draw(ground, lw * 0.34);
  });

  // ---- stations ----
  const stops = new Map();
  lines.forEach(({path, closed, start}, id) => {
    const n = path.length;
    path.forEach((p, i) => {
      const key = p.join();
      if (!stops.has(key))
        stops.set(key, {p, edges: new Map(), end: false, when: 0});
      const s = stops.get(key);
      s.when = Math.max(s.when, start + (i / n) * DRAW);
      if (i) s.edges.set(dirOf(p, path[i - 1]), id);
      if (i < n - 1) s.edges.set(dirOf(p, path[i + 1]), id);
      if (!closed && (i === 0 || i === n - 1)) s.end = true;
    });
  });
  const paper = hexToOklch(ground)[0] > 0.6 ? '#ffffff' : ground;
  const style = pick(['tick', 'dot', 'dot']);
  const often = rand(0.6, 0.9);
  const size = u * rand(0.2, 0.24);
  const named = chance(0.8);
  const {lang, next: name} = placeNames();
  // short names in intricate characters: there is room to set them larger, and need
  const type = size * (/^(ja|ko|zh)/.test(lang) ? 1.22 : 1);
  const labels = [];
  const circles = []; // interchanges, as [x, y, radius]
  const pop = (e, when) => {
    e.style.transformBox = 'fill-box';
    e.style.transformOrigin = 'center';
    e.style.setProperty('--t0', 'scale(0)');
    e.style.animation = `fin .35s cubic-bezier(.3,1.5,.5,1) ${when.toFixed(3)}s both`;
  };
  const fits = ([x0, y0, x1, y1]) => {
    const m = size * 0.5;
    if (x0 < m || y0 < m || x1 > W - m || y1 > H - m) return false;
    const pad = lw * 0.6;
    const gap = size * 0.6; // more than a space, so that names don't run together
    return (
      !taken.some(
        ([x, y]) =>
          x > x0 - pad && x < x1 + pad && y > y0 - pad && y < y1 + pad,
      ) &&
      !circles.some(
        ([x, y, r]) =>
          Math.hypot(x - clamp(x, x0, x1), y - clamp(y, y0, y1)) < r,
      ) &&
      !labels.some(
        b => x0 < b[2] + gap && x1 > b[0] - gap && y0 < b[3] && y1 > b[1],
      )
    );
  };
  // Tries each side in turn; returns the one the name went on.
  const label = (x, y, r, sides, big, when) => {
    if (!named) return null;
    const text = name();
    if (!text) return null;
    const px = type * (big ? 1.18 : 1);
    const weight = big ? 700 : 500;
    const {w, up, down} = measure(text, px, weight, lang);
    for (const [nx, ny] of sides) {
      const [cx, cy] = [x + nx * (r + px * 0.45), y + ny * (r + px * 0.45)];
      const side = Math.abs(nx) < 0.3 ? 0 : Math.sign(nx);
      const x0 = cx - (side === 0 ? w / 2 : side < 0 ? w : 0);
      // the baseline: beside the station, or clear below or above it
      let base = cy + px * 0.35;
      if (ny > 0.3) base = cy + up - px * 0.15;
      else if (ny < -0.3) base = cy - down + px * 0.15;
      const box = [x0, base - up, x0 + w, base + down];
      if (!fits(box)) continue;
      labels.push(box);
      ctx.cellDelay = when + 0.15;
      const t = svg.node('text', {
        x: f(cx),
        y: f(base),
        lang, // Chinese and Japanese share characters but not their shapes
        fill: ink,
        'font-family': FONT,
        'font-size': f(px),
        'font-weight': weight,
        'text-anchor': ['end', 'middle', 'start'][side + 1],
      });
      t.textContent = text;
      t.style.setProperty('--t0', 'none');
      t.style.setProperty('--t1', 'none');
      t.style.animation = `fin .4s ease ${ctx.cellDelay.toFixed(3)}s both`;
      return [nx, ny];
    }
    return null;
  };
  // interchanges first, so that they get the best of the room for names
  const all = [...stops.values()].map(s => ({
    ...s,
    big: s.edges.size > 2,
    x: X(s.p[0]),
    y: Y(s.p[1]),
  }));
  all.sort((a, b) => b.big - a.big);
  // the most lines side by side at a station
  const widthAt = ({p, edges}) =>
    Math.max(
      ...[...edges.keys()].map(d => town.track.get(town.edge(p, d)).length),
    );
  const radius = s => Math.max(lw * 1.05, (widthAt(s) * pitch) / 2 + lw * 0.35);
  for (const s of all)
    if (s.big) circles.push([s.x, s.y, radius(s) + lw * 0.2]);
  for (const s of all) {
    const {edges, end, when, big, x, y} = s;
    if (x < 0 || y < 0 || x > W || y > H) continue;
    const dirs = [...edges.keys()];
    const width = widthAt(s);
    if (big) {
      const r = radius(s);
      pop(
        svg.node('circle', {
          cx: f(x),
          cy: f(y),
          r: f(r),
          fill: paper,
          stroke: ink,
          'stroke-width': f(lw * 0.36),
        }),
        when,
      );
      const sides = [0, 4, 7, 1, 5, 3, 6, 2].map(d => unit(DIRS[d]));
      label(x, y, r + lw * 0.2, sides, true, when);
      continue;
    }
    if (!end && !chance(often)) continue;
    const [dx, dy] = unit(DIRS[dirs[0]]);
    // to the right of the line for preference, or above it
    const n = dy > 0.3 || dx < -0.9 ? [dy, -dx] : [-dy, dx];
    const sides = [n, [-n[0], -n[1]]];
    const reach = (width * pitch) / 2;
    const color = lines[edges.get(dirs[0])].color;
    if (end) {
      // a bar across the end of the line
      const k = reach + lw * 0.7;
      const e = svg.node('path', {
        d: `M${f(x - n[0] * k)} ${f(y - n[1] * k)}L${f(x + n[0] * k)} ${f(y + n[1] * k)}`,
        stroke: color,
        'stroke-width': f(lw),
      });
      pop(e, when);
      label(x, y, reach + lw * 0.8, [unit([-dx, -dy]), ...sides], false, when);
      continue;
    }
    const side = label(x, y, reach + lw * 0.35, sides, false, when);
    if (style === 'tick' && width === 1) {
      const [nx, ny] = side ?? sides[0];
      const k = reach + lw * 0.45;
      const e = svg.node('path', {
        d: `M${f(x)} ${f(y)}L${f(x + nx * k)} ${f(y + ny * k)}`,
        stroke: color,
        'stroke-width': f(lw * 0.7),
      });
      pop(e, when);
    } else {
      // a dot, or a capsule across all the lines that stop here
      const k = Math.max(0, reach - pitch / 2);
      const e = svg.node('path', {
        d: `M${f(x - n[0] * k)} ${f(y - n[1] * k)}L${f(x + n[0] * k + 0.01)} ${f(y + n[1] * k + 0.01)}`,
        stroke: paper,
        'stroke-width': f(lw * 0.62),
        'stroke-linecap': 'round',
      });
      e.style.setProperty('--t0', 'none');
      e.style.setProperty('--t1', 'none');
      e.style.animation = `fin .3s ease ${when.toFixed(3)}s both`;
    }
  }
  ctx.cellDelay = undefined;
}
