import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BADGES, pickBadge, resultTier, streakBadge } from './play-badges';
import { existsSync, readFileSync } from 'node:fs';

test('there are 16 badges, with unique ids and the exact titles', () => {
  assert.equal(BADGES.length, 16);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, 16);
  assert.deepEqual(
    BADGES.map((b) => b.title),
    [
      'Perfect Pitch', 'Headliner', 'Encore!', 'Front Row Believer',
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

test('result tier follows the score out of ten', () => {
  assert.equal(resultTier(10, 10), 'perfect');
  assert.equal(resultTier(9, 10), 'top');
  assert.equal(resultTier(8, 10), 'top');
  assert.equal(resultTier(7, 10), 'mid');
  assert.equal(resultTier(5, 10), 'mid');
  assert.equal(resultTier(4, 10), 'low');
  assert.equal(resultTier(0, 10), 'low');
  assert.equal(resultTier(3, 3), 'perfect');
});

test('badge pick: Perfect Pitch only at 10/10, each tier stays in its set, same title all day, every title comes up', () => {
  const allowed: Record<number, string[]> = {
    10: ['perfect-pitch'],
    9: ['headliner', 'encore', 'front-row-believer'],
    8: ['headliner', 'encore', 'front-row-believer'],
    7: ['worship-leader', 'tour-manager', 'backstage-pass', 'saved-by-the-bridge', 'last-call-hallelujah', 'just-in-time-for-the-chorus'],
    5: ['worship-leader', 'tour-manager', 'backstage-pass', 'saved-by-the-bridge', 'last-call-hallelujah', 'just-in-time-for-the-chorus'],
    4: ['still-on-the-road', 'lost-in-transit', 'rehearsal-day'],
    0: ['still-on-the-road', 'lost-in-transit', 'rehearsal-day'],
  };
  for (const [score, ids] of Object.entries(allowed)) {
    const seen = new Set<string>();
    for (let d = 1; d <= 366; d += 1) {
      const date = new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10);
      const badge = pickBadge(date, Number(score), 10);
      assert.equal(badge.id, pickBadge(date, Number(score), 10).id);
      assert.ok(ids.includes(badge.id), `${score}: ${badge.id}`);
      seen.add(badge.id);
    }
    assert.equal(seen.size, ids.length, `${score}: every title comes up over a year`);
  }
  for (const b of BADGES.filter((x) => x.id !== 'perfect-pitch' && x.tier !== 'streak')) {
    for (let score = 0; score < 10; score += 1) assert.notEqual(pickBadge('2026-12-07', score, 10).id, 'perfect-pitch');
    assert.ok(b.line);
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
