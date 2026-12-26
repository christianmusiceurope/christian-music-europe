import type { SpotlightView } from './types';

export type HeroTapes = {
  countries: string[];
  genres: string[];
};

export const HERO_KICKER_FALLBACK = "Europe's underground, turned up";

export type HeroStickers = {
  kicker: string;
  kickerHref?: string;
  countries: string[];
  genres: string[];
};

function cleanLabels(values: string[] | undefined): string[] {
  return (values ?? []).map((value) => value.trim()).filter(Boolean);
}

/**
 * Hero stickers follow the current Artist Spotlight.
 * Missing spotlight fields keep the previous catalogue sticker text.
 */
export function heroStickersFromSpotlight(
  spotlight: SpotlightView | undefined,
  fallback: HeroTapes,
): HeroStickers {
  const artistName = spotlight?.artistName?.trim();
  const artistSlug = spotlight?.artistSlug?.trim();
  const countries = cleanLabels(spotlight?.countries);
  const genres = cleanLabels(spotlight?.genres);

  return {
    kicker: artistName && artistSlug ? `Artist spotlight: ${artistName}` : HERO_KICKER_FALLBACK,
    kickerHref: artistName && artistSlug ? `/artists/${artistSlug}/` : undefined,
    countries: countries.length > 0 ? countries : fallback.countries,
    genres: genres.length > 0 ? genres : fallback.genres,
  };
}
