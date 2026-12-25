import { execFileSync } from 'node:child_process';
import mariadb from 'mariadb';

/**
 * Tests run against a real MySQL, in a database of their own that is emptied and brought to the schema first. Only its
 * server comes from the environment: DATABASE_HOST, DATABASE_USER and DATABASE_PASS, or root:prisma on this machine.
 */
export const TEST_DATABASE = process.env.TEST_DATABASE ?? 'medialog_test';

export default async function setup() {
  // It is dropped below, so it can't be a real one.
  if (!/^medialog_test\w*$/.test(TEST_DATABASE)) throw new Error('TEST_DATABASE has to begin with medialog_test');
  const host = (process.env.DATABASE_HOST ||= '127.0.0.1');
  const user = (process.env.DATABASE_USER ||= 'root');
  const password = (process.env.DATABASE_PASS ||= 'prisma');
  process.env.DATABASE_NAME = TEST_DATABASE;
  const url = `mysql://${user}:${encodeURIComponent(password)}@${host}:3306/${TEST_DATABASE}`;
  // Whatever the tests of a page or a route reach for, it isn't a real service.
  process.env.DATABASE_URL = url;
  process.env.TMDB_ACCESS_TOKEN = 'test';
  process.env.MEILISEARCH_URL = 'http://127.0.0.1:1';
  process.env.MEILISEARCH_MASTER_KEY = 'test';

  let connection;
  try {
    connection = await mariadb.createConnection({ host, user, password, allowPublicKeyRetrieval: true, connectTimeout: 5000 });
  } catch (error) {
    throw new Error(
      `The tests need a MySQL server at ${host}:3306. Start one with: docker run -d -p 3306:3306 -e MYSQL_ROOT_PASSWORD=prisma mysql:8.4`,
      { cause: error }
    );
  }
  await connection.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE}`);
  await connection.query(`CREATE DATABASE ${TEST_DATABASE}`);
  await connection.end();
  execFileSync('node_modules/.bin/prisma', ['db', 'push', '--url', url], { stdio: 'pipe' });
}
