import {
  ctx,
  ri,
  rand,
  times,
  pick,
  chance,
  line,
  circle,
  mix,
  hexToOklch,
  groundScheme,
} from '../utils.js';
// Asterisks: a dense all-over field of mid-century "jack" motifs. Each motif is N (2–6) straight lines
// all crossing one shared centre — every line the SAME dark colour but a different length, and each of
// its two ends tipped with a differently-coloured little circle. Small loose dots fill the gaps. The
// motifs sit on a half-drop grid so the field reads as a repeating 1950s atomic print. Div primitives.
function jack(cx, cy, R, nLines, lineCol, tips, thick) {
  const base = rand(0, 180);
  times(nLines, i => {
    const a = base + (i * 180) / nLines + rand(-7, 7); // even-ish angular spread, jittered
    const d1 = R * rand(0.42, 1);
    const d2 = R * rand(0.42, 1); // the two arms are different lengths
    const rad = (a * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const e1x = cx + dx * d1;
    const e1y = cy + dy * d1;
    const e2x = cx - dx * d2;
    const e2y = cy - dy * d2;
    line({
      x: (e1x + e2x) / 2,
      y: (e1y + e2y) / 2,
      len: d1 + d2,
      rot: a,
      thick,
      color: lineCol,
      z: 2,
    });
    const t1 = R * rand(0.11, 0.18);
    const t2 = R * rand(0.11, 0.18);
    circle({x: e1x, y: e1y, w: t1 * 2, h: t1 * 2, color: pick(tips), z: 3});
    circle({x: e2x, y: e2y, w: t2 * 2, h: t2 * 2, color: pick(tips), z: 3});
  });
}
export default function asterisks() {
  // Ground: any palette hue at any lightness (it used to be "the lighter of bg and ink" — always cream).
  const {ground, fg: tips, ink, gL} = groundScheme();
  // Spokes are thin lines and most of the shapes on the canvas, so they need LIGHTNESS contrast, not just a
  // different hue: ink eased slightly toward the ground, or now and then a palette colour that clears the
  // ground by lightness on its own.
  const lineOpts = tips.filter(c => Math.abs(hexToOklch(c)[0] - gL) > 0.3);
  const lineCol =
    lineOpts.length && chance(0.25)
      ? pick(lineOpts)
      : mix(ink, ground, rand(0.08, 0.22));
  const cell = ctx.S * rand(0.15, 0.22);
  const thick = Math.max(1.5, cell * 0.034);
  const cols = Math.ceil(ctx.W / cell) + 1;
  const rows = Math.ceil(ctx.H / cell) + 1;
  times(rows, r =>
    times(cols, c => {
      const drop = (r % 2) * cell * 0.5; // half-drop every other row
      const cx = c * cell + drop + rand(-0.12, 0.12) * cell;
      const cy = r * cell + rand(-0.12, 0.12) * cell;
      if (chance(0.74))
        jack(cx, cy, cell * rand(0.36, 0.5), ri(2, 6), lineCol, tips, thick);
      else if (chance(0.5))
        circle({
          x: cx,
          y: cy,
          w: cell * rand(0.1, 0.2),
          h: cell * rand(0.1, 0.2),
          color: pick(tips),
          z: 3,
        }); // lone dot
      times(ri(0, 2), () =>
        circle({
          x: cx + rand(-0.42, 0.42) * cell,
          y: cy + rand(-0.42, 0.42) * cell,
          w: cell * rand(0.05, 0.1),
          h: cell * rand(0.05, 0.1),
          color: pick(tips),
          z: 3,
        }),
      ); // filler dots
    }),
  );
}
