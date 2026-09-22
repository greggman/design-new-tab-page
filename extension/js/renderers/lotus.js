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
  rrange,
  labDist,
  hexToOklch,
  oklchToHex,
} from '../utils.js';
// Lotus mandala: the padma — rings of petals laid one behind another around a central disc, the way it is
// drawn on temple ceilings and in rangoli. Each ring has more petals than the one inside it and is turned
// half a step, so its petals sit in the gaps of the ring below and the whole thing reads as layered rather
// than as a stack of stars. Rings alternate between full petals, narrow lance petals, beads and a plain
// band, and the outermost edge is finished with a scallop, a row of beads or temple triangles.
//
// Laid out as one big medallion (with quarter medallions growing in from the corners), or a grid of smaller
// ones, over a kolam dot lattice.

const f1 = v => v.toFixed(1);

// A petal from (cx,cy) pointing along `a`: base at r0, tip at r1, `w` wide at its shoulder — two arcs, so it
// comes to a point at both ends like a lotus petal.
function petal(cx, cy, a, r0, r1, w) {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = -dy;
  const ny = dx;
  const b = [cx + dx * r0, cy + dy * r0];
  const t = [cx + dx * r1, cy + dy * r1];
  const m = (r0 + r1) / 2;
  const s1 = [cx + dx * m + nx * w, cy + dy * m + ny * w];
  const s2 = [cx + dx * m - nx * w, cy + dy * m - ny * w];
  const P = p => `${f1(p[0])} ${f1(p[1])}`;
  return `M${P(b)}Q${P(s1)} ${P(t)}Q${P(s2)} ${P(b)}Z`;
}

export default function lotus() {
  const {ground, fg, ink} = groundScheme();
  const {W, H, S} = ctx;
  const svg = svgRoot();
  const pool = [...fg, ink].filter(c => labDist(c, ground) > 0.2);
  const cs = shuffle(pool.length >= 2 ? pool : [...fg, ink]);
  const line = cs.reduce(
    (b, q) => (labDist(q, ground) > labDist(b, ground) ? q : b),
    cs[0],
  );
  const tone = (c, d) => {
    const [L, C, Hu] = hexToOklch(c);
    return oklchToHex(Math.min(0.96, Math.max(0.06, L + d)), C, Hu);
  };

  // One medallion. The rings are worked out first, then painted from the OUTSIDE IN, with the hub last: a
  // lotus is petals lying one behind another, so each ring has to overlap the one outside it and be painted
  // over it. Every ring's petals reach 40–60% back over the ring within, which is what gives the depth —
  // petals that merely abut read as a flat wheel of spokes.
  const draw = (x, y, R, seed) => {
    const fold = pick([8, 8, 12, 12, 16, 6]);
    const lw = Math.max(1, R * 0.012);
    const rings = Math.max(
      3,
      Math.min(7, Math.round(R / (S * 0.055)) + ri(-1, 1)),
    );
    const hub = R * rand(0.16, 0.24);
    const lap = rand(0.4, 0.6);

    // the bands, innermost first
    const bands = [];
    let r = hub;
    for (let k = 0; k < rings; k++) {
      const wide = ((R - r) / (rings - k)) * rand(0.85, 1.1);
      const r1 = r + wide;
      const n = fold * Math.max(1, Math.round(r1 / (R * 0.3)));
      bands.push({
        r0: r,
        r1,
        wide,
        n,
        off: (k % 2 ? Math.PI / n : 0) + rand(-0.03, 0.03),
        col: seed[(k + 2) % seed.length],
        kind:
          k === rings - 1
            ? pick(['petal', 'lance'])
            : pick(['petal', 'petal', 'lance', 'beads', 'band']),
      });
      r = r + (r1 - r) * 0.5;
    }

    // the edge first of all, so the outermost petals sit over it
    const edge = pick(['scallop', 'beads', 'temple', 'none']);
    if (edge === 'scallop') {
      const m = fold * 2;
      const rr = r + R * 0.035;
      svg.node('circle', {
        cx: f1(x),
        cy: f1(y),
        r: f1(r),
        fill: 'none',
        stroke: line,
        'stroke-width': f1(lw),
      });
      svg.node('circle', {
        cx: f1(x),
        cy: f1(y),
        r: f1(rr),
        fill: 'none',
        stroke: seed[1],
        'stroke-width': f1(R * 0.07),
        'stroke-dasharray': `0 ${f1((2 * Math.PI * rr) / m)}`,
        'stroke-linecap': 'round',
      });
    } else if (edge === 'beads') {
      const rr = r + R * 0.05;
      const m = fold * 3;
      svg.node('circle', {
        cx: f1(x),
        cy: f1(y),
        r: f1(rr),
        fill: 'none',
        stroke: line,
        'stroke-width': f1(R * 0.035),
        'stroke-dasharray': `0 ${f1((2 * Math.PI * rr) / m)}`,
        'stroke-linecap': 'round',
      });
    } else if (edge === 'temple') {
      let d = '';
      const m = fold * 2;
      const rr = r + R * 0.09;
      for (let i = 0; i < m; i++) {
        const a = (i * Math.PI * 2) / m;
        const a1 = ((i + 0.5) * Math.PI * 2) / m;
        const a0 = ((i - 0.5) * Math.PI * 2) / m;
        d += `M${f1(x + Math.cos(a0) * r)} ${f1(y + Math.sin(a0) * r)}L${f1(x + Math.cos(a) * rr)} ${f1(y + Math.sin(a) * rr)}L${f1(x + Math.cos(a1) * r)} ${f1(y + Math.sin(a1) * r)}Z`;
      }
      svg.node('path', {d, fill: seed[1]});
    }

    // rings, outermost first
    for (let k = bands.length - 1; k >= 0; k--) {
      const b = bands[k];
      const inner = k ? bands[k - 1].wide : hub;
      if (b.kind === 'band') {
        svg.node('circle', {
          cx: f1(x),
          cy: f1(y),
          r: f1((b.r0 + b.r1) / 2),
          fill: 'none',
          stroke: b.col,
          'stroke-width': f1(b.wide * 0.55),
        });
        svg.node('circle', {
          cx: f1(x),
          cy: f1(y),
          r: f1(b.r1),
          fill: 'none',
          stroke: line,
          'stroke-width': f1(lw),
        });
      } else if (b.kind === 'beads') {
        const rr = (b.r0 + b.r1) / 2;
        svg.node('circle', {
          cx: f1(x),
          cy: f1(y),
          r: f1(rr),
          fill: 'none',
          stroke: b.col,
          'stroke-width': f1(b.wide * 0.7),
          'stroke-dasharray': `0 ${f1((2 * Math.PI * rr) / b.n)}`,
          'stroke-linecap': 'round',
        });
      } else {
        // the petal reaches back over the ring within by `lap` of that ring's width
        const base = Math.max(hub * 0.35, b.r0 - inner * lap);
        const w =
          (b.kind === 'petal' ? rand(0.5, 0.72) : rand(0.16, 0.26)) *
          (b.r1 - base) *
          0.8;
        let d = '';
        for (let i = 0; i < b.n; i++)
          d += petal(x, y, b.off + (i * Math.PI * 2) / b.n, base, b.r1, w);
        svg.node('path', {
          d,
          fill: b.col,
          stroke: line,
          'stroke-width': f1(lw * 0.8),
          'stroke-linejoin': 'round',
        });
        if (b.kind === 'petal' && chance(0.5)) {
          let innerPetals = '';
          for (let i = 0; i < b.n; i++)
            innerPetals += petal(
              x,
              y,
              b.off + (i * Math.PI * 2) / b.n,
              base + (b.r1 - base) * 0.22,
              b.r1 - (b.r1 - base) * 0.16,
              w * 0.42,
            );
          svg.node('path', {d: innerPetals, fill: tone(b.col, 0.16)});
        }
      }
    }

    // the hub goes on last, over every petal base
    svg.node('circle', {
      cx: f1(x),
      cy: f1(y),
      r: f1(hub),
      fill: seed[0],
      stroke: line,
      'stroke-width': f1(lw),
    });
    svg.node('circle', {
      cx: f1(x),
      cy: f1(y),
      r: f1(hub * 0.62),
      fill: seed[1],
      stroke: line,
      'stroke-width': f1(lw),
    });
    svg.node('circle', {cx: f1(x), cy: f1(y), r: f1(hub * 0.24), fill: line});
  };

  // kolam ground: a faint lattice of dots behind everything
  if (chance(0.7)) {
    const sp = S * rand(0.03, 0.05);
    const col = mix(ground, line, 0.22);
    let d = '';
    for (let yy = sp / 2; yy < H + sp; yy += sp)
      for (let xx = sp / 2; xx < W + sp; xx += sp)
        d += `M${f1(xx)} ${f1(yy)}h0`;
    svg.node('path', {
      d,
      stroke: col,
      'stroke-width': f1(Math.max(1.5, S * 0.004)),
      'stroke-linecap': 'round',
      fill: 'none',
    });
  }

  const seeds = () => shuffle(cs);
  if (chance(0.55)) {
    // one big medallion, with quarter ones growing in from the corners
    rrange(
      0,
      5,
      i => {
        if (i === 0) return draw(W / 2, H / 2, S * rand(0.34, 0.44), seeds());
        const [u, v] = [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ][i - 1];
        draw(u * W, v * H, S * rand(0.16, 0.26), seeds());
      },
      {dur: 1, order: 'forward'},
    );
  } else {
    const cell = S / ri(2, 4);
    const cols = Math.ceil(W / cell) + 1;
    const rows = Math.ceil(H / cell) + 1;
    const ox = (W - cols * cell) / 2;
    const oy = (H - rows * cell) / 2;
    const half = chance(0.5);
    const pts = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++)
        pts.push([ox + (i + (half && j % 2 ? 0.5 : 0)) * cell, oy + j * cell]);
    rrange(
      0,
      pts.length,
      k => draw(pts[k][0], pts[k][1], cell * rand(0.46, 0.56), seeds()),
      {dur: 1.1},
    );
  }
}
