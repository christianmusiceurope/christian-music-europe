/**
 * Suggest socialPost.countries from a caption's hashtags. Read only: prints
 * country document ids, writes nothing.
 *
 *   npx tsx scripts/matchCountryHashtags.ts "caption text with #Serbia #Suomi"
 *
 * Rules (data/country-hashtags.json): ignoring case, accents, spaces and
 * punctuation, a hashtag must equal a European-scope country name or one of
 * its short aliases (native name, demonym). Partial matches such as
 * #SlovakRap or #Finlandia do not count. Review the result before saving.
 */
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

type Entry = {iso: string; name: string; aliases: string[]}

export function normaliseTag(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

export function loadCountryHashtags(): Map<string, Entry> {
  const file = resolve(import.meta.dirname, '../data/country-hashtags.json')
  const data = JSON.parse(readFileSync(file, 'utf8')) as {countries: Entry[]}
  const byTag = new Map<string, Entry>()
  for (const entry of data.countries) {
    for (const tag of [entry.name, ...entry.aliases]) byTag.set(normaliseTag(tag), entry)
  }
  return byTag
}

export function matchCountryHashtags(caption: string, byTag = loadCountryHashtags()) {
  const matches = new Map<string, {id: string; name: string; hashtags: string[]}>()
  for (const [, raw] of caption.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const entry = byTag.get(normaliseTag(raw))
    if (!entry) continue
    const id = `country-${entry.iso.toLowerCase()}`
    const hit = matches.get(id) ?? {id, name: entry.name, hashtags: []}
    hit.hashtags.push(`#${raw}`)
    matches.set(id, hit)
  }
  return [...matches.values()]
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const caption = process.argv.slice(2).join(' ')
  if (!caption.trim()) {
    console.error('Usage: npx tsx scripts/matchCountryHashtags.ts "caption text"')
    process.exit(1)
  }
  const result = matchCountryHashtags(caption)
  console.log(result.length ? JSON.stringify(result, null, 2) : 'No country hashtags found.')
}
