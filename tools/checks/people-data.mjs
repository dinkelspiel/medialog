// What an upgrade did to what people put in, column by column. Prints counts, never the values.
//   node tools/checks/people-data.mjs save before.json       before the upgrade
//   node tools/checks/people-data.mjs compare before.json    after it
// The database is that of DATABASE_HOST, _USER, _PASS and _NAME.
import fs from 'node:fs';
import mariadb from 'mariadb';

const [command, file] = process.argv.slice(2);
const TABLES = [
  'User', 'UserSetting', 'UserEntry', 'UserActivity', 'UserFollow', 'UserList', 'UserListEntry', 'UserListChallengeTimed',
  'UserListPoll', 'UserListPollVote', 'Session', 'UserForgotPassword', 'OAuthClient', 'OAuthAuthorizationCode', 'OAuthToken', 'OAuthEmbedTicket',
];
const db = await mariadb.createConnection({
  host: process.env.DATABASE_HOST, user: process.env.DATABASE_USER, password: process.env.DATABASE_PASS, database: process.env.DATABASE_NAME,
  allowPublicKeyRetrieval: true, dateStrings: true, bigIntAsNumber: true,
});
const read = async () => {
  const data = {};
  for (const table of TABLES) data[table] = Object.fromEntries((await db.query(`SELECT * FROM \`${table}\``)).map(row => [row.id, row]));
  return JSON.parse(JSON.stringify(data));
};

if (command === 'save') {
  const data = await read();
  fs.writeFileSync(file, JSON.stringify(data), { mode: 0o600 });
  console.log(Object.entries(data).map(([table, rows]) => `${table} ${Object.keys(rows).length}`).join(', '));
} else {
  const before = JSON.parse(fs.readFileSync(file, 'utf8')), after = await read();
  const changes = [], rows = [];
  for (const table of TABLES) {
    const [old, now] = [before[table], after[table]];
    const columns = Object.keys(Object.values(old)[0] ?? {});
    const added = Object.keys(Object.values(now)[0] ?? {}).filter(c => columns.length && !columns.includes(c));
    const gone = Object.keys(old).filter(id => !now[id]).length;
    let differing = 0;
    for (const column of columns) {
      const ids = Object.keys(old).filter(id => now[id] && JSON.stringify(old[id][column]) !== JSON.stringify(now[id][column]));
      differing += ids.length;
      if (!ids.length) continue;
      const kinds = {};
      for (const id of ids) {
        const kind = `${JSON.stringify(old[id][column]).slice(0, 12)} → ${JSON.stringify(now[id][column])?.slice(0, 12)}`;
        kinds[column === 'rating' ? kind : 'other'] = (kinds[column === 'rating' ? kind : 'other'] ?? 0) + 1;
      }
      changes.push({ value: `${table}.${column}`, rows: ids.length, how: Object.entries(kinds).map(([k, n]) => `${k} (${n})`).join(', ') });
    }
    rows.push({ table, before: Object.keys(old).length, after: Object.keys(now).length, gone, 'columns compared': columns.length, 'values that differ': differing, 'new columns': added.join(' ') });
  }
  console.table(rows);
  console.log('Existing values that differ:');
  console.table(changes);
  const unexpected = changes.filter(c => c.value !== 'UserEntry.rating' || c.how.replace(/ \(\d+\)/, '') !== '0 → null');
  console.log(unexpected.length || rows.some(r => r.gone) ? 'NOT AS EXPECTED' : 'Nothing is gone, and only ratings of 0 became empty.');
  process.exitCode = unexpected.length || rows.some(r => r.gone) ? 1 : 0;
}
await db.end();
