import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import mariadb from 'mariadb';
import { serverEnv, SOURCES_PORT } from './environment';

/** An empty database with the schema of today, and the titles in e2e/seed.ts. */
const setup = async () => {
  const env = serverEnv();
  const connection = await mariadb.createConnection({ host: env.DATABASE_HOST, user: env.DATABASE_USER, password: env.DATABASE_PASS, allowPublicKeyRetrieval: true });
  await connection.query('DROP DATABASE IF EXISTS medialog_e2e');
  await connection.query('CREATE DATABASE medialog_e2e');
  await connection.end();
  const run = (file: string, args: string[]) => execFileSync(`node_modules/.bin/${file}`, args, { env: { ...process.env, ...env }, stdio: 'pipe' });
  run('prisma', ['db', 'push', '--url', env.DATABASE_URL!]);
  run('tsx', ['e2e/seed.ts']);

  // TMDB and Open Library, which know nothing here.
  const sources = createServer((_, answer) => answer.setHeader('content-type', 'application/json').end('{"results":[],"docs":[]}'));
  await new Promise<void>(done => sources.listen(SOURCES_PORT, done));
  return () => void sources.close();
};

export default setup;
