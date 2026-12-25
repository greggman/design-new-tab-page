import {
  ctx,
  rand,
  ri,
  pick,
  chance,
  shuffle,
  wpick,
  range,
  labDist,
  hexToOklch,
  hexToRgb,
  groundScheme,
} from '../utils.js';
// Curved surface: stripes, checks or dots printed on a real 3-D surface — rolling or folded cloth, a well, a row of
// turned columns, a close-up of thick tubes. Drawn with WebGL: the surface is a smooth mesh and the pattern is worked
// out per pixel, so it is one canvas on the page however fine the pattern is. (As SVG this took tens of thousands of
// small shapes, which some browsers draw slowly or not at all.)
//
// It arrives in motion: the surface swells into shape (cloth from flat, tubes from thin) while the pattern spreads
// over it, checks and dots a cell at a time and stripes along their length. Once settled nothing runs.
//
// A surface is {at, rest, u: [from, to], v: [from, to]}: at(u, v) gives a 3-D point, rest(u, v) where that point starts
// from before the surface swells, and one unit of u or v is one cell of the pattern. World axes: x right, y down the screen, z toward the viewer; the origin is the middle of the canvas.

const TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = a => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lightness = c => hexToOklch(c)[0];

/* ---------- sheets: cloth that fills the canvas ---------- */

// Displacement of a flat sheet at (x, y), as [dx, dy, dz]. `L` is the size of a feature.
const RELIEFS = {
  // a few long waves crossing
  rolling(L) {
    const waves = range(3, i => {
      const a = rand(0, TAU);
      const k = TAU / (L * rand(0.9, 1.7));
      const amp = L * (i ? 0.09 : 0.17);
      return [Math.cos(a) * k, Math.sin(a) * k, rand(0, TAU), amp];
    });
    return (x, y) => [
      0,
      0,
      waves.reduce(
        (s, [kx, ky, p, amp]) => s + Math.sin(x * kx + y * ky + p) * amp,
        0,
      ),
    ];
  },
  // steep waves whose crests lean over the trough and hide it, with a wander so the folds aren't ruled lines
  folds(L) {
    const a = Math.PI / 2 + rand(-0.5, 0.5);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = TAU / (L * 0.9);
    const amp = L * rand(0.17, 0.24);
    const bend = rand(0.5, 1.2);
    const p = rand(0, TAU);
    const long = TAU / (L * rand(2, 3.2));
    return (x, y) => {
      const across = x * c + y * s;
      const along = -x * s + y * c;
      const ph = across * k + bend * Math.sin(along * long + p);
      const swell = amp * (0.75 + 0.25 * Math.sin(along * long * 1.7 + p));
      // any more lean than this and the crest curls into a loop that passes through itself
      const lean = Math.min(swell * 0.8, 0.92 / k) * Math.cos(ph);
      return [lean * c, lean * s, swell * Math.sin(ph)];
    };
  },
  // smooth hills and hollows
  bumps(L) {
    const {W, H} = ctx;
    const hills = [];
    for (let k = 0; k < 400 && hills.length < 30; k++) {
      const h = {
        x: rand(-0.8, 0.8) * W,
        y: rand(-0.9, 0.7) * H,
        r: L * rand(0.26, 0.42),
        up: chance(0.75) ? 1 : -1,
      };
      if (
        hills.every(q => Math.hypot(q.x - h.x, q.y - h.y) > (q.r + h.r) * 1.3)
      )
        hills.push(h);
    }
    return (x, y) => [
      0,
      0,
      hills.reduce((s, h) => {
        const q = ((x - h.x) ** 2 + (y - h.y) ** 2) / (h.r * h.r);
        return q > 9 ? s : s + h.up * h.r * 1.15 * Math.exp(-q);
      }, 0),
    ];
  },
  // the sheet drawn down into a deep hole or pulled up into a peak
  well(L) {
    const x0 = rand(-0.2, 0.2) * ctx.W;
    const y0 = rand(-0.15, 0.15) * ctx.H;
    const r = L * rand(0.28, 0.42);
    const depth = r * rand(2.2, 3.4) * (chance(0.7) ? -1 : 0.8);
    const swirl = chance(0.5) ? rand(0.8, 2) * pick([-1, 1]) : 0;
    return (x, y) => {
      const dx = x - x0;
      const dy = y - y0;
      const q = (dx * dx + dy * dy) / (r * r);
      const a = swirl / (1 + q * 0.6);
      return [
        dx * Math.cos(a) - dy * Math.sin(a) - dx,
        dx * Math.sin(a) + dy * Math.cos(a) - dy,
        depth / (1 + q),
      ];
    };
  },
};

function sheet(kind, cell, far) {
  const {W, H, S} = ctx;
  const relief = RELIEFS[kind](S * rand(0.6, 1));
  const pitch = kind === 'well' ? rand(0.45, 0.85) : rand(0.6, 0.98);
  const yaw = rand(0, Math.PI);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // how much of the flat sheet the canvas sees, with a margin for the relief to move things around in
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  const m = 0.4 * S + 0.12 * Math.max(W, H);
  for (const px of [-W / 2 - m, W / 2 + m])
    for (const py of [-H / 2 - m, H / 2 + m]) {
      const y = (py * far) / (cp * far + py * sp);
      const x = (px * (far - y * sp)) / far;
      const u = (x * cy + y * sy) / cell;
      const v = (-x * sy + y * cy) / cell;
      u0 = Math.min(u0, Math.floor(u));
      u1 = Math.max(u1, Math.ceil(u));
      v0 = Math.min(v0, Math.floor(v));
      v1 = Math.max(v1, Math.ceil(v));
    }
  const flat = (u, v) => [(u * cy - v * sy) * cell, (u * sy + v * cy) * cell];
  return {
    u: [u0, u1],
    v: [v0, v1],
    at(u, v) {
      const [x, y] = flat(u, v);
      const [dx, dy, dz] = relief(x, y);
      const Y = y + dy;
      return [x + dx, Y * cp - dz * sp, Y * sp + dz * cp];
    },
    rest(u, v) {
      const [x, y] = flat(u, v);
      return [x, y * cp, y * sp];
    },
    restNormal: [0, -sp, cp],
  };
}

/* ---------- tubes ---------- */

// Cells round a tube of radius r: a whole number of pattern repeats, so it meets itself.
const around = (r, cell, repeat) =>
  Math.max(1, Math.round((TAU * r) / cell / repeat)) * repeat;

// turned columns side by side, each one's waist against its neighbours' bulges
function columns(cell, repeat) {
  const {W, H, S} = ctx;
  const upright = chance(0.7);
  const wide = upright ? W : H;
  const tall = (upright ? H : W) * 1.15;
  const n = Math.max(2, Math.round(wide / (S * rand(0.24, 0.45))));
  const pitch = wide / n;
  const k = (TAU * ri(1, 3)) / tall;
  const p0 = rand(0, TAU);
  const depth = rand(0.25, 0.42);
  const nu = around(pitch / 2, cell, repeat);
  return range(n + 2, i => ({
    u: [0, nu],
    v: [-tall / 2 / cell, tall / 2 / cell],
    at(u, v) {
      const t = v * cell;
      const r =
        (pitch / 2) * (1 + depth * Math.sin(t * k + p0 + (i % 2) * Math.PI));
      const a = (u / nu) * TAU;
      const x = (i - 0.5 - n / 2) * pitch + Math.cos(a) * r;
      const z = Math.sin(a) * r;
      return upright ? [x, t, z] : [t, x, z];
    },
    rest(u, v) {
      const x = (i - 0.5 - n / 2) * pitch;
      return upright ? [x, v * cell, 0] : [v * cell, x, 0];
    },
  }));
}

// Thick tubes seen from very close, so there are only curves and no ends: a bank of them lying side by side, with a
// few more crossing over the top.
function tubes(cell, repeat) {
  const {W, H, S} = ctx;
  const reach = Math.hypot(W, H) * 0.62;
  const out = [];
  const layer = (angle, r, offsets, z) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    // the bend stays gentler than the tube is thick, or the inside of a curve would fold through itself
    const k = TAU / (S * rand(1.7, 2.6));
    const amp = Math.min(S * rand(0.1, 0.2), 0.6 / (k * k * r));
    const p = rand(0, TAU);
    const nu = around(r, cell, repeat);
    offsets.forEach((off, i) => {
      const lift = z + (i % 2) * r * 0.35;
      const heave = rand(0, TAU);
      const spine = t => [
        t,
        off + amp * Math.sin(t * k + p),
        lift + r * 0.25 * Math.sin(t * k * 0.8 + heave),
      ];
      let ring = null;
      out.push({
        u: [0, nu],
        v: [-reach / cell, reach / cell],
        slide: rand(0, repeat),
        at(u, v) {
          // the mesh is sampled ring by ring, so the frame is only worked out once for each
          if (v !== ring?.v) {
            const t = v * cell;
            const T = unit(sub(spine(t + 1), spine(t - 1)));
            const side = unit(cross([0, 0, 1], T));
            ring = {v, o: spine(t), side, up: cross(T, side)};
          }
          const {o, side, up} = ring;
          const a = (u / nu) * TAU;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          const q = [0, 1, 2].map(m => o[m] + side[m] * x + up[m] * y);
          return [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]];
        },
        rest(u, v) {
          const q = spine(v * cell);
          return [q[0] * c - q[1] * s, q[0] * s + q[1] * c, q[2]];
        },
      });
    });
  };
  const angle = rand(0, Math.PI);
  const r = S * rand(0.16, 0.3);
  const n = Math.ceil((reach + S * 0.2) / (r * 1.75));
  layer(
    angle,
    r,
    range(2 * n + 1, i => (i - n) * r * 1.75),
    -r * 1.5,
  );
  const over = ri(0, 2);
  if (over) {
    const r2 = S * rand(0.15, 0.26);
    const at = rand(-0.2, 0.2) * S;
    const gap = r2 * rand(2.3, 4);
    layer(
      angle + rand(0.6, 1.5) * pick([-1, 1]),
      r2,
      over === 1 ? [at] : [at - gap / 2, at + gap / 2],
      r2 * 0.9,
    );
  }
  return out;
}

/* ---------- WebGL ---------- */

const VS = `#version 300 es
in vec3 position;
in vec3 normal;
in vec2 cell;
in vec3 rest;
uniform vec3 restNormal; // zero if the normals don't change as it swells
uniform float grow;      // 0 at rest, 1 in shape
uniform vec2 size;
uniform float far;
out vec3 vNormal;
out vec2 vCell;
out vec3 vPosition;
void main() {
  // same scale as the page at z = 0, closer things larger
  vec3 p = mix(rest, position, grow);
  float w = far - p.z;
  float n = far * .1, f = far * 14.;
  gl_Position = vec4(p.xy * far * 2. / size * vec2(1, -1), (w * (f + n) - 2. * f * n) / (f - n), w);
  vNormal = restNormal == vec3(0) ? normal : mix(restNormal, normal, grow);
  vCell = cell;
  vPosition = p;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vCell;
in vec3 vPosition;
uniform vec3 colors[4];
uniform int count;     // colours in use
uniform int kind;      // 0 checks, 1 stripes, 2 dots, 3 spotted checks
uniform int hop;       // colours to move on from one row of checks or dots to the next
uniform vec2 along;    // which way stripes count
uniform float radius;  // of a dot, in cells
uniform float stagger;
uniform vec3 light;
uniform float shade;
uniform float far;
uniform vec2 zRange;   // z that is fully in shadow, and fully clear of it
uniform vec2 resolution;
uniform float time;    // of the reveal: 0 nothing shown, 1 all of it
uniform int order;     // 0 scattered, 1 centre out, 2 edges in, 3 sweep across
uniform vec2 sweep;
uniform vec4 extent;   // u from, u to, v from, v to
out vec4 color;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Has the reveal reached this pixel yet?
bool shown() {
  if (time >= 1.) return true;
  if (kind == 1) {
    // each stripe runs along its own length, some setting off before others
    float id = floor(dot(vCell, along));
    vec2 p = (vCell - extent.xz) / (extent.yw - extent.xz);
    float t = along.x > .5 ? p.y : p.x;
    if (hash(vec2(id, 3.)) < .5) t = 1. - t;
    return time > hash(vec2(id, 1.)) * .4 + t * .58;
  }
  // each cell opens from its middle
  vec2 p = gl_FragCoord.xy / resolution - .5;
  float jitter = hash(floor(vCell));
  float key = order == 1 ? length(p) * 1.4
    : order == 2 ? 1. - length(p) * 1.4
    : dot(p, sweep) * .7 + .5;
  key = order == 0 ? jitter : mix(clamp(key, 0., 1.), jitter, .2);
  float open = clamp((time - key * .72) / .26, 0., 1.);
  open = 1. - (1. - open) * (1. - open);
  vec2 q = abs(fract(vCell) - .5);
  return max(q.x, q.y) < open * .5;
}

vec3 stripes(float t) {
  float n = float(count);
  float w = max(fwidth(t), 1e-5);
  float i = floor(t);
  float f = t - i;
  int a = int(mod(i, n));
  vec3 c = colors[a];
  // each edge is blended over the pixel it falls in
  c = mix(c, colors[(a + 1) % count], clamp((f - 1.) / w + .5, 0., .5));
  c = mix(c, colors[(a + count - 1) % count], clamp(.5 - f / w, 0., .5));
  // stripes finer than a pixel settle to their average instead of shimmering
  vec3 mean = vec3(0);
  for (int k = 0; k < count; k++) mean += colors[k] / n;
  return mix(c, mean, smoothstep(.5, 1.2, w));
}

// how much of this pixel is on an odd square, filtered over the pixel's size
float checks(vec2 p) {
  vec2 w = max(fwidth(p), 1e-5);
  vec2 i = 2. * (abs(fract((p - .5 * w) / 2.) - .5) - abs(fract((p + .5 * w) / 2.) - .5)) / w;
  return .5 - .5 * i.x * i.y;
}

// one of n colours, cycling along each row and shifted from row to row
int turn(vec2 cell, int n) {
  return int(mod(cell.x + float(hop) * cell.y, float(n)));
}

// checks in more than two colours, each edge blended over the pixel it falls in
vec3 manyChecks(vec2 p) {
  vec2 w = max(fwidth(p), 1e-5);
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 to = mix(vec2(-1), vec2(1), step(.5, f)); // toward the nearer neighbour each way
  vec2 k = clamp(.5 - min(f, 1. - f) / w, 0., .5);
  vec3 a = mix(colors[turn(i, count)], colors[turn(i + vec2(to.x, 0), count)], k.x);
  vec3 b = mix(colors[turn(i + vec2(0, to.y), count)], colors[turn(i + to, count)], k.x);
  vec3 mean = vec3(0);
  for (int m = 0; m < count; m++) mean += colors[m] / float(count);
  return mix(mix(a, b, k.y), mean, smoothstep(.5, 1.2, max(w.x, w.y)));
}

vec2 staggered(vec2 p) {
  return vec2(p.x + stagger * mod(floor(p.y), 2.), p.y);
}

float dots(vec2 p) {
  p = staggered(p);
  float d = length(fract(p) - .5) - radius;
  // the slope is taken from the unbroken position; across a cell border d itself jumps
  float w = max(length(vec2(length(dFdx(vCell)), length(dFdy(vCell)))) * .7, 1e-5);
  return mix(clamp(.5 - d / w, 0., 1.), 3.1416 * radius * radius, smoothstep(.6, 1.4, w));
}

void main() {
  // the pattern's slopes are needed on both sides of a gap, so nothing is dropped until they are taken
  bool show = shown();
  vec3 c;
  if (kind == 1) c = stripes(dot(vCell, along));
  else if (kind == 2) {
    vec3 ink = colors[1 + turn(floor(staggered(vCell)), count - 1)];
    c = mix(colors[0], ink, dots(vCell));
  } else if (kind == 0 && count > 2) c = manyChecks(vCell);
  else {
    float q = checks(vCell);
    c = mix(colors[0], colors[1], q);
    // spots in a third colour, or the opposite one of the two
    if (kind == 3) c = mix(c, count > 2 ? colors[2] : mix(colors[1], colors[0], q), dots(vCell));
  }
  if (!show) discard;
  vec3 n = normalize(vNormal);
  if (dot(n, vec3(0, 0, far) - vPosition) < 0.) n = -n; // whichever side faces the eye
  float t = pow(clamp(.5 + .5 * dot(n, light), 0., 1.), 1.4);
  t *= mix(.35, 1., smoothstep(zRange.x, zRange.y, vPosition.z));
  c = mix(c, vec3(.02, .024, .047), shade * clamp(1. - t / .75, 0., 1.));
  c = mix(c, vec3(1), shade * .25 * clamp((t - .75) / .25, 0., 1.));
  color = vec4(c, 1);
}`;

// One context for every design: browsers only allow a handful at once, and the gallery view shows dozens. Each design
// is drawn here and copied to a plain canvas of its own.
let shared = null;
function webgl() {
  if (shared && !shared.gl.isContextLost()) return shared;
  const gl = document.createElement('canvas').getContext('webgl2', {
    alpha: false,
    antialias: true,
  });
  if (!gl) throw new Error('curved surface: no WebGL2');
  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VS],
    [gl.FRAGMENT_SHADER, FS],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  }
  ['position', 'normal', 'cell', 'rest'].forEach((name, i) =>
    gl.bindAttribLocation(program, i, name),
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(
      `curved surface: ${gl.getProgramInfoLog(program)} ${gl
        .getAttachedShaders(program)
        .map(sh => gl.getShaderInfoLog(sh))
        .join(' ')}`,
    );
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const at = name => gl.getUniformLocation(program, name);
  shared = {gl, at};
  return shared;
}

const STRIDE = 11; // floats per vertex

// Sample a surface into a mesh with vertices about `step` apart: [position, normal, u, v, resting position]
// each.
function meshOf({at, rest, u, v, slide = 0}, cell, step) {
  const nu = Math.max(8, Math.ceil(((u[1] - u[0]) * cell) / step));
  const nv = Math.max(8, Math.ceil(((v[1] - v[0]) * cell) / step));
  const du = (u[1] - u[0]) / nu;
  const dv = (v[1] - v[0]) / nv;
  // one extra ring of samples all round, for the normals along the edges
  const row = nu + 3;
  const p = new Array(row * (nv + 3));
  for (let j = 0; j < nv + 3; j++)
    for (let i = 0; i < row; i++)
      p[j * row + i] = at(u[0] + (i - 1) * du, v[0] + (j - 1) * dv);
  const vertices = new Float32Array((nu + 1) * (nv + 1) * STRIDE);
  const indices = new Uint32Array(nu * nv * 6);
  let a = 0;
  let b = 0;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const k = (j + 1) * row + i + 1;
      const normal = unit(
        cross(sub(p[k + 1], p[k - 1]), sub(p[k + row], p[k - row])),
      );
      vertices.set(p[k], a);
      vertices.set(normal, a + 3);
      vertices[a + 6] = u[0] + i * du;
      vertices[a + 7] = v[0] + j * dv + slide;
      vertices.set(rest(u[0] + i * du, v[0] + j * dv), a + 8);
      a += STRIDE;
      if (i === nu || j === nv) continue;
      const q = j * (nu + 1) + i;
      indices.set([q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1], b);
      b += 6;
    }
  return {vertices, indices};
}

export default function curvedSurface() {
  const {W, H, S} = ctx;
  const {ground, fg, ink} = groundScheme();

  // The two main colours have to be far apart in lightness, since the pattern is what describes the shape; most
  // designs add a third or fourth.
  const pool = shuffle([...fg, ground]);
  const first = pool[0];
  const gap = c => Math.abs(lightness(c) - lightness(first));
  const second =
    pool.find(c => gap(c) >= 0.35) ??
    [ink, ...pool, '#ffffff', '#101010'].find(c => gap(c) >= 0.35) ??
    ink;
  const colors = [first, second];
  for (const c of pool)
    if (colors.length < 4 && colors.every(o => labDist(o, c) >= 0.17))
      colors.push(c);

  const pattern = wpick([
    ['checks', 1.3],
    ['stripes', 1.3],
    ['slanted', 0.7],
    ['dots', 1.2],
    ['spotted', 0.4],
  ]);
  const count = colors.length > 2 && chance(0.65) ? ri(3, colors.length) : 2;
  // cells before the pattern comes round again: dots take turns through every colour but the one behind them
  const repeat = {dots: count - 1, spotted: 2}[pattern] ?? count;

  const kind = wpick([
    ['folds', 1.7],
    ['rolling', 1.4],
    ['bumps', 1.2],
    ['well', 1.1],
    ['columns', 1],
    ['tubes', 1.5],
  ]);
  const isSheet = kind in RELIEFS;
  const far = S * (isSheet ? 2.6 : 3.4); // distance from the eye to the origin
  const cell = S * (kind === 'columns' ? rand(0.035, 0.07) : rand(0.05, 0.11));
  const surfaces = isSheet
    ? [sheet(kind, cell, far)]
    : {columns, tubes}[kind](cell, repeat);

  // ---- set up
  const {gl, at} = webgl();
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  const width = (canvas.width = Math.round(W * dpr));
  const height = (canvas.height = Math.round(H * dpr));
  const page = canvas.getContext('2d');
  canvas.className = 'piece';
  Object.assign(canvas.style, {
    left: '0px',
    top: '0px',
    width: `${W}px`,
    height: `${H}px`,
  });
  ctx.root.append(canvas);

  const step = Math.max(3, S / (kind === 'tubes' ? 80 : 130));
  const meshes = surfaces.map(s => {
    const {vertices, indices} = meshOf(s, cell, step);
    const vao = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    [
      [3, 0],
      [3, 3],
      [2, 6],
      [3, 8],
    ].forEach(([n, from], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, from * 4);
    });
    const slide = s.slide ?? 0;
    return {
      vao,
      buffers,
      count: indices.length,
      extent: [...s.u, s.v[0] + slide, s.v[1] + slide],
      restNormal: s.restNormal ?? [0, 0, 0],
    };
  });

  const rgb = c => hexToRgb(c).map(v => v / 255);
  const back = rgb(ground);
  const turn = rand(0, TAU);
  const floats = {
    far: [far],
    size: [W, H],
    resolution: [width, height],
    along:
      pattern === 'slanted'
        ? [1, pick([-1, 1])]
        : pick([
            [1, 0],
            [0, 1],
          ]),
    radius: [pattern === 'spotted' ? rand(0.2, 0.3) : rand(0.28, 0.42)],
    stagger: [pattern === 'dots' && chance(0.6) ? 0.5 : 0],
    light: unit([rand(-0.7, 0.7), -0.7, 0.8]),
    // sometimes no shading at all on a sheet, for flat op art
    shade: [
      isSheet && chance(0.3) ? 0 : rand(0.35, 0.7) * (isSheet ? 1 : 1.25),
    ],
    // tubes underneath others sit in their shadow
    zRange: kind === 'tubes' ? [-0.55 * S, 0.05 * S] : [-1e6, -1e5],
    sweep: [Math.cos(turn), Math.sin(turn)],
  };
  const ints = {
    count,
    kind: {checks: 0, stripes: 1, slanted: 1, dots: 2, spotted: 3}[pattern],
    order: ri(0, 3),
    // any step that isn't a whole cycle, so rows never line up
    hop: ri(1, Math.max(1, (pattern === 'dots' ? count - 1 : count) - 1)),
  };
  const palette = range(4, i => rgb(colors[i] ?? first)).flat();
  const set = (name, v) => gl[`uniform${v.length}fv`](at(name), v);

  // ---- draw one frame, `time` 0…1 through the reveal
  const draw = time => {
    // the shared canvas only ever grows, since resizing reallocates; a smaller design uses its bottom left corner
    if (gl.canvas.width < width) gl.canvas.width = width;
    if (gl.canvas.height < height) gl.canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clearColor(...back, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // other designs may have drawn since the last frame, so everything is set again
    for (const name in floats) set(name, floats[name]);
    for (const name in ints) gl.uniform1i(at(name), ints[name]);
    gl.uniform3fv(at('colors'), palette);
    // the pattern is all there by two thirds of the way, so most of the swelling is seen
    set('time', [Math.min(1, time / 0.65)]);
    // swells a little past its shape and settles back
    const q = Math.max(0, (time - 0.18) / 0.82) - 1;
    set('grow', [1 + 2.1 * q ** 3 + 1.1 * q ** 2]);
    for (const m of meshes) {
      set('extent', m.extent);
      set('restNormal', m.restNormal);
      gl.bindVertexArray(m.vao);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    }
    // copied in the same task, before the browser is free to clear the drawing buffer
    page.drawImage(
      gl.canvas,
      0,
      gl.canvas.height - height,
      width,
      height,
      0,
      0,
      width,
      height,
    );
  };

  // ---- run the reveal, timed from the first frame so a slow start doesn't skip any of it
  let start = null;
  const frame = now => {
    start ??= now;
    const time = Math.min(1, (now - start) / 1800);
    const live = canvas.isConnected; // false once another design has replaced this one
    if (live) draw(time);
    if (live && time < 1) {
      requestAnimationFrame(frame);
      return;
    }
    for (const m of meshes) {
      gl.deleteVertexArray(m.vao);
      m.buffers.forEach(b => gl.deleteBuffer(b));
    }
  };
  draw(0);
  requestAnimationFrame(frame);
}
