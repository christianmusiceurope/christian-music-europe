import { addCalendarDays } from './dates';
import { capitalOf } from './play-capitals';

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
 * Clue wording. The name tiles sit above these groups. Each group has a small
 * lowercase label ("is a", "plays", "sings in") above its chip or chips.
 * A group is omitted when it has nothing to show.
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

export type ClueGroup = {
  kind: 'type' | 'genre' | 'language';
  /** Lowercase connector shown above the chips. */
  label: string;
  chips: string[];
};

function isInstrumental(value: string): boolean {
  return value.trim().toLowerCase() === 'instrumental';
}

function listAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** Groups for the board. Empty genre or language groups are omitted. */
export function clueGroups(artist: Pick<PlayArtist, 'type' | 'genres' | 'languages'>): ClueGroup[] {
  const groups: ClueGroup[] = [{ kind: 'type', label: 'is a', chips: [typePhrase(artist.type)] }];
  const genres = artist.genres.filter((g) => g.trim().length > 0);
  const languages = artist.languages.filter((l) => l.trim().length > 0 && !isInstrumental(l));
  if (genres.length) groups.push({ kind: 'genre', label: 'plays', chips: genres });
  if (languages.length) groups.push({ kind: 'language', label: 'sings in', chips: languages });
  return groups;
}

/** Screen-reader / test form, e.g. "is a Band, plays Pop and Rock, sings in English". */
export function clueLabel(groups: ClueGroup[]): string {
  return groups.map((g) => `${g.label} ${listAnd(g.chips)}`).join(', ');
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

/** Artists in a daily round, and the tries each one gets. */
export const ROUND_SIZE = 10;

/** Day 0 of the round calendar. Dates before it are treated as day 0. */
const ROUND_EPOCH_UTC = Date.UTC(2026, 0, 1);

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.max(0, Math.round((Date.UTC(y, m - 1, d) - ROUND_EPOCH_UTC) / 86_400_000));
}

function shuffled<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const rand = mulberry32(hash32(seed));
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Move any artist in `avoid` out of the first `window` slots, by swapping it
 * with the next artist further down that is not in `avoid`. Keeps the order
 * otherwise, so the result is still deterministic.
 */
function keepClear(perm: PlayArtist[], avoid: Set<string>, window: number): PlayArtist[] {
  const out = [...perm];
  let j = window;
  for (let i = 0; i < window && i < out.length; i += 1) {
    if (!avoid.has(out[i]!.slug)) continue;
    while (j < out.length && avoid.has(out[j]!.slug)) j += 1;
    if (j >= out.length) break;
    [out[i], out[j]] = [out[j]!, out[i]!];
    j += 1;
  }
  return out;
}

/**
 * The ten artists of the day. Same list for every player on a Helsinki date,
 * never a repeat inside a round.
 *
 * The pool is dealt in cycles: each cycle is a seeded shuffle of the whole pool
 * (sorted by slug first, so input order never matters), and a day takes the next
 * ten places in the endless sequence of cycles. So every artist appears once
 * before any artist appears again. A round that straddles two cycles takes the
 * leftovers of one and the start of the next, and the next cycle is arranged so
 * its first places never repeat those leftovers. A pool too small to deal in
 * cycles gets a plain per-day shuffle.
 *
 * Nothing about past days is stored. Adding or removing an artist reshuffles the
 * days that follow, which is accepted.
 */
export function pickDailyRound(pool: readonly PlayArtist[], date: string): PlayArtist[] {
  const sorted = [...pool].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const n = sorted.length;
  const size = Math.min(ROUND_SIZE, n);
  if (!size) return [];
  if (n < size * 2) return shuffled(sorted, `round|${date}`).slice(0, size);

  const first = dayNumber(date) * size;
  const last = first + size - 1;
  const firstCycle = Math.floor(first / n);
  const lastCycle = Math.floor(last / n);
  const keep = new Map<number, PlayArtist[]>();
  let prev: PlayArtist[] | null = null;
  for (let k = 0; k <= lastCycle; k += 1) {
    let perm = shuffled(sorted, `cycle|${k}`);
    if (prev) perm = keepClear(perm, new Set(prev.slice(-(size - 1)).map((a) => a.slug)), size - 1);
    if (k >= firstCycle) keep.set(k, perm);
    prev = perm;
  }
  const round: PlayArtist[] = [];
  for (let idx = first; idx <= last; idx += 1) round.push(keep.get(Math.floor(idx / n))![idx % n]!);
  return round;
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

const WIND8 = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const ARROWS8 = ['\u2191', '\u2197', '\u2192', '\u2198', '\u2193', '\u2199', '\u2190', '\u2196'];

export function compassName(bearing: number): string {
  return WIND8[Math.round((((bearing % 360) + 360) % 360) / 45) % 8];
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
  /** "About 1,400 km southwest of Stockholm" */
  text: string;
};

/**
 * Hint from the guessed capital toward the artist's primary European capital.
 * Any linked European country still counts as a correct guess; only the hint
 * target is the primary country.
 */
export function hintFor(guess: string, primary: string): Hint | undefined {
  const from = capitalOf(guess);
  const to = capitalOf(primary);
  if (!from || !to || guess === primary) return undefined;
  const a = { lat: from.lat, lng: from.lng };
  const b = { lat: to.lat, lng: to.lng };
  const km = haversineKm(a, b);
  const bearing = bearingDeg(a, b);
  const direction = compassName(bearing);
  const arrow = compassArrow(bearing);
  const text = `About ${roundKm(km).toLocaleString('en-GB')} km ${direction} of ${from.name}`;
  return { km, bearing, direction, arrow, text };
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

/** A streak day is a Helsinki date on which the whole round was finished, at any score. */
export type Streak = { count: number; best: number; lastDay: string | null };

/**
 * Today's round only. Nothing about past days is kept.
 * `roster` fingerprints the ten artists, so a save made against a different list
 * (the pool changed between visits) is dropped rather than misread.
 * `seen` counts how many between-artist confirms the player has moved past.
 */
export type DayState = { date: string; roster: string; guesses: string[][]; seen: number };
export type PlaySave = { day: DayState | null; streak: Streak };

export function emptySave(): PlaySave {
  return { day: null, streak: { count: 0, best: 0, lastDay: null } };
}

export function rosterKey(slugs: readonly string[]): string {
  return hash32(slugs.join('|')).toString(36);
}

export function parseSave(raw: string | null): PlaySave {
  if (!raw) return emptySave();
  try {
    const data = JSON.parse(raw) as { day?: Partial<DayState> | null; streak?: Partial<Streak> };
    const d = data.day;
    const day: DayState | null =
      d && typeof d.date === 'string' && typeof d.roster === 'string' && Array.isArray(d.guesses)
        ? {
            date: d.date,
            roster: d.roster,
            guesses: d.guesses
              .slice(0, 100)
              .map((g) => (Array.isArray(g) ? g.filter((x): x is string => typeof x === 'string') : [])),
            seen: typeof d.seen === 'number' && d.seen >= 0 ? Math.floor(d.seen) : 0,
          }
        : null;
    const s = data.streak;
    const streak: Streak = {
      count: typeof s?.count === 'number' ? s.count : 0,
      best: typeof s?.best === 'number' ? s.best : 0,
      lastDay: typeof s?.lastDay === 'string' ? s.lastDay : null,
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

/**
 * Clean up saved guesses for a round: known countries only, no repeats, at most
 * MAX_TRIES per artist, nothing after a win, and nothing for an artist until the
 * one before is finished. Always returns one list per artist.
 */
export function sanitizeRound(saved: string[][], answers: string[][], known: ReadonlySet<string>): string[][] {
  const out: string[][] = [];
  let open = true;
  for (let i = 0; i < answers.length; i += 1) {
    let g = open ? [...new Set(saved[i] ?? [])].filter((c) => known.has(c)).slice(0, MAX_TRIES) : [];
    const win = g.findIndex((c) => answers[i]!.includes(c));
    if (win >= 0) g = g.slice(0, win + 1);
    out.push(g);
    if (statusOf(g, answers[i]!) === 'playing') open = false;
  }
  return out;
}

export type RoundSummary = {
  statuses: GameStatus[];
  /** Artists finished so far, counted from the first. */
  finished: number;
  /** Artists found. One point each, whatever the try. */
  score: number;
  total: number;
  done: boolean;
};

export function summarizeRound(guesses: string[][], answers: string[][]): RoundSummary {
  const statuses = answers.map((a, i) => statusOf(guesses[i] ?? [], a));
  let finished = 0;
  while (finished < statuses.length && statuses[finished] !== 'playing') finished += 1;
  const score = statuses.filter((s) => s === 'won').length;
  return { statuses, finished, score, total: answers.length, done: finished === answers.length && answers.length > 0 };
}

/** Finishing a round extends the streak on consecutive days. A missed day starts again at 1. */
export function applyFinish(streak: Streak, date: string): Streak {
  if (streak.lastDay === date) return streak;
  const count = streak.lastDay === addCalendarDays(date, -1) ? streak.count + 1 : 1;
  return { count, best: Math.max(streak.best, count), lastDay: date };
}

/* ---------- share ---------- */

export function formatPlayDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[(m || 1) - 1]} ${y}`;
}

/**
 * Spoiler-free: one purple (found) or orange (missed) square per artist, in two
 * rows of five, then the score and the badge title. Never a name, genre,
 * language or country.
 */
export function shareText(date: string, statuses: readonly GameStatus[], title?: string): string {
  const squares = statuses.map((s) => (s === 'won' ? '\u{1F7EA}' : '\u{1F7E7}'));
  const rows: string[] = [];
  for (let i = 0; i < squares.length; i += 5) rows.push(squares.slice(i, i + 5).join(' '));
  const score = statuses.filter((s) => s === 'won').length;
  const result = `${score}/${statuses.length}`;
  const last = title ? `${result}. ${title}` : result;
  return `Christian Music Europe: Where in Europe? ${formatPlayDate(date)}\n${rows.join('\n')}\n${last}`;
}
