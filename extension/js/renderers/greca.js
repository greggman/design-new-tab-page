import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  mix,
  svgRoot,
  groundScheme,
  grid,
  rrange,
  labDist,
  hexToOklch,
  oklchToHex,
} from '../utils.js';
// Greca: the Mesoamerican step-fret (xicalcoliuhqui) — the stone mosaic of Mitla and the Maya friezes, where
// every line turns in right angles and climbs in steps. Three ways to build it:
//
//   maze   — the stepped cousin of the ╱╲ tile maze: each cell holds a STAIRCASE from one corner to the
//            opposite one, in one of the two diagonals, picked at random. Because both ends sit on cell
//            corners the runs join up across the grid, and the result wanders like a maze — but in steps,
//            which is what makes it read as Mitla stonework rather than a tangle of diagonals.
//   frieze — bands of the classic greca: a spine running the width of the band with square spirals hooking
//            off it and step pyramids between, every other band mirrored.
//   mosaic — panels of stone, each carved with one step motif, as the facades at Mitla are laid up.
//
// Every band is cut twice, a dark copy offset behind the light one, which is the shadow in a carved relief.

const f1 = v => v.toFixed(1);
const poly = pts => `M${pts.map(p => `${f1(p[0])} ${f1(p[1])}`).join('L')}`;

// a staircase between two corners of a cell, as a polyline of n treads
function stair(x, y, s, n, flip) {
  const pts = [];
  const step = s / n;
  for (let i = 0; i < n; i++) {
    pts.push([x + i * step, y + (flip ? s - i * step : i * step)]);
    pts.push([x + (i + 1) * step, y + (flip ? s - i * step : i * step)]);
  }
  pts.push([x + s, y + (flip ? 0 : s)]);
  return pts;
}

// One repeat of the fret: a square spiral hooking up off the spine, then a step pyramid. Right angles only —
// every point shares an x or a y with the one before it, which is the whole character of a greca.
function fretUnit(x, y, w, h, turns) {
  const inset = Math.min(w * 0.12, h * 0.16);
  let L = x + w * 0.1;
  let T = y + h * 0.16;
  let R = x + w * 0.52;
  let B = y + h * 0.84;
  const hook = [[L, B]];
  for (let k = 0; k < turns; k++) {
    hook.push([L, T], [R, T], [R, B - inset]);
    B -= inset;
    hook.push([L + inset, B]);
    L += inset;
    T += inset;
    R -= inset;
    if (R - L < inset * 1.6 || B - T < inset * 1.6) break;
  }
  // The step pyramid beside it: build the climb, then mirror it about the apex, so both flanks are stairs.
  // Walking the descent with its own loop is what put a diagonal down one side.
  const px = x + w * 0.6;
  const pw = w * 0.34;
  const n = 3;
  const tread = pw / (n * 2);
  const rise = (h * 0.68) / n;
  const base = y + h * 0.84;
  const up = [[px, base]];
  for (let i = 0; i < n; i++)
    up.push(
      [px + i * tread, base - (i + 1) * rise],
      [px + (i + 1) * tread, base - (i + 1) * rise],
    );
  const mid = px + pw / 2;
  const ps = [
    ...up,
    ...up
      .slice(0, -1)
      .reverse()
      .map(([qx, qy]) => [2 * mid - qx, qy]),
  ];
  return [hook, ps];
}

// the step motifs a single stone can carry
const PANELS = {
  stair: (x, y, s) => [
    stair(x + s * 0.1, y + s * 0.1, s * 0.8, ri(3, 5), chance(0.5)),
  ],
  zigzag: (x, y, s) => {
    const n = ri(2, 3);
    const pts = [];
    const step = (s * 0.8) / (n * 2);
    for (let i = 0; i <= n * 2; i++)
      pts.push([x + s * 0.1 + i * step, y + s * (i % 2 ? 0.25 : 0.75)]);
    return [pts];
  },
  hook: (x, y, s) => {
    // a single square spiral
    const pts = [[x + s * 0.12, y + s * 0.88]];
    let l = x + s * 0.12;
    let r = x + s * 0.88;
    let t = y + s * 0.12;
    let b = y + s * 0.88;
    const inset = s * 0.22;
    for (let k = 0; k < 2 && r - l > inset; k++) {
      pts.push([l, t], [r, t], [r, b - inset * 0.0]);
      l += inset;
      t += inset;
      r -= inset;
      b -= inset;
      pts.push([l + inset * 0.0, b]);
    }
    return [pts];
  },
  terrace: (x, y, s) => {
    // stacked terraces, the pyramid in plan
    const out = [];
    const n = ri(2, 3);
    for (let i = 0; i < n; i++) {
      const m = s * (0.12 + i * 0.13);
      out.push([
        [x + m, y + s - m],
        [x + m, y + m],
        [x + s - m, y + m],
      ]);
    }
    return out;
  },
  cross: (x, y, s) => {
    // the stepped cross
    const a = s * 0.18;
    const c = s / 2;
    return [
      [
        [x + c - a, y + s * 0.12],
        [x + c - a, y + c - a],
        [x + s * 0.12, y + c - a],
        [x + s * 0.12, y + c + a],
        [x + c - a, y + c + a],
        [x + c - a, y + s * 0.88],
        [x + c + a, y + s * 0.88],
        [x + c + a, y + c + a],
        [x + s * 0.88, y + c + a],
        [x + s * 0.88, y + c - a],
        [x + c + a, y + c - a],
        [x + c + a, y + s * 0.12],
        [x + c - a, y + s * 0.12],
      ],
    ];
  },
};

export default function greca() {
  const {ground, fg, ink} = groundScheme();
  const {W, H, S} = ctx;
  const svg = svgRoot();
  const pool = [...fg, ink].filter(c => labDist(c, ground) > 0.22);
  const cs = shuffle(pool.length ? pool : [...fg, ink]);
  const carve = cs[0];
  const second = cs[1 % cs.length];
  const [gL, gC, gHu] = hexToOklch(ground);
  const shadow = oklchToHex(
    gL > 0.5 ? Math.max(0.05, gL - 0.22) : Math.min(0.95, gL + 0.16),
    gC,
    gHu,
  );

  // Every run is drawn twice: a shadow copy pushed down-right, then the band itself — a carved channel.
  const relief = chance(0.7);
  const band = (pts, w, col, closed) => {
    const d = poly(pts) + (closed ? 'Z' : '');
    const common = {
      fill: 'none',
      'stroke-width': f1(w),
      'stroke-linejoin': 'miter',
      'stroke-linecap': 'butt',
      'stroke-miterlimit': 4,
    };
    if (relief) {
      const o = w * 0.34;
      svg.node('path', {
        d: poly(pts.map(([px, py]) => [px + o, py + o])) + (closed ? 'Z' : ''),
        stroke: shadow,
        ...common,
      });
    }
    svg.node('path', {d, stroke: col, ...common});
  };

  const mode = pick(['maze', 'maze', 'frieze', 'mosaic']);

  if (mode === 'maze') {
    // the stepped answer to the ╱╲ maze: one staircase per cell, in one of the two diagonals
    const cell = S / ri(5, 11);
    const cols = Math.ceil(W / cell) + 1;
    const rows = Math.ceil(H / cell) + 1;
    const ox = (W - cols * cell) / 2;
    const oy = (H - rows * cell) / 2;
    const treads = ri(2, 4);
    const w = cell * rand(0.16, 0.26);
    const two = chance(0.35);
    grid(
      cols,
      rows,
      (i, j) => {
        const flip = chance(0.5);
        band(
          stair(ox + i * cell, oy + j * cell, cell, treads, flip),
          w,
          two && chance(0.35) ? second : carve,
        );
      },
      {dur: 1.1},
    );
    return;
  }

  if (mode === 'frieze') {
    const rows = ri(3, 6);
    const bh = H / rows;
    const per = Math.max(2, Math.round(W / (bh * rand(1.1, 1.8))));
    const uw = W / per;
    const w = bh * rand(0.1, 0.16);
    rrange(
      0,
      rows,
      r => {
        const y = r * bh;
        const mirror = r % 2 === 1;
        const col = r % 2 ? second : carve;
        const fix = pts =>
          mirror ? pts.map(([px, py]) => [px, 2 * y + bh - py]) : pts;
        band(
          fix([
            [0, y + bh * 0.84],
            [W, y + bh * 0.84],
          ]),
          w,
          col,
        ); // the spine, running the whole band
        for (let i = 0; i < per; i++) {
          const [hook, pyramid] = fretUnit(i * uw, y, uw, bh, ri(2, 3));
          band(fix(hook), w, col);
          band(fix(pyramid), w, col);
        }
        // the rule between bands
        band(
          [
            [0, y + bh - w * 0.3],
            [W, y + bh - w * 0.3],
          ],
          w * 0.5,
          mix(col, ground, 0.35),
        );
      },
      {dur: 1, order: 'forward'},
    );
    return;
  }

  // mosaic: panels of stone, each carved with one motif
  const cell = S / ri(3, 6);
  const cols = Math.ceil(W / cell) + 1;
  const rows = Math.ceil(H / cell) + 1;
  const ox = (W - cols * cell) / 2;
  const oy = (H - rows * cell) / 2;
  const gap = cell * 0.06;
  const vocab = shuffle(Object.keys(PANELS)).slice(0, ri(2, 4));
  const w = cell * rand(0.09, 0.14);
  grid(
    cols,
    rows,
    (i, j) => {
      const x = ox + i * cell + gap / 2;
      const y = oy + j * cell + gap / 2;
      const s = cell - gap;
      // each stone a shade off its neighbours
      svg.node('rect', {
        x: f1(x),
        y: f1(y),
        width: f1(s),
        height: f1(s),
        fill: oklchToHex(
          Math.min(0.97, Math.max(0.04, gL + rand(-0.04, 0.04))),
          gC,
          gHu,
        ),
      });
      for (const pts of PANELS[pick(vocab)](x, y, s))
        band(pts, w, chance(0.25) ? second : carve);
    },
    {dur: 1.1},
  );
}
