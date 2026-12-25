import { generateMetadata } from '@/app/(app)/users/[username]/year/[year]/page';
import { ENOUGH, genreShift } from '@/lib/genreShift';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getYear } from '@/server/year';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { asRequest, everythingIn, follow, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

const yearFor = async (viewer: { id: number } | null, year = '2024', username = 'author') => {
  await asRequest(viewer);
  return (await getYear(username, year, await validateSessionToken()))!;
};

type Visibility = 'public' | 'friends' | 'private';
let author: TestUser, friend: TestUser, former: TestUser, stranger: TestUser;

/** A title with a director, an actor and a genre named after who may see it. */
const title = async (name: string, mark: string, category: 'Movie' | 'Series' | 'Book', length: number) => {
  const entry = await makeEntry({ originalTitle: name, category, length });
  const upsert = async (model: 'genre' | 'person' | 'job' | 'department', called: string) => {
    const db = prisma[model] as unknown as typeof prisma.genre;
    const found = await db.findFirst({ where: { name: called } });
    if (found) return found.id;
    const extra = model === 'genre' ? { foreignId: called } : model === 'person' ? { foreignId: called, gender: 0 } : {};
    return (await db.create({ data: { name: called, ...extra } as { name: string; foreignId: string } })).id;
  };
  await prisma.entryGenre.create({ data: { entryId: entry.id, genreId: await upsert('genre', `${mark} genre`) } });
  const job = category === 'Book' ? 'Author' : 'Director';
  await prisma.entryCrew.create({
    data: { entryId: entry.id, personId: await upsert('person', `${mark} ${job}`), jobId: await upsert('job', job), departmentId: await upsert('department', 'd') },
  });
  if (category !== 'Book') {
    await prisma.entryCast.create({ data: { entryId: entry.id, personId: await upsert('person', `${mark} actor`), character: '' } });
  }
  return entry;
};

const RATING = { public: 60, friends: 80, private: 100 };
const MONTH = { public: '01', friends: '02', private: '03' };
const FILM = { public: 100, friends: 200, private: 400 };

beforeAll(async () => {
  await wipe();
  author = await makeUser('author', { timeZone: 'Europe/Stockholm' });
  friend = await makeUser('friend', { timeZone: 'Europe/Stockholm' });
  former = await makeUser('former');
  stranger = await makeUser('stranger');
  await follow(author, friend);
  await follow(author, former, false);
  // Following the author gives nothing.
  await follow(stranger, author);
  await follow(former, author);

  for (const visibility of ['public', 'friends', 'private'] as const) {
    const at = (day: number) => ({ visibility, watchedAt: new Date(`2024-${MONTH[visibility]}-${String(day).padStart(2, '0')}T12:00:00Z`), rating: RATING[visibility] });
    const films = [await title(`${visibility} film one`, visibility, 'Movie', FILM[visibility]), await title(`${visibility} film two`, visibility, 'Movie', FILM[visibility] + 1)];
    for (const [i, film] of films.entries()) await logEntry(author, film, at(i + 1));
    await logEntry(author, await title(`${visibility} season`, visibility, 'Series', 10), at(3));
    for (const [i, length] of [FILM[visibility] + 200, FILM[visibility] + 201].entries()) {
      await logEntry(author, await title(`${visibility} book ${i}`, visibility, 'Book', length), { ...at(4 + i), notes: `${visibility} words `.repeat(visibility === 'private' ? 12 : visibility === 'friends' ? 8 : 5) });
    }
    // Seen the year before as well, at the same visibility.
    await logEntry(author, films[0]!, { visibility, watchedAt: new Date('2023-06-01T12:00:00Z'), rating: RATING[visibility] - 20 });
    // Everyone who looks has finished one of each, and only the titles the author shows them may be named as in common.
    for (const viewer of [friend, former, stranger]) {
      await logEntry(viewer, films[1]!, { visibility: 'private', watchedAt: new Date('2024-07-01T12:00:00Z'), rating: 40 });
    }
  }
  // Only the author knows about this year.
  await logEntry(author, await makeEntry({ originalTitle: 'secret old' }), { visibility: 'private', watchedAt: new Date('2021-03-01T12:00:00Z') });
});

describe('who sees what', () => {
  const all: Visibility[] = ['public', 'friends', 'private'];
  const cases = () =>
    [
      ['the owner', author, all],
      ['somebody the author follows', friend, ['public', 'friends']],
      ['somebody the author no longer follows', former, ['public']],
      ['a stranger who follows the author', stranger, ['public']],
      ['a visitor', null, ['public']],
    ] as [string, TestUser | null, Visibility[]][];

  it('makes every number and list from what the viewer may see', async () => {
    for (const [who, viewer, may] of cases()) {
      const year = await yearFor(viewer);
      const n = may.length;
      expect(year.counts, who).toEqual({ films: 2 * n, seasons: n, books: 2 * n });
      expect(year.minutes, who).toBe(may.reduce((sum, v) => sum + 2 * FILM[v] + 1, 0));
      expect(year.episodes, who).toBe(10 * n);
      expect(year.pages, who).toBe(may.reduce((sum, v) => sum + 2 * FILM[v] + 401, 0));
      expect(year.wall, who).toHaveLength(5 * n);
      expect(year.months, who).toEqual(Array.from({ length: 12 }, (_, i) => (i < n ? 5 : 0)));
      expect(year.genres, who).toEqual([...may].sort().map(v => ({ name: `${v} genre`, count: 5 })));
      expect(year.directors.map(p => p.name).sort(), who).toEqual(may.map(v => `${v} Director`).sort());
      expect(year.authors.map(p => p.name).sort(), who).toEqual(may.map(v => `${v} Author`).sort());
      expect(year.actors.map(p => p.name).sort(), who).toEqual(may.map(v => `${v} actor`).sort());
      const last = may.at(-1)!;
      expect(year.first!.entry.originalTitle, who).toBe('public film one');
      expect(year.last!.entry.originalTitle, who).toBe(`${last} book 1`);
      expect(year.best[0]!.rating, who).toBe(RATING[last]);
      expect(year.best, who).toHaveLength(5);
      expect(year.longest.film!.entry.originalTitle, who).toBe(`${last} film two`);
      expect(year.longest.book!.entry.originalTitle, who).toBe(`${last} book 1`);
      expect(year.again.map(a => [a.entry.originalTitle, a.times]).sort(), who).toEqual(may.map(v => [`${v} film one`, 2]).sort());
      const mean = may.reduce((sum, v) => sum + RATING[v], 0) / n;
      expect(year.rating, who).toEqual({ value: mean, count: 5 * n });
      expect(year.ratingBefore, who).toEqual({ value: mean - 20, count: n });
      // One film each the year before, which is too little to say anything about taste.
      expect(year.compared, who).toEqual({ year: 2023, toDate: false, counts: { films: n, seasons: 0, books: 0 }, genres: null });
      expect(year.review!.notes.startsWith(`${last} words`), who).toBe(true);
      expect(year.previous, who).toBe(2023);
      expect(year.next, who).toBeNull();
      const sent = everythingIn(year);
      for (const hidden of all.filter(v => !may.includes(v))) expect(sent, who).not.toContain(`${hidden} `);
      expect(sent, who).not.toContain('secret old');
    }
  });

  it('names as common only what both finished that year and the viewer may see of the author', async () => {
    const titles = async (viewer: TestUser | null) => (await yearFor(viewer)).common.map(c => [c.entry.originalTitle, c.viewerRating]);
    expect(await titles(author)).toEqual([]);
    expect(await titles(null)).toEqual([]);
    expect(await titles(friend)).toEqual([['public film two', 40], ['friends film two', 40]]);
    expect(await titles(former)).toEqual([['public film two', 40]]);
    expect(await titles(stranger)).toEqual([['public film two', 40]]);
  });

  it('tells the owner that others see less, and tells others whose part they see', async () => {
    expect(await yearFor(author)).toMatchObject({ own: true, hidden: true, friend: false });
    expect(await yearFor(friend)).toMatchObject({ own: false, hidden: false, friend: true });
    expect(await yearFor(former)).toMatchObject({ own: false, hidden: false, friend: false });
  });

  it('has a year before only for those who may see something in it', async () => {
    expect((await yearFor(author, '2023')).previous).toBe(2021);
    expect((await yearFor(friend, '2023')).previous).toBeNull();
    expect((await yearFor(friend, '2021')).wall).toEqual([]);
    expect((await yearFor(author, '2021')).wall).toHaveLength(1);
  });

  it('puts only public numbers in the card of the address, whoever asks', async () => {
    for (const viewer of [author, friend, null]) {
      await asRequest(viewer);
      const metadata = await generateMetadata({ params: Promise.resolve({ username: 'author', year: '2024' }) });
      expect(metadata.robots).toEqual({ index: false });
      expect(metadata.openGraph).toMatchObject({ title: 'author’s 2024', description: '2 films, 1 season, and 2 books on Medialog.' });
    }
  });
});

describe('the calendar and the edges', () => {
  let owner: TestUser;
  beforeAll(async () => {
    owner = await makeUser('night', { timeZone: 'Europe/Stockholm' });
    // 23:30 on New Year's Eve in Stockholm, and an hour later.
    await logEntry(owner, await makeEntry({ originalTitle: 'eve', length: 0 }), { watchedAt: new Date('2024-12-31T22:30:00Z') });
    await logEntry(owner, await makeEntry({ originalTitle: 'morning', length: 90 }), { watchedAt: new Date('2024-12-31T23:30:00Z') });
  });

  it('counts a day by the calendar of the owner, whoever looks', async () => {
    for (const viewer of [owner, stranger, null]) {
      const before = await yearFor(viewer, '2024', 'night');
      const after = await yearFor(viewer, '2025', 'night');
      expect(before.wall.map(v => [v.entry.originalTitle, v.day])).toEqual([['eve', '2024-12-31']]);
      expect(after.wall.map(v => [v.entry.originalTitle, v.day])).toEqual([['morning', '2025-01-01']]);
      expect(before.months[11]).toBe(1);
      expect([before.next, after.previous]).toEqual([2025, 2024]);
    }
  });

  it('adds nothing for a length it doesn’t know, and says so', async () => {
    const year = await yearFor(null, '2024', 'night');
    expect(year).toMatchObject({ counts: { films: 1, seasons: 0, books: 0 }, minutes: 0, unknown: { films: 1 } });
    expect(year.longest).toEqual({ film: null, book: null });
    // One title is neither a first nor a last, and nobody is in it twice.
    expect([year.first, year.last, year.review, year.rating]).toEqual([null, null, null, null]);
    expect([year.directors, year.actors, year.best, year.again]).toEqual([[], [], [], []]);
  });

  it('counts each time something was watched, and each title once among the best', async () => {
    const entry = await makeEntry({ originalTitle: 'twice', length: 50 });
    await logEntry(owner, entry, { watchedAt: new Date('2022-02-01T12:00:00Z'), rating: 90 });
    await logEntry(owner, entry, { watchedAt: new Date('2022-03-01T12:00:00Z'), rating: 70 });
    const year = await yearFor(null, '2022', 'night');
    expect(year.counts.films).toBe(2);
    expect(year.minutes).toBe(100);
    expect(year.wall).toHaveLength(2);
    expect(year.best.map(b => b.rating)).toEqual([70]);
    expect(year.again).toMatchObject([{ times: 2 }]);
    expect(year.rating).toEqual({ value: 70, count: 1 });
  });

  it('counts the seasons of one show as one work of its people', async () => {
    const collection = await prisma.collection.create({ data: { name: 'show', foreignId: '9', category: 'Series', posterPath: '', backdropPath: '' } });
    for (const name of ['s1', 's2']) {
      const season = await title(name, 'show', 'Series', 8);
      await prisma.entry.update({ where: { id: season.id }, data: { collectionId: collection.id } });
      await logEntry(owner, season, { watchedAt: new Date('2020-02-01T12:00:00Z') });
    }
    expect((await yearFor(null, '2020', 'night')).actors).toEqual([]);
  });

  it('doesn’t quote a review of something the viewer is in the middle of', async () => {
    const entry = await makeEntry({ originalTitle: 'midway' });
    await logEntry(owner, entry, { watchedAt: new Date('2019-02-01T12:00:00Z'), notes: 'the ending is that he wakes up and it was all a dream' });
    await logEntry(stranger, entry, { status: 'watching', watchedAt: null });
    expect((await yearFor(stranger, '2019', 'night')).review).toBeNull();
    expect((await yearFor(null, '2019', 'night')).review).not.toBeNull();
  });

  it('is empty for a year without anything, and nothing for a wrong year or person', async () => {
    const year = await yearFor(null, '2010', 'night');
    expect(year.wall).toEqual([]);
    expect(year.previous).toBeNull();
    expect(year.next).toBe(2019);
    for (const [name, wrong] of [['night', 'abc'], ['night', '24'], ['night', '1800'], ['night', '2999'], ['nobody', '2024']]) {
      expect(await getYear(name!, wrong!, null)).toBeNull();
    }
  });
});

describe('next to the year before', () => {
  const titles = (count: number, ...genres: string[]) => Array.from({ length: count }, () => genres);

  it('says it is the same taste, and names what was at the top both years', () => {
    const before = [...titles(16, 'Drama', 'Comedy'), ...titles(8, 'Crime')];
    const now = [...titles(12, 'Drama', 'Comedy'), ...titles(10, 'Crime'), ...titles(2, 'Horror')];
    const shift = genreShift(now, before);
    expect(shift).toMatchObject({ same: true, both: ['Comedy', 'Drama', 'Crime'] });
    expect(shift!.rows[0]).toEqual({ name: 'Comedy', now: 0.5, before: 16 / 24 });
  });

  it('says it is a switch-up, and names what grew and what shrank', () => {
    const before = [...titles(18, 'Horror', 'Thriller'), ...titles(6, 'Drama')];
    const now = [...titles(18, 'Comedy', 'Romance'), ...titles(6, 'Drama')];
    const shift = genreShift(now, before)!;
    expect(shift).toMatchObject({ same: false, more: ['Comedy', 'Romance'], less: ['Horror', 'Thriller'] });
    // From what grew to what shrank, and what stayed isn't a change.
    expect(shift.rows.map(row => row.name)).toEqual(['Comedy', 'Romance', 'Drama', 'Horror', 'Thriller']);
  });

  it('sees that a genre halved, also when every title has several', () => {
    // A real pair of years: two thirds animated adventures, then half comedies.
    const before = [...titles(65, 'Animation', 'Action', 'Adventure', 'Fantasy'), ...titles(35, 'Comedy', 'Drama')];
    const now = [...titles(30, 'Animation', 'Action', 'Adventure', 'Fantasy'), ...titles(55, 'Comedy', 'Drama'), ...titles(15, 'Drama')];
    expect(genreShift(now, before)).toMatchObject({ same: false, more: ['Drama', 'Comedy'] });
  });

  it('takes the joined genres of series for the single ones of films', () => {
    const films = [...titles(10, 'Action', 'Adventure'), ...titles(10, 'Science Fiction', 'Fantasy')];
    const series = [...titles(10, 'Action & Adventure'), ...titles(10, 'Sci-Fi & Fantasy')];
    expect(genreShift(series, films)).toMatchObject({ same: true });
    // A title in both names of one genre has it once.
    expect(genreShift(titles(ENOUGH, 'Action', 'Action & Adventure'), titles(ENOUGH, 'Action'))!.rows).toContainEqual({ name: 'Action', now: 1, before: 1 });
  });

  it('says nothing about taste with too few titles, or titles without a genre', () => {
    expect(genreShift(titles(ENOUGH, 'Drama'), titles(ENOUGH, 'Drama'))).not.toBeNull();
    expect(genreShift(titles(ENOUGH, 'Drama'), titles(ENOUGH - 1, 'Drama'))).toBeNull();
    expect(genreShift([...titles(ENOUGH - 1, 'Drama'), ...titles(5)], titles(ENOUGH, 'Drama'))).toBeNull();
  });

  it('tells a viewer about the genres they may see, and only those', async () => {
    const owner = await makeUser('shifting', { timeZone: 'Europe/Stockholm' });
    for (const [year, mark, visibility] of [['2017', 'open', 'public'], ['2018', 'open', 'public'], ['2018', 'closed', 'private']] as const) {
      for (let i = 0; i < ENOUGH; i++) {
        await logEntry(owner, await title(`${mark} ${year} ${i}`, mark, 'Movie', 90), { visibility, watchedAt: new Date(`${year}-05-0${1 + (i % 9)}T12:00:00Z`) });
      }
    }
    const [mine, theirs] = [await yearFor(owner, '2018', 'shifting'), await yearFor(null, '2018', 'shifting')];
    expect(mine.compared).toMatchObject({ counts: { films: ENOUGH }, genres: { same: false, more: ['closed genre'], less: ['open genre'] } });
    expect(theirs.compared).toMatchObject({ genres: { same: true, both: ['open genre'] } });
    expect(everythingIn(theirs)).not.toContain('closed');
    expect((await yearFor(null, '2017', 'shifting')).compared).toBeNull();
  });

  it('holds a year that isn’t over against the same days of the year before', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-10T12:00:00Z'), toFake: ['Date'] });
    try {
      const owner = await makeUser('running', { timeZone: 'Europe/Stockholm' });
      for (const day of ['2025-03-01', '2025-03-10', '2025-03-11', '2025-12-01', '2026-01-05']) {
        await logEntry(owner, await makeEntry(), { watchedAt: new Date(`${day}T12:00:00Z`) });
      }
      const year = await getYear('running', '2026', null);
      expect(year!.compared).toMatchObject({ toDate: true, counts: { films: 2 } });
      expect((await getYear('running', '2025', null))!.compared).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
