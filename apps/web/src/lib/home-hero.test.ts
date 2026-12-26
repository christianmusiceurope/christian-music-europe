import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HERO_KICKER_FALLBACK, heroStickersFromSpotlight } from './hero.ts';
import type { SpotlightView } from './types.ts';

const fallback = {
  countries: ['Germany', 'United Kingdom', 'France', 'Finland'],
  genres: ['Pop', 'Hip Hop', 'Rock'],
};

const sondae: SpotlightView = {
  startDateLabel: '10 Nov 2026',
  headline: 'Sondae',
  artistName: 'Sondae',
  artistSlug: 'sondae',
  countries: ['Portugal', 'United Kingdom'],
  genres: ['R&B', 'Pop'],
};

test('hero stickers use the current spotlight artist, countries, and genres', () => {
  assert.deepEqual(heroStickersFromSpotlight(sondae, fallback), {
    kicker: 'Artist spotlight: Sondae',
    kickerHref: '/artists/sondae/',
    countries: ['Portugal', 'United Kingdom'],
    genres: ['R&B', 'Pop'],
  });
});

test('hero stickers keep the current text when there is no spotlight', () => {
  assert.deepEqual(heroStickersFromSpotlight(undefined, fallback), {
    kicker: HERO_KICKER_FALLBACK,
    kickerHref: undefined,
    countries: fallback.countries,
    genres: fallback.genres,
  });
});

test('hero stickers fall back only for the missing spotlight fields', () => {
  assert.deepEqual(
    heroStickersFromSpotlight({ ...sondae, countries: [], genres: ['  '] }, fallback),
    {
      kicker: 'Artist spotlight: Sondae',
      kickerHref: '/artists/sondae/',
      countries: fallback.countries,
      genres: fallback.genres,
    },
  );
});

test('hero stickers keep a long artist name and every listed country or genre', () => {
  const stickers = heroStickersFromSpotlight(
    {
      ...sondae,
      artistName: 'Collectif Cieux Ouverts',
      artistSlug: 'collectif-cieux-ouverts',
      countries: ['France', 'Belgium', 'Switzerland', 'Canada'],
      genres: ['Worship', 'Gospel', 'Pop', 'Soul'],
    },
    fallback,
  );
  assert.equal(stickers.kicker, 'Artist spotlight: Collectif Cieux Ouverts');
  assert.equal(stickers.countries.join(' / '), 'France / Belgium / Switzerland / Canada');
  assert.equal(stickers.genres.join(' · '), 'Worship · Gospel · Pop · Soul');
});
