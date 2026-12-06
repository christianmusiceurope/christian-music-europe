import assert from 'node:assert/strict';
import { test } from 'node:test';
import grid from '../data/europe-dots.json';
import {
  applyResult,
  countriesSentence,
  decodePool,
  encodePool,
  shownCount,
  hintFor,
  roundKm,
  nameTiles,
  parseSave,
  pickDaily,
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

test('daily pick is stable per date, ignores pool order, and changes across dates', () => {
  const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) => artist(s));
  const one = pickDaily(pool, '2026-12-06');
  assert.equal(pickDaily([...pool].reverse(), '2026-12-06')?.slug, one?.slug);
  const seen = new Set(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'].map((d) => pickDaily(pool, d)?.slug));
  assert.ok(seen.size > 1);
  assert.equal(pickDaily([], '2026-12-06'), undefined);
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

test('status, streak and save parsing', () => {
  assert.equal(statusOf([], ['GB']), 'playing');
  assert.equal(statusOf(['FI', 'GB'], ['GB', 'PT']), 'won');
  assert.equal(statusOf(['FI', 'DE', 'NO'], ['GB']), 'lost');
  const s0 = { count: 0, best: 0, lastWin: null };
  const s1 = applyResult(s0, '2026-12-06', true);
  const s2 = applyResult(s1, '2026-12-07', true);
  assert.deepEqual(s2, { count: 2, best: 2, lastWin: '2026-12-07' });
  assert.deepEqual(applyResult(s2, '2026-12-07', true), s2);
  assert.deepEqual(applyResult(s2, '2026-12-09', true), { count: 1, best: 2, lastWin: '2026-12-09' });
  assert.equal(applyResult(s2, '2026-12-08', false).count, 0);
  assert.deepEqual(parseSave('not json').streak, s0);
  assert.equal(parseSave(JSON.stringify({ day: { date: '2026-12-06', guesses: ['GB', 3] }, streak: { count: 2 } })).day?.guesses.length, 1);
});

test('share text is spoiler-free', () => {
  const text = shareText('2026-12-06', ['FI', 'GB'], ['GB', 'PT'], 'GB');
  assert.match(text, /Where in Europe\? 6 Dec 2026/);
  assert.match(text, /Found in 2 tries/);
  assert.ok(!/Finland|United Kingdom|Portugal|Sondae|Pop|English/.test(text));
  const lost = shareText('2026-12-06', ['FI', 'DE', 'NO'], ['GB'], 'GB');
  assert.match(lost, /Not this time/);
  assert.equal([...lost.matchAll(/\u{1F7E7}/gu)].length, 3);
});
