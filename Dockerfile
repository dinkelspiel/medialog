# Medialog in three stages: what it is built with stays out of the image that runs.
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@9.1.0
WORKDIR /usr/src/app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Which version this is, for the sidebar: docker compose build --build-arg GIT_SHA=$(git rev-parse --short HEAD)
ARG GIT_SHA=""
# These two end up in the page: where "Send feedback" goes. Nothing secret is needed to build.
ARG NEXT_PUBLIC_FEEDBACK_REPO=medialog
ARG NEXT_PUBLIC_FEEDBACK_REPO_OWNER=dinkelspiel
ENV NEXT_PUBLIC_VERSION=$GIT_SHA NEXT_PUBLIC_FEEDBACK_REPO=$NEXT_PUBLIC_FEEDBACK_REPO NEXT_PUBLIC_FEEDBACK_REPO_OWNER=$NEXT_PUBLIC_FEEDBACK_REPO_OWNER
RUN pnpm exec prisma generate && pnpm build && rm -rf .next/cache && pnpm prune --prod

FROM base
COPY --from=build --chown=node:node /usr/src/app ./
# Pictures it has made smaller are kept here. Mount a volume on it to keep them over an update.
RUN mkdir -p .next/cache && chown node:node .next .next/cache
USER node
EXPOSE 3000
# An env_file may say NODE_ENV=development, which must not reach the server.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["env", "NODE_ENV=production", "node_modules/.bin/next", "start", "--port", "3000"]
