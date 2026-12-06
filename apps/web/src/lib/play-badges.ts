import { hash32, MAX_TRIES } from './play';

/**
 * Result badges for /play.
 *
 * ALL of the wording lives in BADGES below. `line` is the sentence shown above
 * the badge, `title` is the badge name (also the SVG alt text and the share text).
 * Edit a line here and nothing else needs to change. The artwork is
 * /play-badges/<id>.svg (public/play-badges).
 */

export type BadgeTier = 'first' | 'second' | 'third' | 'miss' | 'streak';

export type Badge = {
  id: string;
  title: string;
  tier: BadgeTier;
  line: string;
  /** Streak badges only: the streak length in days that unlocks the badge. */
  days?: number;
};

export const BADGES: readonly Badge[] = [
  // Won on the 1st try
  { id: 'headliner', title: 'Headliner', tier: 'first', line: 'You are a Headliner' },
  { id: 'encore', title: 'Encore!', tier: 'first', line: 'You got an Encore!' },
  { id: 'perfect-pitch', title: 'Perfect Pitch', tier: 'first', line: 'You got Perfect Pitch' },
  { id: 'front-row-believer', title: 'Front Row Believer', tier: 'first', line: 'You are a Front Row Believer' },
  // Won on the 2nd try
  { id: 'worship-leader', title: 'Worship Leader', tier: 'second', line: 'You are a Worship Leader' },
  { id: 'tour-manager', title: 'Tour Manager', tier: 'second', line: 'You are a Tour Manager' },
  { id: 'backstage-pass', title: 'Backstage Pass', tier: 'second', line: 'You got a Backstage Pass' },
  // Won on the 3rd try
  { id: 'saved-by-the-bridge', title: 'Saved by the Bridge', tier: 'third', line: 'You are Saved by the Bridge' },
  { id: 'last-call-hallelujah', title: 'Last Call Hallelujah', tier: 'third', line: 'You got the Last Call Hallelujah' },
  { id: 'just-in-time-for-the-chorus', title: 'Just in Time for the Chorus', tier: 'third', line: 'You are Just in Time for the Chorus' },
  // Missed all three
  { id: 'still-on-the-road', title: 'Still on the Road', tier: 'miss', line: 'You are Still on the Road' },
  { id: 'lost-in-transit', title: 'Lost in Transit', tier: 'miss', line: 'You are Lost in Transit' },
  { id: 'rehearsal-day', title: 'Rehearsal Day', tier: 'miss', line: 'You got a Rehearsal Day' },
  // Streak milestones, in days
  { id: 'faithful-fan', title: 'Faithful Fan', tier: 'streak', line: 'You are a Faithful Fan', days: 3 },
  { id: 'roadie-of-the-week', title: 'Roadie of the Week', tier: 'streak', line: 'You are a Roadie of the Week', days: 7 },
  { id: 'euro-tour-legend', title: 'Euro Tour Legend', tier: 'streak', line: 'You are a Euro Tour Legend', days: 30 },
];

export function badgeUrl(badge: Badge): string {
  return `/play-badges/${badge.id}.svg`;
}

/** Which tier a finished game falls in: win on try 1, 2 or 3, or a loss. */
export function resultTier(won: boolean, tries: number): Exclude<BadgeTier, 'streak'> {
  if (!won) return 'miss';
  if (tries <= 1) return 'first';
  if (tries === 2) return 'second';
  return 'third';
}

/**
 * The badge for a finished game: one title from the tier, fixed by the date, so
 * a refresh shows the same title and every player of the same result gets the
 * same one on a given day.
 */
export function pickBadge(date: string, won: boolean, tries: number): Badge {
  const tier = resultTier(won, Math.min(Math.max(tries, 1), MAX_TRIES));
  const pool = BADGES.filter((b) => b.tier === tier);
  return pool[hash32(`${date}|badge|${tier}`) % pool.length]!;
}

/** The highest streak badge reached (3, 7 or 30 days), if any. */
export function streakBadge(streakDays: number): Badge | undefined {
  return BADGES.filter((b) => b.tier === 'streak' && (b.days ?? Infinity) <= streakDays)
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0))[0];
}
