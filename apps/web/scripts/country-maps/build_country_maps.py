"""Draw one square PNG per European-scope country: Europe in purple dots on
charcoal with the country in orange. Same picture as the country page hero
(src/lib/country-map.ts), from the same data:

  src/data/europe-dots.json      the dot grid used by /countries
  src/data/country-markers.json  rings (and dots) for countries too small for the grid
  ../studio/data/country-hashtags.json  the European-scope country list (iso, name)

Output: <out>/<slug>.png, 1200x1200 by default. Nothing is uploaded; see
apps/studio/scripts/uploadCountryMaps.ts for that step.

  python3 -m venv /tmp/maps-venv && /tmp/maps-venv/bin/pip install pillow
  /tmp/maps-venv/bin/python apps/web/scripts/country-maps/build_country_maps.py /tmp/country-maps [size]
"""
import json, math, re, sys, unicodedata
from pathlib import Path
from PIL import Image, ImageDraw

WEB = Path(__file__).resolve().parents[2]
GRID = json.loads((WEB / 'src/data/europe-dots.json').read_text())
MARKERS = json.loads((WEB / 'src/data/country-markers.json').read_text())
COUNTRIES = json.loads((WEB.parent / 'studio/data/country-hashtags.json').read_text())['countries']

BG = (0x12, 0x12, 0x12)
DOT = (0x7B, 0x2F, 0xF7)
ORANGE = (0xFF, 0x6A, 0x00)
DOT_R, MARK_R, RING_R, RING_W = 0.36, 0.5, 1.7, 0.3
SS = 4  # supersampling for smooth circles


def slugify(name):
    s = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def project(lat, lng):
    p = GRID['projection']
    rad = math.pi / 180
    l, ph, l0, p0 = lng * rad, lat * rad, p['lon0'] * rad, p['lat0'] * rad
    k = math.sqrt(2 / (1 + math.sin(p0) * math.sin(ph) + math.cos(p0) * math.cos(ph) * math.cos(l - l0)))
    x = p['radiusKm'] * k * math.cos(ph) * math.sin(l - l0)
    y = p['radiusKm'] * k * (math.cos(p0) * math.sin(ph) - math.sin(p0) * math.cos(ph) * math.cos(l - l0))
    return (x - p['xmin']) / GRID['spacingKm'], (p['ymax'] - y) / GRID['spacingKm']


def marker(code):
    own = len(GRID['dots'].get(code, [])) // 2
    if own > MARKERS['maxDotsForRing']:
        return None
    pt = MARKERS['points'].get(code)
    if pt:
        x, y = project(pt[0], pt[1])
    elif code in GRID['centres']:
        x, y = GRID['centres'][code]
    else:
        return None
    return x, y, own == 0


def draw(code, size):
    nx, ny = GRID['nx'], GRID['ny']
    big = size * SS
    pad = 0.06 * big
    scale = (big - 2 * pad) / max(nx, ny)
    ox = (big - nx * scale) / 2
    oy = (big - ny * scale) / 2
    im = Image.new('RGB', (big, big), BG)
    d = ImageDraw.Draw(im)

    def circle(cx, cy, r, fill=None, outline=None, width=0):
        X, Y, R = ox + cx * scale, oy + cy * scale, r * scale
        d.ellipse([X - R, Y - R, X + R, Y + R], fill=fill, outline=outline, width=int(round(width)))

    for key, cells in GRID['dots'].items():
        colour = ORANGE if key == code else DOT
        for n in range(0, len(cells), 2):
            circle(cells[n] + 0.5, cells[n + 1] + 0.5, DOT_R, fill=colour)
    m = marker(code)
    if m:
        x, y, dot = m
        if dot:
            circle(x, y, MARK_R, fill=ORANGE)
        circle(x, y, RING_R + RING_W / 2, outline=ORANGE, width=RING_W * scale)
    return im.resize((size, size), Image.LANCZOS)


def main():
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/country-maps')
    size = int(sys.argv[2]) if len(sys.argv) > 2 else 1200
    out.mkdir(parents=True, exist_ok=True)
    for c in COUNTRIES:
        path = out / f"{slugify(c['name'])}.png"
        draw(c['iso'], size).save(path, optimize=True)
        print(c['iso'], path)


if __name__ == '__main__':
    main()
