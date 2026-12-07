import assert from 'node:assert/strict';
import { test } from 'node:test';
import grid from '../data/europe-dots.json';
import {
  applyFinish,
  ROUND_SIZE,
  MAX_TRIES,
  rosterKey,
  sanitizeRound,
  summarizeRound,
  countriesSentence,
  decodePool,
  encodePool,
  shownCount,
  hintFor,
  roundKm,
  nameTiles,
  parseSave,
  pickDailyRound,
  shareText,
  statusOf,
  typePhrase,
  clueGroups,
  clueLabel,
  type PlayArtist,
} from './play';
import { CAPITALS, capitalOf } from './play-capitals';

function artist(slug: string, name = slug, countries: PlayArtist['countries'] = []): PlayArtist {
  return { slug, name, type: 'Solo', genres: ['Pop'], languages: ['English'], countries };
}

const slugs = (round: PlayArtist[]) => round.map((x) => x.slug);
const poolOf = (n: number) => Array.from({ length: n }, (_, i) => artist(`artist-${String(i).padStart(3, '0')}`));
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

test('a round is ten artists, stable per date, independent of pool order', () => {
  const pool = poolOf(143);
  const one = pickDailyRound(pool, '2026-12-07');
  assert.equal(one.length, ROUND_SIZE);
  assert.deepEqual(slugs(pickDailyRound([...pool].reverse(), '2026-12-07')), slugs(one));
  assert.notDeepEqual(slugs(pickDailyRound(pool, '2026-12-08')), slugs(one));
  assert.deepEqual(pickDailyRound([], '2026-12-07'), []);
});

test('no repeats inside a round, across years of dates, including cycle boundaries', () => {
  for (const n of [143, 40, 25, 20]) {
    const pool = poolOf(n);
    for (let d = 0; d < 400; d += 1) {
      const round = pickDailyRound(pool, addDays('2026-12-07', d));
      assert.equal(round.length, ROUND_SIZE);
      assert.equal(new Set(slugs(round)).size, ROUND_SIZE, `pool ${n}, day ${d}`);
    }
  }
});

test('every artist appears once before any artist repeats', () => {
  for (const n of [143, 60, 25]) {
    const pool = poolOf(n);
    const sequence: string[] = [];
    // 2026-01-01 is day 0 of the round calendar, so the day sequence lines up with the cycles.
    for (let d = 0; d < Math.ceil(n / ROUND_SIZE) * 6; d += 1) sequence.push(...slugs(pickDailyRound(pool, addDays('2026-01-01', d))));
    // Cut the day sequence into windows of one full pool: each must hold every artist exactly once.
    for (let start = 0; start + n <= sequence.length; start += n) {
      assert.equal(new Set(sequence.slice(start, start + n)).size, n, `pool ${n}, window at ${start}`);
    }
  }
});

test('143 artists cycle in about 14 days', () => {
  const pool = poolOf(143);
  const seen = new Set<string>();
  for (let d = 0; d < 14; d += 1) for (const x of pickDailyRound(pool, addDays('2026-01-01', d))) seen.add(x.slug);
  assert.equal(seen.size, 140);
  for (const x of pickDailyRound(pool, addDays('2026-01-01', 14))) seen.add(x.slug);
  assert.equal(seen.size, 143);
});

test('a small pool gives a shorter round without repeats', () => {
  assert.equal(pickDailyRound(poolOf(6), '2026-12-07').length, 6);
  assert.equal(new Set(slugs(pickDailyRound(poolOf(14), '2026-12-09'))).size, 10);
});

test('pool encoding round-trips and hides names from the text', () => {
  const pool = [artist('sondae', 'Sondae', [{ code: 'GB', name: 'United Kingdom', rel: 'based_in', primary: true }])];
  const blob = encodePool(pool);
  assert.ok(!blob.includes('Sondae'));
  assert.ok(!atob(blob).includes('Sondae'));
  assert.deepEqual(decodePool(blob), pool);
});

const isLetter = (c: string) => /[\p{L}\p{N}]/u.test(c);


test('clue groups stack as a sentence, with sensible type wording and omitted edges', () => {
  const of = (a: { type: string; genres?: string[]; languages?: string[] }) =>
    clueGroups({ type: a.type, genres: a.genres ?? [], languages: a.languages ?? [] });
  const line = (a: Parameters<typeof of>[0]) => clueLabel(of(a));
  assert.deepEqual(
    of({ type: 'Band', genres: ['Pop', 'Rock'], languages: ['English'] }).map((g) => g.label),
    ['is a', 'plays', 'sings in'],
  );
  assert.equal(line({ type: 'Band', genres: ['Pop', 'Rock'], languages: ['English'] }), 'is a Band, plays Pop and Rock, sings in English');
  assert.equal(line({ type: 'solo', genres: ['Pop'], languages: ['Swedish'] }), 'is a Solo artist, plays Pop, sings in Swedish');
  assert.equal(line({ type: 'Choir', genres: ['Gospel'], languages: ['Latin'] }), 'is a Choir, plays Gospel, sings in Latin');
  assert.equal(line({ type: 'Collective', genres: ['Worship'], languages: ['English', 'Spanish', 'Portuguese'] }), 'is a Collective, plays Worship, sings in English, Spanish and Portuguese');
  assert.equal(line({ type: 'Band', genres: [], languages: ['Finnish'] }), 'is a Band, sings in Finnish');
  assert.equal(of({ type: 'Band', genres: [], languages: ['Finnish'] }).map((g) => g.label).join('|'), 'is a|sings in');
  assert.equal(line({ type: 'Band', genres: ['Rock'], languages: [] }), 'is a Band, plays Rock');
  assert.equal(of({ type: 'Band', genres: ['Rock'], languages: [] }).length, 2);
  assert.equal(line({ type: 'Band', genres: ['Instrumental'], languages: ['Instrumental'] }), 'is a Band, plays Instrumental');
  assert.equal(of({ type: 'Band', genres: ['Instrumental'], languages: ['Instrumental'] }).length, 2);
  assert.equal(line({ type: 'Solo' }), 'is a Solo artist');
  assert.equal(typePhrase('solo'), 'Solo artist');
  assert.equal(typePhrase('BAND'), 'Band');
  const text = line({ type: 'Band', genres: ['Pop'], languages: ['English'] });
  assert.ok(!/[\u2014\u2013]/.test(text));
});

test('letter puzzle: 1 or 2 letters at the start, about half after a miss, never all or none', () => {
  for (const name of ['Sondae', 'LIN D', 'Park 7', 'Pro Fide', 'Eve & Ossi', "Jean-Luc O'Neil", 'Ab', 'Abc', 'Elle Limebear']) {
    const letters = Array.from(name).filter(isLetter).length;
    const shown = [0, 1, 2].map((m) => nameTiles(name, '2026-12-06|x', m).flat().filter((t) => !t.hidden && isLetter(t.text)).length);
    assert.equal(shown[0], letters <= 5 ? 1 : 2, `${name} start`);
    for (const [m, n] of shown.entries()) {
      assert.equal(n, shownCount(letters, m), name);
      assert.ok(n >= 1 && n < letters, `${name}: ${n} of ${letters} at ${m} misses`);
    }
    assert.ok(shown[1] >= shown[0] && shown[2] >= shown[1], name);
    if (letters >= 6) assert.ok(Math.abs(shown[1] - letters / 2) <= 1, `${name} half`);
    assert.ok(shown[2] <= Math.floor(letters / 2) + 1, `${name} stage 3`);
    for (const m of [0, 1, 2]) {
      const tiles = nameTiles(name, '2026-12-06|x', m).flat();
      assert.ok(tiles.every((t) => (t.hidden ? t.text === '' : t.text.length > 0)));
    }
  }
  const amp = nameTiles('Eve & Ossi', 'seed').flat();
  assert.ok(amp.some((t) => t.text === '&' && !t.hidden));
  assert.equal(nameTiles('Eve & Ossi', 'seed').length, 3);
});

test('letters revealed earlier stay revealed', () => {
  for (const name of ['Sondae', 'Elle Limebear', 'LIN D', "Jean-Luc O'Neil"]) {
    const stages = [0, 1, 2].map((m) => nameTiles(name, '2026-12-06|keep', m).flat());
    for (let m = 1; m < 3; m += 1) {
      stages[m - 1].forEach((tile, i) => {
        if (!tile.hidden) assert.deepEqual(stages[m][i], tile, `${name} tile ${i} at ${m}`);
      });
    }
  }
});

test('letter puzzle is deterministic per seed and differs across seeds', () => {
  const a = JSON.stringify(nameTiles('Elle Limebear', '2026-12-06|elle'));
  assert.equal(JSON.stringify(nameTiles('Elle Limebear', '2026-12-06|elle')), a);
  const others = ['2026-12-07|elle', '2026-12-08|elle', '2026-12-09|elle'].map((s) => JSON.stringify(nameTiles('Elle Limebear', s)));
  assert.ok(others.some((o) => o !== a));
});

test('hint is capital to capital, 8-point, and names the guessed capital', () => {
  const fiToGb = hintFor('FI', 'GB');
  assert.ok(fiToGb);
  assert.ok(fiToGb.km > 1750 && fiToGb.km < 1900, String(fiToGb.km));
  assert.equal(roundKm(fiToGb.km), 1800);
  assert.equal(fiToGb.direction, 'west');
  assert.equal(fiToGb.text, 'About 1,800 km west of Helsinki');

  const seToDe = hintFor('SE', 'DE');
  assert.ok(seToDe);
  assert.ok(seToDe.km > 750 && seToDe.km < 850, String(seToDe.km));
  assert.equal(roundKm(seToDe.km), 800);
  assert.equal(seToDe.direction, 'southwest');
  assert.equal(seToDe.text, 'About 800 km southwest of Stockholm');

  const ptToGb = hintFor('PT', 'GB');
  assert.ok(ptToGb && ptToGb.km > 1400 && ptToGb.km < 1700, String(ptToGb?.km));
  assert.equal(ptToGb.direction, 'northeast');
  assert.match(ptToGb.text, /of Lisbon$/);

  // Multi-country artist: always the primary capital, not the nearest.
  // Spain is much nearer Lisbon than London, but Sondae's primary country is GB.
  const fromSpainToPrimary = hintFor('ES', 'GB');
  const fromSpainToLisbon = hintFor('ES', 'PT');
  assert.ok(fromSpainToPrimary && fromSpainToLisbon);
  assert.ok(fromSpainToLisbon.km < fromSpainToPrimary.km);
  assert.equal(fromSpainToPrimary.text, 'About 1,300 km north of Madrid');
  assert.match(fromSpainToPrimary.text, /of Madrid$/);
  assert.equal(capitalOf('NL')?.name, 'Amsterdam');
  assert.equal(hintFor('ZZ', 'GB'), undefined);
  assert.equal(hintFor('FI', 'FI'), undefined);
});

test('every guessable country has a capital, including the small states', () => {
  const missing = Object.keys(grid.dots).filter((code) => !capitalOf(code));
  assert.deepEqual(missing, [], `missing capitals: ${missing.join(', ')}`);
  for (const code of ['AD', 'LI', 'MC', 'SM', 'VA', 'MT', 'LU', 'XK']) {
    assert.ok(capitalOf(code), code);
  }
  assert.ok(Object.keys(CAPITALS).length >= Object.keys(grid.dots).length);
});

test('countries sentence uses only association data', () => {
  assert.equal(
    countriesSentence({
      name: 'Sondae',
      countries: [
        { code: 'PT', name: 'Portugal', rel: 'origin', primary: false },
        { code: 'GB', name: 'United Kingdom', rel: 'based_in', primary: true },
      ],
    }),
    'Sondae is based in the United Kingdom, with roots in Portugal.',
  );
  assert.equal(
    countriesSentence({ name: 'LIN D', countries: [{ code: 'SE', name: 'Sweden', rel: 'origin', primary: true }] }),
    'LIN D is from Sweden.',
  );
  assert.equal(countriesSentence({ name: 'X', countries: [] }), '');
});

test('status and per-artist tries', () => {
  assert.equal(MAX_TRIES, 3);
  assert.equal(statusOf([], ['GB']), 'playing');
  assert.equal(statusOf(['FI', 'GB'], ['GB', 'PT']), 'won');
  assert.equal(statusOf(['FI', 'DE'], ['GB']), 'playing');
  assert.equal(statusOf(['FI', 'DE', 'NO'], ['GB']), 'lost');
});

test('a streak day is a finished round, any score; a missed day starts again', () => {
  const s0 = { count: 0, best: 0, lastDay: null };
  const s1 = applyFinish(s0, '2026-12-06');
  const s2 = applyFinish(s1, '2026-12-07');
  assert.deepEqual(s2, { count: 2, best: 2, lastDay: '2026-12-07' });
  assert.deepEqual(applyFinish(s2, '2026-12-07'), s2);
  assert.deepEqual(applyFinish(s2, '2026-12-09'), { count: 1, best: 2, lastDay: '2026-12-09' });
});

test('round summary counts one point per found artist, in order', () => {
  const answers = [['GB'], ['FI'], ['SE']];
  const none = summarizeRound([[], [], []], answers);
  assert.deepEqual([none.finished, none.score, none.done], [0, 0, false]);
  const mid = summarizeRound([['DE', 'GB'], ['NO', 'DK', 'IS'], []], answers);
  assert.deepEqual(mid.statuses, ['won', 'lost', 'playing']);
  assert.deepEqual([mid.finished, mid.score, mid.done], [2, 1, false]);
  const full = summarizeRound([['GB'], ['FI'], ['NO', 'DK', 'IS']], answers);
  assert.deepEqual([full.finished, full.score, full.done, full.total], [3, 2, true, 3]);
});

test('saved guesses are cleaned: known countries, no repeats, at most 3, nothing after a win or past an open artist', () => {
  const answers = [['GB'], ['FI'], ['SE']];
  const known = new Set(['GB', 'FI', 'SE', 'DE', 'NO']);
  const out = sanitizeRound([['DE', 'DE', 'XX', 'GB', 'NO'], ['NO'], ['SE']], answers, known);
  assert.deepEqual(out, [['DE', 'GB'], ['NO'], []]);
  assert.deepEqual(sanitizeRound([], answers, known), [[], [], []]);
});

test('save parsing is tolerant, and rejects the old one-artist shape', () => {
  assert.deepEqual(parseSave('not json').streak, { count: 0, best: 0, lastDay: null });
  assert.equal(parseSave(null).day, null);
  const day = parseSave(JSON.stringify({ day: { date: '2026-12-07', roster: 'abc', guesses: [['GB', 3], 'x'], seen: 2 }, streak: { count: 2 } })).day;
  assert.deepEqual(day, { date: '2026-12-07', roster: 'abc', guesses: [['GB'], []], seen: 2 });
  assert.equal(parseSave(JSON.stringify({ day: { date: '2026-12-06', guesses: ['GB'] }, streak: {} })).day, null);
  assert.notEqual(rosterKey(['a', 'b']), rosterKey(['b', 'a']));
});

test('share text is ten spoiler-free squares in two rows, then the score', () => {
  const P = '\u{1F7EA}';
  const O = '\u{1F7E7}';
  const statuses = [...'1101111011'].map((c) => (c === '1' ? 'won' : 'lost')) as Array<'won' | 'lost'>;
  assert.equal(
    shareText('2026-12-07', statuses, 'Headliner'),
    `Christian Music Europe: Where in Europe? 7 Dec 2026\n${[P, P, O, P, P].join(' ')}\n${[P, P, O, P, P].join(' ')}\n8/10. Headliner`,
  );
  const all = shareText('2026-12-07', Array(10).fill('won'), 'Perfect Pitch');
  assert.ok(all.endsWith('10/10. Perfect Pitch'));
  assert.equal([...all.matchAll(/\u{1F7E7}/gu)].length, 0);
  assert.ok(!/\u2014/.test(all));
  assert.ok(shareText('2026-12-07', statuses).endsWith('\n8/10'));
});
