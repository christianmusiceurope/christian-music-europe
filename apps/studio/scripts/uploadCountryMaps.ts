/**
 * Upload the generated dot maps (apps/web/scripts/country-maps) to Sanity and
 * set `dotMap` on each European-scope country. Dry run by default: it only
 * lists what it would do. Needs the `dotMap` field deployed in Studio first.
 *
 *   npx tsx scripts/uploadCountryMaps.ts /tmp/country-maps            # dry run
 *   npx tsx scripts/uploadCountryMaps.ts /tmp/country-maps --write    # uploads and patches
 *
 * --write needs SANITY_API_WRITE_TOKEN in the environment (or .env, never
 * committed). Targets project rg6onak7, dataset production. Files are matched
 * by country slug: <dir>/<slug>.png. Published countries are patched in place,
 * and an existing draft gets the same value so publishing it does not undo it.
 * Safe to run again: countries whose dotMap already has the same file name and
 * size are skipped.
 */
import {createClient} from '@sanity/client'
import {existsSync, readFileSync, statSync} from 'node:fs'
import {basename, resolve} from 'node:path'
import {loadStudioEnv} from './loadEnv'

loadStudioEnv()

const args = process.argv.slice(2)
const dir = resolve(args.find((a) => !a.startsWith('--')) ?? '/tmp/country-maps')
const write = args.includes('--write')
const projectId = process.env.SANITY_STUDIO_PROJECT_ID || 'rg6onak7'
const dataset = 'production'
const token = process.env.SANITY_API_WRITE_TOKEN

if (write && !token) {
  console.error('Set SANITY_API_WRITE_TOKEN to use --write.')
  process.exit(1)
}

const client = createClient({projectId, dataset, apiVersion: '2026-10-25', useCdn: false, token, perspective: 'raw'})

type Country = {
  _id: string
  name: string
  slug?: string
  dotMap?: {asset?: {originalFilename?: string; size?: number}}
}

async function main() {
  const countries = await client.fetch<Country[]>(
    `*[_type == "country" && europeanEditorialScope == true && !(_id in path("drafts.**"))] | order(name asc){
      _id, name, "slug": slug.current,
      dotMap{ asset->{ originalFilename, size } }
    }`,
  )
  console.log(`${countries.length} European countries. ${write ? 'WRITE mode.' : 'Dry run, nothing is written.'}`)
  for (const country of countries) {
    const file = resolve(dir, `${country.slug}.png`)
    if (!country.slug || !existsSync(file)) {
      console.log(`  skip ${country.name}: no file ${file}`)
      continue
    }
    const filename = `dot-map-${country.slug}.png`
    const size = statSync(file).size
    if (country.dotMap?.asset?.originalFilename === filename && country.dotMap.asset.size === size) {
      console.log(`  same ${country.name}: already set`)
      continue
    }
    const alt = `Map of Europe in dots with ${country.name} marked in orange`
    if (!write) {
      console.log(`  would set ${country._id}.dotMap from ${basename(file)} (${size} bytes)`)
      continue
    }
    const asset = await client.assets.upload('image', readFileSync(file), {filename, contentType: 'image/png'})
    const value = {_type: 'image', asset: {_type: 'reference', _ref: asset._id}, alt}
    const draftId = `drafts.${country._id}`
    const tx = client.transaction().patch(country._id, (p) => p.set({dotMap: value}))
    const draft = await client.getDocument(draftId)
    if (draft) tx.patch(draftId, (p) => p.set({dotMap: value}))
    await tx.commit()
    console.log(`  set ${country._id}.dotMap -> ${asset._id}${draft ? ' (and draft)' : ''}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
