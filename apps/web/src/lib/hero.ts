import type { LicensedImage, SpotlightView } from './types';

export const HERO_FALLBACK_HEADLINE = ["Discover", "Europe's sound"] as const;
export const HERO_FALLBACK_CTA = 'Explore artists';
export const HERO_COUNTRIES_HREF = '/countries/';
export const SPOTLIGHT_KICKER_FALLBACK = 'Artist spotlight';
export const SPOTLIGHT_CTA_FALLBACK = 'Read more';
export const SPOTLIGHT_SECONDARY_CTA_FALLBACK = 'Explore Christian music from Europe';

export type HeroView =
  | {
      mode: 'spotlight';
      kicker: string;
      kickerHref: string;
      dateLabel: string;
      headline: string;
      intro?: string;
      ctaLabel: string;
      ctaHref: string;
      ctaExternal: boolean;
      secondaryCtaLabel: string;
      secondaryCtaHref: string;
      secondaryCtaExternal: boolean;
      countries: string[];
      countryCodes: string[];
      genres: string[];
      image?: LicensedImage;
      artistName: string;
    }
  | {
      mode: 'fallback';
      headlineLines: readonly [string, string];
      ctaLabel: string;
      ctaHref: string;
    };

function cleanLabels(values: string[] | undefined): string[] {
  return (values ?? []).map((value) => value.trim()).filter(Boolean);
}

/** ISO code for a Sanity country ref such as country-pt or country-gb. UK maps to GB. */
export function isoFromCountryRef(id?: string | null, isoCode?: string | null): string | undefined {
  const fromIso = isoCode?.trim().toUpperCase();
  if (fromIso === 'UK') return 'GB';
  if (fromIso && /^[A-Z]{2}$/.test(fromIso)) return fromIso;
  const match = id?.trim().toLowerCase().match(/^country-([a-z]{2})$/);
  if (!match) return undefined;
  return match[1] === 'uk' ? 'GB' : match[1].toUpperCase();
}

const SITE_HOSTS = new Set(['christianmusiceurope.com', 'www.christianmusiceurope.com']);

/** Keep a relative site path or an http(s) URL. Anything else falls back. */
export function spotlightCtaHref(value: string | undefined, fallback: string): string {
  const href = value?.trim();
  if (!href) return fallback;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const url = new URL(href);
    if (url.protocol === 'http:' || url.protocol === 'https:') return href;
  } catch {
    return fallback;
  }
  return fallback;
}

/** Absolute links to another host open in a new tab. Site paths stay in the same tab. */
export function isExternalCtaHref(href: string): boolean {
  if (href.startsWith('/')) return false;
  try {
    return !SITE_HOSTS.has(new URL(href).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function cleanCodes(values: string[] | undefined): string[] {
  return [
    ...new Set(
      (values ?? [])
        .map((value) => value.trim().toUpperCase())
        .map((value) => (value === 'UK' ? 'GB' : value))
        .filter((value) => /^[A-Z]{2}$/.test(value)),
    ),
  ];
}

/** Homepage hero content from the current Artist Spotlight, or the Discover fallback. */
export function heroFromSpotlight(spotlight: SpotlightView | undefined): HeroView {
  const artistName = spotlight?.artistName?.trim();
  const artistSlug = spotlight?.artistSlug?.trim();
  if (!spotlight || !artistName || !artistSlug) {
    return {
      mode: 'fallback',
      headlineLines: HERO_FALLBACK_HEADLINE,
      ctaLabel: HERO_FALLBACK_CTA,
      ctaHref: HERO_COUNTRIES_HREF,
    };
  }

  const artistHref = `/artists/${artistSlug}/`;
  return {
    mode: 'spotlight',
    kicker: spotlight.kicker?.trim() || SPOTLIGHT_KICKER_FALLBACK,
    kickerHref: artistHref,
    dateLabel: spotlight.heroDateLabel,
    headline: spotlight.headline?.trim() || artistName,
    intro: spotlight.intro?.trim() || undefined,
    ctaLabel: spotlight.ctaLabel?.trim() || SPOTLIGHT_CTA_FALLBACK,
    ctaHref: spotlightCtaHref(spotlight.ctaUrl, artistHref),
    ctaExternal: isExternalCtaHref(spotlightCtaHref(spotlight.ctaUrl, artistHref)),
    secondaryCtaLabel: spotlight.secondaryCtaLabel?.trim() || SPOTLIGHT_SECONDARY_CTA_FALLBACK,
    secondaryCtaHref: spotlightCtaHref(spotlight.secondaryCtaUrl, HERO_COUNTRIES_HREF),
    secondaryCtaExternal: isExternalCtaHref(spotlightCtaHref(spotlight.secondaryCtaUrl, HERO_COUNTRIES_HREF)),
    countries: cleanLabels(spotlight.countries),
    countryCodes: cleanCodes(spotlight.countryCodes),
    genres: cleanLabels(spotlight.genres),
    image: spotlight.image,
    artistName,
  };
}
