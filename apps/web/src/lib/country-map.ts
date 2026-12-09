import grid from '../data/europe-dots.json';
import markers from '../data/country-markers.json';

/**
 * Dot-matrix map of Europe with one country marked in orange, for the country
 * page hero. Same grid as the /countries map (src/data/europe-dots.json):
 * every European dot in purple on charcoal, the country's own dots in orange.
 * Countries too small for the grid (src/data/country-markers.json) also get an
 * orange ring, and an orange dot when they have no dot of their own.
 * scripts/country-maps/build_country_maps.py draws the same picture as PNG
 * files for Sanity.
 */

export const COUNTRY_MAP_COLOURS = { background: '#121212', dot: '#7B2FF7', country: '#FF6A00' } as const;

/** Dot radius in grid units, the same as the /countries map. */
const DOT_R = 0.36;
const MARK_R = 0.5;
const RING_R = 1.7;
const RING_W = 0.3;

const dots = grid.dots as Record<string, number[]>;
const centres = grid.centres as unknown as Record<string, [number, number]>;
const points = markers.points as unknown as Record<string, [number, number]>;

/** Spherical Lambert azimuthal equal-area projection into grid units (cell edges at integers). */
export function projectToGrid(lat: number, lng: number): { fi: number; fj: number } {
  const { lon0, lat0, radiusKm, xmin, ymax } = grid.projection;
  const rad = Math.PI / 180;
  const l = lng * rad, p = lat * rad, l0 = lon0 * rad, p0 = lat0 * rad;
  const k = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0)));
  const x = radiusKm * k * Math.cos(p) * Math.sin(l - l0);
  const y = radiusKm * k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0));
  return { fi: (x - xmin) / grid.spacingKm, fj: (ymax - y) / grid.spacingKm };
}

export type CountryMapMarker = { x: number; y: number; ring: boolean; dot: boolean };

/** Where to draw the extra ring (and dot) for a small country, or undefined for countries the dots show well. */
export function countryMarker(code: string): CountryMapMarker | undefined {
  const own = (dots[code]?.length ?? 0) / 2;
  if (own > markers.maxDotsForRing) return undefined;
  const point = points[code];
  if (point) {
    const { fi, fj } = projectToGrid(point[0], point[1]);
    return { x: fi, y: fj, ring: true, dot: own === 0 };
  }
  const c = centres[code];
  return c ? { x: c[0], y: c[1], ring: true, dot: own === 0 } : undefined;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** SVG markup for the map. `code` is the ISO 3166-1 alpha-2 code of the marked country. */
export function countryMapSvg(code: string, label: string): string {
  const cc = code.toUpperCase();
  const base: string[] = [];
  const own: string[] = [];
  for (const [key, cells] of Object.entries(dots)) {
    const target = key === cc ? own : base;
    for (let n = 0; n < cells.length; n += 2) {
      target.push(`<circle cx="${cells[n] + 0.5}" cy="${cells[n + 1] + 0.5}" r="${DOT_R}"/>`);
    }
  }
  const m = countryMarker(cc);
  const mark = m
    ? (m.dot ? `<circle cx="${r2(m.x)}" cy="${r2(m.y)}" r="${MARK_R}" fill="${COUNTRY_MAP_COLOURS.country}"/>` : '') +
      `<circle cx="${r2(m.x)}" cy="${r2(m.y)}" r="${RING_R}" fill="none" stroke="${COUNTRY_MAP_COLOURS.country}" stroke-width="${RING_W}"/>`
    : '';
  const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return (
    `<svg class="country-map" viewBox="0 0 ${grid.nx} ${grid.ny}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc}">` +
    `<g fill="${COUNTRY_MAP_COLOURS.dot}">${base.join('')}</g>` +
    `<g fill="${COUNTRY_MAP_COLOURS.country}">${own.join('')}</g>` +
    mark +
    `</svg>`
  );
}
