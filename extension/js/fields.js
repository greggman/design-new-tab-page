import {rand, range} from './utils.js';
// Fields: functions of position, (x, y) => number. Noise to build them from, and contours to draw them with.

const TAU = Math.PI * 2;
const f1 = v => v.toFixed(1);

/* ---------- noise ---------- */

// Smooth gradient noise, roughly -1…1, one feature per `size` pixels.
export function noise(size) {
  const N = 64;
  const g = range(N * N, () => {
    const a = rand(0, TAU);
    return [Math.cos(a), Math.sin(a)];
  });
  const ox = rand(0, N);
  const oy = rand(0, N);
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (px, py) => {
    const x = px / size + ox;
    const y = py / size + oy;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const dot = (a, b) => {
      const q = g[((((j + b) % N) + N) % N) * N + ((((i + a) % N) + N) % N)];
      return q[0] * (u - a) + q[1] * (v - b);
    };
    const s = fade(u);
    const top = dot(0, 0) + (dot(1, 0) - dot(0, 0)) * s;
    const bot = dot(0, 1) + (dot(1, 1) - dot(0, 1)) * s;
    return (top + (bot - top) * fade(v)) * 1.5;
  };
}

/* ---------- contours ---------- */

// Trace where `field` crosses zero over `area`. Returns closed loops of points, always with the inside on the same
// hand, so a hole winds the opposite way to an outline.
export function trace(area, cell, field) {
  const nx = Math.ceil(area.w / cell) + 5;
  const ny = Math.ceil(area.h / cell) + 5;
  const X = i => area.x + (i - 2) * cell;
  const Y = j => area.y + (j - 2) * cell;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      // the outermost samples (off the canvas) are forced outside, which closes every loop
      v[j * nx + i] =
        i && j && i < nx - 1 && j < ny - 1 ? field(X(i), Y(j)) || -1e-6 : -1;
  // an edge is named by the sample it starts from: 2k runs right from sample k, 2k+1 runs down
  const next = new Map();
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      const c = [v[k], v[k + 1], v[k + nx + 1], v[k + nx]]; // clockwise from the top left
      const e = [2 * k, 2 * (k + 1) + 1, 2 * (k + nx), 2 * k + 1]; // the edge after each corner
      const ins = [];
      const outs = [];
      for (let q = 0; q < 4; q++) {
        const a = c[q] > 0;
        if (a === c[(q + 1) % 4] > 0) continue;
        (a ? outs : ins).push(q);
      }
      if (!ins.length) continue;
      if (ins.length === 1) next.set(e[ins[0]], e[outs[0]]);
      else {
        // two opposite corners inside: the middle decides whether they join up
        const joined = c[0] + c[1] + c[2] + c[3] > 0;
        for (const q of ins) next.set(e[q], e[(q + (joined ? 3 : 1)) % 4]);
      }
    }
  const at = e => {
    const k = e >> 1;
    const m = e & 1 ? k + nx : k + 1;
    const t = v[k] / (v[k] - v[m]);
    const i = k % nx;
    const j = Math.floor(k / nx);
    return e & 1 ? [X(i), Y(j + t)] : [X(i + t), Y(j)];
  };
  const loops = [];
  while (next.size) {
    const loop = [];
    let e = next.keys().next().value;
    while (next.has(e)) {
      loop.push(at(e));
      const n = next.get(e);
      next.delete(e);
      e = n;
    }
    if (loop.length > 3) loops.push(loop);
  }
  return loops;
}

export const areaOf = pts => {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return s / 2;
};
export const contains = (loop, [x, y]) => {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
      c = !c;
  }
  return c;
};
// A smooth closed curve: each point is a control point and the curve runs through the midpoints
export const loopD = pts => {
  const mid = (p, q) => `${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`;
  let d = `M${mid(pts.at(-1), pts[0])}`;
  pts.forEach((p, i) => {
    d += `Q${f1(p[0])} ${f1(p[1])} ${mid(p, pts[(i + 1) % pts.length])}`;
  });
  return `${d}Z`;
};
