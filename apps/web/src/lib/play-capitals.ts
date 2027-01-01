/**
 * Official capital cities for countries that can appear on the /play map.
 *
 * Sanity has no capital field (checked against the `country` document schema),
 * so this table lives in code, keyed by ISO 3166-1 alpha-2 (XK for Kosovo).
 *
 * Source: Wikidata, property P36 (capital) and P625 (coordinate location) on
 * that capital, queried 6 Dec 2026 via https://query.wikidata.org. Names are
 * the English labels. The Netherlands uses Amsterdam, the official capital.
 * Luxembourg is listed as "Luxembourg City" so the hint is not confused with
 * the country. Oslo's English name is used in place of an unresolved Q-id.
 *
 * Coordinates are WGS 84, latitude then longitude, in decimal degrees.
 */

export type Capital = { name: string; lat: number; lng: number };

export const CAPITALS: Record<string, Capital> = {
  AD: { name: 'Andorra la Vella', lat: 42.50722, lng: 1.52222 },
  AL: { name: 'Tirana', lat: 41.32833, lng: 19.81806 },
  AT: { name: 'Vienna', lat: 48.20833, lng: 16.3725 },
  BA: { name: 'Sarajevo', lat: 43.85639, lng: 18.41306 },
  BE: { name: 'Brussels', lat: 50.84667, lng: 4.35167 },
  BG: { name: 'Sofia', lat: 42.69789, lng: 23.32173 },
  BY: { name: 'Minsk', lat: 53.90225, lng: 27.56184 },
  CH: { name: 'Bern', lat: 46.94798, lng: 7.44743 },
  CY: { name: 'Nicosia', lat: 35.1725, lng: 33.365 },
  CZ: { name: 'Prague', lat: 50.0875, lng: 14.42139 },
  DE: { name: 'Berlin', lat: 52.51667, lng: 13.38333 },
  DK: { name: 'Copenhagen', lat: 55.67611, lng: 12.56889 },
  EE: { name: 'Tallinn', lat: 59.43722, lng: 24.745 },
  ES: { name: 'Madrid', lat: 40.41694, lng: -3.70333 },
  FI: { name: 'Helsinki', lat: 60.17083, lng: 24.9375 },
  FO: { name: 'Tórshavn', lat: 62.00981, lng: -6.77135 },
  FR: { name: 'Paris', lat: 48.85667, lng: 2.35222 },
  GB: { name: 'London', lat: 51.50722, lng: -0.1275 },
  GR: { name: 'Athens', lat: 37.98417, lng: 23.72806 },
  HR: { name: 'Zagreb', lat: 45.81306, lng: 15.97722 },
  HU: { name: 'Budapest', lat: 47.49833, lng: 19.04083 },
  IE: { name: 'Dublin', lat: 53.34972, lng: -6.26028 },
  IS: { name: 'Reykjavík', lat: 64.1475, lng: -21.935 },
  IT: { name: 'Rome', lat: 41.89306, lng: 12.48278 },
  LI: { name: 'Vaduz', lat: 47.14056, lng: 9.52222 },
  LT: { name: 'Vilnius', lat: 54.68722, lng: 25.28 },
  LU: { name: 'Luxembourg City', lat: 49.61139, lng: 6.13 },
  LV: { name: 'Riga', lat: 56.9475, lng: 24.10694 },
  MC: { name: 'Monaco', lat: 43.73111, lng: 7.42 },
  MD: { name: 'Chișinău', lat: 47.02278, lng: 28.83528 },
  ME: { name: 'Podgorica', lat: 42.44139, lng: 19.26278 },
  MK: { name: 'Skopje', lat: 41.99611, lng: 21.43167 },
  MT: { name: 'Valletta', lat: 35.89778, lng: 14.5125 },
  NL: { name: 'Amsterdam', lat: 52.36667, lng: 4.88333 },
  NO: { name: 'Oslo', lat: 59.91333, lng: 10.73889 },
  PL: { name: 'Warsaw', lat: 52.23, lng: 21.01111 },
  PT: { name: 'Lisbon', lat: 38.70804, lng: -9.13902 },
  RO: { name: 'Bucharest', lat: 44.41336, lng: 26.09778 },
  RS: { name: 'Belgrade', lat: 44.81778, lng: 20.45694 },
  RU: { name: 'Moscow', lat: 55.75056, lng: 37.6175 },
  SE: { name: 'Stockholm', lat: 59.32944, lng: 18.06861 },
  SI: { name: 'Ljubljana', lat: 46.05139, lng: 14.50611 },
  SK: { name: 'Bratislava', lat: 48.14816, lng: 17.10674 },
  SM: { name: 'San Marino', lat: 43.93201, lng: 12.44845 },
  TR: { name: 'Ankara', lat: 39.93576, lng: 32.83869 },
  UA: { name: 'Kyiv', lat: 50.45, lng: 30.52361 },
  VA: { name: 'Vatican City', lat: 41.904, lng: 12.453 },
  XK: { name: 'Pristina', lat: 42.66667, lng: 21.16667 },
};

export function capitalOf(code: string): Capital | undefined {
  return CAPITALS[code];
}
