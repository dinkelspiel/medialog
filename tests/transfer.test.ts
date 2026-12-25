import { parseCsv, plainText, readFiles, unzip } from '@/app/(app)/import/parse';
import { GET } from '@/app/api/export/route';
import { noonOf } from '@/lib/days';
import type { Row } from '@/server/transfer/rows';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { as, asRequest, follow, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

const answers = new Map<string, unknown>();
const down = new Set<string>();
const asked: string[] = [];

type Api = Awaited<ReturnType<typeof as>>;
let user: TestUser, api: Api;

beforeEach(async () => {
  await wipe();
  user = await makeUser(undefined, { timeZone: 'Europe/Stockholm' });
  api = await as(user);
  answers.clear();
  down.clear();
  asked.length = 0;
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    const path = url.pathname.replace('/3/', '/').slice(1);
    const query = url.searchParams;
    const key = [path, query.get('query') ?? query.get('title') ?? query.get('q'), query.get('year')].filter(v => v !== null).join('|');
    asked.push(key);
    if (down.has(url.hostname)) return new Response('', { status: 400 });
    const answer = answers.get(key);
    if (answer) return Response.json(answer);
    if (path === 'search/movie') return Response.json({ results: [] });
    if (path === 'search.json') return Response.json({ docs: [] });
    return new Response('{}', { status: 404 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const film = (name: string, year: number, data: Parameters<typeof makeEntry>[0] = {}) =>
  makeEntry({ originalTitle: name, releaseDate: new Date(`${year}-06-01`), ...data });

const row = (entry: { foreignId: string }, data: Partial<Row> = {}): Row => ({
  target: { category: 'Movie', foreignId: entry.foreignId }, status: 'completed', day: '2024-03-09', rating: 80, notes: '', ...data,
});

const bring = async (rows: Row[], { by = api, visibility = 'public' as const, source = 'letterboxd' as const } = {}) => {
  const { importId } = await by.transfer.start({ source });
  const outcomes = await by.transfer.commit({ importId, visibility, rows });
  return { importId, outcomes };
};

const entriesOf = (who: TestUser) => prisma.userEntry.findMany({ where: { userId: who.id }, orderBy: { id: 'asc' } });

const HEAD = 'Date,Name,Year,Letterboxd URI';
const csv = (name: string, head: string, ...lines: string[]) => ({ name, text: [head, ...lines].join('\r\n') });

describe('reading the files', () => {
  it('quotes, line breaks inside them, a byte order mark and empty lines', () => {
    expect(parseCsv('\uFEFFa,b,c\r\n"1,5","say ""yes""","two\nlines"\r\n\r\n,,x\n')).toEqual([
      ['a', 'b', 'c'],
      ['1,5', 'say "yes"', 'two\nlines'],
      ['', '', 'x'],
    ]);
  });

  it('finds columns by name, in any order', () => {
    const parsed = readFiles([
      csv('diary.csv', 'Watched Date,Rating,Year,Name,Date,Letterboxd URI,Tags,Rewatch', '2024-01-02,3.5,1999,"Film, the",2024-05-05,u,,'),
    ]);
    expect(parsed.titles).toMatchObject([{ title: 'Film, the', year: 1999 }]);
    expect(parsed.rows).toMatchObject([{ day: '2024-01-02', rating: 70, status: 'completed' }]);
  });

  it('puts the five files of Letterboxd together', () => {
    const parsed = readFiles([
      csv('watchlist.csv', HEAD, '2024-01-01,Later,2001,a', '2024-01-01,Twice,2000,b'),
      csv('watched.csv', HEAD, '2024-01-01,Twice,2000,b', '2024-01-01,Rated,2002,c', '2024-01-01,Only Seen,2003,d'),
      csv('ratings.csv', `${HEAD},Rating`, '2024-01-01,Twice,2000,b,5', '2024-01-01,Rated,2002,c,0.5', '2024-01-01,Quiet,2004,e,4'),
      csv('diary.csv', `${HEAD},Rating,Rewatch,Tags,Watched Date`,
        '2024-02-03,Twice,2000,x,,,,2024-02-01', '2024-03-03,Twice,2000,y,3,Yes,,2024-03-01', '2024-03-03,Quiet,2004,z,,,,2024-03-02'),
      csv('reviews.csv', `${HEAD},Rating,Rewatch,Review,Tags,Watched Date`, '2024-03-03,Twice,2000,y,3,Yes,"Good.\n<i>Very</i> good.",,2024-03-01'),
    ]);
    const of = (name: string) => parsed.rows.filter(r => r.key.startsWith(`film|${name}|`)).map(r => [r.status, r.day, r.rating, r.notes]);
    expect(of('twice')).toEqual([['completed', '2024-02-01', null, ''], ['completed', '2024-03-01', 60, 'Good.\nVery good.']]);
    expect(of('quiet')).toEqual([['completed', '2024-03-02', 80, '']]);
    expect(of('rated')).toEqual([['completed', null, 10, '']]);
    expect(of('only seen')).toEqual([['completed', null, null, '']]);
    expect(of('later')).toEqual([['planning', null, null, '']]);
    expect(parsed.rows).toHaveLength(6);
  });

  it('reads Goodreads: ISBNs, shelves, ratings out of five and reviews with line breaks', () => {
    const parsed = readFiles([
      csv('goodreads_library_export.csv',
        'Title,Author,ISBN,ISBN13,My Rating,Date Read,Date Added,Exclusive Shelf,My Review,Number of Pages,Year Published,Original Publication Year',
        '"A (Saga, #1)",Some  Writer,"=""0123456789""","=""9780123456786""",4,2023/05/14,2023/01/01,read,"One<br/>two &amp; three",300,2010,1990',
        'B,Writer,"=""""","=""""",0,,2023/01/01,to-read,,,2011,',
        'C,Writer,,,0,,2023/01/01,currently-reading,,,,',
        'D,Writer,,,2,,2023/01/01,favourites,,,,',
        'E,Writer,,,0,,2023/01/01,did-not-finish,,,,'),
    ]);
    expect(parsed.titles[0]).toMatchObject({ author: 'Some Writer', year: 1990, isbns: ['9780123456786', '0123456789'] });
    expect(parsed.titles[1]).toMatchObject({ year: 2011, isbns: [] });
    const byTitle = Object.fromEntries(parsed.rows.map(r => [r.key.split('|')[1], r]));
    expect(byTitle['a (saga, #1)']).toMatchObject({ status: 'completed', day: '2023-05-14', rating: 80, notes: 'One\ntwo & three' });
    expect(byTitle.b).toMatchObject({ status: 'planning', rating: null, day: null });
    expect(byTitle.c).toMatchObject({ status: 'watching' });
    expect(byTitle.d).toMatchObject({ status: 'completed', rating: 40, day: null });
    expect(byTitle.e).toMatchObject({ status: 'dnf' });
    expect(plainText('a < b and 3 > 2')).toBe('a < b and 3 > 2');
  });

  it('takes the files out of a ZIP, not the deleted or liked ones', () => {
    const bytes = zipSync({
      'diary.csv': strToU8('mine'),
      'deleted/diary.csv': strToU8('gone'),
      'likes/films.csv': strToU8('x'),
      'orphaned/reviews.csv': strToU8('x'),
      'profile.csv': strToU8('x'),
    });
    expect(unzip(bytes)).toEqual([{ name: 'diary.csv', text: 'mine' }]);
    expect(() => unzip(zipSync({ 'profile.csv': strToU8('x') }))).toThrow('ZIP');
  });

  it('refuses what is neither', () => {
    expect(() => readFiles([csv('other.csv', 'a,b', '1,2')])).toThrow('isn’t a file');
    expect(() => readFiles([csv('films.csv', HEAD, '2024-01-01,X,2000,u')])).toThrow('Keep the name');
  });
});

describe('matching', () => {
  const hit = (id: number, title: string, year: number, original = title) => ({ id, title, original_title: original, release_date: `${year}-03-03` });
  const films = (title: string, year: number | null) => ({ key: title, kind: 'film' as const, title, year, author: '', isbns: [] });
  const match = async (title: string, year: number | null) => (await api.transfer.match({ titles: [films(title, year)] }))[0]!;

  it('takes what Medialog has, without asking TMDB', async () => {
    const here = await film('Night Ferry', 1988);
    expect(await match('night ferry', 1988)).toMatchObject({ status: 'found', match: { foreignId: here.foreignId } });
    expect(asked).toEqual([]);
  });

  it('takes one film of that name and year, and by its original name too', async () => {
    answers.set('search/movie|Lantern|1990', { results: [hit(1, 'Lantern', 1990), hit(2, 'The Lantern', 1990)] });
    expect(await match('Lantern', 1990)).toMatchObject({ status: 'found', match: { foreignId: '1' } });
    answers.set('search/movie|Farol|1991', { results: [hit(3, 'Lighthouse', 1991, 'Farol')] });
    expect(await match('Farol', 1991)).toMatchObject({ status: 'found', match: { foreignId: '3' } });
  });

  it('never guesses: a wrong year, two alike, or a year apart with another name', async () => {
    answers.set('search/movie|Orchard', { results: [hit(4, 'Orchard', 1975)] });
    expect(await match('Orchard', 2001)).toMatchObject({ status: 'notFound', candidates: [{ foreignId: '4' }] });
    answers.set('search/movie|Twins|2000', { results: [hit(5, 'Twins', 2000), hit(6, 'Twins', 2000)] });
    expect(await match('Twins', 2000)).toMatchObject({ status: 'notFound' });
    answers.set('search/movie|Harbour|1999', { results: [hit(7, 'Haven', 1999, 'Harbour')] });
    answers.set('search/movie|Harbour|2001', { results: [hit(8, 'Haven', 2001, 'Harbour')] });
    expect(await match('Harbour', 2000)).toMatchObject({ status: 'notFound' });
    // Without a year there is nothing to be certain by.
    answers.set('search/movie|Orchard', { results: [hit(4, 'Orchard', 1975)] });
    expect(await match('Orchard', null)).toMatchObject({ status: 'notFound' });
  });

  it('allows one year off for the exact name', async () => {
    answers.set('search/movie|Tide|2006', { results: [hit(9, 'Tide', 2006)] });
    expect(await match('Tide', 2007)).toMatchObject({ status: 'found', match: { foreignId: '9' } });
  });

  it('finds a book by ISBN, else by title and author when only one fits', async () => {
    answers.set('isbn/9780000000001.json', { title: 'The Reef', works: [{ key: '/works/OL11W' }] });
    const book = { key: 'b', kind: 'book' as const, title: 'The Reef (Tides, #2)', author: 'J.R. Writer', year: 1990, isbns: ['9780000000001'] };
    expect((await api.transfer.match({ titles: [book] }))[0]).toMatchObject({ status: 'found', match: { foreignId: 'OL11W' } });

    const doc = (id: string, title = 'The Reef') => ({ key: `/works/${id}`, title, author_name: ['J. R. Writer'] });
    answers.set('search.json|The Reef', { docs: [doc('OL12W'), doc('OL13W', 'The Reef Companion')] });
    const without = { ...book, isbns: ['9780000000002'] };
    expect((await api.transfer.match({ titles: [without] }))[0]).toMatchObject({ status: 'found', match: { foreignId: 'OL12W' } });
    answers.set('search.json|The Reef', { docs: [doc('OL12W'), doc('OL14W')] });
    expect((await api.transfer.match({ titles: [without] }))[0]).toMatchObject({ status: 'notFound' });
    answers.set('search.json|The Reef', { docs: [{ ...doc('OL12W'), author_name: ['Someone Else'] }] });
    expect((await api.transfer.match({ titles: [without] }))[0]).toMatchObject({ status: 'notFound' });
  });

  it('says so when the source doesn’t answer, and writes nothing', async () => {
    down.add('api.themoviedb.org');
    expect(await match('Lantern', 1990)).toMatchObject({ status: 'unreachable' });
    expect([await prisma.entry.count(), await prisma.userEntry.count(), await prisma.import.count()]).toEqual([0, 0, 0]);
  });
});

describe('importing', () => {
  it('logs each row at noon of its day, with everything from the file and nothing for the feed', async () => {
    const one = await film('One', 2000);
    const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const { importId } = await bring([row(one, { notes: 'Fine' })], { visibility: 'friends' as never });
    expect((await entriesOf(user))[0]).toMatchObject({
      status: 'completed', rating: 80, notes: 'Fine', visibility: 'friends', progress: one.length, importId,
      watchedAt: noonOf('2024-03-09', 'Europe/Stockholm'),
    });
    expect(await prisma.userActivity.count()).toBe(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toEqual(before);
    expect(await api.transfer.imports()).toMatchObject([{ id: importId, source: 'letterboxd', entries: 1 }]);
  });

  it('skips the same day and, without a day, what is finished already', async () => {
    const [one, two, three] = [await film('One', 2000), await film('Two', 2000), await film('Three', 2000)];
    await logEntry(user, one, { watchedAt: noonOf('2024-03-09', 'Europe/Stockholm') });
    await logEntry(user, two, { watchedAt: noonOf('2020-01-01') });
    await logEntry(user, three, { status: 'watching', watchedAt: null });
    const rows = [
      row(one), row(two), row(two, { day: null }), row(one, { day: '2024-03-10' }), row(three, { day: null }),
      row(one, { status: 'planning', day: null }),
    ];
    const preview = await api.transfer.preview({ rows });
    expect(preview).toEqual(['present', 'new', 'present', 'new', 'new', 'present']);
    expect((await bring(rows)).outcomes).toEqual(['skipped', 'added', 'skipped', 'added', 'added', 'skipped']);
  });

  it('sent twice makes no doubles', async () => {
    const [one, two] = [await film('One', 2000), await film('Two', 2000)];
    const rows = [row(one), row(one, { day: '2024-04-01' }), row(two, { day: null }), row(two, { status: 'planning', day: null })];
    const { importId } = await bring(rows);
    const again = await Promise.all([1, 2].map(() => api.transfer.commit({ importId, visibility: 'public', rows })));
    expect(again.flat()).toEqual(Array(8).fill('skipped'));
    expect(await prisma.userEntry.count()).toBe(3);
  });

  it('goes on past a row that fails', async () => {
    const one = await film('One', 2000);
    const { outcomes } = await bring([row({ foreignId: '99999999' }), row(one)]);
    expect(outcomes).toEqual(['failed', 'added']);
  });

  it('fills an empty plan, and never shows it to more people than before', async () => {
    const [one, two] = [await film('One', 2000), await film('Two', 2000)];
    await logEntry(user, one, { status: 'planning', progress: 0, watchedAt: null, visibility: 'private' });
    await logEntry(user, two, { status: 'planning', progress: 0, watchedAt: null, notes: 'Somebody said so' });
    expect(await api.transfer.preview({ rows: [row(one), row(two)] })).toEqual(['fill', 'new']);
    expect((await bring([row(one), row(two)])).outcomes).toEqual(['filled', 'added']);
    const entries = await entriesOf(user);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({ status: 'completed', rating: 80, visibility: 'private' });
  });

  it('only takes rows that make sense', async () => {
    const one = await film('One', 2000);
    const { importId } = await api.transfer.start({ source: 'letterboxd' });
    for (const wrong of [{ day: '2024-02-31' }, { rating: 0 }, { rating: 101 }, { target: { category: 'Book' as const, foreignId: '../x' } }]) {
      await expect(api.transfer.commit({ importId, visibility: 'public', rows: [row(one, wrong)] })).rejects.toThrow();
    }
    await expect((await as(null)).transfer.imports()).rejects.toThrow('UNAUTHORIZED');
  });
});

it('something read before, on no known day, doesn’t come before what is being read now', async () => {
  const one = await film('One', 2001);
  const now = await logEntry(user, one, { status: 'watching', watchedAt: null, progress: 20 });
  const { importId } = await bring([row(one, { day: null })]);
  expect((await api.userEntry.get({ id: { entryId: one.id } }))!.id).toBe(now.id);
  expect(await api.transfer.undo({ importId })).toEqual({ removed: 1, emptied: 0, kept: 0 });
});

describe('undo', () => {
  it('gives a plan back as it was, also one that was made while the import ran', async () => {
    const one = await film('One', 2001);
    const { importId } = await api.transfer.start({ source: 'letterboxd' });
    const updatedAt = new Date('2024-01-01');
    const plan = await logEntry(user, one, { status: 'planning', watchedAt: null, progress: 0, updatedAt, createdAt: new Date(Date.now() + 60_000) });
    await api.transfer.commit({ importId, visibility: 'private', rows: [row(one)] });
    expect(await prisma.userEntry.findUnique({ where: { id: plan.id } })).toMatchObject({ status: 'completed', visibility: 'private' });
    expect(await api.transfer.undo({ importId })).toEqual({ removed: 0, emptied: 1, kept: 0 });
    expect(await prisma.userEntry.findUnique({ where: { id: plan.id } })).toMatchObject({ status: 'planning', visibility: 'public', updatedAt, importId: null });
  });

  it('removes what nobody touched, empties what it filled, and keeps what was changed, liked or commented on', async () => {
    const films = await Promise.all(['A', 'B', 'C', 'D'].map(name => film(name, 2000)));
    const plan = await logEntry(user, films[0]!, { status: 'planning', progress: 0, watchedAt: null });
    const older = await logEntry(user, films[3]!, { rating: 10, watchedAt: noonOf('2001-01-01') });
    const { importId } = await bring(films.map(f => row(f, { notes: 'From a file' })));
    const [, , changed, liked] = [plan, ...(await prisma.userEntry.findMany({ where: { importId, id: { not: plan.id } }, orderBy: { id: 'asc' } }))];
    await api.userEntry.update({ userEntryId: changed!.id, rating: 90 });
    const friend = await makeUser();
    await prisma.userEntryLike.create({ data: { userId: friend.id, userEntryId: liked!.id } });

    expect(await api.transfer.undo({ importId })).toEqual({ removed: 1, emptied: 1, kept: 2 });
    const left = await entriesOf(user);
    expect(left.map(e => e.id).sort()).toEqual([plan.id, older.id, changed!.id, liked!.id].sort());
    expect(left.find(e => e.id === plan.id)).toMatchObject({ status: 'planning', rating: null, notes: '', progress: 0, watchedAt: null, importId: null });
    expect(left.find(e => e.id === changed!.id)).toMatchObject({ rating: 90, notes: 'From a file', importId: null });
    expect(await api.transfer.imports()).toEqual([]);
    await expect(api.transfer.commit({ importId, visibility: 'public', rows: [row(films[1]!)] })).rejects.toThrow('isn’t there');
  });

  it('gives a plan back to the import it came from', async () => {
    const one = await film('One', 2000);
    const first = await bring([row(one, { status: 'planning', day: null, rating: null })]);
    const second = await bring([row(one)]);
    expect(second.outcomes).toEqual(['filled']);
    await api.transfer.undo({ importId: second.importId });
    expect(await api.transfer.undo({ importId: first.importId })).toEqual({ removed: 1, emptied: 0, kept: 0 });
    expect(await prisma.userEntry.count()).toBe(0);
  });

  it('is nobody else’s to do, nor is adding to it', async () => {
    const one = await film('One', 2000);
    const { importId } = await bring([row(one)]);
    const other = await as(await makeUser());
    await expect(other.transfer.undo({ importId })).rejects.toThrow('isn’t there');
    await expect(other.transfer.commit({ importId, visibility: 'public', rows: [row(one)] })).rejects.toThrow('isn’t there');
    expect(await other.transfer.imports()).toEqual([]);
    expect(await prisma.userEntry.count()).toBe(1);
  });
});

describe('export', () => {
  const download = async (who: TestUser | null, format: string) => {
    await asRequest(who);
    return GET(new Request(`http://medialog.test/api/export?format=${format}`));
  };

  it('needs a person', async () => {
    expect((await download(null, 'json')).status).toBe(401);
    expect((await download(user, 'xml')).status).toBe(400);
  });

  it('has one person’s own and nothing of another’s', async () => {
    const [mine, theirs] = [await film('Mine', 2000), await film('Theirs', 2000)];
    const other = await makeUser('othersome');
    await follow(user, other);
    await logEntry(user, mine, { rating: 90, notes: 'My words', visibility: 'private' });
    const their = await logEntry(other, theirs, { notes: 'Their secret', visibility: 'private' });
    const shown = await logEntry(other, mine, { notes: 'Their public words' });
    await prisma.userEntryComment.createMany({
      data: [
        { userId: user.id, userEntryId: shown.id, body: 'On the open one' },
        { userId: user.id, userEntryId: their.id, body: 'On the hidden one' },
        { userId: other.id, userEntryId: shown.id, body: 'Their comment' },
      ],
    });
    await prisma.userList.create({ data: { userId: user.id, name: 'Best', type: 'ordered', entries: { create: { entryId: mine.id, order: 1 } } } });

    const response = await download(user, 'json');
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="medialog-.*\.json"$/);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const text = await response.text();
    for (const secret of ['Theirs', 'Their secret', 'Their public words', 'Their comment', '@secret.example']) expect(text).not.toContain(secret);
    const data = JSON.parse(text);
    expect(data.library).toMatchObject([{ title: 'Mine', category: 'Movie', year: 2000, tmdbId: mine.foreignId, rating: 90, stars: 4.5, visibility: 'private' }]);
    expect(data.lists[0]).toMatchObject({ name: 'Best', titles: [{ title: 'Mine' }] });
    expect(data.follows).toEqual(['othersome']);
    expect(data.comments.map((c: { body: string; on: unknown }) => [c.body, c.on])).toEqual([
      ['On the open one', { title: 'Mine', username: 'othersome' }],
      ['On the hidden one', null],
    ]);
  });

  it('keeps a spreadsheet from running what somebody wrote, and can be read back', async () => {
    const formulas = ['=1+1', '+1', '-1', '@SUM(A1)'];
    for (const [i, notes] of formulas.entries()) {
      await logEntry(user, await film(`F${i}`, 2000), { notes, rating: null });
    }
    await logEntry(user, await film('=cmd, "quoted"', 2000), { notes: 'two\nlines' });
    const [head, ...rows] = parseCsv(await (await download(user, 'csv')).text());
    const column = (name: string) => rows.map(r => r[head!.indexOf(name)]);
    expect(column('notes')).toEqual([...formulas.map(f => `'${f}`), 'two\nlines']);
    expect(column('title').at(-1)).toBe('\'=cmd, "quoted"');
    expect(column('rating')[0]).toBe('');
  });
});
