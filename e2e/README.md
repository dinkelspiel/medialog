# The whole app, in real browsers

```sh
pnpm exec playwright install firefox     # once; Chrome is the one you have
pnpm build && pnpm e2e
pnpm e2e --project chrome-390 -g "Continue"
```

It needs the MySQL server and the Meilisearch of `.env`, and makes a database (`medialog_e2e`) and a search index
(`entries_e2e`) of its own, new every time. It starts Medialog itself, on port 3299. Nothing in it reaches TMDB or Open
Library: the titles it logs are made up.
