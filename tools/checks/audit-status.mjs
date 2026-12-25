// Counts the rows of docs/AUDIT.md by decision and status. Exits with 1 when something marked "build" isn't built.
import fs from 'node:fs';
const rows = fs.readFileSync('docs/AUDIT.md', 'utf8').split('\n').filter(l => /^\| ([A-Z]\d+|#\d+) \|/.test(l)).map(l => l.split(/(?<!\\)\|/).slice(1, -1).map(c => c.trim()));
const counts = {}, open = [], ids = new Set();
for (const r of rows) {
  const [decision, status] = r.slice(-2);
  if (ids.has(r[0])) { console.log('twice:', r[0]); process.exitCode = 1; }
  ids.add(r[0]);
  const kind = decision.split(/[ :]/)[0];
  counts[kind] ??= {}; counts[kind][status] = (counts[kind][status] ?? 0) + 1;
  if (kind === 'build' && !/^(built|live)$/.test(status)) open.push(r[0]);
}
console.log(rows.length, 'rows'); console.table(counts);
console.log(`marked "build" and not built: ${open.length}`, open.join(' '));
if (open.length) process.exitCode = 1;
