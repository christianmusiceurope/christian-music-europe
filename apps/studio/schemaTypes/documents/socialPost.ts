import {ShareIcon} from '@sanity/icons/Share'
import {defineField, defineType} from 'sanity'

export const SOCIAL_PLATFORMS = [
  {title: 'Instagram', value: 'instagram'},
  {title: 'TikTok', value: 'tiktok'},
  {title: 'X', value: 'x'},
  {title: 'YouTube', value: 'youtube'},
  {title: 'Facebook', value: 'facebook'},
] as const

export const socialPost = defineType({
  name: 'socialPost',
  title: 'Social Post',
  type: 'document',
  icon: ShareIcon,
  validation: (rule) =>
    rule.custom((doc) => {
      const artists = (doc?.artists as unknown[] | undefined) ?? []
      const countries = (doc?.countries as unknown[] | undefined) ?? []
      return artists.length > 0 || countries.length > 0
        ? true
        : 'Add at least one artist or one country, so the post has a page to appear on.'
    }),
  fields: [
    defineField({
      name: 'platform',
      title: 'Platform',
      type: 'string',
      options: {list: [...SOCIAL_PLATFORMS], layout: 'radio'},
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'url',
      title: 'Post URL',
      type: 'url',
      description: 'Link to the public post on the platform.',
      validation: (rule) => rule.required().uri({scheme: ['http', 'https']}),
    }),
    defineField({
      name: 'artists',
      title: 'Artists',
      type: 'array',
      of: [{type: 'reference', to: [{type: 'artist'}]}],
      description:
        'Optional. Artists tagged or featured in this post. The post appears on those artist pages. A post needs at least one artist or one country.',
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'countries',
      title: 'Countries',
      type: 'array',
      of: [{type: 'reference', to: [{type: 'country'}]}],
      description:
        'Optional. Countries this post is about, usually from a country hashtag in the caption (for example #Serbia, #Suomi or #Finnish). The post appears on those country pages. Posts also appear on the country pages of their artists automatically, so only add countries the artists do not already cover. A post needs at least one artist or one country.',
      validation: (rule) => rule.unique(),
    }),
    defineField({
      name: 'postedAt',
      title: 'Posted at',
      type: 'datetime',
      description: 'When the post went live on the platform.',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: 'captionExcerpt',
      title: 'Caption',
      type: 'text',
      rows: 8,
      description:
        'Full post caption from Instagram, TikTok, or the other platform. Cards on the site show a short preview.',
    }),
    defineField({
      name: 'coverImage',
      title: 'Cover image',
      type: 'image',
      options: {hotspot: true},
      fields: [
        defineField({
          name: 'alt',
          title: 'Alt text',
          type: 'string',
          description: 'Short description of the image, for someone who cannot see it.',
          validation: (rule) =>
            rule.custom((alt, context) => {
              const parent = context.parent as {asset?: unknown} | undefined
              if (parent?.asset && !String(alt ?? '').trim()) {
                return 'Add alt text for the cover image.'
              }
              return true
            }),
        }),
      ],
    }),
    defineField({
      name: 'spotlight',
      title: 'Use as spotlight related post',
      type: 'boolean',
      description:
        'When the current Artist Spotlight for this artist has no related post URL, the newest post marked here is used as the related post. If none is marked, the newest post for that artist is used.',
      initialValue: false,
    }),
  ],
  orderings: [
    {
      title: 'Posted date, newest first',
      name: 'postedAtDesc',
      by: [{field: 'postedAt', direction: 'desc'}],
    },
    {
      title: 'Platform',
      name: 'platformAsc',
      by: [
        {field: 'platform', direction: 'asc'},
        {field: 'postedAt', direction: 'desc'},
      ],
    },
  ],
  preview: {
    select: {
      caption: 'captionExcerpt',
      platform: 'platform',
      postedAt: 'postedAt',
      media: 'coverImage',
      artist: 'artists.0.name',
      country: 'countries.0.name',
    },
    prepare({caption, platform, postedAt, media, artist, country}) {
      const platformLabel =
        SOCIAL_PLATFORMS.find((item) => item.value === platform)?.title ||
        platform ||
        'Social Post'
      const when = postedAt ? String(postedAt).slice(0, 10) : undefined
      return {
        title: String(caption ?? '').trim() || platformLabel,
        subtitle: [platformLabel, when, artist || country].filter(Boolean).join(' · '),
        media,
      }
    },
  },
})
