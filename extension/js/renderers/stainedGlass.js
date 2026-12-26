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
  hexToOklch,
  oklchToHex,
  groundScheme,
} from '../utils.js';
import {noise} from '../fields.js';
// Stained glass, made by cutting. It starts as one sheet the size of the canvas. A few long curves sweep across it,
// perhaps with a disc or two, and each region that leaves is cut up in a way of its own: a lattice, rays, ribs that
// follow one of the curves, or shards. Cuts that would leave a sliver are not made, as a glazier wouldn't.
// For the reveal the lead is drawn, and then the glass grows to fill it.

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- curves to cut along ---------- */

// Each has side(p), negative on one side and positive on the other; along(p), how far along it a point on it is; and
// at(t), the point that far along.

// a line through o in direction `angle`, pushed aside by bend(t)
function sweep(o, angle, bend = () => 0) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const along = ([x, y]) => (x - o[0]) * c + (y - o[1]) * s;
  return {
    along,
    side: p => (p[1] - o[1]) * c - (p[0] - o[0]) * s - bend(along(p)),
    at: t => {
      const b = bend(t);
      return [o[0] + t * c - b * s, o[1] + t * s + b * c];
    },
    beside: d => sweep(o, angle, t => bend(t) + d),
  };
}
function round(o, r) {
  return {
    o,
    r,
    along: ([x, y]) => Math.atan2(y - o[1], x - o[0]) * r,
    side: ([x, y]) => Math.hypot(x - o[0], y - o[1]) - r,
    at: t => [o[0] + r * Math.cos(t / r), o[1] + r * Math.sin(t / r)],
    beside: d => (r + d > 0 ? round(o, r + d) : null),
  };
}

/* ---------- panes ---------- */

function areaOf(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  return a / 2;
}
function lengthOf(pts) {
  let l = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
    l += Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
  return l;
}
function middleOf(pts) {
  let [x, y, a] = [0, 0, 0];
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [p, q] = [pts[j], pts[i]];
    const k = p[0] * q[1] - q[0] * p[1];
    x += (p[0] + q[0]) * k;
    y += (p[1] + q[1]) * k;
    a += k;
  }
  return [x / (3 * a), y / (3 * a)];
}
function holds(pts, [x, y]) {
  let within = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [p, q] = [pts[i], pts[j]];
    if (
      p[1] > y !== q[1] > y &&
      x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]
    )
      within = !within;
  }
  return within;
}

// Cuts a pane along a curve. Returns the pieces, or just the pane if the curve misses it or a piece would be too thin.
function cut(pane, curve, step, thin) {
  const ring = [];
  const marks = [];
  const n = pane.length;
  let before = curve.side(pane[n - 1]) || 1e-6;
  for (let i = 0; i < n; i++) {
    const now = curve.side(pane[i]) || 1e-6;
    if (before < 0 !== now < 0) {
      const t = before / (before - now);
      const q = pane[(i + n - 1) % n];
      const p = [lerp(q[0], pane[i][0], t), lerp(q[1], pane[i][1], t)];
      ring.push(p);
      marks.push({p, t: curve.along(p)});
    }
    ring.push(pane[i]);
    before = now;
  }
  if (marks.length < 2 || marks.length % 2) return [pane];
  marks.sort((a, b) => a.t - b.t);
  // between every other pair of crossings the curve is inside the pane
  const pairs = shift =>
    range(marks.length / 2, i => {
      const a = marks[2 * i + shift];
      const b = marks[(2 * i + 1 + shift) % marks.length];
      return [a, b, b.t < a.t ? b.t + TAU * curve.r : b.t];
    });
  let chords = pairs(0);
  if (curve.r && !holds(pane, curve.at((chords[0][0].t + chords[0][2]) / 2)))
    chords = pairs(1);
  let pieces = [ring];
  for (const [a, b, end] of chords) {
    const k = Math.max(1, Math.ceil((end - a.t) / step));
    const line = range(k - 1, i => curve.at(lerp(a.t, end, (i + 1) / k)));
    const target = pieces.find(q => q.includes(a.p) && q.includes(b.p));
    if (!target) return [pane];
    const [i, j] = [target.indexOf(a.p), target.indexOf(b.p)];
    const from = (u, v) =>
      u <= v
        ? target.slice(u, v + 1)
        : [...target.slice(u), ...target.slice(0, v + 1)];
    pieces = pieces.filter(q => q !== target);
    pieces.push(
      [...from(i, j), ...[...line].reverse()],
      [...from(j, i), ...line],
    );
  }
  const areas = pieces.map(q => Math.abs(areaOf(q)));
  const whole = Math.abs(areaOf(pane));
  // Where a curve only grazes the pane, its crossings can be mispaired; the pieces then don't add up.
  if (Math.abs(areas.reduce((a, b) => a + b) - whole) > whole * 0.002 + 1)
    return [pane];
  return pieces.every((q, k) => areas[k] / lengthOf(q) > thin)
    ? pieces
    : [pane];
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

export default function stainedGlass() {
  const {W, H, S} = ctx;
  const {ground, gL} = groundScheme();
  // the bench the window is made on, never so dark that the lead wouldn't show
  const [, gC, gH] = hexToOklch(ground);
  const bench = oklchToHex(clamp(gL, 0.42, 0.93), gC * 0.6, gH);
  ctx.root.style.background = bench;
  const colors = glassColors();
  const lead = mix('#0b0b0e', pick(colors), 0.07);
  const step = S * 0.025;
  const thin = S * 0.0065;

  // the sheet, a little larger than the canvas
  const [x0, y0, x1, y1] = [-S * 0.03, -S * 0.03, W + S * 0.03, H + S * 0.03];
  const wide = x1 - x0;
  const side = (p, q) => {
    const k = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step);
    return range(k, i => [lerp(p[0], q[0], i / k), lerp(p[1], q[1], i / k)]);
  };
  const corners = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  let panes = [corners.flatMap((p, i) => side(p, corners[(i + 1) % 4]))];
  const cutAll = (list, curve) =>
    curve ? list.flatMap(p => cut(p, curve, step, thin)) : list;
  const anywhere = (margin = 0.1) => [
    x0 + wide * rand(margin, 1 - margin),
    H * rand(margin, 1 - margin),
  ];

  // ---- the long curves ----
  const lean = rand(0, Math.PI); // most of them go much the same way
  const wave = () => {
    const [a, l, p] = [S * rand(0.03, 0.14), S * rand(0.13, 0.3), rand(0, TAU)];
    const [b, q] = [a * rand(0, 0.5), rand(0, TAU)];
    return t => a * Math.sin(t / l + p) + b * Math.sin((t / l) * 1.7 + q);
  };
  const curves = [];
  const sorts = pick([
    ['wave'],
    ['wave', 'line'],
    ['arc'],
    ['arc', 'wave'],
    ['line'],
    ['line', 'arc'],
  ]);
  for (let i = ri(1, 3) + (W > 2 * H ? 1 : 0); i > 0; i--) {
    const sort = pick(sorts);
    const o = anywhere();
    const angle = lean + (chance(0.7) ? rand(-0.35, 0.35) : rand(0.8, 2.2));
    let curve;
    if (sort === 'wave') curve = sweep(o, angle, wave());
    if (sort === 'line') curve = sweep(o, angle);
    if (sort === 'arc') {
      // through o, bulging one way or the other
      const r = S * rand(0.5, 1.6);
      const t = angle + (chance(0.5) ? 1 : -1) * (Math.PI / 2);
      curve = round([o[0] + r * Math.cos(t), o[1] + r * Math.sin(t)], r);
    }
    curves.push(curve);
    // some are a band, or a few
    if (chance(0.55)) {
      const gap = S * rand(0.05, 0.16) * pick([-1, 1]);
      range(ri(1, 3), k => curves.push(curve.beside(gap * (k + 1))));
    }
  }
  for (const c of curves) panes = cutAll(panes, c);

  // the whole of a disc, or as much of it as is on the sheet
  const roundPane = (o, r) => {
    const n = Math.max(24, Math.ceil((TAU * r) / step));
    const c = round(o, r);
    let parts = [range(n, k => c.at((k / n) * TAU * r))];
    for (const [k, p] of corners.entries()) {
      const q = corners[(k + 1) % 4];
      const edge = sweep(p, Math.atan2(q[1] - p[1], q[0] - p[0]));
      parts = parts
        .flatMap(w => cut(w, edge, step, 0))
        .filter(w => edge.side(middleOf(w)) > 0);
    }
    return parts;
  };

  // ---- discs, more often than not lying on one of the curves ----
  const discs = [];
  const inner = []; // the panes inside them
  for (let i = pick([0, 1, 1, 1, 2, 3]); i > 0; i--) {
    const r = S * pick([rand(0.07, 0.14), rand(0.14, 0.26), rand(0.26, 0.42)]);
    let o = anywhere();
    const on = pick(curves.filter(Boolean));
    if (chance(0.6)) {
      const p = on.at(on.along(o));
      if (p[0] > x0 && p[0] < x1 && p[1] > 0 && p[1] < H) o = p;
    }
    if (
      discs.some(
        d => Math.hypot(d.o[0] - o[0], d.o[1] - o[1]) < d.r + r + S * 0.05,
      )
    )
      continue;
    // Glass can't have a hole in it, so what surrounds a disc has to be in at least two pieces.
    if (panes.length === 1) panes = cutAll(panes, sweep(o, lean));
    const disc = round(o, r);
    if (
      !panes.some(p => {
        const s = p.map(disc.side);
        return Math.min(...s) < 0 && Math.max(...s) > 0;
      })
    )
      panes = panes.flatMap(p =>
        holds(p, o) ? cut(p, sweep(o, lean), step, thin) : [p],
      );
    const parts = panes.flatMap(p => cut(p, disc, step, 0));
    panes = parts.filter(p => p.some(q => disc.side(q) > 1));
    discs.push(disc);
    inner.push({disc, panes: roundPane(o, r)});
  }
  const focus = discs[0]?.o ?? anywhere(0);

  // ---- cutting up a region; each way returns its panes and a number for each, to color it by ----
  const size = S * rand(0.075, 0.13);
  const ways = {
    lattice(list, k) {
      const o = anywhere();
      const a = pick([lean, 0, Math.PI / 4, rand(0, Math.PI)]);
      const b = a + pick([Math.PI / 2, 1.1, 1.9]);
      const gaps = [k * rand(0.8, 1.2), k * rand(0.8, 1.6)];
      const far = Math.hypot(W, H);
      for (const [i, t] of [a, b].entries())
        for (let d = -far; d < far; d += gaps[i])
          list = cutAll(
            list,
            sweep(o, t, () => d),
          );
      const [u, v] = [sweep(o, a), sweep(o, b)];
      return [
        list,
        p => Math.floor(u.side(p) / gaps[0]) + Math.floor(v.side(p) / gaps[1]),
      ];
    },
    rays(list, k, o = focus) {
      const d = Math.max(
        ...list.flat().map(p => Math.hypot(p[0] - o[0], p[1] - o[1])),
      );
      const n = clamp(Math.round((TAU * d * 0.4) / k), 8, 30);
      const turn = rand(0, TAU);
      // a ray is half a line, so it cuts only what is on its own side
      const angles = range(n, i => turn + ((i + rand(-0.2, 0.2)) / n) * TAU);
      for (const t of angles) {
        const [c, s] = [Math.cos(t), Math.sin(t)];
        list = list.flatMap(p =>
          p.some(q => (q[0] - o[0]) * c + (q[1] - o[1]) * s < -1)
            ? cutHalf(p, o, t)
            : cut(p, sweep(o, t), step, thin),
        );
      }
      // then across, each at a distance of its own
      list = list.flatMap(p => {
        let parts = [p];
        const far = Math.max(
          ...p.map(q => Math.hypot(q[0] - o[0], q[1] - o[1])),
        );
        for (let r = k * rand(0.8, 2.5); r < far; r += k * rand(1.2, 3))
          parts = cutAll(parts, round(o, r));
        return parts;
      });
      return [
        list,
        ([x, y]) =>
          Math.floor(((Math.atan2(y - o[1], x - o[0]) - turn) / TAU + 2) * n),
      ];
    },
    ribs(list, k) {
      const along = pick(curves.filter(Boolean));
      const gap = k * rand(0.7, 1.2);
      const far = Math.hypot(W, H);
      for (let d = -far; d < far; d += gap)
        list = cutAll(list, along.beside(d));
      const long = rand(2, 4.5);
      list = list.flatMap(p => split(p, k * k * long, true));
      return [list, p => Math.floor(along.side(p) / gap)];
    },
    shards(list, k) {
      return [
        list.flatMap(p => split(p, k * k * rand(1.2, 3))),
        () => ri(0, 9),
      ];
    },
  };
  // only the part of the pane ahead of o
  function cutHalf(p, o, t) {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    const m = middleOf(p);
    return (m[0] - o[0]) * c + (m[1] - o[1]) * s > 0 && !holds(p, o)
      ? cut(p, sweep(o, t), step, thin)
      : [p];
  }
  // Halves a pane across its length, and the halves in turn, until they are small enough.
  function split(p, most, square = false, deep = 0) {
    if (Math.abs(areaOf(p)) < most * rand(0.8, 1.5) || deep > 8) return [p];
    const m = middleOf(p);
    let [xx, xy, yy] = [0, 0, 0];
    for (const [x, y] of p) {
      xx += (x - m[0]) ** 2;
      xy += (x - m[0]) * (y - m[1]);
      yy += (y - m[1]) ** 2;
    }
    const axis = Math.atan2(2 * xy, xx - yy) / 2;
    for (let i = 0; i < 4; i++) {
      const jitter = square ? 0.12 : 0.6;
      const a = axis + Math.PI / 2 + rand(-jitter, jitter) + i * 0.4;
      const l = Math.sqrt(Math.abs(areaOf(p)));
      const o = [m[0] + l * rand(-0.15, 0.15), m[1] + l * rand(-0.15, 0.15)];
      const b = square ? 0 : rand(-0.25, 0.25) / l;
      const parts = cut(
        p,
        sweep(o, a, t => b * t * t),
        step,
        thin,
      );
      if (parts.length > 1)
        return parts.flatMap(q => split(q, most, square, deep + 1));
    }
    return [p];
  }

  // ---- cut them, and color them ----
  const drift = noise(S * 0.45);
  const farthest = Math.hypot(wide, H);
  const glass = []; // {pts, color}
  let last = null;
  const settle = (list, number) => {
    // two or three colors to a region, one of them mostly
    const own = shuffle(colors.filter(c => c !== last)).slice(0, ri(2, 3));
    last = own[0];
    const pale = chance(0.35) ? rand(0.35, 0.7) : 0;
    const manner = pick(['turns', 'turns', 'drift', 'drift', 'far']);
    for (const pts of list) {
      const m = middleOf(pts);
      const away = Math.hypot(m[0] - focus[0], m[1] - focus[1]) / farthest;
      const i = number(m);
      const t = {
        turns: (((i % own.length) + own.length) % own.length) / own.length,
        drift: clamp(drift(...m) * 0.7 + 0.5 + rand(-0.12, 0.12), 0, 0.999),
        far: clamp(away * 1.4 + rand(-0.1, 0.1), 0, 0.999),
      }[manner];
      let color = own[Math.floor(t * own.length)];
      if (chance(0.06)) color = pick(colors);
      if (pale) color = mix(color, '#ffffff', pale * rand(0.8, 1.2));
      // brighter toward the focus
      const [L, C, h] = hexToOklch(color);
      color = oklchToHex(
        clamp(L + 0.07 - away * 0.2 + rand(-0.035, 0.035), 0.3, 0.97),
        C,
        h,
      );
      glass.push({pts, m, color});
    }
  };
  const favorites = shuffle(Object.keys(ways)).slice(0, ri(2, 3));
  for (const region of panes) {
    const big = Math.abs(areaOf(region));
    // a small one may be left whole
    if (big < S * S * 0.02 && chance(0.5)) {
      settle([region], () => 0);
      continue;
    }
    const k = size * pick([0.75, 1, 1, 1.5, 2]);
    settle(...ways[pick(favorites)]([region], k));
  }
  for (const {disc, panes: parts} of inner) {
    // whole, or rings about the middle, some of them cut into segments
    const rings = disc.r < S * 0.1 ? ri(0, 1) : ri(0, 3);
    let list = parts;
    const radii = range(
      rings,
      i => disc.r * clamp((i + rand(0.8, 1.2)) / (rings + 1), 0.2, 0.9),
    );
    if (!rings) {
      if (disc.r > S * 0.12 && chance(0.6))
        settle(...ways[pick(favorites)](list, size));
      else settle(list, () => 0);
      continue;
    }
    // cut like a cake first and then in rings, with the middle put back whole
    const n = 2 * ri(3, 8);
    const turn = rand(0, TAU);
    for (let i = 0; i < n / 2; i++)
      list = list.flatMap(p =>
        cut(p, sweep(disc.o, turn + (i * TAU) / n), step, 0),
      );
    for (const r of radii)
      list = list.flatMap(p => cut(p, round(disc.o, r), step, 0));
    for (let i = 1; i <= rings; i++) {
      const [a, b] = [radii[i - 1], radii[i] ?? disc.r];
      const ring = list.filter(p =>
        p.every(q => {
          const d = disc.side(q) + disc.r;
          return d > a - 1 && d < b + 1;
        }),
      );
      settle(ring, ([x, y]) =>
        Math.floor(
          ((Math.atan2(y - disc.o[1], x - disc.o[0]) - turn) / TAU + 2) * n,
        ),
      );
    }
    settle(roundPane(disc.o, radii[0]), () => 0);
  }

  // ---- draw ----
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
  ctx.root.append(canvas);
  ctx.idx++;

  // The work goes across the window from one side, or outward from the focus.
  const way = rand(0, TAU);
  const outward = discs.length > 0 && chance(0.6);
  const order = ([x, y]) =>
    outward
      ? Math.hypot(x - focus[0], y - focus[1])
      : x * Math.cos(way) + y * Math.sin(way);
  const all = glass.map(g => order(g.m));
  const [least, most] = [Math.min(...all), Math.max(...all)];
  for (const [i, g] of glass.entries()) {
    g.when = (all[i] - least) / (most - least || 1);
    g.late = rand(0, 1);
    g.length = lengthOf(g.pts);
    g.path = new Path2D();
    g.pts.forEach((p, j) => (j ? g.path.lineTo(...p) : g.path.moveTo(...p)));
    g.path.closePath();
    // handmade glass is uneven, lighter at one side than the other
    const a = rand(0, TAU);
    const r = Math.sqrt(Math.abs(areaOf(g.pts))) * 0.7;
    const [dx, dy] = [Math.cos(a) * r, Math.sin(a) * r];
    g.fill = page.createLinearGradient(
      g.m[0] - dx,
      g.m[1] - dy,
      g.m[0] + dx,
      g.m[1] + dy,
    );
    g.fill.addColorStop(0, mix(g.color, '#ffffff', rand(0.06, 0.26)));
    g.fill.addColorStop(1, mix(g.color, '#000000', rand(0, 0.16)));
  }
  const width = S * rand(0.0045, 0.0085);
  const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
  const TIME = 2.2; // seconds
  const draw = now => {
    page.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    page.fillStyle = bench;
    page.fillRect(0, 0, W, H);
    for (const g of glass) {
      const k = ease((now - 0.55 - g.when * 0.85 - g.late * 0.25) / 0.5);
      if (!k) continue;
      page.save();
      page.translate(g.m[0] * (1 - k), g.m[1] * (1 - k));
      page.scale(k, k);
      page.fillStyle = g.fill;
      page.fill(g.path);
      page.restore();
    }
    page.lineJoin = 'round';
    page.strokeStyle = lead;
    page.lineWidth = width;
    for (const g of glass) {
      const k = ease((now - g.when * 0.8 - g.late * 0.1) / 0.7);
      if (!k) continue;
      page.setLineDash(k < 1 ? [g.length * k, g.length] : []);
      page.stroke(g.path);
    }
    page.setLineDash([]);
  };

  // timed from the first frame, so a slow start doesn't skip any of it
  let start = null;
  const frame = now => {
    if (!canvas.isConnected) return; // another design has replaced this one
    start ??= now;
    const time = Math.min(TIME, (now - start) / 1000);
    draw(time);
    if (time < TIME) requestAnimationFrame(frame);
  };
  draw(0);
  requestAnimationFrame(frame);
}
