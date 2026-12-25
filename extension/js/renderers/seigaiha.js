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
} from '../utils.js';
// Seigaiha ("blue sea waves"): rows of circles that just touch, each row half a circle along and half a radius
// down from the last and lapping over it, so all that shows of a circle is a fan. The proportions are what make it
// seigaiha — set the circles any closer together and the fans turn into slivers.
//
// Three layouts: the whole canvas; a sea with the sun or moon behind it; and yabure seigaiha, "broken waves", where
// patches of the pattern are missing.
//
// Everything is drawn in units of the circle's radius, with y up the screen negative as usual. Each different fan is
// described once in <defs> and placed with <use>.

const f = v => v.toFixed(3);
const polar = (r, a) => [r * Math.cos(a), -r * Math.sin(a)];

// What is left of a circle once the two in front have covered it: the top arc, then down along each of their edges
// to where they touch. (The circle two rows on hides the bottom tip.)
const CELL =
  'M -.871 -.491 A 1 1 0 0 1 .871 -.491 A 1 1 0 0 0 0 .5 A 1 1 0 0 0 -.871 -.491 Z';

const disc = (r, fill) => `<circle r="${f(r)}" fill="${fill}"/>`;
const ringOf = (r, w, color) =>
  `<circle r="${f(r)}" fill="none" stroke="${color}" stroke-width="${f(w)}"/>`;

// Fillings, each (body, line, alt, k) => markup inside a circle already painted `body`. `k` holds the choices made
// once for the whole design, so that every fan of a kind matches.
const FILLS = {
  // evenly spaced lines, the classic
  arcs: (body, line, alt, {n, thick}) =>
    range(n, i => ringOf(1 - (i + thick / 2) / n, thick / n, line)).join(''),
  // solid bands, a heavy one then a light one
  bands: (body, line, alt, {n}) =>
    range(n, i => {
      const r = 1 - i / n;
      return (
        disc(r, line) +
        disc(r - 0.22 / n, i % 2 ? body : alt) +
        disc(r - 0.78 / n, body)
      );
    }).join(''),
  // a rim, spokes, and a small sun at the bottom
  rays: (body, line, alt, {spokes}) => {
    const d = range(spokes + 1, i => {
      const a = (i / spokes) * Math.PI;
      const [x0, y0] = polar(0.42, a);
      const [x1, y1] = polar(0.8, a);
      return `M ${f(x0)} ${f(y0)} L ${f(x1)} ${f(y1)}`;
    }).join(' ');
    return (
      ringOf(0.95, 0.1, line) +
      `<path d="${d}" stroke="${line}" stroke-width=".05" stroke-linecap="round"/>` +
      disc(0.32, line) +
      disc(0.2, alt)
    );
  },
  // chrysanthemum petals
  petals: (body, line, alt, {petals}) => {
    const half = Math.PI / petals / 2;
    const d = range(petals, i => {
      const a = (i + 0.5) * half * 2;
      const [x0, y0] = polar(0.3, a);
      const [x1, y1] = polar(0.76, a + half * 0.8);
      const [x2, y2] = polar(0.76, a - half * 0.8);
      const r = 0.76 * Math.sin(half * 0.8);
      return `M ${f(x0)} ${f(y0)} L ${f(x1)} ${f(y1)} A ${f(r)} ${f(r)} 0 0 1 ${f(x2)} ${f(y2)} Z`;
    }).join(' ');
    return (
      ringOf(0.96, 0.08, line) +
      `<path d="${d}" fill="${line}"/>` +
      disc(0.24, alt)
    );
  },
  // rows of dots between a rim and an inner arc
  dots: (body, line, alt) =>
    ringOf(0.95, 0.1, line) +
    [0.76, 0.56]
      .map((r, j) => {
        const n = j ? 9 : 12;
        return range(n + 1, i => {
          const [x, y] = polar(r, (i / n) * Math.PI);
          return `<circle cx="${f(x)}" cy="${f(y)}" r=".055" fill="${line}"/>`;
        }).join('');
      })
      .join('') +
    ringOf(0.36, 0.07, line) +
    disc(0.2, alt),
  // sawtooth ring, the "fish scale" triangles
  teeth: (body, line, alt, {spokes}) => {
    const d = range(spokes, i => {
      const at = (r, t) =>
        polar(r, ((i + t) / spokes) * Math.PI)
          .map(f)
          .join(' ');
      return `M ${at(0.86, 0)} L ${at(0.56, 0.5)} L ${at(0.86, 1)} Z`;
    }).join(' ');
    return (
      disc(1, line) +
      disc(0.9, body) +
      `<path d="${d}" fill="${line}"/>` +
      ringOf(0.44, 0.07, line) +
      disc(0.26, alt)
    );
  },
};

// A smooth random field, roughly -1..1, for patches of colour and for the gaps in broken waves.
function patches(lo = 3, hi = 7) {
  const waves = range(4, () => {
    const a = rand(0, Math.PI * 2);
    const k = rand(lo, hi) / Math.max(ctx.W, ctx.H);
    return [Math.cos(a) * k, Math.sin(a) * k, rand(0, Math.PI * 2)];
  });
  return (x, y) =>
    waves.reduce((t, [kx, ky, p]) => t + Math.sin(x * kx + y * ky + p), 0) / 2;
}

export default function seigaiha() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();
  const layout = wpick([
    ['field', 1.2],
    ['sea', 0.9],
    ['broken', 0.8],
  ]);

  // whole circles across, so the pattern is symmetrical about the middle
  const r = W / 2 / Math.max(2, Math.round(W / 2 / (S * rand(0.075, 0.17))));

  // ---- colors ----
  // A fan is a body with lines on it. The lines have to stand out from the body, and a sea from its sky.
  const all = [ground, ink, ...fg];
  const against = (c, min = 0.3) => {
    const ok = all.filter(o => labDist(o, c) >= min);
    return ok.length
      ? pick(ok)
      : all.reduce((m, o) => (labDist(o, c) > labDist(m, c) ? o : m));
  };
  const scheme = body => {
    const line = against(body);
    const rest = all.filter(
      o => labDist(o, body) >= 0.15 && labDist(o, line) >= 0.12,
    );
    return {body, line, alt: rest.length ? pick(rest) : line};
  };
  // (nor can a broken wave be the color of the gaps, or bits of its lines are left floating)
  const bodies = shuffle(layout === 'field' ? [ground, ...fg] : fg).slice(0, 4);
  const schemes = bodies.map(scheme);
  // one color all over; that with a few odd fans; stripes; a gradient down the canvas; or patches
  const coloring = wpick([
    ['plain', 1],
    ['accents', 1.1],
    ['rows', 0.7],
    ['gradient', 1],
    ['patches', 1.1],
  ]);

  // ---- fillings ----
  const k = {
    n: ri(3, 5),
    thick: pick([0.28, 0.42, 0.55]),
    spokes: ri(9, 14),
    petals: ri(7, 10),
  };
  const kinds = shuffle(Object.keys(FILLS));
  const filling = wpick([
    ['classic', 1],
    ['one', 0.8],
    ['rows', 0.7],
    ['mixed', 1],
  ]);
  const nMixed = ri(3, kinds.length);
  const kindAt = R => {
    if (filling === 'classic') return 'arcs';
    if (filling === 'one') return kinds[0];
    return filling === 'rows' ? kinds[R % 2] : kinds[ri(0, nMixed - 1)];
  };

  // ---- sky ----
  const horizon = layout === 'sea' ? H * rand(0.36, 0.6) : 0;
  if (layout === 'sea') {
    const R = S * rand(0.17, 0.28);
    const x = W * pick([0.28, 0.5, 0.72]);
    const y = horizon - R * rand(0.1, 0.55);
    const color = against(ground, 0.25);
    const sun = svg.node('circle', {
      cx: x.toFixed(1),
      cy: y.toFixed(1),
      r: R.toFixed(1),
      fill: color,
    });
    sun.style.setProperty('--t0', `translateY(${(R * 1.5).toFixed(0)}px)`);
    // bars of mist, some of them across the sun
    if (chance(0.6)) {
      const h = S * rand(0.018, 0.03);
      const mist = mix(ground, ink, 0.3);
      for (let i = ri(3, 6); i > 0; i--) {
        const w = W * rand(0.12, 0.34);
        const bar = svg.node('rect', {
          x: rand(-0.1 * W, W - w * 0.6).toFixed(1),
          y: (horizon * rand(0.1, 0.8)).toFixed(1),
          width: w.toFixed(1),
          height: h.toFixed(1),
          rx: (h / 2).toFixed(1),
          fill: chance(0.3) ? ground : mist,
        });
        bar.style.setProperty(
          '--t0',
          `translateX(${pick([-1, 1]) * Math.round(W * 0.15)}px)`,
        );
      }
    }
  }

  // ---- fans ----
  const NS = 'http://www.w3.org/2000/svg';
  const uid = `sg${((Math.random() * 1e9) | 0).toString(36)}`;
  const defs = document.createElementNS(NS, 'defs');
  svg.append(defs);
  if (layout === 'broken')
    defs.innerHTML = `<clipPath id="${uid}c"><path d="${CELL}"/></clipPath>`;
  const made = new Map();
  const fan = (kind, {body, line, alt}) => {
    const key = [kind, body, line, alt].join();
    if (!made.has(key)) {
      const id = `${uid}f${made.size}`;
      made.set(key, id);
      const g = document.createElementNS(NS, 'g');
      g.id = id;
      if (layout === 'broken') g.setAttribute('clip-path', `url(#${uid}c)`);
      g.innerHTML = disc(1, body) + FILLS[kind](body, line, alt, k);
      defs.append(g);
    }
    return made.get(key);
  };

  const y0 = layout === 'sea' ? horizon + r * 0.5 : 0;
  const rows = Math.ceil((H - y0 + r) / (r / 2)) + 1;
  const cols = Math.ceil(W / (2 * r)) + 1;
  const field = patches();
  // the level of the field that leaves a set share of the canvas empty, wherever its highs and lows happen to be
  const hole = patches(6, 13);
  const levels = range(400, () => hole(rand(0, W), rand(0, H)));
  levels.sort((a, b) => a - b);
  const gapAt = levels[ri(80, 170)];
  const STEPS = 10;
  const [from, to] = [schemes[0], schemes[1] ?? schemes[0]];
  // a ramp of bodies keeps one line color: one from the palette that shows against both ends, or failing that
  // whatever is furthest from them
  const least = c => Math.min(labDist(c, from.body), labDist(c, to.body));
  const clear = all.filter(c => least(c) >= 0.25);
  const rampLine = clear.length
    ? pick(clear)
    : [...all, '#ffffff', '#000000'].reduce((m, c) =>
        least(c) > least(m) ? c : m,
      );
  const schemeAt = (R, x, y) => {
    if (coloring === 'accents')
      return chance(0.14) ? pick(schemes) : schemes[0];
    if (coloring === 'rows') return schemes[R % schemes.length];
    if (coloring === 'gradient') {
      const t = Math.round((R / rows) * STEPS) / STEPS;
      return {
        body: mix(from.body, to.body, t),
        line: rampLine,
        alt: rampLine,
      };
    }
    if (coloring === 'patches') {
      const t = (field(x, y) + 1) / 2;
      const i = Math.floor(t * schemes.length);
      return schemes[Math.min(Math.max(i, 0), schemes.length - 1)];
    }
    return schemes[0];
  };

  for (let R = 0; R < rows; R++) {
    // Each row rolls in as one wave, alternately from the left and the right. Only the row is animated: hundreds of
    // separately animated fans cost far more than drawing them does. The row carries no transform attribute, since
    // the animation would override it.
    const row = document.createElementNS(NS, 'g');
    row.style.setProperty(
      '--t0',
      `translate(${((R % 2 ? 1 : -1) * r).toFixed(0)}px, ${(r * 1.2).toFixed(0)}px)`,
    );
    row.style.setProperty('--t1', 'none');
    row.style.animation = `fin .7s cubic-bezier(.2,.8,.3,1) ${((R / rows) * 0.9).toFixed(3)}s both`;
    const y = y0 + (R * r) / 2;
    for (let C = -1; C <= cols; C++) {
      const x = C * 2 * r + (R % 2 ? r : 0);
      if (layout === 'broken' && hole(x, y) + rand(-0.12, 0.12) < gapAt)
        continue;
      const use = document.createElementNS(NS, 'use');
      use.setAttribute('href', `#${fan(kindAt(R), schemeAt(R, x, y))}`);
      use.setAttribute(
        'transform',
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${r.toFixed(2)})`,
      );
      row.append(use);
    }
    svg.append(row);
  }
}
