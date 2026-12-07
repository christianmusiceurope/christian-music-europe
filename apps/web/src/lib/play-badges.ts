import { hash32 } from './play';

/**
 * Result badges for /play, earned by the day's score (artists found out of ten).
 *
 *   perfect  10/10                Perfect Pitch
 *   top      8 or 9 found         Headliner, Encore! or Front Row Believer
 *   mid      5 to 7 found         the six "made it" titles
 *   low      fewer than 5 found   Still on the Road, Lost in Transit or Rehearsal Day
 *   streak   3, 7 or 30 days      Faithful Fan, Roadie of the Week, Euro Tour Legend
 *
 * One title in a tier is picked by the date, so it never changes on refresh.
 *
 * ALL of the wording lives in BADGES below. `line` is the sentence shown above
 * the badge, `title` is the badge name (also the SVG alt text and the share text).
 * Edit a line here and nothing else needs to change. The artwork is
 * /play-badges/<id>.svg (public/play-badges).
 */

export type BadgeTier = 'perfect' | 'top' | 'mid' | 'low' | 'streak';

export type Badge = {
  id: string;
  title: string;
  tier: BadgeTier;
  line: string;
  /** Streak badges only: the streak length in days that unlocks the badge. */
  days?: number;
};

export const BADGES: readonly Badge[] = [
  // 10/10 only
  { id: 'perfect-pitch', title: 'Perfect Pitch', tier: 'perfect', line: 'You got Perfect Pitch' },
  // 8 or 9 found
  { id: 'headliner', title: 'Headliner', tier: 'top', line: 'You are a Headliner' },
  { id: 'encore', title: 'Encore!', tier: 'top', line: 'You got an Encore!' },
  { id: 'front-row-believer', title: 'Front Row Believer', tier: 'top', line: 'You are a Front Row Believer' },
  // 5 to 7 found
  { id: 'worship-leader', title: 'Worship Leader', tier: 'mid', line: 'You are a Worship Leader' },
  { id: 'tour-manager', title: 'Tour Manager', tier: 'mid', line: 'You are a Tour Manager' },
  { id: 'backstage-pass', title: 'Backstage Pass', tier: 'mid', line: 'You got a Backstage Pass' },
  { id: 'saved-by-the-bridge', title: 'Saved by the Bridge', tier: 'mid', line: 'You are Saved by the Bridge' },
  { id: 'last-call-hallelujah', title: 'Last Call Hallelujah', tier: 'mid', line: 'You got the Last Call Hallelujah' },
  { id: 'just-in-time-for-the-chorus', title: 'Just in Time for the Chorus', tier: 'mid', line: 'You are Just in Time for the Chorus' },
  // Fewer than 5 found
  { id: 'still-on-the-road', title: 'Still on the Road', tier: 'low', line: 'You are Still on the Road' },
  { id: 'lost-in-transit', title: 'Lost in Transit', tier: 'low', line: 'You are Lost in Transit' },
  { id: 'rehearsal-day', title: 'Rehearsal Day', tier: 'low', line: 'You got a Rehearsal Day' },
  // Streak milestones, in days
  { id: 'faithful-fan', title: 'Faithful Fan', tier: 'streak', line: 'You are a Faithful Fan', days: 3 },
  { id: 'roadie-of-the-week', title: 'Roadie of the Week', tier: 'streak', line: 'You are a Roadie of the Week', days: 7 },
  { id: 'euro-tour-legend', title: 'Euro Tour Legend', tier: 'streak', line: 'You are a Euro Tour Legend', days: 30 },
];

export function badgeUrl(badge: Badge): string {
  return `/play-badges/${badge.id}.svg`;
}

/** Which tier a finished round falls in. Thresholds are shares of the round, so a short round scales. */
export function resultTier(score: number, total: number): Exclude<BadgeTier, 'streak'> {
  if (total <= 0 || score <= 0) return 'low';
  if (score >= total) return 'perfect';
  const share = score / total;
  if (share >= 0.8) return 'top';
  if (share >= 0.5) return 'mid';
  return 'low';
}

/**
 * The badge for a finished round. Perfect Pitch is only ever 10/10. Other tiers
 * pick one title by the date, so a refresh shows the same title and everyone in
 * the same tier gets the same one on a given day.
 */
export function pickBadge(date: string, score: number, total: number): Badge {
  const tier = resultTier(score, total);
  const pool = BADGES.filter((b) => b.tier === tier);
  return pool[hash32(`${date}|badge|${tier}`) % pool.length]!;
}

/** The highest streak badge reached (3, 7 or 30 days), if any. */
export function streakBadge(streakDays: number): Badge | undefined {
  return BADGES.filter((b) => b.tier === 'streak' && (b.days ?? Infinity) <= streakDays)
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];
}
