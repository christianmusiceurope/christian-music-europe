import { defineQuery } from 'groq';
import { imageForSquare, presentPortableText } from './images';
import { contentSource, LICENSED_IMAGE_FIELDS, sanityClient } from './sanity';
import { mapSocialPost, type RawSocialPost } from './social';
import type { LicensedImage, PortableTextBlock, RelatedArtistCard, SocialPostCard } from './types';

/**
 * Country pages (/countries/[slug]). European editorial scope only: countries
 * outside Europe exist in Sanity as origin data and never get a public page.
 *
 * Artists: every artist with any countryAssociations entry for the country
 * (origin, formed in, based in, ...), the same rule as the /countries map.
 * Social posts: the union of posts that reference the country in `countries`
 * and posts tagged to one of those artists, newest first, up to 8. One filter,
 * so a post matching both ways appears once.
 */

export const COUNTRY_POST_LIMIT = 8;

export const COUNTRY_SLUGS_QUERY = defineQuery(/* groq */ `
  *[_type == "country" && europeanEditorialScope == true && defined(slug.current) && defined(isoCode)]{ "slug": slug.current }
`);

export const COUNTRY_BY_SLUG_QUERY = defineQuery(/* groq */ `
  *[_type == "country" && europeanEditorialScope == true && slug.current == $slug][0]{
    _id,
    name,
    "slug": slug.current,
    isoCode,
    flag{ alt, "url": asset->url },
    description,
    "artists": *[_type == "artist" && defined(slug.current) && ^._id in countryAssociations[].country._ref] | order(name asc){
      _id,
      name,
      "slug": slug.current,
      "genres": genres[]->name,
      image{${LICENSED_IMAGE_FIELDS}}
    },
    "socialPosts": *[
      _type == "socialPost" &&
      defined(url) &&
      defined(postedAt) &&
      (^._id in countries[]._ref || ^._id in artists[]->countryAssociations[].country._ref)
    ] | order(postedAt desc)[0...${COUNTRY_POST_LIMIT}]{
      _id,
      platform,
      url,
      postedAt,
      captionExcerpt,
      spotlight,
      coverImage{
        alt,
        "url": asset->url
      }
    }
  }
`);

type RawCountryPage = {
  _id?: string;
  name?: string;
  slug?: string;
  isoCode?: string;
  flag?: { alt?: string; url?: string } | null;
  description?: PortableTextBlock[] | null;
  artists?: Array<{ _id?: string; name?: string; slug?: string; genres?: Array<string | null> | null; image?: LicensedImage | null } | null> | null;
  socialPosts?: Array<RawSocialPost | null> | null;
};

export type CountryPageData = {
  id: string;
  name: string;
  slug: string;
  isoCode: string;
  flag?: { url: string; alt: string };
  description: PortableTextBlock[];
  artists: RelatedArtistCard[];
  socialPosts: SocialPostCard[];
};

function asArray<T>(value: T[] | null | undefined): NonNullable<T>[] {
  return Array.isArray(value) ? (value.filter((item) => item != null) as NonNullable<T>[]) : [];
}

/** Round flag crop from the Sanity CDN, like the map badge. */
function flagUrl(url: string | undefined, size: number): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'cdn.sanity.io') return undefined;
    parsed.searchParams.set('w', String(size));
    parsed.searchParams.set('h', String(size));
    parsed.searchParams.set('fit', 'crop');
    parsed.searchParams.set('fm', 'png');
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export async function getCountrySlugs(): Promise<string[]> {
  if (contentSource === 'fixture') return [];
  const rows = await sanityClient.fetch<Array<{ slug?: string }> | null>(COUNTRY_SLUGS_QUERY);
  if (!Array.isArray(rows)) {
    throw new Error('Sanity did not return a list of European countries. Check that project rg6onak7, dataset production, is publicly readable.');
  }
  return rows.flatMap((row) => (row?.slug ? [row.slug] : []));
}

export async function getCountry(slug: string): Promise<CountryPageData | null> {
  if (contentSource === 'fixture') return null;
  const doc = await sanityClient.fetch<RawCountryPage | null>(COUNTRY_BY_SLUG_QUERY, { slug });
  if (!doc?._id || !doc.name || !doc.slug || !doc.isoCode) return null;
  const flag = flagUrl(doc.flag?.url, 192);
  return {
    id: doc._id,
    name: doc.name,
    slug: doc.slug,
    isoCode: doc.isoCode.toUpperCase(),
    flag: flag ? { url: flag, alt: doc.flag?.alt || `Flag of ${doc.name}` } : undefined,
    description: presentPortableText(doc.description),
    artists: asArray(doc.artists).flatMap((artist) => {
      if (!artist._id || !artist.name) return [];
      return [
        {
          id: artist._id,
          name: artist.name,
          slug: artist.slug,
          genres: asArray(artist.genres),
          image: imageForSquare(artist.image),
        },
      ];
    }),
    socialPosts: asArray(doc.socialPosts).flatMap((post) => {
      const mapped = mapSocialPost(post);
      return mapped ? [mapped] : [];
    }),
  };
}
