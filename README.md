# Medialog

# Connecting apps (OAuth2)

Other apps (for example [Lilin](https://github.com/Tjabooo/lilin)) can connect to a Medialog account with OAuth2's
authorization code grant (PKCE `S256` supported) and then read the library, keep watch progress in sync, save ratings
and notes, and show Medialog's own entry editor in an iframe.

## Applying the schema

The OAuth tables (`OAuthClient`, `OAuthAuthorizationCode`, `OAuthToken`, `OAuthEmbedTicket`) are in
`prisma/schema.prisma`, and so is `User.appearance` (light, dark or system), which every signed-in request reads:
apply the schema before you deploy. This project has no migration files: apply schema changes with

```sh
pnpm prisma db push      # uses DATABASE_URL
pnpm prisma generate     # prisma/generated is a build artifact
```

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

Every call needs `Authorization: Bearer <access_token>`. Films and series only (no books). A series is one entry per
TMDB season. Entries look like:

```json
{ "userEntryId": 1, "entryId": 1, "type": "movie", "tmdbId": 603, "season": null, "title": "The Matrix",
  "posterPath": "…", "backdropPath": "…", "length": 136, "status": "watching", "progress": 12,
  "rating": null, "notes": "", "watchedAt": null, "updatedAt": "2026-12-01T21:32:48.521Z" }
```

`length` and `progress` are minutes for a film and episodes for a season; `rating` is 0–100. When someone has
rewatched a title (several user entries), the newest counts.

| Endpoint | |
| --- | --- |
| `GET /api/v1/me` | `{ id, username, theme, ratingStyle, url }` |
| `GET /api/v1/library` | `{ entries: [entry] }` |
| `GET /api/v1/entry?type=movie\|tv&tmdbId=N&season=S` | `{ entry }` or `{ entry: null }` |
| `POST /api/v1/entry` | `{ type, tmdbId, season?, status?, progress?, rating?, notes? }`: imports the title from TMDB if Medialog doesn't have it yet (and imports a series again when `progress` is past a season's known episodes), adds it to the library if needed, then changes only what differs, through the same update as Medialog's own editor (activity, watched date, streak). Returns `{ entry }`. |
| `POST /api/v1/embed` | `{ type, tmdbId, season? }` → `{ url }`: a one-time link (2 minutes) to `/embed/user-entry`, Medialog's entry editor for that title, for an iframe. |

Errors are `{ "error": "…" }` with a 4xx/5xx status.

## Embedded editor

`/embed/user-entry?ticket=…` turns the ticket into a 12-hour session of its own (sent as a Bearer token, since
browsers don't send Medialog's cookie inside another site's iframe) and shows the same editor as Medialog's entry
dialog. It tells the page around it what happens with `postMessage`:

- `{ source: "medialog", type: "updated", entry: { status, progress, rating, notes } }`
- `{ source: "medialog", type: "removed" }`
- `{ source: "medialog", type: "close" }` (the close button)

# Credits

## TMDB

This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

## JustWatch

All data related to Watch Providers for Movies and Series are provided by JustWatch
