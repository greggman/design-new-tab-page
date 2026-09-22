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
  hexToOklch,
  oklchToHex,
  hexToRgb,
} from "../utils.js";
// Azulejos: Spanish/Portuguese glazed tiles. One motif, repeated over a grid of squares, drawn so it runs
// THROUGH the tile edges — quarter flowers at the corners meet to make whole flowers where four tiles touch,
// quarter arcs join into circles, diagonal ribbons run on across the joins. That continuity is what separates
// a tiled wall from a grid of coasters, and it is why the motifs here are built around corners and edge
// midpoints rather than tile centres.
//
// The palette is the two-colour one these tiles are known for — a pale glaze and a deep one (cobalt on white,
// or ochre and green on cream when the scheme has the colours) — and the finish is ceramic: a grout line
// between tiles, every tile's glaze fired a shade off its neighbours, and a fine speckle over the lot.

const f1 = (v) => v.toFixed(1);
const SVGNS = "http://www.w3.org/2000/svg";

// Each motif is drawn in the unit square with the kit K and the tile's colours: [glaze, deep, accent].
const MOTIFS = {
  cornerFlower: (K, c) => {
    // quarter rosettes at the corners — whole flowers on the joins
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      K.petals(u, v, 0.34, 8, c[1]);
      K.disc(u, v, 0.12, c[2]);
    }
    K.star8(0.5, 0.5, 0.2, c[1]);
    if (chance(0.6)) K.diamond(0.5, 0.5, 0.09, c[2]);
  },
  star8: (K, c) => {
    // the Andalusian eight-point star with corner fills
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.quarter(u, v, 0.3, c[2]);
    K.star8(0.5, 0.5, 0.42, c[1]);
    K.star8(0.5, 0.5, 0.2, c[0]);
    K.diamond(0.5, 0.5, 0.1, c[2]);
  },
  arcs: (K, c) => {
    // quarter arcs meeting into circles at every corner
    const w = 0.07;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]) {
      K.arc(u, v, 0.42, c[1], w);
      if (chance(0.7)) K.arc(u, v, 0.26, c[2], w * 0.7);
    }
    K.diamond(0.5, 0.5, 0.13, c[1]);
  },
  ribbons: (K, c) => {
    // interlaced diagonal bands, one passing over the other
    const w = 0.16;
    K.band([0, 0], [1, 1], w, c[1]);
    K.band([1, 0], [0.62, 0.38], w, c[2]);
    K.band([0.38, 0.62], [0, 1], w, c[2]);
    K.band([0, 0], [1, 1], w * 0.45, c[0]);
  },
  edgePetals: (K, c) => {
    // half petals on the edges, whole ones across the joins
    for (const [u, v, a] of [
      [0.5, 0, 0],
      [1, 0.5, 90],
      [0.5, 1, 180],
      [0, 0.5, 270],
    ])
      K.petalHalf(u, v, 0.3, a, c[1]);
    K.petals(0.5, 0.5, 0.26, 8, c[2]);
    K.disc(0.5, 0.5, 0.1, c[1]);
  },
  diamondNet: (K, c) => {
    // a lattice of diamonds with dotted corners
    K.diamondOutline(0.5, 0.5, 0.48, c[1], 0.06);
    K.diamond(0.5, 0.5, 0.18, c[2]);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.disc(u, v, 0.13, c[1]);
    for (const [u, v] of [
      [0.5, 0],
      [1, 0.5],
      [0.5, 1],
      [0, 0.5],
    ])
      K.disc(u, v, 0.07, c[2]);
  },
  pinwheel: (K, c) => {
    // four blades turning about the centre, discs on the joins
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const p = (rad, ang) => [
        0.5 + Math.cos(ang) * rad,
        0.5 + Math.sin(ang) * rad,
      ];
      K.poly([p(0.06, a), p(0.62, a - 0.5), p(0.62, a + 0.25)], c[1]);
    }
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.quarter(u, v, 0.2, c[2]);
    K.disc(0.5, 0.5, 0.1, c[2]);
  },
  lattice: (K, c) => {
    // woven bars, crossing at the edge midpoints
    const w = 0.2;
    K.band([0.5, -0.1], [0.5, 1.1], w, c[1]);
    K.band([-0.1, 0.5], [0.34, 0.5], w, c[2]);
    K.band([0.66, 0.5], [1.1, 0.5], w, c[2]);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.quarter(u, v, 0.14, c[1]);
    K.diamond(0.5, 0.5, 0.07, c[0]);
  },
  scales: (K, c) => {
    // fish scales: arcs that carry on into the tile below
    const w = 0.055;
    for (let row = 0; row <= 2; row++)
      for (let k = -1; k <= 2; k++) {
        const cx = k * 0.5 + (row % 2 ? 0.25 : 0),
          cy = row * 0.5;
        K.arc(cx, cy, 0.25, row % 2 ? c[2] : c[1], w);
      }
  },
  crossFleur: (K, c) => {
    // a cross with budded tips, quarter buds on the corners
    const a = 0.13;
    K.poly(
      [
        [0.5 - a, 0.18],
        [0.5 + a, 0.18],
        [0.5 + a, 0.5 - a],
        [0.82, 0.5 - a],
        [0.82, 0.5 + a],
        [0.5 + a, 0.5 + a],
        [0.5 + a, 0.82],
        [0.5 - a, 0.82],
        [0.5 - a, 0.5 + a],
        [0.18, 0.5 + a],
        [0.18, 0.5 - a],
        [0.5 - a, 0.5 - a],
      ],
      c[1],
    );
    for (const [u, v] of [
      [0.5, 0.16],
      [0.84, 0.5],
      [0.5, 0.84],
      [0.16, 0.5],
    ])
      K.disc(u, v, 0.1, c[1]);
    K.disc(0.5, 0.5, 0.09, c[2]);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.petals(u, v, 0.2, 8, c[2]);
  },
  zigzag: (K, c) => {
    // chevrons running on across every join
    const w = 0.12;
    for (let k = -1; k <= 1; k++) {
      K.band([0, 0.25 + k], [0.5, 0.75 + k], w, k % 2 ? c[2] : c[1]);
      K.band([0.5, 0.75 + k], [1, 0.25 + k], w, k % 2 ? c[2] : c[1]);
    }
  },
  quatrefoil: (K, c) => {
    // a four-lobed flower, with quarter lobes on the corners
    for (const [u, v] of [
      [0.5, 0.22],
      [0.78, 0.5],
      [0.5, 0.78],
      [0.22, 0.5],
    ])
      K.disc(u, v, 0.16, c[1]);
    K.diamond(0.5, 0.5, 0.2, c[1]);
    K.disc(0.5, 0.5, 0.09, c[2]);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ])
      K.quarter(u, v, 0.13, c[2]);
  },
};
const NAMES = Object.keys(MOTIFS);

export default function azulejo() {
  const { ground, fg, ink } = groundScheme();
  const { W, H, S } = ctx,
    svg = svgRoot();
  const defs = document.createElementNS(SVGNS, "defs");
  svg.appendChild(defs);
  const uid = "az" + Math.random().toString(36).slice(2);

  // glaze and pigment: the palest colour to hand for the tile, the deepest for the painting, and a third
  // between them for the accents these tiles always carry
  const tones = [
    ...new Set([
      ...fg,
      ink,
      mix(ground, "#ffffff", 0.55),
      mix(ground, "#000000", 0.5),
    ]),
  ].sort((a, b) => hexToOklch(b)[0] - hexToOklch(a)[0]);
  const glaze = tones[0],
    deep = tones[tones.length - 1];
  const accent = shuffle(tones.slice(1, -1))[0] ?? mix(glaze, deep, 0.5);
  const grout = mix(glaze, deep, 0.25);

  const cell = S / ri(2, 5),
    cols = Math.ceil(W / cell) + 1,
    rows = Math.ceil(H / cell) + 1;
  const ox = (W - cols * cell) / 2,
    oy = (H - rows * cell) / 2,
    gap = cell * rand(0.012, 0.03);
  // one motif for the whole wall, or a panel of mixed tiles drawn from a handful of them
  const mixed = chance(0.15),
    vocab = shuffle(NAMES).slice(0, mixed ? ri(3, 5) : 1);
  // how the tile is turned: all one way, or a quarter turn per row/column, which is how these are hung
  const spin = pick(["none", "checker", "rows", "random"]);
  const framed = chance(0.4); // a thin painted rule just inside each tile's edge, as many of these carry
  svg.node("rect", { x: 0, y: 0, width: W, height: H, fill: grout });

  grid(
    cols,
    rows,
    (i, j) => {
      const x0 = ox + i * cell + gap / 2,
        y0 = oy + j * cell + gap / 2,
        s = cell - gap;
      const turn =
        spin === "none"
          ? 0
          : spin === "checker"
            ? ((i + j) % 2) * 2
            : spin === "rows"
              ? j % 4
              : ri(0, 3);
      // every tile fired a shade off its neighbours
      const [gl, gc, gh] = hexToOklch(glaze);
      const tile = oklchToHex(
        Math.min(0.98, gl + rand(-0.03, 0.03)),
        gc * rand(0.85, 1.15),
        gh + rand(-4, 4),
      );

      const id = `${uid}-${i}-${j}`,
        cp = document.createElementNS(SVGNS, "clipPath");
      cp.setAttribute("id", id);
      const cr = document.createElementNS(SVGNS, "rect");
      for (const [k, v] of [
        ["x", f1(x0)],
        ["y", f1(y0)],
        ["width", f1(s)],
        ["height", f1(s)],
      ])
        cr.setAttribute(k, v);
      cp.appendChild(cr);
      defs.appendChild(cp);
      const g = document.createElementNS(SVGNS, "g");
      g.setAttribute("clip-path", `url(#${id})`);
      svg.appendChild(g);
      svg.node(
        "rect",
        { x: f1(x0), y: f1(y0), width: f1(s), height: f1(s), fill: tile },
        g,
      );

      // unit → canvas, turned in quarters so the motif can be hung four ways
      const P = (u, v) => {
        let a = u,
          b = v;
        for (let t = 0; t < turn; t++) [a, b] = [1 - b, a];
        return [x0 + a * s, y0 + b * s];
      };
      const pt = (u, v) => {
        const q = P(u, v);
        return f1(q[0]) + " " + f1(q[1]);
      };
      const K = {
        disc: (u, v, r, col) => {
          const q = P(u, v);
          svg.node(
            "circle",
            { cx: f1(q[0]), cy: f1(q[1]), r: f1(r * s), fill: col },
            g,
          );
        },
        poly: (pts, col) =>
          svg.node(
            "path",
            { d: "M" + pts.map((q) => pt(...q)).join("L") + "Z", fill: col },
            g,
          ),
        diamond: (u, v, r, col) =>
          K.poly(
            [
              [u, v - r],
              [u + r, v],
              [u, v + r],
              [u - r, v],
            ],
            col,
          ),
        diamondOutline: (u, v, r, col, w) =>
          svg.node(
            "path",
            {
              d:
                "M" +
                [
                  [u, v - r],
                  [u + r, v],
                  [u, v + r],
                  [u - r, v],
                ]
                  .map((q) => pt(...q))
                  .join("L") +
                "Z",
              fill: "none",
              stroke: col,
              "stroke-width": f1(w * s),
              "stroke-linejoin": "miter",
            },
            g,
          ),
        // two squares at 45° to each other — the eight-point star
        star8: (u, v, r, col) => {
          K.poly(
            [
              [u - r, v - r],
              [u + r, v - r],
              [u + r, v + r],
              [u - r, v + r],
            ],
            col,
          );
          K.diamond(u, v, r * 1.38, col);
        },
        quarter: (u, v, r, col) => {
          const q = P(u, v);
          svg.node(
            "circle",
            { cx: f1(q[0]), cy: f1(q[1]), r: f1(r * s), fill: col },
            g,
          );
        },
        arc: (u, v, r, col, w) => {
          const q = P(u, v);
          svg.node(
            "circle",
            {
              cx: f1(q[0]),
              cy: f1(q[1]),
              r: f1(r * s),
              fill: "none",
              stroke: col,
              "stroke-width": f1(w * s),
            },
            g,
          );
        },
        petals: (u, v, r, n, col) => {
          const q = P(u, v),
            rr = r * 0.62 * s;
          svg.node(
            "circle",
            {
              cx: f1(q[0]),
              cy: f1(q[1]),
              r: f1(rr),
              fill: "none",
              stroke: col,
              "stroke-width": f1(r * 0.78 * s),
              "stroke-dasharray": `0 ${f1((2 * Math.PI * rr) / n)}`,
              "stroke-linecap": "round",
            },
            g,
          );
        },
        petalHalf: (u, v, r, deg, col) => {
          const q = P(u, v),
            wrap = document.createElementNS(SVGNS, "g");
          wrap.setAttribute(
            "transform",
            `rotate(${deg + turn * 90} ${f1(q[0])} ${f1(q[1])})`,
          );
          g.appendChild(wrap);
          svg.node(
            "ellipse",
            {
              cx: f1(q[0]),
              cy: f1(q[1] - r * 0.3 * s),
              rx: f1(r * 0.55 * s),
              ry: f1(r * s),
              fill: col,
            },
            wrap,
          );
        },
        band: (a, b, w, col) =>
          svg.node(
            "path",
            {
              d: `M${pt(...a)}L${pt(...b)}`,
              fill: "none",
              stroke: col,
              "stroke-width": f1(w * s),
            },
            g,
          ),
      };
      MOTIFS[pick(vocab)](K, [tile, deep, accent]);
      if (framed)
        svg.node(
          "rect",
          {
            x: f1(x0 + s * 0.05),
            y: f1(y0 + s * 0.05),
            width: f1(s * 0.9),
            height: f1(s * 0.9),
            fill: "none",
            stroke: deep,
            "stroke-width": f1(s * 0.022),
          },
          g,
        );
    },
    { dur: 1.1 },
  );

  // the fired surface: a fine speckle over everything
  const fid = uid + "-grain",
    f = document.createElementNS(SVGNS, "filter");
  f.setAttribute("id", fid);
  f.setAttribute("x", 0);
  f.setAttribute("y", 0);
  f.setAttribute("width", "100%");
  f.setAttribute("height", "100%");
  const [r, gg, b] = hexToRgb(deep).map((v) => (v / 255).toFixed(3));
  const tu = document.createElementNS(SVGNS, "feTurbulence");
  for (const [k, v] of [
    ["type", "fractalNoise"],
    ["baseFrequency", ".9"],
    ["numOctaves", 2],
  ])
    tu.setAttribute(k, v);
  const cm = document.createElementNS(SVGNS, "feColorMatrix");
  cm.setAttribute("type", "matrix");
  cm.setAttribute(
    "values",
    `0 0 0 0 ${r} 0 0 0 0 ${gg} 0 0 0 0 ${b} 1.4 0 0 0 -.7`,
  );
  f.append(tu, cm);
  defs.appendChild(f);
  const sp = document.createElementNS(SVGNS, "rect");
  for (const [k, v] of [
    ["x", 0],
    ["y", 0],
    ["width", W],
    ["height", H],
    ["filter", `url(#${fid})`],
    ["opacity", 0.12],
    ["pointer-events", "none"],
  ])
    sp.setAttribute(k, v);
  svg.appendChild(sp);
}
