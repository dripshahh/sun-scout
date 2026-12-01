// Sun Scout — building heights from Google Research's Open Buildings 2.5D Temporal dataset (CC BY 4.0).
// OpenStreetMap rarely has heights for Indian buildings, so most would otherwise get a flat 6 m.
// Heights are model estimates (from Sentinel-2 satellite imagery, ~4 m detail, up to 2023): good for shadows,
// not survey-grade. Your own fixes and real heights mapped in OpenStreetMap always win.
//
// Data lives in this repo as small files, one per z14 map tile (the same tiles the buildings come from):
//   heights/14/{x}/{y}.json  →  {"v":2,"x":X,"y":Y,"p":[dLng, dLat, h10, area, ...]}  (v1 files have no area)
// dLng/dLat = offset from the tile's north-west corner in 1/100000 degree, h10 = height in decimetres, area in m².
// Tiles that don't exist yet simply mean "no extra heights here". Make them with tools/make_height_tiles.py.

const BASE = new URL('./heights/14/', import.meta.url);
const Z = 14;
const cache = new Map();

const tileLng = x => x / 2 ** Z * 360 - 180;
const tileLat = y => { const n = Math.PI - 2 * Math.PI * y / 2 ** Z; return 180 / Math.PI * Math.atan(Math.sinh(n)); };

// all estimated building points in one z14 tile, as [lng, lat, heightMetres] (empty if we have no data there)
export function loadHeightTile(x, y) {
  const key = `${x}/${y}`;
  if (!cache.has(key)) {
    cache.set(key, fetch(new URL(`${key}.json`, BASE)).then(r => r.ok ? r.json() : null).then(d => {
      if (!d || !Array.isArray(d.p)) return [];
      const lng0 = tileLng(x), lat0 = tileLat(y), out = [], k = d.v >= 2 ? 4 : 3;
      for (let i = 0; i + k - 1 < d.p.length; i += k) out.push([lng0 + d.p[i] / 1e5, lat0 - d.p[i + 1] / 1e5, d.p[i + 2] / 10, k === 4 ? d.p[i + 3] : 0]);
      return out;
    }).catch(() => []));
  }
  return cache.get(key);
}

// Below this, an OpenStreetMap height is treated as "not really mapped" (the map's default for unknown buildings).
export const OSM_UNKNOWN_MAX = 6;

// Fill in heights for footprints that OpenStreetMap left at the default.
// fps: footprints in local metres ({outer, top, bottom, cx, cy, rad}); pts: local [e, n, h]; inside(point, ring).
// Returns how many buildings got a height from Open Buildings.
export function applyHeights(fps, pts, inside) {
  if (!pts.length) return 0;
  // bucket the points on a 25 m grid so each footprint only checks its neighbours
  const G = 25, grid = new Map();
  for (const p of pts) { const k = `${Math.floor(p[0] / G)},${Math.floor(p[1] / G)}`; (grid.get(k) || grid.set(k, []).get(k)).push(p); }
  let n = 0;
  for (const f of fps) {
    if (f.top > OSM_UNKNOWN_MAX) continue;               // a real height is mapped in OpenStreetMap: keep it
    const hs = [], r = Math.ceil(f.rad / G);
    const gx = Math.floor(f.cx / G), gy = Math.floor(f.cy / G);
    for (let i = gx - r; i <= gx + r; i++) for (let j = gy - r; j <= gy + r; j++) {
      for (const p of grid.get(`${i},${j}`) || []) if (inside(p, f.outer)) hs.push(p[2]);
    }
    if (!hs.length) continue;
    hs.sort((a, b) => a - b);
    const h = hs[hs.length >> 1];
    if (!(h >= 2) || h > 400) continue;                   // ignore empty or impossible values
    if (h <= f.top) continue;                             // only raise default heights, never lower them
    f.osmTop = f.top; f.top = h; f.heightSrc = 'ob'; n++;
  }
  return n;
}

// Buildings that OpenStreetMap is missing (common in India): draw them from Open Buildings as a square of the right
// size and height, turned to match the nearest mapped building so streets line up. pts: local [e, n, h, area].
// Returns new footprints in the same shape the scene uses.
export function fillMissing(fps, pts, inside, radius) {
  if (!pts.length || !pts.some(p => p[3] > 0)) return [];
  const G = 40, grid = new Map(), cell = (e, n) => `${Math.floor(e / G)},${Math.floor(n / G)}`;
  for (const f of fps) { const k = cell(f.cx, f.cy); (grid.get(k) || grid.set(k, []).get(k)).push(f); }
  const near = (e, n) => { const out = [], gx = Math.floor(e / G), gy = Math.floor(n / G); for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) out.push(...(grid.get(`${i},${j}`) || [])); return out; };
  const angleOf = f => { let best = 0, len = 0; const r = f.outer; for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length], l = Math.hypot(c - a, d - b); if (l > len) { len = l; best = Math.atan2(d - b, c - a); } } return best; };
  const added = [];
  for (const [e, n, h, area] of pts) {
    if (!(area >= 12) || area > 20000 || Math.hypot(e, n) > radius) continue;   // skip specks and huge blobs
    const nb = near(e, n);
    if (nb.some(f => Math.hypot(f.cx - e, f.cy - n) < f.rad + 2 && inside([e, n], f.outer))) continue;   // already mapped
    let ref = null, rd = 60; for (const f of nb) { const d = Math.hypot(f.cx - e, f.cy - n); if (d < rd) { rd = d; ref = f; } }
    const t = ref ? angleOf(ref) : 0, c = Math.cos(t), s = Math.sin(t), half = Math.sqrt(area) / 2;
    const outer = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([u, v]) => [e + u * c - v * s, n + u * s + v * c]);
    if (outer.some(p => nb.some(f => inside(p, f.outer)))) {   // would overlap a mapped building: shrink it to fit
      const q = 0.6; for (const p of outer) { p[0] = e + (p[0] - e) * q; p[1] = n + (p[1] - n) * q; }
      if (outer.some(p => nb.some(f => inside(p, f.outer)))) continue;
    }
    added.push({ outer, holes: [], top: Math.max(h, 3), bottom: 0, cx: e, cy: n, rad: half * 1.42, heightSrc: 'ob', filled: true });
  }
  return added;
}

export const CREDIT = 'Heights (estimated): Google Open Buildings 2.5D Temporal, CC BY 4.0';
