# Medialog

![The dashboard](public/dashboard.webp)

# Running it

Node 22 or newer, pnpm 9 and Docker.

```sh
cp .env.example .env
docker compose up -d
pnpm install
pnpm prisma db push && pnpm prisma generate
pnpm cli populate:languages && pnpm cli populate:countries
pnpm dev
```

# Credits

## TMDB

This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

## JustWatch

All data related to Watch Providers for Movies and Series are provided by JustWatch
