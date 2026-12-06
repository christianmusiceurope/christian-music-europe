import { addCalendarDays } from './dates';

/**
 * Pure logic for /play ("Where in Europe?"). No Sanity, no DOM, no import.meta.env,
 * so it runs in the browser bundle, at build time, and under `tsx --test`.
 */

/** Tries per game. The letter puzzle timing constants are further down, next to nameTiles. */
export const MAX_TRIES = 3;

export type PlayCountry = {
  /** Map code (ISO alpha-2, with VA drawn as IT). */
  code: string;
  name: string;
  /** Sanity relationshipType: origin, formed_in, based_in, active_in, heritage, other. */
  rel: string;
  primary: boolean;
};

export type PlayArtist = {
  slug: string;
  name: string;
  /** Label from the Sanity artistType field (Solo, Band, Collective). */
  type: string;
  genres: string[];
  languages: string[];
  /** European associations only, primary first. */
  countries: PlayCountry[];
  /** Cleared licensedImage only. `credit` is stored without the "Photo:" prefix. */
  photo?: { url: string; credit: string };
  spotify?: string;
};

/**
 * Clue-line wording. Type is a chip, then "plays" before genres and "sings in"
 * before languages. Timing and copy live here so the sentence can be tested
 * without the DOM. The first word is capitalised; connectors stay lowercase.
 */
export function typePhrase(type: string): string {
  const key = type.trim().toLowerCase();
  if (key === 'solo' || key === 'solo artist') return 'Solo artist';
  if (key === 'band') return 'Band';
  if (key === 'collective') return 'Collective';
  if (key === 'choir') return 'Choir';
  const trimmed = type.trim() || 'Artist';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export type CluePart =
  | { kind: 'type' | 'chip' | 'word'; text: string }
  | { kind: 'comma' }
  | { kind: 'sep' };

function isInstrumental(value: string): boolean {
  return value.trim().toLowerCase() === 'instrumental';
}

function listChips(items: string[]): CluePart[] {
  const out: CluePart[] = [];
  items.forEach((item, i) => {
    if (i > 0 && i === items.length - 1) out.push({ kind: 'word', text: 'and' });
    else if (i > 0) out.push({ kind: 'comma' });
    out.push({ kind: 'chip', text: item });
  });
  return out;
}

/** Structured clue line for the board. Empty genre or language groups are omitted. */
export function clueParts(artist: Pick<PlayArtist, 'type' | 'genres' | 'languages'>): CluePart[] {
  const parts: CluePart[] = [{ kind: 'type', text: typePhrase(artist.type) }];
  const genres = artist.genres.filter((g) => g.trim().length > 0);
  const languages = artist.languages.filter((l) => l.trim().length > 0 && !isInstrumental(l));
  if (genres.length) {
    parts.push({ kind: 'word', text: 'plays' });
    parts.push(...listChips(genres));
  }
  if (languages.length) {
    if (genres.length) parts.push({ kind: 'sep' });
    parts.push({ kind: 'word', text: 'sings in' });
    parts.push(...listChips(languages));
  }
  return parts;
}

/** Screen-reader / test form of the clue line, e.g. "Band plays Pop and Rock · sings in English". */
export function clueLabel(parts: CluePart[]): string {
  let out = '';
  for (const part of parts) {
    if (part.kind === 'comma') {
      out = out.trimEnd() + ',';
      continue;
    }
    if (out) out += ' ';
    out += part.kind === 'sep' ? '·' : part.text;
  }
  return out;
}

export type PlayGeo = {
  /** Map code to [x, y] in grid units (the same numbers europe-dots.json calls centres). */
  centres: Record<string, [number, number]>;
  spacingKm: number;
  projection: { lon0: number; lat0: number; radiusKm: number; xmin: number; ymax: number };
};

/* ---------- hashing, seeding ---------- */

/** 32-bit FNV-1a. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The artist of the day: the one whose hash(date, slug) is smallest.
 * Same answer for every player on a given Helsinki date, and adding an artist
 * to the pool only changes a past or future day with probability 1/pool size.
 */
export function pickDaily(pool: PlayArtist[], date: string): PlayArtist | undefined {
  let best: PlayArtist | undefined;
  let bestHash = Infinity;
  for (const artist of pool) {
    const h = hash32(`${date}|${artist.slug}`);
    if (h < bestHash || (h === bestHash && best && artist.slug < best.slug)) {
      best = artist;
      bestHash = h;
    }
  }
  return best;
}

/* ---------- pool encoding ---------- */

const POOL_KEY = 'cme-play-v1';

function xor(bytes: Uint8Array): Uint8Array {
  const key = new TextEncoder().encode(POOL_KEY);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) out[i] = bytes[i] ^ key[i % key.length];
  return out;
}

/**
 * Light obfuscation, not security: it keeps artist names out of the page source
 * and the DOM text, so nobody sees the answer by reading the HTML or searching
 * the page. A determined player can still decode it. That is accepted for a
 * friendly daily game on a static site.
 */
export function encodePool(artists: PlayArtist[]): string {
  const bytes = xor(new TextEncoder().encode(JSON.stringify(artists)));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

export function decodePool(blob: string): PlayArtist[] {
  const binary = atob(blob);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const parsed: unknown = JSON.parse(new TextDecoder().decode(xor(bytes)));
  return Array.isArray(parsed) ? (parsed as PlayArtist[]) : [];
}

/* ---------- letter puzzle ---------- */

export type NameTile = {
  /** Empty string for a hidden letter, so the DOM never holds the full name. */
  text: string;
  hidden: boolean;
};

const LETTER = /[\p{L}\p{N}]/u;

/**
 * Letter puzzle timing, all in one place.
 * Letters shown at the start: INITIAL_SHOWN_SHORT for names of up to SHORT_NAME_MAX
 * letters, INITIAL_SHOWN_LONG for longer names. After the first miss about half the
 * letters show. After the second miss one more letter shows (the last try).
 * A name never shows all of its letters and never hides all of them (two or more letters).
 */
export const SHORT_NAME_MAX = 5;
export const INITIAL_SHOWN_SHORT = 1;
export const INITIAL_SHOWN_LONG = 2;
export const EXTRA_LETTERS_AFTER_SECOND_MISS = 1;

/** How many letters are visible for a name with `letters` letters after `misses` wrong guesses. */
export function shownCount(letters: number, misses: number): number {
  if (letters <= 1) return 0;
  const cap = letters - 1;
  const initial = Math.min(cap, letters <= SHORT_NAME_MAX ? INITIAL_SHOWN_SHORT : INITIAL_SHOWN_LONG);
  if (misses <= 0) return initial;
  const half = Math.min(cap, Math.max(initial + 1, Math.floor(letters / 2)));
  if (misses === 1) return half;
  return Math.min(cap, half + EXTRA_LETTERS_AFTER_SECOND_MISS);
}

/**
 * Words of tiles. Spaces split words; punctuation stays visible. The reveal order
 * of the letters is random but fixed by `seed` (the date plus the slug), and each
 * stage shows a prefix of that order, so later reveals only add letters and every
 * player sees the same puzzle. Hidden letters carry no text at all.
 */
export function nameTiles(name: string, seed: string, misses = 0): NameTile[][] {
  const chars = Array.from(name.normalize('NFC').trim());
  const letterIdx: number[] = [];
  chars.forEach((ch, i) => {
    if (LETTER.test(ch)) letterIdx.push(i);
  });
  const rand = mulberry32(hash32(seed));
  for (let i = letterIdx.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [letterIdx[i], letterIdx[j]] = [letterIdx[j], letterIdx[i]];
  }
  const shown = new Set(letterIdx.slice(0, shownCount(letterIdx.length, misses)));
  const words: NameTile[][] = [[]];
  chars.forEach((ch, i) => {
    if (/\s/u.test(ch)) {
      if (words[words.length - 1].length) words.push([]);
      return;
    }
    const visible = shown.has(i) || !LETTER.test(ch);
    words[words.length - 1].push(visible ? { text: ch, hidden: false } : { text: '', hidden: true });
  });
  return words.filter((w) => w.length > 0);
}

/** Screen reader text for the puzzle: shown letters, "blank" for hidden ones. */
export function puzzleLabel(words: NameTile[][]): string {
  return words.map((w) => w.map((t) => (t.hidden ? 'blank' : t.text)).join(' ')).join(', ');
}

/* ---------- distance and direction ---------- */

const RAD = Math.PI / 180;

/** Inverse of the spherical Lambert azimuthal equal-area projection used by europe-dots.json. */
export function gridToLatLng(point: [number, number], geo: PlayGeo): { lat: number; lng: number } {
  const { lon0, lat0, radiusKm, xmin, ymax } = geo.projection;
  const x = xmin + point[0] * geo.spacingKm;
  const y = ymax - point[1] * geo.spacingKm;
  const rho = Math.hypot(x, y);
  if (rho === 0) return { lat: lat0, lng: lon0 };
  const c = 2 * Math.asin(Math.min(1, rho / (2 * radiusKm)));
  const p0 = lat0 * RAD;
  const lat = Math.asin(Math.cos(c) * Math.sin(p0) + (y * Math.sin(c) * Math.cos(p0)) / rho);
  const lng =
    lon0 * RAD +
    Math.atan2(x * Math.sin(c), rho * Math.cos(p0) * Math.cos(c) - y * Math.sin(p0) * Math.sin(c));
  return { lat: lat / RAD, lng: lng / RAD };
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing in degrees clockwise from north. */
export function bearingDeg(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLng = (b.lng - a.lng) * RAD;
  const y = Math.sin(dLng) * Math.cos(b.lat * RAD);
  const x =
    Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
    Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

const WIND16 = [
  'north', 'north-northeast', 'northeast', 'east-northeast',
  'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest',
  'west', 'west-northwest', 'northwest', 'north-northwest',
];
const ARROWS8 = ['\u2191', '\u2197', '\u2192', '\u2198', '\u2193', '\u2199', '\u2190', '\u2196'];

export function compassName(bearing: number): string {
  return WIND16[Math.round((((bearing % 360) + 360) % 360) / 22.5) % 16];
}

export function compassArrow(bearing: number): string {
  return ARROWS8[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
}

/** Round to a friendly figure: nearest 50 km under 1,000 km, nearest 100 km above. */
export function roundKm(km: number): number {
  return km < 1000 ? Math.max(50, Math.round(km / 50) * 50) : Math.round(km / 100) * 100;
}

export type Hint = {
  km: number;
  bearing: number;
  direction: string;
  arrow: string;
  /** "About 1,900 km west-southwest" */
  text: string;
};

/** Hint from the guessed country towards the nearest correct country, centre to centre. */
export function hintFor(guess: string, answers: string[], geo: PlayGeo): Hint | undefined {
  const from = geo.centres[guess];
  if (!from) return undefined;
  const a = gridToLatLng(from, geo);
  let best: { km: number; bearing: number } | undefined;
  for (const code of answers) {
    const to = geo.centres[code];
    if (!to) continue;
    const b = gridToLatLng(to, geo);
    const km = haversineKm(a, b);
    if (!best || km < best.km) best = { km, bearing: bearingDeg(a, b) };
  }
  if (!best) return undefined;
  const direction = compassName(best.bearing);
  const arrow = compassArrow(best.bearing);
  const text =
    best.km < 100
      ? `Very close, ${direction}`
      : `About ${roundKm(best.km).toLocaleString('en-GB')} km ${direction}`;
  return { km: best.km, bearing: best.bearing, direction, arrow, text };
}

/* ---------- results explanation ---------- */

const LEAD: Record<string, string> = {
  origin: 'is from',
  formed_in: 'was formed in',
  based_in: 'is based in',
  active_in: 'is active in',
  heritage: 'has heritage in',
  other: 'is linked to',
};
const FOLLOW: Record<string, string> = {
  origin: 'with roots in',
  formed_in: 'formed in',
  based_in: 'based in',
  active_in: 'active in',
  heritage: 'with heritage in',
  other: 'also linked to',
};
const WITH_THE = new Set(['United Kingdom', 'Netherlands', 'Czech Republic']);

function withArticle(country: string): string {
  return WITH_THE.has(country) ? `the ${country}` : country;
}

/**
 * "Sondae is based in the United Kingdom, with roots in Portugal."
 * Built only from the artist's own country associations and their relationship
 * type. No other claim is added.
 */
export function countriesSentence(artist: Pick<PlayArtist, 'name' | 'countries'>): string {
  const seen = new Set<string>();
  const list = artist.countries.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  if (!list.length) return '';
  const [lead, ...rest] = [...list].sort((a, b) => Number(b.primary) - Number(a.primary));
  const parts = [`${artist.name} ${LEAD[lead.rel] ?? LEAD.other} ${withArticle(lead.name)}`];
  const tail = rest.map((c) => `${FOLLOW[c.rel] ?? FOLLOW.other} ${withArticle(c.name)}`);
  if (tail.length === 0) return `${parts[0]}.`;
  if (tail.length === 1) return `${parts[0]}, ${tail[0]}.`;
  return `${parts[0]}, ${tail.slice(0, -1).join(', ')}, and ${tail[tail.length - 1]}.`;
}

/* ---------- saved state and streak ---------- */

export type Streak = { count: number; best: number; lastWin: string | null };
export type PlaySave = {
  day: { date: string; guesses: string[] } | null;
  streak: Streak;
};

export function emptySave(): PlaySave {
  return { day: null, streak: { count: 0, best: 0, lastWin: null } };
}

export function parseSave(raw: string | null): PlaySave {
  if (!raw) return emptySave();
  try {
    const data = JSON.parse(raw) as Partial<PlaySave>;
    const day =
      data.day && typeof data.day.date === 'string' && Array.isArray(data.day.guesses)
        ? { date: data.day.date, guesses: data.day.guesses.filter((g): g is string => typeof g === 'string') }
        : null;
    const s = data.streak;
    const streak: Streak = {
      count: typeof s?.count === 'number' ? s.count : 0,
      best: typeof s?.best === 'number' ? s.best : 0,
      lastWin: typeof s?.lastWin === 'string' ? s.lastWin : null,
    };
    return { day, streak };
  } catch {
    return emptySave();
  }
}

export type GameStatus = 'playing' | 'won' | 'lost';

export function statusOf(guesses: string[], answers: string[]): GameStatus {
  const idx = guesses.findIndex((g) => answers.includes(g));
  if (idx >= 0) return 'won';
  return guesses.length >= MAX_TRIES ? 'lost' : 'playing';
}

/** Win on consecutive days extends the streak, a loss or a missed day resets it. */
export function applyResult(streak: Streak, date: string, won: boolean): Streak {
  if (!won) return { ...streak, count: 0 };
  if (streak.lastWin === date) return streak;
  const count = streak.lastWin === addCalendarDays(date, -1) ? streak.count + 1 : 1;
  return { count, best: Math.max(streak.best, count), lastWin: date };
}

/* ---------- share ---------- */

export function formatPlayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}

/** Spoiler-free: squares and direction arrows only, never a name, genre, language or country. */
export function shareText(
  date: string,
  guesses: string[],
  answers: string[],
  geo: PlayGeo,
): string {
  const status = statusOf(guesses, answers);
  const squares: string[] = [];
  for (const g of guesses) {
    if (answers.includes(g)) {
      squares.push('\u{1F7EA}');
      break;
    }
    const hint = hintFor(g, answers, geo);
    squares.push(`\u{1F7E7}${hint?.arrow ?? ''}`);
  }
  while (squares.length < MAX_TRIES && status !== 'won') squares.push('\u2B1B');
  if (status === 'won' && squares.length < MAX_TRIES) squares.push(...Array(MAX_TRIES - squares.length).fill('\u2B1B'));
  const tries = guesses.length;
  const result =
    status === 'won' ? `Found in ${tries} ${tries === 1 ? 'try' : 'tries'}` : 'Not this time';
  return `Christian Music Europe: Where in Europe? ${formatPlayDate(date)}\n${squares.join(' ')}\n${result}`;
}
