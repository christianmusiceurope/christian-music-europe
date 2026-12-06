import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BADGES, pickBadge, resultTier, streakBadge } from './play-badges';
import { shareText } from './play';
import { existsSync, readFileSync } from 'node:fs';

test('there are 16 badges, with unique ids and the exact titles', () => {
  assert.equal(BADGES.length, 16);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, 16);
  assert.deepEqual(
    BADGES.map((b) => b.title),
    [
      'Headliner', 'Encore!', 'Perfect Pitch', 'Front Row Believer',
      'Worship Leader', 'Tour Manager', 'Backstage Pass',
      'Saved by the Bridge', 'Last Call Hallelujah', 'Just in Time for the Chorus',
      'Still on the Road', 'Lost in Transit', 'Rehearsal Day',
      'Faithful Fan', 'Roadie of the Week', 'Euro Tour Legend',
    ],
  );
});

test('every badge has an SVG, a line that ends with its title, and no em-dash', () => {
  for (const b of BADGES) {
    const file = new URL(`../../public/play-badges/${b.id}.svg`, import.meta.url);
    assert.ok(existsSync(file), `${b.id}.svg exists`);
    const svg = readFileSync(file, 'utf8');
    assert.ok(!/gradient|<image|\u2014/i.test(svg), `${b.id}.svg is flat vector, no em-dash`);
    assert.ok(/^You (are|got) /.test(b.line), b.line);
    assert.ok(b.line.endsWith(b.title), `${b.line} ends with ${b.title}`);
    assert.ok(!/\u2014/.test(b.line + b.title));
  }
});

test('wording follows the approved articles', () => {
  const line = (id: string) => BADGES.find((b) => b.id === id)!.line;
  assert.equal(line('headliner'), 'You are a Headliner');
  assert.equal(line('worship-leader'), 'You are a Worship Leader');
  assert.equal(line('tour-manager'), 'You are a Tour Manager');
  assert.equal(line('front-row-believer'), 'You are a Front Row Believer');
  assert.equal(line('roadie-of-the-week'), 'You are a Roadie of the Week');
  assert.equal(line('euro-tour-legend'), 'You are a Euro Tour Legend');
  assert.equal(line('faithful-fan'), 'You are a Faithful Fan');
  assert.equal(line('still-on-the-road'), 'You are Still on the Road');
  assert.equal(line('lost-in-transit'), 'You are Lost in Transit');
  assert.equal(line('just-in-time-for-the-chorus'), 'You are Just in Time for the Chorus');
  assert.equal(line('saved-by-the-bridge'), 'You are Saved by the Bridge');
  assert.equal(line('perfect-pitch'), 'You got Perfect Pitch');
  assert.equal(line('backstage-pass'), 'You got a Backstage Pass');
  assert.equal(line('encore'), 'You got an Encore!');
  assert.equal(line('last-call-hallelujah'), 'You got the Last Call Hallelujah');
  assert.equal(line('rehearsal-day'), 'You got a Rehearsal Day');
});

test('result tier follows tries and loss', () => {
  assert.equal(resultTier(true, 1), 'first');
  assert.equal(resultTier(true, 2), 'second');
  assert.equal(resultTier(true, 3), 'third');
  assert.equal(resultTier(false, 3), 'miss');
});

test('badge pick is deterministic per day, stays in tier, and varies across days', () => {
  for (const [won, tries, tier] of [[true, 1, 'first'], [true, 2, 'second'], [true, 3, 'third'], [false, 3, 'miss']] as const) {
    const seen = new Set<string>();
    for (let d = 1; d <= 28; d += 1) {
      const date = `2026-12-${String(d).padStart(2, '0')}`;
      const a = pickBadge(date, won, tries);
      assert.equal(a.id, pickBadge(date, won, tries).id);
      assert.equal(a.tier, tier);
      seen.add(a.id);
    }
    const size = BADGES.filter((b) => b.tier === tier).length;
    assert.equal(seen.size, size, `${tier}: every title comes up over four weeks`);
  }
});

test('streak badge is the highest milestone reached', () => {
  assert.equal(streakBadge(0), undefined);
  assert.equal(streakBadge(2), undefined);
  assert.equal(streakBadge(3)?.id, 'faithful-fan');
  assert.equal(streakBadge(6)?.id, 'faithful-fan');
  assert.equal(streakBadge(7)?.id, 'roadie-of-the-week');
  assert.equal(streakBadge(29)?.id, 'roadie-of-the-week');
  assert.equal(streakBadge(30)?.id, 'euro-tour-legend');
  assert.equal(streakBadge(120)?.id, 'euro-tour-legend');
});

test('share text carries the title and stays spoiler-free', () => {
  const win = shareText('2026-12-07', ['FI'], ['FI'], 'FI', 'Headliner');
  assert.match(win, /Found in 1 try\. Headliner$/);
  const lost = shareText('2026-12-07', ['SE', 'DK', 'NO'], ['FI'], 'FI', 'Lost in Transit');
  assert.match(lost, /Not this time\. Lost in Transit$/);
  assert.ok(!/\u2014/.test(win + lost));
  assert.match(shareText('2026-12-07', ['FI'], ['FI'], 'FI'), /Found in 1 try$/);
});
