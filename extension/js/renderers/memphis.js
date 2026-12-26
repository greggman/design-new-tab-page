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
  hexToOklch,
  oklchToHex,
  groundScheme,
} from '../utils.js';
// Memphis: the Milan furniture of the 80s and the prints that followed it. Plain bold forms faced in loud laminates
// (squiggles, checks, stripes, dots), with hard shadows and confetti: strewn all over, piled up in a collage, laid in
// bands, or stacked into totems.

const SVGNS = 'http://www.w3.org/2000/svg';
const f = v => v.toFixed(1);
const {PI} = Math;
let serial = 0; // ids have to differ between all the designs on a page

/* ---------- forms ---------- */

// Each fits a circle of radius r about the origin: {d} to be filled, or {d, w} for a line of width w.
const poly = pts => `M${pts.map(p => p.map(f).join(' ')).join('L')}Z`;
const disc = r =>
  `M${f(-r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
const block = (w, h) =>
  poly([
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ]);
const FORMS = {
  disc: r => ({d: disc(r * 0.9)}),
  square: r => ({d: block(r * 0.72, r * 0.72)}),
  slab: r => ({d: block(r * 0.92, r * 0.36)}),
  half: r => ({
    d: `M${f(-r)} ${f(r * 0.45)}A${f(r)} ${f(r)} 0 0 1 ${f(r)} ${f(r * 0.45)}Z`,
  }),
  quarter: r => {
    const k = r * 0.68;
    return {
      d: `M${f(-k)} ${f(k)}V${f(-k)}A${f(2 * k)} ${f(2 * k)} 0 0 1 ${f(k)} ${f(k)}Z`,
    };
  },
  triangle: r => ({
    d: poly(
      range(3, i => [
        r * Math.sin((i * 2 * PI) / 3),
        -r * Math.cos((i * 2 * PI) / 3),
      ]),
    ),
  }),
  wedge: r => ({
    d: poly([
      [-r * 0.8, -r * 0.6],
      [r * 0.8, r * 0.6],
      [-r * 0.8, r * 0.6],
    ]),
  }),
  cross: r => {
    const [a, b] = [r * 0.92, r * 0.32];
    return {
      d: `M${f(-b)} ${f(-a)}H${f(b)}V${f(-b)}H${f(a)}V${f(b)}H${f(b)}V${f(a)}H${f(-b)}V${f(b)}H${f(-a)}V${f(-b)}H${f(-b)}Z`,
    };
  },
  stairs: r => {
    const n = 4;
    const s = (r * 1.4) / n;
    let d = `M${f(-r * 0.7)} ${f(r * 0.7)}V${f(-r * 0.7)}`;
    for (let i = 0; i < n; i++) d += `h${f(s)}v${f(s)}`;
    return {d: `${d}Z`};
  },
  ring: r => ({d: disc(r * 0.68), w: r * 0.42}),
  arch: r => ({
    d: `M${f(-r * 0.62)} ${f(r * 0.7)}V0a${f(r * 0.62)} ${f(r * 0.62)} 0 0 1 ${f(r * 1.24)} 0V${f(r * 0.7)}`,
    w: r * 0.44,
  }),
  squiggle: r => {
    // half circles, up and down by turns
    const n = pick([3, 4, 5]);
    const k = (r * 0.86) / n;
    let d = `M${f(-k * n)} 0`;
    for (let i = 0; i < n; i++)
      d += `a${f(k)} ${f(k * 1.35)} 0 0 ${i % 2} ${f(2 * k)} 0`;
    return {d, w: k * 0.85, round: true};
  },
  zigzag: r => {
    const n = pick([4, 5, 6]);
    const k = (r * 1.8) / n;
    return {
      d: `M${range(n + 1, i => `${f(-r * 0.9 + i * k)} ${f((i % 2 ? -1 : 1) * k * 0.55)}`).join('L')}`,
      w: k * 0.44,
    };
  },
};
const BOLD = Object.keys(FORMS);
const SOLID = [
  'disc',
  'square',
  'half',
  'quarter',
  'triangle',
  'wedge',
  'stairs',
];

export default function memphis() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();
  const svg = svgRoot();
  const id = `memphis${serial++}`;

  const node = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  };

  // ---- colors ----
  const hue = hexToOklch(ground)[2];
  const black = oklchToHex(0.17, 0.02, hue);
  const white = oklchToHex(0.965, 0.012, hue);
  const colors = shuffle(fg).slice(0, 5);
  let turn = 0;
  // the next color that shows on whatever is under it
  const next = (under = null) => {
    for (let i = 0; i < colors.length; i++) {
      const c = colors[turn++ % colors.length];
      if (!under || labDist(c, under) > 0.17) return c;
    }
    return labDist(under, black) > labDist(under, white) ? black : white;
  };

  // ---- laminates ----
  const defs = node('defs', {}, svg);
  const unit = S * rand(0.026, 0.042);
  let made = 0;
  const base = new Map(); // the main color of each, by its url
  const tone = fill => base.get(fill) ?? fill;
  // Each paints a tile of the given size with a on b.
  const LAMINATES = {
    stripes(tile, a) {
      node('rect', {width: unit * 0.55, height: unit * 1.1, fill: a}, tile);
      return [unit * 1.1, unit * 1.1, pick([0, 0, 45, 90, 90, -45])];
    },
    checks(tile, a) {
      const k = unit * 0.9;
      node(
        'path',
        {d: `M0 0h${k}v${k}h${-k}ZM${k} ${k}h${k}v${k}h${-k}Z`, fill: a},
        tile,
      );
      return [2 * k, 2 * k, pick([0, 0, 45])];
    },
    dots(tile, a) {
      const k = unit * 0.75;
      const at = (x, y) =>
        node('circle', {cx: x, cy: y, r: k * 0.42, fill: a}, tile);
      at(k * 0.5, k * 0.5);
      at(k * 1.5, k * 1.5);
      return [2 * k, 2 * k, 0];
    },
    grid(tile, a) {
      const k = unit * 1.05;
      node(
        'path',
        {d: `M0 0H${k}V${k * 0.16}H${k * 0.16}V${k}H0Z`, fill: a},
        tile,
      );
      return [k, k, pick([0, 0, 45])];
    },
    zigzag(tile, a) {
      const k = unit * 0.8;
      node(
        'path',
        {
          d: `M${-k} ${k * 1.5}L0 ${k * 0.5}L${k} ${k * 1.5}L${2 * k} ${k * 0.5}L${3 * k} ${k * 1.5}`,
          fill: 'none',
          stroke: a,
          'stroke-width': k * 0.62,
        },
        tile,
      );
      return [2 * k, 2 * k, 0];
    },
    // after the most famous of them, which looks like something under a microscope
    squiggles(tile, a) {
      const n = 6;
      const k = unit * 0.95;
      let d = '';
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const t = rand(0, PI);
          const [c, s] = [Math.cos(t) * k * 0.3, Math.sin(t) * k * 0.3];
          const bend = pick([-1, 1]) * rand(0.7, 1.2);
          const [px, py] = [
            (x + 0.5 + (y % 2) * 0.5 + rand(-0.12, 0.12)) * k,
            (y + 0.5 + rand(-0.12, 0.12)) * k,
          ];
          // again on the far side, where it runs over the edge
          for (const ox of [-n * k, 0, n * k])
            for (const oy of [-n * k, 0, n * k]) {
              const [qx, qy] = [px + ox, py + oy];
              if (qx < -k || qy < -k || qx > (n + 1) * k || qy > (n + 1) * k)
                continue;
              d += `M${f(qx - c)} ${f(qy - s)}Q${f(qx - c / 2 - s * bend)} ${f(qy - s / 2 + c * bend)} ${f(qx)} ${f(qy)}T${f(qx + c)} ${f(qy + s)}`;
            }
        }
      node(
        'path',
        {
          d,
          fill: 'none',
          stroke: a,
          'stroke-width': k * 0.25,
          'stroke-linecap': 'round',
        },
        tile,
      );
      return [n * k, n * k, 0];
    },
    chips(tile, a) {
      const n = 4;
      const k = unit * 1.15;
      let d = '';
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const t = rand(0, 2 * PI);
          const [px, py] = [(x + 0.5) * k, (y + 0.5) * k];
          d += `M${range(3, i => `${f(px + Math.cos(t + i * 2.1) * k * 0.36)} ${f(py + Math.sin(t + i * 2.1) * k * 0.36)}`).join('L')}Z`;
        }
      node('path', {d, fill: a}, tile);
      return [n * k, n * k, 0];
    },
  };
  const favorites = shuffle(Object.keys(LAMINATES)).slice(0, 4);
  if (!favorites.includes('squiggles') && chance(0.6))
    favorites[0] = 'squiggles';
  const laminate = (under = null) => {
    const name = pick(favorites);
    // black and white as often as not, or else one of them with a color, or two colors
    const c = next(under);
    const o = shuffle(colors).find(e => labDist(e, c) > 0.22);
    const [a, b] = pick([
      [black, white],
      [black, white],
      [labDist(c, black) > labDist(c, white) ? black : white, c],
      [o ?? black, c],
    ]);
    const key = `${id}-${made++}`;
    const tile = node(
      'pattern',
      {id: key, patternUnits: 'userSpaceOnUse'},
      defs,
    );
    const bg = node('rect', {fill: b}, tile);
    const [w, h, turned] = LAMINATES[name](tile, a);
    for (const e of [tile, bg]) {
      e.setAttribute('width', w);
      e.setAttribute('height', h);
    }
    if (turned) tile.setAttribute('patternTransform', `rotate(${turned})`);
    const url = `url(#${key})`;
    base.set(url, b);
    return url;
  };

  // ---- drawing a form ----
  const edge = chance(0.45) ? S * rand(0.004, 0.008) : 0; // an outline, or none
  const dark = labDist(ground, black) > 0.25 ? black : white;
  // White shadows glare, so on a dark ground they are a muted color or a tint of the ground.
  const muted = mix(ground, pick(colors), 0.45);
  const tint = mix(ground, ink, 0.28);
  const shade = pick(
    dark === black ? [null, black, black, tint] : [null, muted, muted, tint],
  );
  const drop = S * rand(0.012, 0.022);
  const reveal = (g, delay, from, time = 0.5) => {
    g.style.setProperty('--t0', from);
    g.style.animation = `fin ${time}s cubic-bezier(.3,1.4,.5,1) ${delay.toFixed(3)}s both`;
  };
  // Draws {d} or {d, w} in the group, over its shadow.
  const face = (g, form, fill, {rot = 0, reach = drop} = {}) => {
    const {d, w, round} = form;
    const cap = round ? 'round' : 'butt';
    const put = (paint, extra, transform = null) =>
      node(
        'path',
        w
          ? {
              d,
              fill: 'none',
              stroke: paint,
              'stroke-width': f(w + extra),
              'stroke-linecap': cap,
              'stroke-linejoin': 'miter',
              transform,
            }
          : {
              d,
              fill: paint,
              ...(extra && {stroke: paint, 'stroke-width': f(extra)}),
              transform,
            },
        g,
      );
    if (shade) {
      // always down and to the right, whichever way the form is turned
      const a = PI / 4 - (rot * PI) / 180;
      const [x, y] = [Math.cos(a) * reach * 1.4, Math.sin(a) * reach * 1.4];
      put(shade, edge * 2, `translate(${f(x)} ${f(y)})`);
    }
    if (edge) put(dark, edge * 2);
    put(fill, 0);
    // candy stripes on some of the lines
    if (w && chance(0.35)) {
      const other = labDist(tone(fill), white) > 0.2 ? white : black;
      const e = put(other, 0);
      e.setAttribute('stroke-dasharray', `${f(w * 0.5)} ${f(w * 0.5)}`);
      e.setAttribute('stroke-linecap', 'butt');
    }
  };
  const place = (kind, x, y, r, rot, delay, fill) => {
    const outer = node(
      'g',
      {transform: `translate(${f(x)} ${f(y)}) rotate(${f(rot)})`},
      svg,
    );
    const g = node('g', {}, outer);
    face(g, FORMS[kind](r), fill, {rot});
    reveal(g, delay, `scale(0) rotate(${pick([-90, 90])}deg)`);
  };
  // Lines are always plain: a laminate on them is only noise,
  // and so is a laminate on another.
  const cover = (kind, share, under = null) =>
    FORMS[kind](1).w || base.has(under) || !chance(share)
      ? next(under && tone(under))
      : laminate(under);
  const angle = () =>
    pick([0, 0, 45, 90, 180, 270, rand(0, 360), rand(0, 360)]);

  // ---- confetti ----
  const taken = []; // circles: [x, y, r]
  const room = (x, y, r, gap) =>
    taken.every(([a, b, q]) => Math.hypot(x - a, y - b) > r + q + gap);
  const strew = (count, sizes, gap, use) => {
    for (let i = 0; i < count; i++)
      for (let t = 0; t < 8; t++) {
        const r = S * rand(...sizes);
        const [x, y] = [rand(0, W), rand(0, H)];
        if (!room(x, y, r, gap)) continue;
        taken.push([x, y, r]);
        use(x, y, r);
        break;
      }
  };
  const area = (W * H) / (S * S);
  const confetti = (count, from) => {
    const kinds = shuffle([
      'dot',
      'dash',
      'squiggle',
      'triangle',
      'plus',
      'ring',
      'zigzag',
    ]).slice(0, 4);
    const paints = [...colors, dark, dark];
    const lots = range(10, i => {
      const g = node('g', {}, svg);
      g.style.animation = `fin .35s ease ${(from + i * 0.06).toFixed(3)}s both`;
      return g;
    });
    strew(count, [0.011, 0.02], S * 0.012, (x, y, r) => {
      const kind = pick(kinds);
      const line = r * 0.5;
      const [d, filled] = {
        dot: [disc(r * 0.6), true],
        dash: [`M${f(-r)} 0H${f(r)}`],
        squiggle: [
          `M${f(-r * 1.2)} 0q${f(r * 0.4)} ${f(-r)} ${f(r * 0.8)} 0t${f(r * 0.8)} 0t${f(r * 0.8)} 0`,
        ],
        triangle: [FORMS.triangle(r * 0.95).d, true],
        plus: [
          `M${f(-r * 0.8)} 0H${f(r * 0.8)}M0 ${f(-r * 0.8)}V${f(r * 0.8)}`,
        ],
        ring: [disc(r * 0.6)],
        zigzag: [
          `M${f(-r * 1.2)} ${f(r * 0.4)}l${f(r * 0.6)} ${f(-r * 0.8)}l${f(r * 0.6)} ${f(r * 0.8)}l${f(r * 0.6)} ${f(-r * 0.8)}l${f(r * 0.6)} ${f(r * 0.8)}`,
        ],
      }[kind];
      const c = pick(paints);
      node(
        'path',
        {
          d,
          transform: `translate(${f(x)} ${f(y)}) rotate(${ri(0, 359)})`,
          fill: filled ? c : 'none',
          ...(!filled && {stroke: c, 'stroke-width': f(line)}),
        },
        pick(lots),
      );
    });
  };

  // ---- the compositions ----
  const layouts = {
    // all over, like a printed fabric
    fabric() {
      const kinds = shuffle(BOLD).slice(0, ri(5, 9));
      const big = rand(0.11, 0.17);
      let i = 0;
      const use = (x, y, r) => {
        const kind = pick(kinds);
        place(kind, x, y, r, angle(), 0.05 + i++ * 0.012, cover(kind, 0.55));
      };
      strew(area * 26, [big * 0.8, big], S * 0.012, use);
      strew(area * 40, [big * 0.35, big * 0.5], S * 0.012, use);
      confetti(area * 170, 0.5);
    },
    // a few huge ones, running off the edges, with others lying on them
    collage() {
      const n = Math.round(area * rand(2, 3)) + 1;
      const huge = [];
      for (let t = 0; t < 60 && huge.length < n; t++) {
        const r = S * rand(0.28, 0.5);
        const [x, y] = [rand(0, W), rand(0, H)];
        if (
          huge.every(([a, b, q]) => Math.hypot(x - a, y - b) > (r + q) * 0.62)
        )
          huge.push([x, y, r]);
      }
      huge.forEach(([x, y, r], i) => {
        const kind = pick(
          i % 3 === 2 ? ['arch', 'ring', 'squiggle', 'zigzag'] : SOLID,
        );
        // plain and patterned by turns
        const fill = FORMS[kind](1).w || i % 2 ? next() : laminate();
        huge[i].push(fill);
        place(kind, x, y, r, angle(), i * 0.08, fill);
      });
      let i = 0;
      const kinds = shuffle(BOLD).slice(0, 6);
      strew(area * 9, [0.07, 0.13], S * 0.05, (x, y, r) => {
        const kind = pick(kinds);
        const on = huge.findLast(
          ([a, b, q]) => Math.hypot(x - a, y - b) < q * 0.85,
        );
        const under = on?.[3] ?? ground;
        place(
          kind,
          x,
          y,
          r,
          angle(),
          0.35 + i++ * 0.03,
          cover(kind, 0.4, under),
        );
      });
      // confetti on the bare ground only
      taken.push(...huge.map(([x, y, r]) => [x, y, r * 0.95]));
      confetti(area * 90, 0.7);
    },
    // sheets of laminate with cut edges, and a few forms on top
    bands() {
      const down = chance(0.5); // the bands lie across, one below another
      const [L, B] = down ? [H, W] : [W, H];
      const n = Math.max(3, Math.round((L / S) * rand(2.6, 4)));
      const cuts = range(n - 1, i => ((i + 1 + rand(-0.25, 0.25)) / n) * L);
      const point = (a, b) => (down ? `${f(b)} ${f(a)}` : `${f(a)} ${f(b)}`);
      const lean = pick([0, 0, rand(-0.25, 0.25)]) * S;
      const start = chance(0.5) ? 1 : 0;
      const sheets = [];
      range(n, i => {
        const at = i ? cuts[i - 1] : -S;
        const before = i ? tone(sheets[i - 1]) : null;
        const fill = i % 2 === start ? laminate(before) : next(before);
        sheets.push(fill);
        const style = i
          ? pick(['straight', 'waves', 'teeth', 'steps', 'scallops'])
          : 'straight';
        const count = Math.max(2, Math.round((B / S) * ri(4, 9)));
        const step = B / count;
        const depth = Math.min(step * 0.5, (L / n) * 0.3);
        const base = b => at + (i ? lean * (b / B - 0.5) : 0);
        let d = `M${point(base(-step), -step)}`;
        for (let j = -1; j <= count; j++) {
          const [b0, b1] = [j * step, (j + 1) * step];
          const mid = (b0 + b1) / 2;
          if (style === 'teeth')
            d += `L${point(base(mid) - depth, mid)}L${point(base(b1), b1)}`;
          else if (style === 'waves')
            d += `Q${point(base(mid) + (j % 2 ? 1 : -1) * depth * 1.3, mid)} ${point(base(b1), b1)}`;
          else if (style === 'scallops')
            d += `Q${point(base(b0) - depth * 1.2, b0)} ${point(base(mid) - depth, mid)}Q${point(base(b1) - depth * 1.2, b1)} ${point(base(b1), b1)}`;
          else if (style === 'steps')
            d += `L${point(base(b0) - depth * 0.8, b0)}L${point(base(mid) - depth * 0.8, mid)}L${point(base(mid), mid)}L${point(base(b1), b1)}`;
          else d += `L${point(base(b1), b1)}`;
        }
        d += `L${point(L + S, B + step)}L${point(L + S, -step)}Z`;
        const g = node('g', {}, svg);
        node(
          'path',
          {d, fill, ...(edge && {stroke: dark, 'stroke-width': f(edge * 2)})},
          g,
        );
        g.style.setProperty(
          '--t0',
          down ? `translateY(${f(L * 0.5)}px)` : `translateX(${f(L * 0.5)}px)`,
        );
        g.style.animation = `fin .6s cubic-bezier(.2,.7,.2,1) ${(i * 0.09).toFixed(3)}s both`;
      });
      let i = 0;
      const kinds = shuffle(BOLD).slice(0, 5);
      strew(area * rand(4, 9), [0.09, 0.19], S * 0.06, (x, y, r) => {
        const kind = pick(kinds);
        const under = sheets[cuts.filter(c => c < (down ? y : x)).length];
        place(
          kind,
          x,
          y,
          r,
          angle(),
          0.55 + i++ * 0.05,
          cover(kind, 0.35, under),
        );
      });
    },
    // furniture, more or less: blocks stacked up on a floor
    totems() {
      const floor = H * rand(0.84, 0.92);
      const wall = pick(['plain', 'sun', 'confetti']);
      if (wall === 'sun') {
        const g = node('g', {}, svg);
        node(
          'circle',
          {
            cx: f(W * rand(0.2, 0.8)),
            cy: f(H * rand(0.3, 0.5)),
            r: f(S * rand(0.26, 0.38)),
            fill: chance(0.5) ? laminate() : next(),
          },
          g,
        );
        g.style.animation = 'fin .6s ease both';
      }
      if (wall === 'confetti') confetti(area * 120, 0.1);
      const slab = node('g', {}, svg);
      node(
        'rect',
        {
          x: -S,
          y: f(floor),
          width: f(W + 2 * S),
          height: f(H),
          fill: laminate(),
        },
        slab,
      );
      slab.style.setProperty('--t0', `translateY(${f(H - floor)}px)`);
      slab.style.animation = 'fin .5s ease both';
      const n = Math.max(2, Math.round((W / S) * rand(2.6, 4)));
      const pitch = W / n;
      range(n, c => {
        const cx = (c + 0.5) * pitch;
        const top = H * rand(0.1, 0.42);
        const wide = pitch * 0.42; // half the width
        let y = floor;
        let k = 0;
        let last = '';
        const stack = (kind, hw, h, fill) => {
          const [t, b] = [y - h, y];
          const d = {
            block: poly([
              [cx - hw, t],
              [cx + hw, t],
              [cx + hw, b],
              [cx - hw, b],
            ]),
            taper: poly([
              [cx - hw * 0.5, t],
              [cx + hw * 0.5, t],
              [cx + hw, b],
              [cx - hw, b],
            ]),
            flare: poly([
              [cx - hw, t],
              [cx + hw, t],
              [cx + hw * 0.5, b],
              [cx - hw * 0.5, b],
            ]),
            waist: poly([
              [cx - hw, t],
              [cx + hw, t],
              [cx + hw * 0.3, (t + b) / 2],
              [cx + hw, b],
              [cx - hw, b],
              [cx - hw * 0.3, (t + b) / 2],
            ]),
            legs: `M${f(cx - hw)} ${f(t)}H${f(cx + hw)}V${f(b)}H${f(cx + hw * 0.6)}V${f(b - h * 0.3)}A${f(hw * 0.6)} ${f(h * 0.5)} 0 0 0 ${f(cx - hw * 0.6)} ${f(b - h * 0.3)}V${f(b)}H${f(cx - hw)}Z`,
            dome: `M${f(cx - hw)} ${f(b)}A${f(hw)} ${f(h)} 0 0 1 ${f(cx + hw)} ${f(b)}Z`,
            bowl: `M${f(cx - hw)} ${f(t)}A${f(hw)} ${f(h)} 0 0 0 ${f(cx + hw)} ${f(t)}Z`,
            ball: `M${f(cx - h / 2)} ${f((t + b) / 2)}a${f(h / 2)} ${f(h / 2)} 0 1 0 ${f(h)} 0a${f(h / 2)} ${f(h / 2)} 0 1 0 ${f(-h)} 0Z`,
            cone: poly([
              [cx, t],
              [cx + hw, b],
              [cx - hw, b],
            ]),
          }[kind];
          const g = node('g', {}, svg);
          face(g, {d}, fill, {reach: drop * 0.55});
          reveal(
            g,
            0.2 + c * 0.05 + k++ * 0.09,
            `translateY(${f(-S * 0.3)}px)`,
            0.4,
          );
          y = t;
        };
        while (y > top + S * 0.12) {
          const kind = pick(
            [
              'block',
              'block',
              'taper',
              'flare',
              'waist',
              'legs',
              'ball',
              'dome',
              'bowl',
            ].filter(
              // nothing stands on a dome but a plate, and a bowl needs one under it
              e => e !== last && (k || !['ball', 'bowl', 'dome'].includes(e)),
            ),
          );
          const hw = wide * rand(0.4, 0.95);
          let h = Math.min(S * rand(0.09, 0.24), y - top);
          if (kind === 'ball') h = Math.min(h, hw * 2);
          if (kind === 'dome' || kind === 'bowl') h = Math.min(h, hw);
          stack(kind, hw, h, chance(0.45) ? laminate() : next());
          last = kind;
          // a thin plate between, often wider than either
          if (['ball', 'dome', 'bowl'].includes(kind) || chance(0.5))
            stack(
              'block',
              wide * rand(0.7, 1),
              S * rand(0.014, 0.03),
              pick([next(), dark, next()]),
            );
        }
        const hat = pick(['ball', 'dome', 'cone', 'flare', 'bowl']);
        const hw = wide * rand(0.35, 0.75);
        stack(
          hat,
          hw,
          {ball: hw * 1.3, dome: hw, bowl: hw, cone: hw * 1.7, flare: hw * 0.8}[
            hat
          ],
          next(),
        );
      });
    },
  };
  layouts[
    pick([
      'fabric',
      'fabric',
      'collage',
      'collage',
      'bands',
      'totems',
      'totems',
    ])
  ]();
}
