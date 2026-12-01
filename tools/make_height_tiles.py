#!/usr/bin/env python3
"""Sun Scout: turn an Earth Engine heights CSV (lat,lng,h) into small per-tile files the app loads.

Usage:  python3 tools/make_height_tiles.py sunscout_heights_chennai.csv [more.csv ...]
Writes: heights/14/{x}/{y}.json  (merges with tiles already there, so cities can be added one at a time)

Format: {"v":2,"x":X,"y":Y,"p":[dLng,dLat,h10,area, ...]}  offsets from the tile's north-west corner
in 1/100000 degree, height in decimetres, footprint area in m² (0 if the CSV has no "a" column).
Standard library only.
"""
import csv, json, math, os, sys

Z = 14
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'heights', str(Z))


def tile_of(lat, lng):
    n = 2 ** Z
    x = int((lng + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return x, y


def tile_corner(x, y):
    n = 2 ** Z
    lng = x / n * 360 - 180
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    return lng, lat


def main(paths):
    tiles = {}
    rows = skipped = 0
    for path in paths:
        with open(path, newline='', encoding='utf-8') as fh:
            for r in csv.DictReader(fh):
                try:
                    lat, lng, h = float(r['lat']), float(r['lng']), float(r['h'])
                    a = int(float(r.get('a') or 0))
                except (KeyError, ValueError):
                    skipped += 1
                    continue
                if not (2 <= h <= 400):
                    skipped += 1
                    continue
                x, y = tile_of(lat, lng)
                lng0, lat0 = tile_corner(x, y)
                tiles.setdefault((x, y), {})[(round((lng - lng0) * 1e5), round((lat0 - lat) * 1e5))] = (round(h * 10), a)
                rows += 1
    for (x, y), pts in tiles.items():
        d = os.path.join(OUT, str(x))
        os.makedirs(d, exist_ok=True)
        f = os.path.join(d, f'{y}.json')
        if os.path.exists(f):  # merge with what's already there
            od = json.load(open(f)); old, k = od['p'], (4 if od.get('v', 1) >= 2 else 3)
            for i in range(0, len(old) - k + 1, k):
                pts.setdefault((old[i], old[i + 1]), (old[i + 2], old[i + 3] if k == 4 else 0))
        flat = []
        for (dx, dy), (h, a) in sorted(pts.items()):
            flat += [dx, dy, h, a]
        with open(f, 'w') as out:
            json.dump({'v': 2, 'x': x, 'y': y, 'p': flat}, out, separators=(',', ':'))
    print(f'{rows} buildings into {len(tiles)} tiles ({skipped} rows skipped) -> {os.path.normpath(OUT)}')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
