import { defineQuery } from 'groq';
import grid from '../data/europe-dots.json';
import { imageIsUsable } from './images';
import { artistTypeLabel } from './labels';
import { encodePool, type PlayArtist, type PlayCountry, type PlayGeo } from './play';
import { contentSource, LISTED_ARTIST, sanityClient } from './sanity';
import type { LicensedImage } from './types';

/**
 * Build-time data for /play. Published documents only, even when a drafts
 * token is configured. A country counts only when it is in Sanity with
 * europeanEditorialScope true and has dots on the Europe map.
 */

const publishedClient = sanityClient.withConfig({ perspective: 'published' });

const PLAY_COUNTRIES_QUERY = defineQuery(/* groq */ `
  *[_type == "country" && europeanEditorialScope == true && defined(isoCode)] | order(name asc){
    name,
    isoCode
  }
`);

const PLAY_ARTISTS_QUERY = defineQuery(/* groq */ `
  *[_type == "artist" && defined(slug.current) && defined(name) && ${LISTED_ARTIST}] | order(slug.current asc){
    name,
    "slug": slug.current,
    artistType,
    languages,
    spotifyArtistId,
    "genres": genres[]->name,
    "associations": countryAssociations[]{
      relationshipType,
      primary,
      "country": country->{ name, isoCode, europeanEditorialScope }
    },
    "image": image{ rightsStatus, credit, "url": asset->url }
  }
`);

type RawCountry = { name?: string; isoCode?: string };
type RawArtist = {
  name?: string;
  slug?: string;
  artistType?: string;
  languages?: string[] | null;
  spotifyArtistId?: string | null;
  genres?: Array<string | null> | null;
  associations?: Array<{
    relationshipType?: string;
    primary?: boolean;
    country?: { name?: string; isoCode?: string; europeanEditorialScope?: boolean } | null;
  } | null> | null;
  image?: LicensedImage | null;
};

/** Vatican City has no dots of its own; the map draws it with Italy. */
const MAP_ALIAS: Record<string, string> = { VA: 'IT' };
const dotCodes = new Set(Object.keys(grid.dots));

/** Photo for the reveal: width cap only, keeps the original crop. */
function playPhotoUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'cdn.sanity.io') return url;
    parsed.searchParams.set('w', '1200');
    parsed.searchParams.set('auto', 'format');
    parsed.searchParams.set('q', '80');
    return parsed.toString();
  } catch {
    return url;
  }
}

export type PlayData = {
  /** Obfuscated artist pool, see encodePool. */
  blob: string;
  /** Countries the player can pick: European scope with dots on the map. */
  countries: Array<{ code: string; name: string }>;
  geo: PlayGeo;
  artistCount: number;
};

export async function getPlayData(): Promise<PlayData> {
  const geo: PlayGeo = {
    centres: grid.centres as unknown as PlayGeo['centres'],
    spacingKm: grid.spacingKm,
    projection: grid.projection as PlayGeo['projection'],
  };
  if (contentSource === 'fixture') return { blob: encodePool([]), countries: [], geo, artistCount: 0 };

  const [rawCountries, rawArtists] = await Promise.all([
    publishedClient.fetch<RawCountry[]>(PLAY_COUNTRIES_QUERY),
    publishedClient.fetch<RawArtist[]>(PLAY_ARTISTS_QUERY),
  ]);

  const countries = (rawCountries ?? [])
    .map((c) => ({ code: c.isoCode?.toUpperCase() ?? '', name: c.name ?? '' }))
    .filter((c) => c.code && c.name && dotCodes.has(c.code));

  const pool: PlayArtist[] = [];
  for (const a of rawArtists ?? []) {
    if (!a.name || !a.slug || !a.artistType) continue;
    const seen = new Set<string>();
    const associated: PlayCountry[] = [];
    for (const assoc of a.associations ?? []) {
      const c = assoc?.country;
      const iso = c?.isoCode?.toUpperCase();
      if (!iso || !c?.name || !c.europeanEditorialScope) continue;
      const code = MAP_ALIAS[iso] ?? iso;
      if (!dotCodes.has(code) || seen.has(code)) continue;
      seen.add(code);
      associated.push({ code, name: c.name, rel: assoc?.relationshipType ?? 'other', primary: assoc?.primary === true });
    }
    if (!associated.length) continue;
    associated.sort((x, y) => Number(y.primary) - Number(x.primary));

    const genres = (a.genres ?? []).filter((g): g is string => typeof g === 'string' && g.length > 0);
    const languages = (a.languages ?? []).filter((l) => typeof l === 'string' && l.length > 0);

    // Cleared photos only, and only with a recorded credit. Never invent one.
    const image = a.image;
    const photo =
      imageIsUsable(image) && image.credit?.trim()
        ? { url: playPhotoUrl(image.url), credit: image.credit.trim() }
        : undefined;

    pool.push({
      slug: a.slug,
      name: a.name,
      type: artistTypeLabel(a.artistType),
      genres,
      languages,
      countries: associated,
      ...(photo ? { photo } : {}),
      ...(a.spotifyArtistId && /^[A-Za-z0-9]+$/.test(a.spotifyArtistId) ? { spotify: a.spotifyArtistId } : {}),
    });
  }

  return { blob: encodePool(pool), countries, geo, artistCount: pool.length };
}
