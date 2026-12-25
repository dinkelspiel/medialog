import 'dotenv/config';

export const PORT = 3299;
/** In front of it, as in front of the live site: a proxy that forbids frames. */
export const PROXY_PORT = 3298;
/** Where TMDB and Open Library would be. */
export const SOURCES_PORT = 3296;

/** What Medialog is started with: the servers of this machine, and nothing of the data on them. */
export const serverEnv = (): Record<string, string> => {
  const host = process.env.DATABASE_HOST || '127.0.0.1';
  const user = process.env.DATABASE_USER || 'root';
  const pass = process.env.DATABASE_PASS || 'prisma';
  return {
    DATABASE_HOST: host,
    DATABASE_USER: user,
    DATABASE_PASS: pass,
    DATABASE_NAME: 'medialog_e2e',
    DATABASE_URL: `mysql://${user}:${encodeURIComponent(pass)}@${host}:3306/medialog_e2e`,
    MEILISEARCH_URL: process.env.MEILISEARCH_URL || 'http://127.0.0.1:7700',
    MEILISEARCH_MASTER_KEY: process.env.MEILISEARCH_MASTER_KEY || '',
    MEILISEARCH_INDEX: 'entries_e2e',
    TMDB_ACCESS_TOKEN: 'none',
    TMDB_URL: `http://127.0.0.1:${SOURCES_PORT}`,
    OPEN_LIBRARY_URL: `http://127.0.0.1:${SOURCES_PORT}`,
  };
};

export const oauthClient = { id: 'ml_e2e', secret: 'e2e-secret', redirect: 'http://127.0.0.1:3297/callback' };
