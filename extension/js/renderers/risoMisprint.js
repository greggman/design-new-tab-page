import {
  ctx,
  rand,
  ri,
  chance,
  pick,
  shuffle,
  wpick,
  clamp,
  svgRoot,
  labDist,
  hexToRgb,
  hexToOklch,
  oklchToHex,
  groundScheme,
} from '../utils.js';
// Riso misprint: a bold poster printed as two or three spot-colour passes that never quite line up.
//
// Each ink is ONE layer group — solids, halftone dots, and its coverage flaws batched into a handful of paths —
// and the whole group is blended onto the paper (multiply on a light sheet, screen on a dark one), so wherever
// two inks cross a third colour appears, as it does when translucent riso inks overprint. Every layer carries a
// few pixels of offset and a fraction of a degree of rotation about the sheet's centre: the misregistration.
// Some shapes are designed to register EXACTLY against another ink — a disc knocked out of one colour and
// filled by another — because that's where misregistration shows: a paper sliver on one side, an overprint
// sliver on the other.
//
// Inks are the palette's hues pulled halfway toward the nearest real riso ink family (fluoro pink, red, orange,
// yellow, green, teal, blue, purple) at that family's lightness and a high chroma, so they read as flat, loud
// spot colours rather than as process colour. Coverage flaws are cut INTO each layer: specks and roller streaks
// in the blend's neutral colour (white under multiply, black under screen), which leave that one ink thin
// without touching the others.

const TAU = Math.PI * 2;
const f = v => v.toFixed(1);
const NS = 'http://www.w3.org/2000/svg';
// Riso ink families as [OKLCH hue, lightness].
const FAMILIES = [
  [0, 0.7],
  [28, 0.64],
  [55, 0.77],
  [100, 0.9],
  [150, 0.72],
  [195, 0.7],
  [255, 0.58],
  [305, 0.56],
];
const hueGap = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const blendRGB = (a, b, mode) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return `#${x
    .map((v, i) => {
      const p = v / 255;
      const q = y[i] / 255;
      const r = mode === 'multiply' ? p * q : p + q - p * q;
      return Math.round(r * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
};

// ---- geometry, all as path data. Fills wind clockwise (on screen), knockouts anticlockwise, so one nonzero path
// can carry a shape, its hole, and something else of the same ink overlapping either.
const circ = (x, y, r, hole = false) => {
  const s = hole ? 0 : 1;
  return `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 ${s} ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 ${s} ${f(-2 * r)} 0Z`;
};
const polyArea = P => {
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    const q = P[(i + 1) % P.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s;
};
const poly = (P, hole = false) => {
  if (polyArea(P) > 0 === hole) P = P.slice().reverse();
  return `M${P.map(p => `${f(p[0])} ${f(p[1])}`).join('L')}Z`;
};
// Pie sector from angle a0 to a1 (a1 > a0, screen angles, so increasing = clockwise).
const sector = (cx, cy, r, a0, a1) => {
  const p = a => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M${f(cx)} ${f(cy)}L${f(x0)} ${f(y0)}A${f(r)} ${f(r)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${f(x1)} ${f(y1)}Z`;
};
const rectP = (cx, cy, w, h, a = 0) =>
  [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([x, y]) => [
    cx + x * Math.cos(a) - y * Math.sin(a),
    cy + x * Math.sin(a) + y * Math.cos(a),
  ]);
const inPoly = (x, y, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i];
    const [xj, yj] = P[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      c = !c;
  }
  return c;
};

export default function risoMisprint() {
  const {ground, fg, gL} = groundScheme();
  // Riso stock is paper, not a painted colour: keep the ground's hue and light/dark side, but bring it to what
  // paper actually comes in — white to cream, a pale tinted stock, or black stock for the screen-printed look.
  const [, gC, gH] = hexToOklch(ground);
  const dark = gL < 0.3;
  const paper = dark
    ? oklchToHex(rand(0.17, 0.25), Math.min(gC, 0.025), gH)
    : wpick([
        [oklchToHex(rand(0.93, 0.97), Math.min(gC, 0.025), gH), 3],
        [oklchToHex(rand(0.86, 0.91), Math.min(gC, 0.06), gH), 1],
      ]);
  ctx.root.style.background = paper;
  const W = ctx.W;
  const H = ctx.H;
  const S = ctx.S;
  const mode = dark ? 'screen' : 'multiply';
  const print = c => blendRGB(c, paper, mode);

  /* ---- inks ---- */
  const nInk = wpick([
    [2, 4],
    [3, 5],
  ]);
  const inks = [];
  const hues = shuffle(
    [...new Set([ctx.P.accent, ...fg, ...ctx.P.colors])].map(
      c => hexToOklch(c)[2],
    ),
  );
  const tryInk = (H0, pull, strict = true) => {
    const [fh, fl] = FAMILIES.reduce((b, fam) =>
      hueGap(fam[0], H0) < hueGap(b[0], H0) ? fam : b,
    );
    const d = ((fh - H0 + 540) % 360) - 180;
    const Hh = (H0 + d * pull + 360) % 360;
    let L = clamp(fl + rand(-0.04, 0.04), 0.3, 0.92);
    // Move lightness until the printed ink clears the paper — darker under multiply, lighter under screen.
    const C = rand(0.16, 0.22);
    let c = oklchToHex(L, C, Hh);
    for (let k = 0; k < 20 && labDist(print(c), paper) < 0.2; k++) {
      L += mode === 'multiply' ? -0.03 : 0.03;
      c = oklchToHex(L, C, Hh);
    }
    if (labDist(print(c), paper) < 0.2) return null;
    // Distinct from every ink so far, and distinct once overprinted on it.
    for (const o of inks) {
      const both = blendRGB(c, print(o), mode);
      if (
        labDist(print(c), print(o)) < 0.16 ||
        labDist(both, print(c)) < 0.13 ||
        labDist(both, print(o)) < 0.13
      )
        return null;
      // Complementary inks multiply to near-black, and the charm of an overprint is the NEW colour it makes.
      if (strict && mode === 'multiply' && hexToOklch(both)[0] < 0.3)
        return null;
    }
    return c;
  };
  for (const H0 of hues) {
    if (inks.length >= nInk) break;
    const c = tryInk(H0, 0.5);
    if (c) inks.push(c);
  }
  // A palette with too little hue spread still gets a second ink: its hue, snapped all the way to a family
  // on the far side of the wheel. That's how real two-colour riso jobs are specced anyway.
  for (const [fh] of shuffle(FAMILIES)) {
    if (inks.length >= 2) break;
    if (inks.every(o => hueGap(hexToOklch(o)[2], fh) > 60)) {
      const c = tryInk(fh, 1);
      if (c) inks.push(c);
    }
  }
  for (const [fh] of shuffle(FAMILIES)) {
    if (inks.length >= 2) break;
    const c = tryInk(fh, 1, false);
    if (c) inks.push(c);
  }
  if (inks.length < 2)
    inks.push(
      oklchToHex(
        mode === 'multiply' ? 0.45 : 0.85,
        0.15,
        (hexToOklch(inks[0] || paper)[2] + 180) % 360,
      ),
    );
  const N = inks.length;

  /* ---- composition: per ink, a list of solid path data and halftone fields. ---- */
  const L = inks.map(() => ({solid: [], tone: []}));
  const cx = W / 2;
  const cy = H / 2;
  const long = Math.max(W, H);
  const landscape = W >= H;
  const I = () => ri(0, N - 1);
  // A halftone field: `inside(x,y)` bounds it, `dens(x,y)` in 0..1 sets dot area.
  const lin = (a, lo = 0, hi = 1, span) => {
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const ext = Math.abs(ux) * W + Math.abs(uy) * H;
    const o = -ext / 2;
    span = span || ext;
    return (x, y) =>
      clamp(
        lo + ((hi - lo) * ((x - cx) * ux + (y - cy) * uy - o)) / span,
        0,
        1,
      );
  };
  const rad =
    (px, py, r, lo = 1, hi = 0) =>
    (x, y) =>
      clamp(lo + ((hi - lo) * Math.hypot(x - px, y - py)) / r, 0, 1);
  const tone = (i, inside, dens) => L[i].tone.push({inside, dens});
  const disc = (x, y, r) => (px, py) => (px - x) ** 2 + (py - y) ** 2 < r * r;
  const kind = wpick([
    ['orbs', 3],
    ['bars', 2.5],
    ['grid', 3],
    ['arcs', 2],
    ['gradient', 2],
    ['blocks', 2.5],
  ]);
  const halftone = kind === 'gradient' || chance(0.7);

  if (kind === 'orbs') {
    const order = shuffle([...inks.keys()]);
    const rr = S * rand(0.26, 0.38);
    const spread = rand(0.35, 0.6) * rr;
    const a0 = rand(0, TAU);
    order.forEach((i, k) => {
      const a = a0 + (k * TAU) / N;
      const x = cx + Math.cos(a) * spread * (landscape ? 1.5 : 1);
      const y = cy + Math.sin(a) * spread * (landscape ? 1 : 1.5);
      const r = rr * rand(0.85, 1.15);
      if (halftone && k === 0)
        tone(
          i,
          disc(x, y, r),
          chance(0.5)
            ? rad(x - r * 0.4, y - r * 0.4, r * 1.6, 1, 0.05)
            : lin(rand(0, TAU), -0.1, 1.1, r * 2),
        );
      else if (k === 1 && chance(0.6)) {
        const j = order[(k + 1) % N];
        const ir = r * rand(0.35, 0.55);
        L[i].solid.push(circ(x, y, r) + circ(x, y, ir, true));
        L[j].solid.push(circ(x, y, ir));
      } // registered knockout
      else L[i].solid.push(circ(x, y, r));
    });
    // A row of small dots or a crossing bar keeps the big discs from floating.
    const i = I();
    const bar = chance(0.5);
    const ang = pick([0, Math.PI / 2, rand(-0.5, 0.5)]);
    if (bar)
      L[i].solid.push(
        poly(
          rectP(
            cx,
            cy + rand(-0.25, 0.25) * H,
            long * 1.6,
            S * rand(0.04, 0.09),
            ang,
          ),
        ),
      );
    else {
      const n = ri(5, 9);
      const gap = (long * 0.8) / n;
      const y = rand(0.15, 0.85) * H;
      for (let k = 0; k < n; k++)
        L[i].solid.push(
          landscape
            ? circ(W * 0.1 + (k + 0.5) * gap, y, gap * 0.28)
            : circ((y * W) / H, H * 0.1 + (k + 0.5) * gap, gap * 0.28),
        );
    }
  } else if (kind === 'bars') {
    const ang = pick([
      0,
      Math.PI / 2,
      Math.PI / 4,
      -Math.PI / 4,
      rand(-1.4, 1.4),
    ]);
    const bw = S * rand(0.04, 0.1);
    const pitch = bw * rand(1.7, 2.6);
    const i0 = I();
    const half = chance(0.4);
    const R = Math.hypot(W, H) / 2 + pitch;
    const ux = Math.cos(ang + Math.PI / 2);
    const uy = Math.sin(ang + Math.PI / 2);
    const i1 = (i0 + 1) % N;
    const r = S * rand(0.25, 0.42);
    const x = pick([0.33, 0.5, 0.67]) * W;
    const y = pick([0.38, 0.5, 0.62]) * H;
    // Half-field bars stop partway across the disc, so the two inks always cross.
    const cut = (x - cx) * ux + (y - cy) * uy + rand(-0.3, 0.3) * r;
    const side = pick([1, -1]);
    for (let t = -R; t <= R; t += pitch) {
      if (half && (t - cut) * side < 0) continue;
      L[i0].solid.push(poly(rectP(cx + ux * t, cy + uy * t, R * 2.2, bw, ang)));
    }
    if (halftone && chance(0.5)) tone(i1, disc(x, y, r), rad(x, y, r, 1, 0.15));
    else L[i1].solid.push(circ(x, y, r));
    const i2 = (i0 + 2) % N; // with two inks, the bars' own ink
    if (halftone)
      tone(i2, () => true, lin(ang + Math.PI / 2 + rand(-0.6, 0.6), -0.2, 1));
    else
      L[i2].solid.push(
        poly(
          rectP(
            rand(0.3, 0.7) * W,
            rand(0.3, 0.7) * H,
            S * rand(0.4, 0.7),
            S * rand(0.3, 0.6),
            rand(-0.2, 0.2),
          ),
        ),
      );
  } else if (kind === 'grid') {
    const cell = S / rand(2.6, 4.2);
    const cols = Math.max(2, Math.round(W / cell));
    const rows = Math.max(2, Math.round(H / cell));
    const cw = W / cols;
    const ch = H / rows;
    const m = Math.min(cw, ch);
    const motifs = wpick([
      [['disc', 'half', 'quarter', 'ring', 'bar'], 3],
      [['quarter', 'half'], 2],
      [['disc', 'ring', 'tone'], 2],
    ]);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = (c + 0.5) * cw;
        const y = (r + 0.5) * ch;
        const i = I();
        const j = (i + ri(1, N - 1)) % N;
        const mo = pick(halftone ? [...motifs, 'tone'] : motifs);
        const rot = (ri(0, 3) * Math.PI) / 2;
        if (chance(0.45)) L[j].solid.push(poly(rectP(x, y, cw + 1, ch + 1))); // a flood cell behind
        if (mo === 'disc') L[i].solid.push(circ(x, y, m * rand(0.36, 0.46)));
        else if (mo === 'half') {
          const R0 = m * 0.46;
          L[i].solid.push(
            sector(
              x - Math.cos(rot) * R0 * 0.2,
              y - Math.sin(rot) * R0 * 0.2,
              R0,
              rot - Math.PI / 2,
              rot + Math.PI / 2,
            ),
          );
        } else if (mo === 'quarter') {
          const sx = pick([-1, 1]);
          const sy = pick([-1, 1]);
          const a = Math.atan2(-sy, -sx);
          L[i].solid.push(
            sector(
              x + (sx * cw) / 2,
              y + (sy * ch) / 2,
              m,
              a - Math.PI / 4,
              a + Math.PI / 4,
            ),
          );
        } // from a cell corner
        else if (mo === 'ring') {
          const R0 = m * 0.44;
          const ir = R0 * rand(0.4, 0.6);
          L[i].solid.push(circ(x, y, R0) + circ(x, y, ir, true));
          if (chance(0.6)) L[j].solid.push(circ(x, y, ir));
        } else if (mo === 'bar')
          L[i].solid.push(
            poly(rectP(x, y, pick([cw + 1, m * 0.3]), pick([ch + 1, m * 0.3]))),
          );
        else if (mo === 'tone')
          tone(i, disc(x, y, m * 0.46), rad(x, y, m * 0.46, 1, 0.1));
      }
  } else if (kind === 'arcs') {
    const px = pick([0, 0.5, 1, rand(0.2, 0.8)]) * W;
    const py = pick([H, H, 0, rand(0.6, 1) * H]);
    const bw = S * rand(0.05, 0.1);
    const far = Math.hypot(Math.max(px, W - px), Math.max(py, H - py));
    const reach = far * rand(0.55, 1.05);
    const order = shuffle([...inks.keys()]);
    let k = 0;
    // Each band is a little wider than the step, so neighbouring inks overlap in a thin overprinted seam.
    const wide = rand(1.15, 1.45);
    for (let r = reach; r > bw * 1.2; r -= bw, k++)
      if (k % N !== N - 1 || N === 2 || chance(0.5))
        L[order[k % N]].solid.push(
          circ(px, py, r) +
            circ(
              px,
              py,
              Math.max(1, r - bw * wide * (k % N === 1 ? 1 : 0.5)),
              true,
            ),
        );
    const i = order[k % N];
    const sr = S * rand(0.18, 0.3);
    const sx = clamp(px + rand(-0.3, 0.3) * W, sr, W - sr);
    const sy = clamp(
      py === 0 ? rand(0.55, 0.8) * H : rand(0.2, 0.45) * H,
      sr,
      H - sr,
    );
    if (halftone)
      tone(i, disc(sx, sy, sr * 1.5), rad(sx, sy, sr * 1.5, 1.1, 0));
    else L[i].solid.push(circ(sx, sy, sr));
    if (halftone && N > 2)
      tone(
        order[(k + 1) % N],
        () => true,
        lin(Math.atan2(py - cy, px - cx), -0.15, 0.7),
      );
  } else if (kind === 'gradient') {
    const a = rand(0, TAU);
    const order = shuffle([...inks.keys()]);
    // Two screens fading in from opposite sides: pure ink at each end, an overprinted blend through the middle.
    tone(order[0], () => true, lin(a, rand(-0.7, -0.4), rand(0.95, 1.1)));
    tone(
      order[1],
      () => true,
      lin(a + Math.PI + rand(-0.6, 0.6), rand(-0.7, -0.4), rand(0.95, 1.1)),
    );
    const i = N > 2 ? order[2] : order[0];
    const sh = pick(['disc', 'block', 'bars']);
    if (sh === 'disc') {
      const r = S * rand(0.22, 0.34);
      L[i].solid.push(circ(rand(0.35, 0.65) * W, rand(0.35, 0.65) * H, r));
    } else if (sh === 'block')
      L[i].solid.push(
        poly(
          rectP(
            cx + rand(-0.1, 0.1) * W,
            cy + rand(-0.1, 0.1) * H,
            W * rand(0.3, 0.55),
            H * rand(0.3, 0.55),
            rand(-0.15, 0.15),
          ),
        ),
      );
    else {
      const n = ri(3, 6);
      const bw = S * rand(0.03, 0.06);
      for (let k = 0; k < n; k++)
        L[i].solid.push(
          poly(
            rectP(cx, H * (0.2 + (0.6 * k) / (n - 1)), W * rand(0.4, 0.8), bw),
          ),
        );
    }
  } else {
    // blocks
    const n = ri(3, 5);
    const order = shuffle([...inks.keys()]);
    for (let k = 0; k < n; k++) {
      // Stratified along the long side so the blocks span the sheet and each overlaps its neighbour.
      const t = (k + 0.5 + rand(-0.25, 0.25)) / n;
      const along = (long / n) * rand(1.3, 2);
      const across = Math.min(W, H) * rand(0.35, 0.75);
      const off = rand(0.28, 0.72);
      const i = order[k % N];
      const x = landscape ? t * W : off * W;
      const y = landscape ? off * H : t * H;
      const w = landscape ? along : across;
      const h = landscape ? across : along;
      const a = rand(-0.14, 0.14);
      const P = rectP(x, y, w, h, a);
      if (halftone && k === n - 1)
        tone(
          i,
          (px, py) => inPoly(px, py, P),
          lin(a + pick([0, Math.PI / 2]), -0.1, 1.1, Math.max(w, h)),
        );
      else if (k === 0 && chance(0.6)) {
        const r = Math.min(w, h) * rand(0.25, 0.38);
        const j = order[(k + 1) % N];
        L[i].solid.push(poly(P) + circ(x, y, r, true));
        L[j].solid.push(circ(x, y, r));
      } else L[i].solid.push(poly(P));
    }
  }

  // Every ink specced for the job has to print something: an ink the composition skipped gets a bold disc or bar.
  L.forEach(l => {
    if (l.solid.length || l.tone.length) return;
    if (chance(0.5))
      l.solid.push(
        circ(rand(0.25, 0.75) * W, rand(0.25, 0.75) * H, S * rand(0.14, 0.26)),
      );
    else
      l.solid.push(
        poly(
          rectP(
            cx + rand(-0.2, 0.2) * W,
            cy + rand(-0.2, 0.2) * H,
            long * 1.5,
            S * rand(0.06, 0.12),
            pick([0, Math.PI / 2, rand(-0.6, 0.6)]),
          ),
        ),
      );
  });

  /* ---- print ---- */
  const svg = svgRoot();
  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };
  el('rect', {x: -20, y: -20, width: W + 40, height: H + 40, fill: paper}, svg); // the sheet, so blending has something to land on
  const hole = mode === 'multiply' ? '#ffffff' : '#000000';
  const pad = S * 0.04;
  const screenAngles = shuffle([15, 45, 75, 0]).map(d => (d * Math.PI) / 180);
  const pitch = Math.max(5, S / rand(55, 90), Math.sqrt((W * H) / 7000)); // caps a full-bleed screen near 7000 dots
  const feedV = chance(0.5); // paper feed direction, for streaks
  const mis = rand(0.6, 1.6); // how badly this job registers
  inks.forEach((ink, i) => {
    // Misregistration: a few px of offset and a fraction of a degree, about the sheet's centre. It lives on this
    // outer group, which is never animated (a CSS animation would override the transform attribute).
    const dx = i === 0 ? 0 : rand(-1, 1) * S * 0.006 * mis;
    const dy = i === 0 ? 0 : rand(-1, 1) * S * 0.006 * mis;
    const rot = i === 0 ? 0 : rand(-0.45, 0.45) * mis;
    const outer = el(
      'g',
      {
        transform: `translate(${f(dx)} ${f(dy)}) rotate(${rot.toFixed(2)} ${f(cx)} ${f(cy)})`,
      },
      svg,
    );
    outer.style.mixBlendMode = mode;
    outer.style.isolation = 'isolate';
    const g = el('g', {}, outer);
    g.style.setProperty(
      '--t0',
      `translate(${f(rand(-1, 1) * S * 0.02)}px, ${f(S * 0.03)}px)`,
    );
    g.style.setProperty('--t1', 'none');
    g.style.setProperty('--op', '1');
    g.style.animation = `fin .5s cubic-bezier(.2,.7,.25,1) ${(0.05 + i * 0.38).toFixed(2)}s both`;
    if (L[i].solid.length) el('path', {d: L[i].solid.join(''), fill: ink}, g);
    if (L[i].tone.length) {
      const sa = screenAngles[i];
      const ca = Math.cos(sa);
      const sn = Math.sin(sa);
      const R = Math.hypot(W, H) / 2 + pad;
      let d = '';
      for (let v = -R; v <= R; v += pitch)
        for (let u = -R; u <= R; u += pitch) {
          const x = cx + u * ca - v * sn;
          const y = cy + u * sn + v * ca;
          if (x < -pad || y < -pad || x > W + pad || y > H + pad) continue;
          let dens = 0;
          for (const t of L[i].tone)
            if (t.inside(x, y)) dens = Math.max(dens, t.dens(x, y));
          const r = pitch * 0.56 * Math.sqrt(dens); // dot AREA follows density
          if (r > 0.35) d += circ(x, y, r);
        }
      if (d) el('path', {d, fill: ink}, g);
    }
    // Uneven coverage: specks and roller streaks knocked out of this ink only, thicker in a few bands along the feed.
    const bands = Array.from({length: ri(2, 4)}, () => [
      rand(0, 1),
      rand(0.03, 0.12),
    ]);
    const streak = t =>
      0.25 +
      bands.reduce((s, [c, w]) => s + Math.exp(-(((t - c) / w) ** 2)), 0);
    let sp = '';
    const nS = Math.round((W * H) / rand(250, 600));
    for (let k = 0; k < nS; k++) {
      const x = rand(0, W);
      const y = rand(0, H);
      if (Math.random() * 1.6 > streak(feedV ? x / W : y / H)) continue;
      sp += circ(x, y, rand(0.35, 1.1));
    }
    if (sp)
      el(
        'path',
        {d: sp, fill: hole, 'fill-opacity': rand(0.45, 0.75).toFixed(2)},
        g,
      );
    let st = '';
    for (const [c, w] of bands)
      if (chance(0.7)) {
        const at = c * (feedV ? W : H);
        const th = S * w * rand(0.1, 0.4);
        const t2 = th * rand(0.3, 1);
        st += poly(
          feedV
            ? [
                [at, -pad],
                [at + th, -pad],
                [at + t2, H + pad],
                [at, H + pad],
              ]
            : [
                [-pad, at],
                [W + pad, at],
                [W + pad, at + t2],
                [-pad, at + th],
              ],
        );
      }
    if (st)
      el(
        'path',
        {d: st, fill: hole, 'fill-opacity': rand(0.1, 0.22).toFixed(2)},
        g,
      );
  });
}
