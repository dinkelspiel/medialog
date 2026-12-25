// How long the main pages and queries take: the median of ten runs each, after three to warm up. Needs a production
// build (next start), a session token and Chrome.
//   node tools/checks/timing.mjs http://localhost:3200 <session token> <username> <list id> <entry id> out.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
const [base, token, username, listId, entryId, out] = process.argv.slice(2);
const require = createRequire(process.env.PLAYWRIGHT_FROM ? `${process.env.PLAYWRIGHT_FROM}/x.js` : import.meta.url);
const { chromium } = require('playwright-core');
const RUNS = 10, WARM = 3;
const median = list => { const s = [...list].sort((a, b) => a - b); return (s[4] + s[5]) / 2; };
const cookie = `mlSessionToken=${token}; mlSessionHttpOnly=1`;
const results = {};
const time = async (name, run) => {
  const times = []; let kB;
  for (let i = 0; i < WARM + RUNS; i++) { const t = performance.now(); const size = await run(); if (i >= WARM) times.push(performance.now() - t); kB = size; }
  results[name] = { ms: Math.round(median(times) * 10) / 10, ...(kB !== undefined && { kB: Math.round(kB / 102.4) / 10 }) };
  console.log(name.padEnd(46), String(results[name].ms).padStart(8), 'ms', kB !== undefined ? `${results[name].kB} kB` : '');
};
const get = (path, headers = { cookie }) => async () => {
  const res = await fetch(base + path, { headers }); const body = await res.arrayBuffer();
  if (!res.ok) throw new Error(`${res.status} ${path}`); return body.byteLength;
};
const query = (path, json) => get(`/api/trpc/${path}?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: { json } }))}`);
const categories = ['Book', 'Movie', 'Series'];
const library = { limit: 60, cursor: 0, filterStatus: 'all', filterCategories: categories, filterTitle: '', filterStyle: 'rating-desc', filterRatingRange: [0, 100] };
const discover = { query: '', categories, libraryStatus: 'all', ratingRange: [0, 100], cursor: 0, limit: 60 };

const pages = { '/': '/', dashboard: '/dashboard', discover: '/discover', community: '/community/feed', profile: `/@${username}`, library: `/@${username}/watchlist`, list: `/@${username}/lists/${listId}` };
for (const [name, path] of Object.entries(pages)) await time(`server: ${name}`, get(path));
await time('server: profile, signed out', get(pages.profile, {}));
for (const [name, path, input] of [
  ['library', 'dashboard.getEntries', library], ['library, search', 'dashboard.getEntries', { ...library, filterTitle: 'the' }],
  ['discover A–Z', 'entries.discover', { ...discover, sort: 'az' }], ['discover by rating', 'entries.discover', { ...discover, sort: 'rating' }],
  ['search', 'entries.search', { query: 'the', limit: 10, categories }], ['entry', 'entries.getEntryPage', { entryId: Number(entryId) }],
  ['feed', 'community.getFeed', { categories, cursor: null }], ['trending', 'community.getTrending', { categories }],
  ['activity', 'community.getUserActivity', { userId: 1, categories, cursor: null }],
]) await time(`query: ${name}`, query(path, input)).catch(e => console.log(name, e.message));

// What someone waits for: from opening the address until the page's own content is on the screen.
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome-stable' });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await context.addCookies([{ name: 'mlSessionToken', value: token, url: base }, { name: 'mlSessionHttpOnly', value: '1', url: base }]);
const content = { '/': 'h1', community: 'main time, time', default: '[data-slot=poster]' };
for (const [name, path] of Object.entries(pages)) {
  if (name === '/') continue;
  const page = await context.newPage(); let bytes = 0;
  const cdp = await context.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
  await time(`browser: ${name}, content visible`, async () => {
    await page.goto(base + path, { waitUntil: 'commit' });
    await page.locator(content[name] ?? content.default).first().waitFor({ state: 'visible' });
  });
  cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); bytes = 0;
  await page.goto(base + path, { waitUntil: 'networkidle' });
  results[`weight: ${name}, first visit`] = { kB: Math.round(bytes / 1024) }; console.log(`weight: ${name}, first visit`.padEnd(46), Math.round(bytes / 1024), 'kB');
  await page.close();
}
await browser.close();
if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1) + '\n');
