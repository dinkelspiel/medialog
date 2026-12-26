import { currentEntry, entryIdOf, entryPath } from '@/lib/library';
import { calendarDays, dayOf, noonOf } from '@/lib/days';
import { groupActivity } from '@/lib/activity';
import { pushStreak, streakOf } from '@/server/streak';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

const categories = ['Movie', 'Book', 'Series'] as ('Movie' | 'Book' | 'Series')[];
let user: TestUser, api: Awaited<ReturnType<typeof as>>;
let film: { id: number }, season: { id: number }, nextSeason: { id: number }, noLength: { id: number };

beforeAll(async () => {
  await wipe();
  const collection = await prisma.collection.create({ data: { name: 'Show', foreignId: '9', posterPath: '', backdropPath: '', category: 'Series' } });
  film = await makeEntry({ originalTitle: 'Film', length: 120 });
  season = await makeEntry({ originalTitle: 'Show: Season 1', category: 'Series', foreignId: '1', collectionId: collection.id, length: 3 });
  nextSeason = await makeEntry({ originalTitle: 'Show: Season 2', category: 'Series', foreignId: '2', collectionId: collection.id, length: 3 });
  noLength = await makeEntry({ originalTitle: 'Unknown', category: 'Book', length: 0 });
});
beforeEach(async () => {
  await prisma.user.deleteMany();
  user = await makeUser();
  api = await as(user);
});

const add = async (entry: { id: number }) => (await api.userEntry.create({ entryId: entry.id })).userEntry.id;
const activity = async () =>
  (await prisma.userActivity.findMany({ where: { userId: user.id }, orderBy: { id: 'asc' } })).map(a => `${a.type} ${a.additionalData}`);
const stored = (id: number) => prisma.userEntry.findUniqueOrThrow({ where: { id } });

it('a library is only empty when nothing is in it, whatever is hidden or searched', async () => {
  const page = (viewer: typeof api, filterCategories: typeof categories, filterTitle = '') =>
    viewer.dashboard.getEntriesByUsername({ username: user.username, filterStatus: 'all', filterCategories, filterTitle, filterStyle: 'updated', filterRatingRange: [0, 100] });
  for (const shown of [categories, ['Movie' as const], []]) expect((await page(api, shown))!.isEmpty).toBe(true);
  await logEntry(user, film, { visibility: 'private' });
  for (const shown of [categories, ['Book' as const], []]) expect((await page(api, shown))!.isEmpty).toBe(false);
  expect(await page(api, categories, 'no such thing')).toMatchObject({ userEntries: [], isEmpty: false });
  // To somebody who may not see it, it is as good as empty.
  expect((await page(await as(await makeUser()), categories))!.isEmpty).toBe(true);
});

describe('logging', () => {
  it('adds a title once, however quickly it is tapped', async () => {
    const results = await Promise.all([1, 2, 3].map(() => api.userEntry.create({ entryId: film.id })));
    expect(results.filter(r => r.created).length).toBe(1);
    expect(await prisma.userEntry.count({ where: { userId: user.id } })).toBe(1);
    expect(results[0]!.userEntry).toMatchObject({ status: 'planning', rating: null, visibility: 'public' });
    await expect(api.userEntry.create({ entryId: 999_999 })).rejects.toThrow('no such title');
  });

  it('goes episode by episode to the end, and offers the next season', async () => {
    const id = await add(season);
    await api.userEntry.update({ userEntryId: id, progress: 1 });
    expect(await stored(id)).toMatchObject({ status: 'watching', progress: 1, watchedAt: null });
    expect((await stored(id)).startedAt).toBeTruthy();
    expect((await api.dashboard.getContinue({ categories })).inProgress).toMatchObject([{ id, progress: 1 }]);
    await api.userEntry.update({ userEntryId: id, progress: 2 });
    await api.userEntry.update({ userEntryId: id, progress: 3 });
    expect(await stored(id)).toMatchObject({ status: 'completed', progress: 3 });
    expect((await stored(id)).watchedAt).toBeTruthy();
    expect(await activity()).toEqual(['statusUpdate watching|0', 'progressUpdate 2', 'statusUpdate completed|0']);
    const { inProgress, next } = await api.dashboard.getContinue({ categories });
    expect([inProgress.length, next.map(e => e.id)]).toEqual([0, [nextSeason.id]]);
  });

  it('takes a tap back, with what it told others', async () => {
    const id = await add(season);
    await api.userEntry.update({ userEntryId: id, progress: 2 });
    const { before } = await api.userEntry.update({ userEntryId: id, progress: 3 });
    await api.userEntry.restore({ userEntryId: id, before });
    expect(await stored(id)).toMatchObject({ status: 'watching', progress: 2, watchedAt: null });
    expect(await activity()).toEqual(['statusUpdate watching|0']);
    const other = await as(await makeUser());
    await expect(other.userEntry.restore({ userEntryId: id, before })).rejects.toThrow('library');
  });

  it('keeps the date of something completed that is completed again', async () => {
    const watchedAt = new Date('2024-05-05T20:00:00Z');
    const { id } = await logEntry(user, film, { watchedAt, progress: 120 });
    const { changed } = await api.userEntry.update({ userEntryId: id, status: 'completed' });
    expect(changed).toBe(false);
    expect((await stored(id)).watchedAt).toEqual(watchedAt);
    expect(await activity()).toEqual([]);
  });

  it('a note on something planned leaves it planned, without a date and with one piece of news', async () => {
    const id = await add(film);
    await api.userEntry.update({ userEntryId: id, notes: 'looks good' });
    await api.userEntry.update({ userEntryId: id, notes: 'looks very good' });
    expect(await stored(id)).toMatchObject({ status: 'planning', watchedAt: null });
    expect(await activity()).toEqual(['reviewed 0']);
  });

  it('a date means it was watched', async () => {
    const id = await add(film);
    const watchedAt = new Date('2023-03-03T12:00:00Z');
    await api.userEntry.update({ userEntryId: id, watchedAt, rating: 80 });
    expect(await stored(id)).toMatchObject({ status: 'completed', watchedAt, progress: 120, startedAt: null });
    expect(await activity()).toEqual(['completeReview 0']);
  });

  it('a review never touches the activity of another title', async () => {
    const other = await add(season);
    await api.userEntry.update({ userEntryId: other, status: 'completed' });
    const id = await add(film);
    await api.userEntry.update({ userEntryId: id, notes: 'x', rating: 50 });
    expect(await activity()).toEqual(['statusUpdate completed|0', 'reviewed 0']);
  });

  it('a review written later is news of its own, on its own day', async () => {
    const { id } = await logEntry(user, film);
    const before = new Date(Date.now() - 40 * 86_400_000);
    await prisma.userActivity.create({ data: { userId: user.id, entryId: film.id, userEntryId: id, type: 'statusUpdate', additionalData: 'completed|0', createdAt: before } });
    await api.userEntry.update({ userEntryId: id, rating: 80 });
    expect(await activity()).toEqual(['statusUpdate completed|0', 'reviewed 0']);
    await prisma.userActivity.updateMany({ where: { type: 'reviewed' }, data: { createdAt: before } });
    await api.userEntry.update({ userEntryId: id, notes: 'and why' });
    expect(await activity()).toEqual(['statusUpdate completed|0', 'reviewed 0', 'reviewed 0']);
    await api.userEntry.update({ userEntryId: id, notes: 'and why not' });
    expect((await activity()).length).toBe(3);
  });

  it('keeps a rating to the point when only the note changes', async () => {
    const { id } = await logEntry(user, film, { rating: 73 });
    await api.userEntry.update({ userEntryId: id, notes: 'x' });
    expect((await stored(id)).rating).toBe(73);
    await api.userEntry.update({ userEntryId: id, rating: 0 });
    expect((await stored(id)).rating).toBeNull();
  });

  it('progress stays between nothing and the end, and never completes a title of unknown length', async () => {
    const id = await add(season);
    await api.userEntry.update({ userEntryId: id, progress: 60_000 });
    expect(await stored(id)).toMatchObject({ status: 'completed', progress: 3 });
    await api.userEntry.update({ userEntryId: id, progress: 1 });
    expect(await stored(id)).toMatchObject({ status: 'watching', progress: 1, watchedAt: null });
    await expect(api.userEntry.update({ userEntryId: id, progress: 2.5 })).rejects.toThrow();
    await expect(api.userEntry.update({ userEntryId: id, progress: 70_000 })).rejects.toThrow();
    const book = await add(noLength);
    await api.userEntry.update({ userEntryId: book, progress: 40 });
    expect(await stored(book)).toMatchObject({ status: 'watching', progress: 40 });
  });

  it('a change that fails leaves nothing behind', async () => {
    const id = await add(film);
    await expect(api.userEntry.update({ userEntryId: id, status: 'completed', notes: 'x'.repeat(20_001) })).rejects.toThrow('20000');
    expect(await activity()).toEqual([]);
    const other = await as(await makeUser());
    await expect(other.userEntry.update({ userEntryId: id, status: 'completed' })).rejects.toThrow('library');
    expect((await stored(id)).status).toBe('planning');
  });

  it('starts with the visibility the person chose', async () => {
    await api.settings.setDefaultVisibility({ visibility: 'friends' });
    expect((await stored(await add(film))).visibility).toBe('friends');
  });
});

describe('watching something again', () => {
  it('is an entry of its own, and the poster shows the newest', async () => {
    const first = await logEntry(user, film, { watchedAt: new Date('2020-01-01'), createdAt: new Date('2020-01-01'), rating: 60 });
    // Also right after the first was logged.
    await prisma.userEntry.update({ where: { id: first.id }, data: { createdAt: new Date() } });
    const { userEntry: again } = await api.userEntry.create({ entryId: film.id, again: true });
    expect(again).toMatchObject({ status: 'completed', rating: null });
    expect(again.times.map(t => t.id)).toEqual([again.id, first.id]);
    // The second tap finds what the first one made.
    expect((await api.userEntry.create({ entryId: film.id, again: true })).userEntry.id).toBe(again.id);
    const page = await api.dashboard.getEntries({ filterStatus: 'all', filterCategories: categories, filterStyle: 'updated', filterRatingRange: [0, 100] });
    expect(page.userEntries).toMatchObject([{ id: again.id, times: 2 }]);
    expect((await api.userEntry.get({ id: { entryId: film.id } }))!.id).toBe(again.id);
    expect(await activity()).toEqual(['statusUpdate completed|1']);
  });

  it('averages the same in Discover and on the page of the title', async () => {
    const other = await makeUser();
    await logEntry(user, film, { rating: 20, watchedAt: new Date('2020-01-01') });
    await logEntry(user, film, { rating: 100, watchedAt: new Date('2024-01-01') });
    await logEntry(other, film, { rating: 60 });
    const found = await api.entries.discover({ query: 'Film', categories, sort: 'rating', libraryStatus: 'all', ratingRange: [0, 100], limit: 60 });
    const page = await api.entries.getEntryPage({ entryId: film.id });
    expect(found.items.find(item => item.id === film.id)).toMatchObject({ averageRating: 80, ratingCount: 2 });
    expect(page.ratings).toMatchObject({ average: 80, count: 2 });
  });

  it('an old time that is added later stays an old one', () => {
    const at = (day: string) => new Date(day);
    const watching = { id: 1, status: 'watching' as const, watchedAt: null, createdAt: at('2025-01-01') };
    const old = { id: 2, status: 'completed' as const, watchedAt: at('2019-01-01'), createdAt: at('2025-06-01') };
    expect(currentEntry([old, watching])).toBe(watching);
    const planned = { id: 3, status: 'planning' as const, watchedAt: null, createdAt: at('2020-01-01') };
    const seen = { id: 4, status: 'completed' as const, watchedAt: at('2024-01-01'), createdAt: at('2024-01-01') };
    expect(currentEntry([planned, seen])).toBe(seen);
  });
});

describe('a library', () => {
  const page = (input: object) =>
    api.dashboard.getEntries({ filterStatus: 'all', filterCategories: categories, filterStyle: 'rating-desc', filterRatingRange: [0, 100], ...input });

  it('sorts, filters and pages in the database', async () => {
    const ratings = [90, null, 10, 50, 70];
    for (const [i, rating] of ratings.entries()) {
      const entry = await makeEntry({ originalTitle: i === 2 ? '100% & more_' : `Name ${i}` });
      await logEntry(user, entry, { rating, status: rating === null ? 'planning' : 'completed' });
    }
    const all = async (input: object) => (await page(input)).userEntries.map(e => e.rating);
    expect(await all({})).toEqual([90, 70, 50, 10, null]);
    expect(await all({ filterStyle: 'rating-asc' })).toEqual([10, 50, 70, 90, null]);
    expect(await all({ filterRatingRange: [50, 80] })).toEqual([70, 50]);
    expect(await all({ filterStatus: 'planning' })).toEqual([null]);
    expect(await all({ filterCategories: [] })).toEqual([]);
    expect(await all({ filterTitle: '100%' })).toEqual([10]);
    expect(await all({ filterTitle: 'more_' })).toEqual([10]);
    const first = await page({ limit: 2 });
    const second = await page({ limit: 2, cursor: first.nextCursor });
    const third = await page({ limit: 2, cursor: second.nextCursor });
    expect([first, second, third].flatMap(p => p.userEntries.map(e => e.rating))).toEqual([90, 70, 50, 10, null]);
    expect(third.nextCursor).toBeUndefined();
  });
});

describe('days and streaks', () => {
  it('a calendar begins on a Monday, and its last week ends today', () => {
    // A Monday, a Wednesday and a Sunday.
    for (const [today, inLastWeek] of [['2026-12-21', 1], ['2026-12-23', 3], ['2026-12-27', 7]] as const) {
      const days = calendarDays(today, 53);
      expect(days.length).toBe(52 * 7 + inLastWeek);
      expect(days.at(-1)).toBe(today);
      expect(days[52 * 7]).toBe('2026-12-21');
      expect([days[0], new Date(days[0]!).getUTCDay()]).toEqual(['2025-12-22', 1]);
    }
  });

  it('a day begins at midnight where the person lives', () => {
    const late = new Date('2025-06-10T22:30:00Z');
    expect(dayOf(late, 'Europe/Stockholm')).toBe('2025-06-11');
    expect(dayOf(late, 'UTC')).toBe('2025-06-10');
    for (const zone of ['Pacific/Auckland', 'America/Los_Angeles', 'Europe/Stockholm', 'UTC']) {
      expect(dayOf(noonOf('2025-03-30', zone), zone)).toBe('2025-03-30');
    }
  });

  it('counts days in a row, across a change of the clock, and keeps the record', async () => {
    const zone = { timeZone: 'Europe/Stockholm' };
    await prisma.user.update({ where: { id: user.id }, data: { ...zone, dailyStreakLongest: 2 } });
    const streak = async (now: string) => streakOf(await prisma.user.findUniqueOrThrow({ where: { id: user.id } }), new Date(now));
    expect(streakOf(user)).toEqual({ length: 0, today: false });
    const push = (now: string) => prisma.$transaction(tx => pushStreak(tx, user.id, new Date(now)));
    await prisma.user.update({ where: { id: user.id }, data: { createdAt: new Date('2025-01-01'), dailyStreakUpdated: new Date('2025-01-01'), dailyStreakStarted: new Date('2025-01-01') } });
    await push('2025-03-29T12:00:00Z');
    expect(await streak('2025-03-29T20:00:00Z')).toEqual({ length: 1, today: true });
    await push('2025-03-30T21:30:00Z');
    await push('2025-03-30T21:40:00Z');
    await push('2025-03-30T22:30:00Z');
    expect(await streak('2025-03-31T10:00:00Z')).toEqual({ length: 3, today: true });
    expect(await streak('2025-04-01T10:00:00Z')).toEqual({ length: 3, today: false });
    expect(await streak('2025-04-02T10:00:00Z')).toEqual({ length: 0, today: false });
    await push('2025-04-05T10:00:00Z');
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect([after.dailyStreakLength, after.dailyStreakLongest]).toEqual([1, 3]);
  });
});

describe('the feed', () => {
  it('makes one line of what was done with a title in a day', async () => {
    const id = await add(season);
    for (const progress of [1, 2]) await api.userEntry.update({ userEntryId: id, progress });
    const feed = async () => groupActivity((await api.community.getFeed({ categories, following: true })).activity, d => dayOf(d));
    expect((await feed()).map(g => [g.text, g.ids.length])).toEqual([['watched episode 2 of', 2]]);
    await prisma.userActivity.updateMany({ where: { type: 'statusUpdate' }, data: { type: 'progressUpdate', additionalData: '1' } });
    expect((await feed()).map(g => g.text)).toEqual(['watched episodes 1 to 2 of']);
    await api.userEntry.update({ userEntryId: id, progress: 3, rating: 90, notes: 'good' });
    const [group] = await feed();
    expect([group!.text, group!.isReview, group!.row.log?.rating]).toEqual(['completed and reviewed', true, 90]);
    await expect((await as(await makeUser())).community.removeActivity({ ids: group!.ids })).rejects.toThrow('gone');
    await api.community.removeActivity({ ids: group!.ids });
    expect(await feed()).toEqual([]);
    expect((await stored(id)).status).toBe('completed');
  });
});

describe('the address of a title', () => {
  it('is found by its number', () => {
    expect(entryPath({ id: 7 }, 'Amélie & 千と千尋: Part 2!')).toBe('/entry/7-amelie-千と千尋-part-2');
    expect(entryPath({ id: 7 }, '!!!')).toBe('/entry/7');
    expect([entryIdOf('7-amelie'), entryIdOf('7'), entryIdOf('the-matrix'), entryIdOf('12angry')]).toEqual([7, 7, null, null]);
  });
});
