// What a Medialog site gives to a visitor who isn't signed in. Prints counts only, never the values.
//   node tools/checks/leaks.mjs [https://medialog.keii.dev]
// Exits with 1 when a password hash, an email address, a stack trace or a reset link gets out.
const base = (process.argv[2] ?? 'https://medialog.keii.dev').replace(/\/$/, '');
const HASH = /\$2[abxy]\$\d\d\$[./A-Za-z0-9]{53}/g;
// The icon and asset names in Next's output look like addresses (name@2x.png), and Medialog's own contact isn't a leak.
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const STACK = /\\?"stack\\?"\s*:|\bat (?:async )?[\w.$<>]+ \((?:file|webpack|\/)[^)]*:\d+:\d+\)/g;
const text = async path => {
  const res = await fetch(base + path, { redirect: 'manual', headers: { 'user-agent': 'leak-check' } });
  return { status: res.status, body: await res.text() };
};
const trpc = (path, json) =>
  text(`/api/trpc/${path}?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json } }))}`);
const rows = [];
const add = (name, { status, body }) => {
  const emails = new Set((body.match(EMAIL) ?? []).filter(e => !/\.(png|svg|jpg|ico|js|css|webp)$/i.test(e)));
  const row = {
    response: name, status, kB: Math.round(body.length / 1024),
    hashes: new Set(body.match(HASH) ?? []).size, emails: emails.size, stacks: (body.match(STACK) ?? []).length,
  };
  rows.push(row);
  return row;
};
const categories = ['Book', 'Movie', 'Series'];
const feed = await trpc('community.getFeed', { categories, cursor: null });
add('trpc community.getFeed', feed);
add('page /community/feed', await text('/community/feed'));
const activity = JSON.parse(feed.body)[0]?.result?.data?.json?.activity ?? [];
const people = [...new Map(activity.map(a => [a.user.username, a.user.id]))].slice(0, 5);
const page = { limit: 60, cursor: 0, filterStatus: 'all', filterCategories: categories, filterTitle: '', filterStyle: 'updated', filterRatingRange: [0, 100] };
for (const [i, [username, userId]] of people.entries()) {
  const n = `(person ${i + 1})`;
  add(`page /@… ${n}`, await text(`/@${username}`));
  add(`page /@…/watchlist ${n}`, await text(`/@${username}/watchlist`));
  add(`trpc dashboard.getUserByUsername ${n}`, await trpc('dashboard.getUserByUsername', { username }));
  add(`trpc social.follows ${n}`, await trpc('social.follows', { userId, kind: 'followers' }));
  add(`trpc dashboard.getEntriesByUsername ${n}`, await trpc('dashboard.getEntriesByUsername', { username, ...page }));
  add(`trpc dashboard.getByUsername ${n}`, await trpc('dashboard.getByUsername', { username }));
  add(`trpc community.getUserActivity ${n}`, await trpc('community.getUserActivity', { userId, categories, cursor: null }));
}
const entryId = activity[0]?.entry?.id;
if (entryId) add('trpc entries.getEntryPage', await trpc('entries.getEntryPage', { entryId }));
const reset = await text('/auth/forgot-password');
const resetRow = add('page /auth/forgot-password without an id', reset);
resetRow.form = /forgotPasswordId|name="confirmPassword"/.test(reset.body) ? 1 : 0;
add('trpc protected procedure, signed out', await trpc('settings.getMediaTypeFilters', null));
add('trpc invalid input', await trpc('community.getFeed', { categories: 5 }));
add('trpc unknown procedure', await trpc('nope.nope', null));
// Anyone may start an import: checked with input that no procedure accepts, so nothing is written.
const imp = await fetch(`${base}/api/trpc/import.movie`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"json":{"tmdbId":"x"}}' });
const impBody = await imp.text();
add('trpc import.movie, signed out', { status: imp.status, body: impBody });
console.table(rows);
const sum = k => rows.reduce((n, r) => n + (r[k] ?? 0), 0);
const total = { site: base, people: people.length, 'password hashes': sum('hashes'), 'email addresses': sum('emails'), 'stack traces': sum('stacks'), 'reset forms shown': sum('form'), 'imports open to anyone': imp.status === 401 ? 0 : 1 };
console.log(JSON.stringify(total));
process.exit(sum('hashes') + sum('emails') + sum('stacks') + sum('form') + total['imports open to anyone'] ? 1 : 0);
