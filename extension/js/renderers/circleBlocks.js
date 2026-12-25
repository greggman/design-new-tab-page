import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  wpick,
  mix,
  range,
  svgRoot,
  labDist,
  groundScheme,
  rrange,
} from '../utils.js';
// Circle blocks: a grid completely filled with solid rectangles of a few fixed sizes, each holding solid circles —
// one or two in a square, one to three in anything longer. The rectangles either butt together or all stand
// the same distance apart.

// [columns, rows, weight]; the long ones are also used turned
const SIZES = [
  [1, 1, 1],
  [1, 2, 1.6],
  [1, 3, 1.3],
  [1, 4, 0.9],
  [1, 5, 0.7],
  [2, 2, 1.6],
  [2, 3, 1.3],
  [3, 3, 0.8],
].flatMap(([w, h, k]) =>
  w === h
    ? [[w, h, k]]
    : [
        [w, h, k],
        [h, w, k],
      ],
);

// Cover cols×rows with rectangles. Empty cells are taken in random order and each gets a random size, at any
// offset that covers the cell and fits; 1×1 always does. (Filling in reading order would leave the small ones
// along the right and bottom edges.)
function pack(cols, rows) {
  const owner = range(rows, () => Array(cols).fill(null));
  const rects = [];
  for (const cell of shuffle(range(cols * rows, i => i))) {
    const cx = cell % cols;
    const cy = Math.floor(cell / cols);
    if (owner[cy][cx]) continue;
    const fits = [];
    for (const [w, h, k] of SIZES) {
      const at = [];
      for (let y = cy - h + 1; y <= cy; y++)
        for (let x = cx - w + 1; x <= cx; x++)
          if (
            x >= 0 &&
            y >= 0 &&
            x + w <= cols &&
            y + h <= rows &&
            range(w * h, i => owner[y + Math.floor(i / w)][x + (i % w)]).every(
              o => !o,
            )
          )
            at.push({x, y, w, h});
      if (at.length) fits.push([at, k]);
    }
    const r = pick(wpick(fits));
    for (let i = 0; i < r.w * r.h; i++)
      owner[r.y + Math.floor(i / r.w)][r.x + (i % r.w)] = r;
    rects.push(r);
  }
  return {rects, owner};
}

// Rectangles sharing an edge with r.
function neighbours(r, owner) {
  const out = new Set();
  for (let i = 0; i < r.w; i++) {
    out.add(owner[r.y - 1]?.[r.x + i]);
    out.add(owner[r.y + r.h]?.[r.x + i]);
  }
  for (let j = 0; j < r.h; j++) {
    out.add(owner[r.y + j][r.x - 1]);
    out.add(owner[r.y + j][r.x + r.w]);
  }
  out.delete(undefined);
  return [...out];
}

// Circles for a w×h box as [x, y, radius, inside?]; `fill` is how much of the room available they take up, and
// `inside` marks a circle drawn on top of the previous one.
function circlesIn(w, h, square, fill) {
  const s = Math.min(w, h);
  const long = Math.max(w, h);
  const cx = w / 2;
  const cy = h / 2;
  if (square) {
    const R = (s / 2) * fill;
    if (chance(0.45)) return [[cx, cy, R]];
    if (chance(0.55))
      return [
        [cx, cy, R],
        [cx, cy, R * rand(0.35, 0.62), true],
      ];
    // two in opposite corners
    const d = pick([-1, 1]);
    return [-1, 1].map(k => [cx + (k * w) / 4, cy + (k * d * h) / 4, R / 2]);
  }
  const n = ri(1, 3);
  const at = (t, r) => (w > h ? [t, cy, r] : [cx, t, r]);
  // full-width circles if that many fit, otherwise as big as an even share of the length allows
  const d = Math.min(s, long / n);
  const r = (d / 2) * fill;
  const ends = lerp => d / 2 + (long - d) * lerp;
  const even = range(n, i => ((i + 0.5) * long) / n);
  const spread =
    n === 1 ? [pick([ends(0), ends(1)])] : range(n, i => ends(i / (n - 1)));
  const flip = chance(0.5);
  const bunched = range(n, i => {
    const t = d * (i + 0.5);
    return flip ? long - t : t;
  });
  return pick([even, spread, bunched]).map(t => at(t, r));
}

export default function circleBlocks() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();

  // whole cells across both ways, so nothing is cut off at the edges; they come out square to within a few percent
  const c = S / ri(5, 10);
  const spaced = chance(0.6);
  const gap = spaced ? c * rand(0.05, 0.16) : 0;
  const cols = Math.max(1, Math.round((W - gap) / c));
  const rows = Math.max(1, Math.round((H - gap) / c));
  const cw = (W - gap) / cols;
  const ch = (H - gap) / rows;

  // At least four colours, so neighbours can nearly always differ. The ground itself is only a block colour when
  // there are no gaps; with gaps such a block would look like a hole.
  const pal = [];
  for (const o of [
    ...fg.slice(0, ri(2, 5)),
    ink,
    ...(spaced ? [] : [ground]),
    ...fg.map(q => mix(q, ink, 0.45)),
    mix(ground, ink, 0.4),
  ])
    if (
      pal.length < 6 &&
      pal.every(q => labDist(q, o) >= 0.12) &&
      (!spaced || labDist(o, ground) >= 0.15)
    )
      pal.push(o);
  const dots = [...pal, ground];
  const against = b => {
    const ok = dots.filter(o => labDist(o, b) >= 0.22);
    return ok.length
      ? pick(ok)
      : dots.reduce((m, o) => (labDist(o, b) > labDist(m, b) ? o : m));
  };

  const {rects, owner} = pack(cols, rows);
  for (const r of rects) {
    const used = neighbours(r, owner).map(q => q.color);
    const free = pal.filter(o => !used.includes(o));
    r.color = pick(free.length ? free : pal);
  }

  // one or two circle sizes for the whole design: touching the sides, or with room around them
  const fills = shuffle([1, 0.84, 0.66]).slice(0, ri(1, 2));
  const order = shuffle(rects);
  rrange(0, order.length, i => {
    const r = order[i];
    const x = gap + r.x * cw;
    const y = gap + r.y * ch;
    const w = r.w * cw - gap;
    const h = r.h * ch - gap;
    const lap = spaced ? 0 : 0.6; // butted blocks overlap a hair, or the ground shows through the seams
    svg.node('rect', {
      x: (x - lap).toFixed(1),
      y: (y - lap).toFixed(1),
      width: (w + 2 * lap).toFixed(1),
      height: (h + 2 * lap).toFixed(1),
      fill: r.color,
    });
    r.circles = circlesIn(w, h, r.w === r.h, pick(fills)).map(q => [
      x + q[0],
      y + q[1],
      q[2],
      q[3],
    ]);
  });
  // circles go on after every block, so a neighbour's overlap can't shave one that touches the edge
  rrange(0, order.length, i => {
    const {circles, color} = order[i];
    const main = against(color);
    ctx.cellDelay += 0.25;
    for (const [x, y, r, inside] of circles) {
      const e = svg.node('circle', {
        cx: x.toFixed(1),
        cy: y.toFixed(1),
        r: r.toFixed(1),
        fill: inside ? against(main) : main,
      });
      // each grows from its own centre
      e.style.transformBox = 'fill-box';
      e.style.transformOrigin = 'center';
      e.style.setProperty('--t0', 'scale(.3)');
    }
  });
}
