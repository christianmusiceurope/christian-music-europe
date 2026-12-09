# Web

Astro frontend for Christian Music Europe. Run `npm run dev:web` from the repository root. Setup notes live in the root README.

## Content source

Artist and catalogue-backed article pages read from Sanity unless you opt into the local fixture. The switch is `PUBLIC_CME_DATA_SOURCE`:

- unset or `sanity` (default): GROQ queries in `src/lib/sanity.ts` read project `rg6onak7`, dataset `production`. Published documents only, unless `SANITY_API_READ_TOKEN` is present in the server environment. That token must not use the `PUBLIC_` prefix and must not be committed. With a token, the client uses the drafts perspective. Every published artist with a slug gets a page, except `inclusionStatus` `out_of_scope`: those artists are kept in Sanity so their European events can be listed, and they have no page.
- `fixture`: offline opt-in, no network call. `/artists/lin-d` is rendered from `src/fixtures/lin-d-proposal.json` plus the approved studio portrait metadata. Genre names are resolved with `src/fixtures/genres.json`. The Sweden association is resolved from the proposal's `country-se` reference. The fixture also includes one development event, LIN D at Get Focused 2026, badged Development. Use this for offline dev and tests.

Copy `apps/web/.env.example` to `apps/web/.env` for local values. The example project id is public. Do not put secrets in `PUBLIC_` variables.

`/articles/placeholder-interview` is the approved article template. Placeholder badges mark example copy. They are not catalogue records.

The homepage (`src/pages/index.astro`, data in `src/lib/home.ts`) uses published Sanity documents only, in this order: Artist Spotlight (current by `startDate`), New releases (same window and sort as artist pages, 6 max), Live in Europe (upcoming non-cancelled events, festival events grouped, 6 rows max), From our channels (latest 4 social posts), the country map, and Latest articles (6 max). Each block hides when empty. Header, menu, tab bar and footer links are filtered with `getHomeSections()` so they only point at blocks that render. Search and Submit your music are hidden until they work.

Photos are rendered only when `rightsStatus` is `cleared`, unless `PUBLIC_CME_ALLOW_PENDING_IMAGES=true` on a dev or preview build. That flag also shows `restricted` photos and adds a Permission pending label. Production builds ignore the flag. A published artist with no photo, biography, releases, or events still builds: those sections use empty states.

`npm run typecheck --workspace=web` runs `astro check`. `npm run build:web` from the repository root builds the site.

## Europe dot map (`/countries`)

`src/pages/countries/index.astro` renders the dot-matrix map from `src/lib/map.ts`.

- The grid is `src/data/europe-dots.json`, generated from Natural Earth admin-1 boundaries by `scripts/europe-dots/build_grid.py` (instructions at the top of that script). Only European countries have dots. Regenerate it only when the grid design changes; the Natural Earth source files are not committed.
- Artists mode: published artists other than `out_of_scope`, country level only, from `countryAssociations` whose country has `europeanEditorialScope == true`. Dots stay grey (countries with artists a shade lighter) and each country with artists gets the same orange count marker as Releases mode, showing its number of published artists (an artist linked to two countries counts in both). The selected country's dots turn purple (#7B2FF7), in Releases mode too. Each dot has an invisible full-cell hit area, so clicks between dots still select the country (or, in Events mode, the nearest event city in that country). Vatican City has no dots, so its artists show under Italy.
- Events mode: published, upcoming, non-cancelled events, placed on the dot nearest the venue. The venue `location` geopoint is used when set; otherwise the city is looked up in `src/data/venue-cities.json` (key `ISO:city`). Events that cannot be placed are listed under the map but get no dot, and the build logs a `[map]` warning. Drafts are never shown, even with a drafts token.
- Releases mode: published `release` documents whose primary artist is not `out_of_scope`, counted per country of their primary and additional artists (European editorial scope only, once per country; multi-country artists count in each). A release is new when its `releaseDate` is within the last 30 days (default) or 90 days, today included; future dates are not counted. Dots stay grey and each country with new releases gets one orange (#FF6A00) marker with the count in charcoal, sized in three tiers (1 to 2, 3 to 5, 6 or more). Markers sit at the country's visual centre: the pole of inaccessibility of the largest connected block of its dots (so mainland France, Norway, Croatia, Greece, not islands or Svalbard), stored as `centres` in `europe-dots.json`. The build fetches the last 120 days and the browser applies the 30 or 90 day window, so the site needs a rebuild to pick up new releases. Rows link to the primary artist page until release pages exist. An `out_of_scope` collaborator can still be named on the row, and that name does not link to an artist page. Cover art shows only when cleared, otherwise a placeholder.
- The same component runs on the homepage (`<EuropeDotMap showLists={false} ... />`) without the lists; there the country button links to `/countries?country=XX` (keeping the mode). Only `/countries` passes `deepLink`, so only it reads URL parameters.
- Country badge in the panel: the country's Sanity `flag` image (square, cropped to a circle) when set, otherwise the orange ISO code badge.
- URL parameters for sharing and testing: `?mode=events`, `?mode=releases`, `?range=all` (events), `?range=90` (releases), `?country=FI`.

## Daily game (`/play`)

"Where in Europe?" lives at `/play`, under the Discover tab, with entry cards on the homepage map section and on `/countries`.

- Data: `src/lib/play-data.ts` reads published artists that have a European country association and are not `out_of_scope` (read only). The pool ships in the page as an obfuscated blob (`src/lib/play.ts`), so the HTML, title and meta never contain an artist name. This keeps casual players from spoilers. It is not security: someone who reads the script can decode it.
- The daily artist is picked in the browser from the `Europe/Helsinki` date (`pickDaily`). Every player sees the same artist. Adding or removing artists can change which artist a future date picks.
- Clues: the name as letter tiles first, then three chip groups in a row, each with a small lowercase label above it ("is a" for type, "plays" for genres, "sings in" for languages). A group is omitted when it is missing or the language is instrumental. Letter tiles: 1 letter visible for names up to 5 letters (2 for longer), the rest empty orange boxes. After the first miss about half the letters show, after the second one more. Earlier letters stay visible. Timing constants sit next to `nameTiles` in `src/lib/play.ts`. Each miss also adds a distance and compass hint, measured capital to capital toward the artist's primary European country (for example "About 1,400 km southwest of Stockholm"). Any linked European country still counts as a correct guess. The result screen explains the link.
- State is stored in the browser only (`localStorage` key `cme-play-v1`): today's guesses and the win streak.
- Photo: only a `cleared` photo with a credit is shown, on the result screen.
- Tests: `npx tsx --test apps/web/src/lib/*.test.ts` from the repository root.

## Analytics

`PUBLIC_CF_WEB_ANALYTICS_TOKEN` adds the Cloudflare Web Analytics beacon to every page. Unset means no script. The token is public, not a secret. The game also dispatches `cme:analytics` DOM events (`play_start`, `play_guess`, `play_finish`, `play_share`, `play_open_artist`) that a later Plausible script can listen to. Nothing listens yet.
