import {
  ctx,
  ri,
  rand,
  times,
  shuffle,
  pick,
  chance,
  lum,
  svgRoot,
  mix,
} from '../utils.js';
// Doodle-patch grid: a grid of patches, each filled with a different hand-drawn stroke texture (dots,
// dashes, waves, grids, loops, rings, squiggles…) in an ink that contrasts the patch colour. SVG.
function tex(n, kind, x, y, w, h, ink, sw) {
  const m = Math.min(w, h) * 0.14;
  const X = x + m;
  const Y = y + m;
  const W = w - 2 * m;
  const H = h - 2 * m;
  const cap = {'stroke-linecap': 'round'};
  const j = () => rand(-2, 2);
  if (kind === 'dots') {
    const gx = ri(3, 6);
    const gy = Math.max(2, Math.round((gx * H) / W));
    for (let iy = 0; iy < gy; iy++)
      for (let ix = 0; ix < gx; ix++)
        n('circle', {
          cx: X + ((ix + 0.5) / gx) * W + j(),
          cy: Y + ((iy + 0.5) / gy) * H + j(),
          r: Math.min(W / gx, H / gy) * rand(0.12, 0.28),
          fill: ink,
        });
    return;
  }
  if (kind === 'checks') {
    const g = ri(3, 6);
    const gy = Math.max(2, Math.round((g * H) / W));
    for (let iy = 0; iy < gy; iy++)
      for (let ix = 0; ix < g; ix++)
        if ((ix + iy) % 2)
          n('rect', {
            x: X + (ix / g) * W,
            y: Y + (iy / gy) * H,
            width: W / g + 1,
            height: H / gy + 1,
            fill: ink,
          });
    return;
  }
  if (kind === 'hdash' || kind === 'vdash') {
    const vert = kind === 'vdash';
    const rows = ri(4, 8);
    for (let i = 0; i < rows; i++) {
      const p = (i + 0.5) / rows;
      const main = vert ? X + p * W : Y + p * H;
      const span = vert ? H : W;
      let q = 0;
      while (q < span) {
        const dl = span * rand(0.06, 0.13);
        const a = q;
        const b = Math.min(q + dl, span);
        n(
          'line',
          vert
            ? {
                x1: main + j(),
                y1: Y + a,
                x2: main + j(),
                y2: Y + b,
                stroke: ink,
                'stroke-width': sw,
                ...cap,
              }
            : {
                x1: X + a,
                y1: main + j(),
                x2: X + b,
                y2: main + j(),
                stroke: ink,
                'stroke-width': sw,
                ...cap,
              },
        );
        q = b + span * rand(0.04, 0.09);
      }
    }
    return;
  }
  if (kind === 'wave') {
    const rows = ri(3, 6);
    for (let i = 0; i < rows; i++) {
      const yy = Y + ((i + 0.5) / rows) * H;
      const amp = (H / rows) * 0.35;
      const seg = ri(3, 6);
      let d = `M ${X} ${yy}`;
      for (let k = 1; k <= seg; k++) {
        const xx = X + (k / seg) * W;
        const cx = X + ((k - 0.5) / seg) * W;
        const cy = yy + (k % 2 ? amp : -amp);
        d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${xx.toFixed(1)} ${yy.toFixed(1)}`;
      }
      n('path', {d, fill: 'none', stroke: ink, 'stroke-width': sw, ...cap});
    }
    return;
  }
  if (kind === 'grid') {
    const gx = ri(3, 6);
    const gy = ri(3, 6);
    for (let i = 1; i < gx; i++)
      n('line', {
        x1: X + (i / gx) * W + j(),
        y1: Y,
        x2: X + (i / gx) * W + j(),
        y2: Y + H,
        stroke: ink,
        'stroke-width': sw,
      });
    for (let i = 1; i < gy; i++)
      n('line', {
        x1: X,
        y1: Y + (i / gy) * H + j(),
        x2: X + W,
        y2: Y + (i / gy) * H + j(),
        stroke: ink,
        'stroke-width': sw,
      });
    return;
  }
  if (kind === 'loops') {
    times(ri(4, 9), () => {
      const cx = X + rand(0, W);
      const cy = Y + rand(0, H);
      const rr = Math.min(W, H) * rand(0.06, 0.14);
      n('ellipse', {
        cx,
        cy,
        rx: rr,
        ry: rr * rand(0.6, 1),
        fill: 'none',
        stroke: ink,
        'stroke-width': sw,
        transform: `rotate(${ri(0, 180)} ${cx.toFixed(1)} ${cy.toFixed(1)})`,
      });
    });
    return;
  }
  if (kind === 'rings') {
    const rings = ri(2, 4);
    for (let i = 1; i <= rings; i++)
      n('circle', {
        cx: X + W / 2,
        cy: Y + H / 2,
        r: ((Math.min(W, H) / 2) * i) / rings,
        fill: 'none',
        stroke: ink,
        'stroke-width': sw,
      });
    return;
  }
  // squiggle — a random walk that can't leave its patch.
  // A quadratic bézier always lies inside the triangle of its three points, and the patch's inner box is
  // convex, so a step whose control AND end point both land in the box keeps the whole curve in it. Steps that
  // wouldn't are re-rolled with a widening turn. The old walk only steered back AFTER a point was already
  // outside, with steps (up to 35% of the box) longer than the margin (14%), so one overshoot crossed into the
  // neighbouring cell; and in a corner its vertical correction overwrote the horizontal one.
  const inside = (px, py) => px >= X && px <= X + W && py >= Y && py <= Y + H;
  let xx = X + rand(0.2, 0.8) * W;
  let yy = Y + rand(0.2, 0.8) * H;
  let ang = rand(0, 6.28);
  let d = `M ${xx.toFixed(1)} ${yy.toFixed(1)}`;
  const step = (cx, cy, nx, ny) => {
    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}`;
    xx = nx;
    yy = ny;
  };
  times(ri(6, 12), () => {
    for (let t = 0; t < 24; t++) {
      const len = Math.min(W, H) * rand(0.15, 0.35);
      const a = ang + rand(-1, 1) * (1 + t * 0.2);
      const nx = xx + Math.cos(a) * len;
      const ny = yy + Math.sin(a) * len;
      const cx = xx + Math.cos(a - 0.3) * len * 0.5;
      const cy = yy + Math.sin(a) * len * 0.5;
      if (inside(nx, ny) && inside(cx, cy)) {
        ang = a;
        step(cx, cy, nx, ny);
        return;
      }
    }
    // Boxed in: head for the centre. Every point on that segment is inside the box, midpoint included.
    const mx = X + W / 2;
    const my = Y + H / 2;
    const nx = xx + (mx - xx) * 0.6;
    const ny = yy + (my - yy) * 0.6;
    ang = Math.atan2(my - yy, mx - xx);
    step((xx + nx) / 2, (yy + ny) / 2, nx, ny);
  });
  n('path', {
    d,
    fill: 'none',
    stroke: ink,
    'stroke-width': sw,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
}
export default function doodleGrid() {
  const cs = shuffle([...ctx.POOL, ctx.P.accent]);
  const paper = mix(ctx.P.bg, '#ffffff', ctx.P.dark ? 0.05 : 0.45);
  const inkD = mix(ctx.P.ink, ctx.P.bg, 0.05);
  const cols = ri(4, 7);
  const rows = ri(4, 8);
  const cw = ctx.W / cols;
  const ch = ctx.H / rows;
  const s = svgRoot();
  const kinds = [
    'dots',
    'checks',
    'hdash',
    'vdash',
    'wave',
    'grid',
    'loops',
    'rings',
    'squig',
  ];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const y0 = r * ch;
      const bg = chance(0.5) ? paper : chance(0.6) ? pick(cs) : inkD;
      s.node('rect', {x: x0, y: y0, width: cw + 1, height: ch + 1, fill: bg});
      // Dark ink on a light cell, light ink on a dark one — where "dark ink" really is dark. inkD is only dark on a
      // light palette: on a dark palette P.ink is the LIGHT extreme, and since inkD is also used as a cell fill,
      // the old `lum(bg) > .5 ? inkD : white` put light inkD texture on light inkD cells. Same colour — a blank
      // cell, about one in thirteen overall.
      const dark =
        lum(ctx.P.ink) < lum(ctx.P.bg) ? inkD : mix(ctx.P.bg, ctx.P.ink, 0.05);
      const ink = lum(bg) > 0.5 ? dark : mix('#ffffff', bg, 0.15);
      tex(
        s.node,
        pick(kinds),
        x0,
        y0,
        cw,
        ch,
        ink,
        Math.min(cw, ch) * rand(0.022, 0.045),
      );
    }
}
