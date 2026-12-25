import {
  ctx,
  makePalette,
  paletteFromBase,
  normalizeHex,
  shuffle,
  mix,
  lum,
  setBg,
  overlay,
  rand,
  ri,
  wpick,
  safe,
} from './utils.js';
import SYSTEMS from './renderers/index.js';

const params = new URLSearchParams(globalThis.location?.search ?? '');
// Base color comes from the ?basecolor= URL param (dev / standalone use) or, in the extension, from
// the color the user picked in the popup (persisted in chrome.storage). The URL param wins.
const urlBase = normalizeHex(params.get('basecolor'));
let baseColor = urlBase;

// initialize DOM refs
ctx.stage = document.getElementById('stage');
ctx.label = document.getElementById('label');

// Designs with a built-in horizon, baseline, or sense of gravity look wrong tilted, so they never
// rotate. Everything else rotates only occasionally (and gets zoomed in so no edges show).
const NO_ROTATE = new Set([
  'Perspective grid',
  'Sunrise',
  'Mountains',
  'Waveform',
  'Paper layers',
  'Botanical',
  'Ziggurat',
  'Escher steps',
  'Step ramps',
  'Coin stacks',
  'Art deco',
  'Constructivist',
  'Ogee',
  'Mobiles',
]);

// A composition is one foreground system over a background treatment from setBg(). These systems
// fill the whole canvas with opaque shapes and would completely hide a patterned background, so when
// setBg draws anything other than a plain fill we choose the foreground from the *other* systems —
// the ones that leave gaps/space for the background to show through. On a solid background, anything
// goes (that's where the big full-bleed designs get to shine).
const COVERERS = new Set([
  'Tessellation',
  'Swiss bands',
  'Diagonal field',
  'Triangle rows',
  'Scallop grid',
  'Isometric',
  'Mondrian',
  'Wave grid',
  'Brick wall',
  'Truchet',
  'Halftone',
  'Chevron rows',
  'Column stripes',
  'Rotating squares',
  'Tangram',
  'Windmill tiles',
  'Seigaiha',
  'Color field',
  'Plaid',
  'Basketweave',
  'Terrazzo',
  'Mountains',
  'Arc tiles',
  'Warped checker',
  'Stained glass',
  'Gradient grid',
  'Argyle',
  'Warp bands',
  'Perspective grid',
  'Glitch',
  'Hex grid',
  'Barcode',
  'Op waves',
  'Hypno rays',
  'Plasma',
  'Mosaic',
  'Dither',
  'Quilt',
  'Hatch cells',
  'Sunrise',
  'Shards',
  'Ripple',
  'Spectrum rings',
  'Low poly',
  'Dazzle',
  'Mudcloth',
  'Café wall',
  'Herringbone',
  'Houndstooth',
  'Voronoi',
  'Penrose',
  'Islamic star',
  'Camouflage',
  'Leopard',
  'Topographic',
  'Bargello',
  'Marble',
  'Tie-dye',
  'Bulge grid',
  'Circuit board',
  'Sierpinski',
  'Tunnel',
  'Retro arcs',
  'Art deco',
  'Doodle grid',
  'Concentric polygons',
  'Squiggle',
  'Arc loops',
  'Geo grid',
  'Constructivist',
  'Ogee',
  'Molten',
  'Groovy',
  'Retro frames',
  'Asterisks',
  'Geo blocks',
  'Nested tiles',
  'Atomic diamond',
  'Mobiles',
  'Arches',
  'Islamic pattern',
  'Hitomezashi',
  'Celtic knot',
  'Greek key',
  'Ice-ray lattice',
  'Asanoha',
  'Kente',
  'Cut-outs',
  'Riso misprint',
  'Paper layers',
  'Botanical',
  'Chladni',
  'Apollonian gasket',
  'Dragon curve',
  'Step ramps',
  'Ziggurat',
  'Paisley',
  'Batik',
  'Adinkra',
  'Adire',
  'Wax print',
  'Mid-century ribbons',
  'Mid-century waves',
  'Mid-century garden',
  'Tapa',
  'Block print',
  'Haida',
  'Kilim',
  'Suns',
  'Snowflakes',
  'Iso blocks',
  'Shape tiles',
  'Long shadow',
  'Dots and bars',
  'Motif grid',
  'Azulejo',
  'Lotus mandala',
  'Greca',
  'DMaze',
  'Leaves',
  'Circle blocks',
  'Animal skin',
  'Curved surface',
]);
const storage = globalThis.browser?.storage ?? globalThis.chrome?.storage; // Firefox: browser.* is promise-based
const store = storage?.sync ?? storage?.local; // the area the popup writes to

// ---------------------------------------------------------------------------------------------------
// Which renderer comes next: a shuffle bag, not an independent roll.
//
// Rolling the weights fresh every tab is memoryless, and with ~190 renderers that means long droughts and
// same-day repeats — a renderer can sit unseen for weeks while another turns up three times in an afternoon.
// A bag fixes the coverage: it holds every renderer, each tab takes one out, and the bag refills only once
// it is empty, so you see all of them within one cycle and never twice inside it.
//
// Weights still steer the ORDER within a cycle — the pick from what's left is weighted, so heavier
// renderers tend to come early — but over a full cycle every renderer shows exactly once.
//
// The bag lives in extension storage (so it survives across tabs and restarts) and falls back to
// localStorage for the plain-page preview, where there is no extension storage.
const BAG_KEY = 'rendererBag';
const bagStore = storage?.local ?? null;

async function loadBag() {
  try {
    if (bagStore) return (await bagStore.get(BAG_KEY))[BAG_KEY] ?? null;
    const raw = globalThis.localStorage?.getItem(BAG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // storage unavailable — a fresh bag each load is still better than nothing
  }
}

function saveBag(names) {
  try {
    if (bagStore) return void bagStore.set({[BAG_KEY]: names});
    globalThis.localStorage?.setItem(BAG_KEY, JSON.stringify(names));
  } catch {
    /* storage full or blocked — the bag just won't carry to the next tab */
  }
}

// Names still in this cycle. Unknown names (a renderer renamed or removed since the bag was filled) are
// dropped on load, and a refill picks up anything added since.
let bag = (await loadBag())?.filter(n => SYSTEMS.some(s => s[0] === n)) ?? null;

function takeFromBag() {
  if (!bag?.length) bag = SYSTEMS.map(s => s[0]);
  const left = bag.map(n => SYSTEMS.find(s => s[0] === n)).filter(Boolean);
  const sys = wpick(left.map(e => [e, e[2]]));
  bag = bag.filter(n => n !== sys[0]);
  saveBag(bag);
  return sys;
}

function compose(rendererName) {
  // Pick the renderer FIRST, at its true weight — so nothing is gated behind the background roll. Then
  // choose a background: a coverer fills the canvas edge-to-edge, so it gets a plain fill (a patterned
  // one would just be hidden); everything else gets a random background treatment to show through its gaps.
  const forced = (rendererName ?? '').toLowerCase();
  const sys =
    (forced && SYSTEMS.find(s => s[0].toLowerCase() === forced)) ||
    takeFromBag();
  setBg(COVERERS.has(sys[0]));
  const base = ctx.root.querySelectorAll('.piece').length;
  safe(sys[1]);
  if (ctx.root.querySelectorAll('.piece').length <= base) {
    safe(() => {
      const fallback = SYSTEMS.find(s => s[0] === 'Concentric');
      fallback[1]();
    });
    return 'Fallback';
  }
  return sys[0];
}

// The composition is laid out once in pixels at its "design size" (the window size when generated).
// On resize we don't relayout — we scale/center the whole #art container so it always covers the
// viewport from the middle out, accounting for any rotation the design was given.
function fitTransform() {
  const rot = ctx.rot || 0;
  const r = (Math.abs(rot) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  // zoom IN enough that the rotated design rectangle fully contains the viewport, so no background
  // edges/corners are ever exposed by the tilt (project each viewport half-extent onto the design axes)
  const scale =
    Math.max(
      (innerWidth * c + innerHeight * s) / ctx.designW,
      (innerWidth * s + innerHeight * c) / ctx.designH,
    ) * (rot ? 1.01 : 1);
  const dx = (innerWidth - ctx.designW) / 2;
  const dy = (innerHeight - ctx.designH) / 2; // re-center
  return `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(${scale.toFixed(4)})`;
}
export function refit() {
  if (ctx.root) ctx.root.style.transform = fitTransform();
}

// Lay out one design at w×h pixels into `root`. Shared by the full-viewport mode and tile mode;
// the renderers all draw into ctx.root using ctx.W/ctx.H, so we just point those at the target.
function renderDesign(root, w, h, rendererName) {
  ctx.W = w;
  ctx.H = h;
  ctx.S = Math.min(w, h);
  ctx.idx = 0;
  ctx.designW = w;
  ctx.designH = h;
  ctx.P = baseColor ? paletteFromBase(baseColor) : makePalette();
  // Shape colors must stay visible on the ground: the palette deliberately contains a color at the same
  // lightness extreme as bg (the value ramp's cream on a light bg, or its darkest on a dark bg), and it
  // vanishes if a renderer draws with it. Nudge any near-bg color back toward mid (mixing toward ink, the
  // opposite extreme) — keeps its hue, just guarantees it reads. Everything already contrasty is untouched.
  const bgL = lum(ctx.P.bg);
  const legible = c =>
    Math.abs(lum(c) - bgL) >= 0.18 ? c : mix(c, ctx.P.ink, 0.4);
  // `accent` is pulled in directly by ~150 renderers (usually `[...POOL, accent]`), bypassing the POOL
  // map above — so nudge it against the ground here too, or it vanishes wherever it lands near bg.
  ctx.P.accent = legible(ctx.P.accent);
  ctx.POOL = shuffle(ctx.P.colors.map(legible)).slice(
    0,
    ri(2, Math.max(2, ctx.P.colors.length)),
  );
  if (ctx.POOL.length < 2)
    ctx.POOL = [ctx.POOL[0], mix(ctx.POOL[0], ctx.P.ink, 0.5)];
  ctx.root = root;
  root.style.width = `${w}px`;
  root.style.height = `${h}px`;
  return compose(rendererName);
}

// Default: one design filling the whole viewport, scaled/centered on resize and optionally tilted.
function generateSingle(rendererName) {
  const art = document.createElement('div');
  art.id = 'art';
  ctx.stage.replaceChildren(art);
  const name = renderDesign(art, innerWidth, innerHeight, rendererName);
  console.log('RENDERER:', name); // machine-readable: tooling counts picks off this
  document.body.style.background = ctx.P.bg;
  ctx.rot = !NO_ROTATE.has(name) && Math.random() < 0.22 ? rand(-9, 9) : 0;
  refit();
  overlay();
  // The renderer name is a button (styled to look like plain label text) that re-rolls with the same renderer.
  const nameBtn = document.createElement('button');
  nameBtn.textContent = name.toUpperCase();
  nameBtn.title = `New ${name} piece`;
  nameBtn.addEventListener('click', e => {
    e.stopPropagation();
    generateSingle(name);
  });
  ctx.label.replaceChildren(
    nameBtn,
    `  ·  ${ctx.P.name}  ·  ${ctx.POOL.length}C`,
  );
}

// Links to every page of ?all mode ("1-50  51-100  …"), `count` renderers to a page. The other URL params carry
// over, so size and base color survive paging.
function pageLinks(first, count) {
  const nav = document.createElement('nav');
  Object.assign(nav.style, {
    flex: '0 0 100%', // a row of its own among the wrapping tiles
    display: 'flex',
    flexWrap: 'wrap',
    gap: '6px 16px',
    font: '13px ui-monospace, Menlo, monospace',
  });
  for (let start = 1; start <= SYSTEMS.length; start += count) {
    const a = document.createElement('a');
    const q = new URLSearchParams(params);
    q.set('first', start);
    q.set('count', count);
    a.href = `?${q}`;
    a.textContent = `${start}-${Math.min(start + count - 1, SYSTEMS.length)}`;
    const current = start === first;
    a.style.color = current ? '#fff' : '#8ab4f8';
    if (current) {
      a.style.textDecoration = 'none';
      a.setAttribute('aria-current', 'page');
    }
    nav.append(a);
  }
  return nav;
}

// ?w / ?h / ?count mode: generate `count` fixed-size inline-block tiles that wrap and scroll. With `names`, tile i
// uses renderer names[i]; otherwise they all use `rendererName` (or a random one each).
function generateTiles(w, h, count, rendererName, names) {
  ctx.rot = 0;
  const stage = ctx.stage;
  stage.replaceChildren();
  Object.assign(stage.style, {
    overflow: 'auto',
    display: 'flex',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: '12px',
    padding: '12px',
  });
  document.body.style.overflow = 'auto';
  document.body.style.background = '#0b0b0b';
  for (let i = 0; i < count; i++) {
    const a = document.createElement('a');
    const tile = document.createElement('div');
    // `isolation: isolate` gives each tile its own stacking context so setBg's negative z-index
    // background layers stay contained within the tile (full-page mode gets this from #art's
    // transform). Without it those layers escape and only the flat fill shows.
    Object.assign(tile.style, {
      display: 'inline-block',
      position: 'relative',
      overflow: 'hidden',
      flex: '0 0 auto',
      isolation: 'isolate',
    });
    const name = renderDesign(tile, w, h, names ? names[i] : rendererName);
    tile.title = `${name} · ${ctx.P.name}`;
    a.append(tile);
    a.href = `?renderer=${encodeURIComponent(name)}`;
    const desc = document.createElement('div');
    Object.assign(desc.style, {
      position: 'absolute',
      bottom: '0',
      left: '0',
      right: '0',
      font: '10px ui-monospace, Menlo, monospace',
      letterSpacing: '.04em',
      color: '#aaa',
      padding: '4px 6px',
      background: 'rgba(0,0,0,.5)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      zIndex: '100',
    });
    desc.textContent = `${name} · ${ctx.P.name}`;
    tile.appendChild(desc);
    stage.appendChild(a);
  }
  // Tile mode has nothing to refit, but ctx.root is still pointing at the LAST tile — leave it set and the
  // resize handler scales that one tile up to fill the viewport.
  ctx.root = null;
  ctx.label.textContent = `${count} × ${w}×${h}`;
}

// ?palettes=N mode: a ColorHunt-style grid of N palette cards (stacked color bars), so many palettes
// can be compared at a glance. Uses the basecolor palette when set, otherwise random palettes.
function generatePaletteGrid(n) {
  const stage = ctx.stage;
  stage.replaceChildren();
  Object.assign(stage.style, {
    overflow: 'auto',
    display: 'flex',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    gap: '14px',
    padding: '16px',
  });
  document.body.style.overflow = 'auto';
  document.body.style.background = '#444';
  for (let i = 0; i < n; i++) {
    const card = document.createElement('div');
    const P = baseColor ? paletteFromBase(baseColor) : makePalette();
    const cap = document.createElement('div');
    Object.assign(cap.style, {
      font: '10px ui-monospace, Menlo, monospace',
      letterSpacing: '.04em',
      color: '#aaa',
      padding: '6px 8px',
      background: '#161616',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    });
    cap.textContent = P.name;
    card.appendChild(cap);
    const bars = P.colors; // the palette itself (ColorHunt-style color bars)
    Object.assign(card.style, {
      display: 'inline-flex',
      flexDirection: 'column',
      width: '150px',
      flex: '0 0 auto',
      borderRadius: '12px',
      overflow: 'hidden',
      boxShadow: '0 2px 10px rgba(0,0,0,.4)',
    });
    for (const c of bars) {
      const bar = document.createElement('div');
      Object.assign(bar.style, {height: '34px', background: c});
      bar.title = c;
      card.appendChild(bar);
    }
    card.title = bars.join('  ');
    stage.appendChild(card);
  }
  ctx.label.textContent = `${n} palettes${baseColor ? ` · ${baseColor}` : ''}`;
}

export function generate() {
  const palRaw = params.get('palettes');
  if (palRaw != null) {
    let n = parseInt(palRaw, 10);
    if (!Number.isFinite(n) || n < 1) n = 1;
    generatePaletteGrid(Math.min(n, 2000));
    return;
  }
  const rendererName = params.get('renderer');
  if (rendererName) {
    document.title = rendererName;
  }
  const wRaw = params.get('w');
  const hRaw = params.get('h');
  const countRaw = params.get('count');
  const all = params.get('all');
  const tileMode =
    wRaw != null || hRaw != null || countRaw != null || all != null;
  if (!tileMode) {
    generateSingle(rendererName);
    return;
  }
  let w = parseInt(wRaw, 10);
  let h = parseInt(hRaw, 10);
  const hasW = Number.isFinite(w);
  const hasH = Number.isFinite(h);
  if (!hasW) w = hasH ? h : 300;
  if (!hasH) h = hasW ? w : 300;
  let count = parseInt(countRaw, 10);
  if (!Number.isFinite(count) || count < 1) count = all != null ? 50 : 1;
  count = Math.min(count, 1000);
  if (all == null) {
    generateTiles(w, h, count, rendererName);
    return;
  }
  // ?all: one tile per renderer, a page at a time — `count` of them starting at the `first`th (1-based)
  let first = parseInt(params.get('first'), 10);
  if (!Number.isFinite(first)) first = 1;
  first = Math.min(Math.max(first, 1), SYSTEMS.length);
  const names = SYSTEMS.slice(first - 1, first - 1 + count).map(s => s[0]);
  generateTiles(w, h, names.length, null, names);
  ctx.stage.prepend(pageLinks(first, count));
  ctx.stage.append(pageLinks(first, count));
}

// wire UI
document.getElementById('regen').addEventListener('click', e => {
  e.stopPropagation();
  generate();
});

// keep the design centered + filling the viewport as the window resizes (rAF-throttled)
let refitPending = 0;
addEventListener('resize', () => {
  if (refitPending) return;
  refitPending = requestAnimationFrame(() => {
    refitPending = 0;
    refit();
  });
});

// In the extension, load the popup-chosen base color before the first render (unless a URL param
// already set one), and live-update if the user changes it in the popup while a new tab is open.
if (store && !urlBase) {
  try {
    const {basecolor} = await store.get('basecolor');
    baseColor = normalizeHex(basecolor) ?? baseColor;
  } catch {
    /* storage unavailable — fall back to random palettes */
  }
  // The popup bumps `nonce` on every click, so we re-generate even when the color is unchanged. When
  // the color itself changed it's in `changes`; otherwise keep the current one (a nonce-only bump).
  storage.onChanged?.addListener((changes, area) => {
    if (
      (area !== 'sync' && area !== 'local') ||
      !('basecolor' in changes || 'nonce' in changes)
    )
      return;
    if ('basecolor' in changes)
      baseColor = normalizeHex(changes.basecolor.newValue);
    generate();
  });
}

// initial generate
generate();

if (params.get('list')) {
  const t = document.createElement('div');
  t.style.position = 'fixed';
  t.style.columns = '200px';
  t.style.top = '0';
  t.style.left = '0';
  t.style.columns = '200px';
  t.style.color = '#FFF';
  t.style.backgroundColor = 'rgba(0,0,0,.8)';
  t.style.maxHeight = '100vh';
  SYSTEMS.forEach(s => {
    const l = document.createElement('div');
    const a = document.createElement('a');
    a.textContent = s[0];
    a.href = `?renderer=${encodeURIComponent(s[0])}`;
    a.style.color = 'inherit';
    l.appendChild(a);
    t.appendChild(l);
  });
  document.body.appendChild(t);
}

export default {generate};
