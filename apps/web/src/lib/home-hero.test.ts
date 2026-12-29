import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HERO_FALLBACK_CTA, HERO_FALLBACK_HEADLINE, heroFromSpotlight, isoFromCountryRef } from './hero.ts';
import type { SpotlightView } from './types.ts';

const sondae: SpotlightView = {
  startDateLabel: '11 Nov 2026',
  heroDateLabel: '11 NOV 2026',
  kicker: 'Artist spotlight',
  headline: 'Sondae',
  intro: 'Sondae is a Portugal-born, Brighton-based Christian solo artist.',
  ctaLabel: 'Read more',
  secondaryCtaLabel: 'Explore Christian music from Europe',
  artistName: 'Sondae',
  artistSlug: 'sondae',
  countries: ['Portugal', 'United Kingdom'],
  countryCodes: ['PT', 'GB'],
  genres: ['R&B', 'Pop'],
};

test('hero uses the current spotlight copy, date, countries, and genres', () => {
  assert.deepEqual(heroFromSpotlight(sondae), {
    mode: 'spotlight',
    kicker: 'Artist spotlight',
    kickerHref: '/artists/sondae/',
    dateLabel: '11 NOV 2026',
    headline: 'Sondae',
    intro: sondae.intro,
    ctaLabel: 'Read more',
    ctaHref: '/artists/sondae/',
    secondaryCtaLabel: 'Explore Christian music from Europe',
    secondaryCtaHref: '/countries/',
    countries: ['Portugal', 'United Kingdom'],
    countryCodes: ['PT', 'GB'],
    genres: ['R&B', 'Pop'],
    image: undefined,
    artistName: 'Sondae',
  });
});

test('hero falls back to Discover strips when there is no spotlight', () => {
  assert.deepEqual(heroFromSpotlight(undefined), {
    mode: 'fallback',
    headlineLines: HERO_FALLBACK_HEADLINE,
    ctaLabel: HERO_FALLBACK_CTA,
    ctaHref: '/countries/',
  });
});

test('hero keeps custom spotlight labels and maps UK to GB', () => {
  const hero = heroFromSpotlight({
    ...sondae,
    kicker: 'Now playing',
    headline: 'Brighton soul',
    ctaLabel: 'Meet Sondae',
    secondaryCtaLabel: 'See every country',
    countryCodes: ['pt', 'UK'],
  });
  assert.equal(hero.mode, 'spotlight');
  if (hero.mode !== 'spotlight') return;
  assert.equal(hero.kicker, 'Now playing');
  assert.equal(hero.headline, 'Brighton soul');
  assert.equal(hero.ctaLabel, 'Meet Sondae');
  assert.equal(hero.secondaryCtaLabel, 'See every country');
  assert.deepEqual(hero.countryCodes, ['PT', 'GB']);
});

test('country refs resolve to ISO codes used by the Europe dot grid', () => {
  assert.equal(isoFromCountryRef('country-pt', 'PT'), 'PT');
  assert.equal(isoFromCountryRef('country-gb', undefined), 'GB');
  assert.equal(isoFromCountryRef('country-uk', 'UK'), 'GB');
});
