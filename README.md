# Medialog

A site where people log and rate the films, series and books they watch and read, follow each other and keep lists.
Next.js, tRPC, Prisma with MySQL, and Meilisearch. `DESIGN.md` says how it looks, `docs/AUDIT.md` why it is the way it is.

# Running it

Node 22 or newer, pnpm 9 and Docker.

```sh
cp .env.example .env          # and fill in the TMDB token and a key for Meilisearch
docker compose up -d          # MySQL and Meilisearch
pnpm install
pnpm prisma db push && pnpm prisma generate
pnpm cli populate:languages && pnpm cli populate:countries
pnpm dev                      # http://localhost:3000
```

| Command | |
| --- | --- |
| `pnpm ts`, `pnpm lint` | types, ESLint |
| `pnpm test` | tests against a MySQL server, in a database of their own (`medialog_test`, emptied every time). The server comes from `DATABASE_HOST`, `DATABASE_USER` and `DATABASE_PASS` |
| `pnpm e2e` | the whole app in Chrome and Firefox, on a desktop and a phone; see `e2e/README.md` |
| `pnpm themes`, `pnpm contrast` | writes the colours of the themes, and checks them |
| `pnpm cli --help` | everything below |
| `pnpm cli reset-link <username>` | a link with which somebody who forgot their password can choose a new one. There is no mail server: send it to them yourself |
| `pnpm cli catalog:refresh` | titles that have no translations, again from TMDB; `--all` for everything |
| `pnpm cli search:index` | fills the search index |

## Where things are

- `server/library`: everything that changes what somebody logged. The editor, API v1 and imports all go through it.
- `server/auth/visibility.ts`: who may see an entry. Every query that shows somebody's entry, or a number made of it,
  starts from `visibleTo(viewer)`.
- `server/catalog`: titles from TMDB and Open Library.
- `server/yearPicture`: two pictures of somebody's year. `card.png` (1200×630) is what chat apps show under the address of the
  page, so that sharing a message with the link is enough; `picture.png` (1080×1350) is for people to share themselves. Both
  only ever have what everyone may see, and ask no other site for a font: `assets/fonts` has the one for Japanese, Chinese
  and Korean. A chat app asks for the card once and remembers it, so the owner's page has it drawn as soon as it opens.
- `server/api/routers`: tRPC. A procedure is `protectedProcedure` unless a visitor may use it; `tests/auth.test.ts` has the
  list of those.

# Deploying

The server builds the image from its checkout. Paste nothing further when a line fails:

```sh
cd /opt/infra/stacks/medialog
git -C apps/medialog pull --ff-only                            # what runs doesn't notice
apps/medialog/tools/backup.sh "$PWD/backups"                   # prints the file it made
docker tag medialog-web:latest medialog-web:before-$(date +%y%m%d)
docker compose build --build-arg GIT_SHA=$(git -C apps/medialog rev-parse --short HEAD) web
```

**When the schema changed** (this project has no migration files), look at what will happen, then do it. The old version
keeps running meanwhile:

```sh
new() { docker compose run --rm --no-deps -T web "$@"; }      # a command in the new image
new env | cut -d= -f1 | grep -E 'DATABASE|MEILI|TMDB'         # names only: _URL, _HOST, _USER, _PASS, _NAME, both, the token
new pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
new pnpm exec prisma db push                                  # stops by itself when data would be lost
```

Then `docker compose up -d --no-deps --no-build web`. The image checks itself (`/api/health`): `docker ps` says *healthy*.

**Going back:** `docker images medialog-web` has the tags; `docker tag medialog-web:before-<day> medialog-web:latest`, then
`docker compose up -d --no-deps --no-build web`. A schema that only gained things doesn't have to go back with it.

## The upgrade of December 2026

Once, with `new` as above, after building the new image and before starting it:

```sh
new pnpm cli upgrade:before      # unique keys, so that the next command has nothing to warn about
new pnpm exec prisma db push     # adds tables, columns and indexes; removes nothing
new pnpm cli upgrade             # ratings of 0 become empty, activity is linked to its entry
docker compose up -d --no-deps --no-build web
new pnpm cli upgrade             # again, for what the old version wrote in between
new pnpm cli catalog:refresh     # names in other languages for titles that were imported without
new pnpm cli search:index
```

## Backups

`tools/backup.sh` dumps the database and keeps the last fourteen; it has the line for cron and how to put one back.

# Connecting apps (OAuth2)

Other apps (for example [Lilin](https://github.com/Tjabooo/lilin)) can connect to a Medialog account with OAuth2's
authorization code grant (PKCE `S256` supported) and then read the library, keep watch progress in sync, save ratings
and notes, and show Medialog's own entry editor in an iframe.

## Registering an app

```sh
pnpm cli oauth:client:create --name Lilin --redirect-uri https://lilin.example.com/api/medialog/callback
pnpm cli oauth:client:list
pnpm cli oauth:client:delete <client_id>   # signs every account out of that app
```

`create` prints the `client_id` and `client_secret` once; only a hash of the secret is stored. Several
`--redirect-uri` values may be given; a request's `redirect_uri` must match one exactly. (`pnpm cli` reads `.env`.)

## Endpoints

There is one scope, `library`, granted implicitly.

| Endpoint | |
| --- | --- |
| `GET /oauth/authorize` | `response_type=code`, `client_id`, `redirect_uri`, `state`, optional `code_challenge` + `code_challenge_method=S256`. Sends people to log in (or sign up) first, then asks them to Allow or Deny. Redirects back with `code` (valid 10 minutes, once) or `error=access_denied`. |
| `POST /api/oauth/token` | Form or JSON body. Client auth with HTTP Basic or `client_id` + `client_secret`. `grant_type=authorization_code` (`code`, `redirect_uri`, `code_verifier` when a challenge was sent) or `grant_type=refresh_token` (rotates both tokens). Returns `{ access_token, token_type: "Bearer", expires_in, refresh_token, scope, user: { id, username } }`. Access tokens last 30 days, refresh tokens a year. |
| `POST /api/oauth/revoke` | `token=<access or refresh token>`, client auth. Always 200. |

## API v1

Every call needs `Authorization: Bearer <access_token>`. The token is good for this API and for nothing else on Medialog.
People see the apps they connected, and disconnect them, under Settings. Films and series only (no books). A series is one entry per
TMDB season. Entries look like:

```json
{ "userEntryId": 1, "entryId": 1, "type": "movie", "tmdbId": 603, "season": null, "title": "The Matrix",
  "posterPath": "…", "backdropPath": "…", "length": 136, "status": "watching", "progress": 12,
  "rating": null, "notes": "", "watchedAt": null, "updatedAt": "2026-12-01T21:32:48.521Z" }
```

`length` and `progress` are minutes for a film and episodes for a season; `rating` is 1–100, or `null` for none (`0` is
taken for none too). When someone has rewatched a title (several user entries), the newest counts: the one they watched or
began last, whenever it was logged.

| Endpoint | |
| --- | --- |
| `GET /api/v1/me` | `{ id, username, theme, ratingStyle, url }` |
| `GET /api/v1/library` | `{ entries: [entry] }` |
| `GET /api/v1/entry?type=movie\|tv&tmdbId=N&season=S` | `{ entry }` or `{ entry: null }` |
| `POST /api/v1/entry` | `{ type, tmdbId, season?, status?, progress?, rating?, notes? }`: imports the title from TMDB if Medialog doesn't have it yet (and imports a series again when `progress` is past a season's known episodes), adds it to the library if needed, then changes only what differs, through the same update as Medialog's own editor (activity, watched date, streak): reaching the last episode completes it, `completed` fills the progress. Progress on something finished leaves it finished, on the day it was. Returns `{ entry }`. |
| `POST /api/v1/embed` | `{ type, tmdbId, season? }` → `{ url }`: a one-time link (2 minutes) to `/embed/user-entry`, Medialog's entry editor for that title, for an iframe. |

Errors are `{ "error": "…" }` with a 4xx/5xx status.

## Embedded editor

`/embed/user-entry?ticket=…` turns the ticket into a 12-hour session of its own (sent as a Bearer token, since
browsers don't send Medialog's cookie inside another site's iframe) and shows the same editor as Medialog's entry
dialog. The session is for that one entry and for putting it on lists, and ends when the app's access does. It tells the page around it what happens with `postMessage`:

- `{ source: "medialog", type: "updated", entry: { status, progress, rating, notes } }`
- `{ source: "medialog", type: "removed" }`: it isn't in the library any more. Of a title they watched more than once,
  removing one time sends `updated` with the one that counts then
- `{ source: "medialog", type: "close" }` (the close button)

# Credits

## TMDB

This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

## Open Library

Books come from Open Library.
