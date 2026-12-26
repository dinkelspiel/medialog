import { getProfile } from '@/server/profile';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getLog } from '@/server/social';
import { beforeAll, describe, expect, it } from 'vitest';
import { as, asRequest, didSomething, everythingIn, logEntry, makeEntry, makeUser, PASSWORD_HASH, prisma, TestUser, wipe } from './helpers';

const categories = ['Movie', 'Book', 'Series'] as ('Movie' | 'Book' | 'Series')[];
const profile = async (viewer: { id: number } | null) => {
  await asRequest(viewer);
  return getProfile('author', await validateSessionToken(), categories);
};
const library = {
  username: 'author', filterStatus: 'all', filterCategories: categories, filterStyle: 'updated',
  filterRatingRange: [0, 100] as [number, number],
} as const;

let author: TestUser, friend: TestUser, former: TestUser, fan: TestUser, stranger: TestUser;
const entries = {} as Record<'public' | 'friends' | 'private', { id: number }>;
const logs = {} as typeof entries;

// Who sees what. A friend is someone the author follows now; a fan follows the author, which gives them nothing.
const cases = () =>
  [
    ['the author', author, ['public', 'friends', 'private']],
    ['a friend', friend, ['public', 'friends']],
    ['someone the author no longer follows', former, ['public']],
    ['a follower the author does not follow', fan, ['public']],
    ['a stranger', stranger, ['public']],
    ['a visitor', null, ['public']],
  ] as const;

const seen = (value: unknown) =>
  (['public', 'friends', 'private'] as const).filter(v => everythingIn(value).includes(`${v} title`));

beforeAll(async () => {
  await wipe();
  author = await makeUser('author');
  friend = await makeUser('friend');
  former = await makeUser('former');
  fan = await makeUser('fan');
  stranger = await makeUser('stranger');
  const genre = await prisma.genre.create({ data: { name: 'g', foreignId: '1' } });
  for (const visibility of ['public', 'friends', 'private'] as const) {
    const entry = await makeEntry({ originalTitle: `${visibility} title` });
    entries[visibility] = entry;
    await prisma.entryGenre.create({ data: { entryId: entry.id, genreId: genre.id } });
    const log = await logEntry(author, entry, { visibility, rating: 80, notes: `${visibility} title note` });
    logs[visibility] = log;
    await didSomething(log);
  }
  // Through the app's own buttons: unfollowing keeps the row and sets isFollowing to false.
  const { social } = await as(author);
  await social.follow({ userId: friend.id, following: true });
  await social.follow({ userId: former.id, following: true });
  await social.follow({ userId: former.id, following: false });
  await (await as(fan)).social.follow({ userId: author.id, following: true });
  // They follow the author too, so that the author's entries can come up in their Discover.
  for (const person of [friend, former]) await (await as(person)).social.follow({ userId: author.id, following: true });
});

describe('who sees an entry', () => {
  it('in reviews', async () => {
    for (const [name, viewer, allowed] of cases()) {
      const caller = await as(viewer);
      const found = [];
      for (const v of ['public', 'friends', 'private'] as const) {
        const { reviews } = await caller.entries.getEntryPage({ entryId: entries[v].id });
        if (reviews.length) found.push(v);
      }
      expect(found, name).toEqual(allowed);
    }
  });

  it('in the library of a profile', async () => {
    for (const [name, viewer, allowed] of cases()) {
      const page = await (await as(viewer)).dashboard.getEntriesByUsername(library);
      expect(seen(page), name).toEqual(allowed);
      expect(page!.userEntries.length, name).toBe(allowed.length);
    }
  });

  it('in the feed and in the activity of a profile', async () => {
    for (const [name, viewer, allowed] of cases()) {
      const caller = await as(viewer);
      expect(seen(await caller.community.getFeed({ categories })), name).toEqual(allowed);
      expect(seen(await caller.community.getUserActivity({ userId: author.id, categories })), name).toEqual(allowed);
    }
  });

  it('on a profile, with its numbers, diary, genres, years and heatmap', async () => {
    for (const [name, viewer, allowed] of cases()) {
      const page = (await profile(viewer))!;
      expect(seen(page), name).toEqual(allowed);
      expect(page.counts.completed, name).toBe(allowed.length);
      expect(page.ratings.count, name).toBe(allowed.length);
      expect(page.diary.length, name).toBe(allowed.length);
      expect(page.genres, name).toEqual([{ name: 'g', count: allowed.length }]);
      expect(page.heat.at(-1)!.count, name).toBe(allowed.length);
    }
  });

  it('on the page of a title: friends, bars, averages and counts', async () => {
    for (const [name, viewer, allowed] of cases()) {
      const caller = await as(viewer);
      for (const v of ['public', 'friends', 'private'] as const) {
        const page = await caller.entries.getEntryPage({ entryId: entries[v].id });
        const sees = (allowed as readonly string[]).includes(v);
        expect([page.ratings.count, page.people], `${name}, ${v}`).toEqual(sees ? [1, 1] : [0, 0]);
        expect(page.ratings.average, `${name}, ${v}`).toBe(sees ? 80 : null);
        // Only of people one follows, and only what one may see of them.
        const follows = viewer !== null && [friend, former, fan].includes(viewer);
        expect(page.friends.length, `${name}, ${v}`).toBe(sees && follows ? 1 : 0);
      }
    }
  });

  it('in Discover, by rating and through friends', async () => {
    for (const [name, viewer, allowed] of cases()) {
      if (!viewer) continue;
      const caller = await as(viewer);
      const rated = await caller.entries.discover({ categories, sort: 'rating' });
      // Every title is there. That somebody rated it only shows to whoever may see that.
      expect(rated.items.length, name).toBe(3);
      expect(seen(rated.items.filter(item => item.averageRating !== null)), name).toEqual(allowed);
      const { loved } = await caller.entries.throughFriends({ categories });
      const follows = [friend, former, fan].includes(viewer);
      expect(seen(loved), name).toEqual(follows ? allowed : []);
    }
  });

  it('at its own address, and in likes and comments on it', async () => {
    for (const [name, viewer, allowed] of cases()) {
      await asRequest(viewer);
      const caller = await as(viewer);
      for (const v of ['public', 'friends', 'private'] as const) {
        const sees = (allowed as readonly string[]).includes(v);
        const log = await getLog(logs[v].id, await validateSessionToken());
        expect(!!log, `${name}, ${v}`).toBe(sees);
        if (!viewer) continue;
        const asked = await Promise.allSettled([
          caller.social.comments({ userEntryId: logs[v].id }),
          caller.social.like({ userEntryId: logs[v].id, liked: true }),
          caller.social.comment({ userEntryId: logs[v].id, body: 'hello' }),
        ]);
        expect(asked.map(a => a.status), `${name}, ${v}`).toEqual(Array(3).fill(sees ? 'fulfilled' : 'rejected'));
      }
    }
    await prisma.userEntryComment.deleteMany();
    await prisma.userEntryLike.deleteMany();
  });

  it('of a title watched twice, only the time that is hidden is hidden', async () => {
    const entry = await makeEntry({ originalTitle: 'secret title' });
    const first = await logEntry(author, entry, { watchedAt: new Date('2024-01-01') });
    await didSomething(first, { additionalData: 'completed|0' });
    const again = await logEntry(author, entry, { visibility: 'private', watchedAt: new Date('2025-01-01'), rating: 10 });
    await didSomething(again, { additionalData: 'completed|1' });
    const feed = async (viewer: TestUser | null) =>
      (await (await as(viewer)).community.getFeed({ categories })).activity.filter(a => a.entry.id === entry.id).map(a => a.additionalData);
    expect(await feed(null)).toEqual(['completed|0']);
    expect(await feed(author)).toEqual(['completed|1', 'completed|0']);
    const inLibrary = async (viewer: TestUser | null) => (await (await as(viewer)).dashboard.getEntriesByUsername({ ...library, filterTitle: 'secret' }))!.userEntries;
    expect(await inLibrary(null)).toMatchObject([{ id: first.id, rating: null, times: 1 }]);
    expect(await inLibrary(author)).toMatchObject([{ id: again.id, rating: 10, times: 2 }]);
    await prisma.entry.delete({ where: { id: entry.id } });
  });

  it('activity that belongs to no entry is for its owner alone', async () => {
    const entry = await makeEntry({ originalTitle: 'orphan title' });
    await prisma.userActivity.create({ data: { userId: author.id, entryId: entry.id, type: 'statusUpdate', additionalData: 'completed|0' } });
    const sees = async (viewer: TestUser | null) => everythingIn(await (await as(viewer)).community.getFeed({ categories })).includes('orphan title');
    expect([await sees(author), await sees(friend), await sees(null)]).toEqual([true, false, false]);
    await prisma.entry.delete({ where: { id: entry.id } });
  });
});

describe('following and unfollowing', () => {
  it('is one row however often it is pressed, and unfollowing shows nowhere', async () => {
    const other = await makeUser();
    const { social } = await as(author);
    await Promise.all([1, 2, 3].map(() => social.follow({ userId: other.id, following: true }).catch(() => {})));
    expect(await prisma.userFollow.count({ where: { followId: other.id } })).toBe(1);
    await social.follow({ userId: other.id, following: false });
    const visitor = await as(null);
    expect((await visitor.social.follows({ userId: author.id, kind: 'following' })).map(p => p.username)).toEqual(['friend']);
    expect(everythingIn(await profile(null))).not.toContain(other.username);
  });
});

describe('removing an entry', () => {
  it('takes its activity, likes and comments along, and leaves those of the other times', async () => {
    const entry = await makeEntry();
    const first = await logEntry(author, entry, { watchedAt: new Date('2024-01-01') });
    const second = await logEntry(author, entry, { watchedAt: new Date('2024-02-01') });
    for (const log of [first, second]) await didSomething(log);
    await prisma.userActivity.create({ data: { userId: author.id, entryId: entry.id, type: 'statusUpdate', additionalData: 'old|0' } });
    const { social } = await as(friend);
    await social.like({ userEntryId: second.id, liked: true });
    await social.comment({ userEntryId: second.id, body: 'x' });
    const { userEntry } = await as(author);
    const left = () => prisma.userActivity.count({ where: { entryId: entry.id } });
    await expect((await as(friend)).userEntry.remove({ userEntryId: first.id })).rejects.toThrow('isn’t in your library');
    expect((await userEntry.remove({ userEntryId: second.id })).current?.id).toBe(first.id);
    expect(await left()).toBe(2);
    expect(await prisma.userEntryLike.count()).toBe(0);
    expect(await prisma.userEntryComment.count()).toBe(0);
    expect((await userEntry.remove({ userEntryId: first.id })).current).toBeNull();
    expect(await left()).toBe(0);
  });
});

describe('what an answer never has', () => {
  it('is an email address or a password hash of somebody else', async () => {
    // The person who invited you used to come along whole.
    await prisma.user.update({ where: { id: friend.id }, data: { invitedById: stranger.id } });
    for (const viewer of [null, friend]) {
      const caller = await as(viewer);
      const answers = [
        await caller.community.getFeed({ categories }),
        await caller.community.getUserActivity({ userId: author.id, categories }),
        await caller.dashboard.getEntriesByUsername(library),
        await caller.entries.getEntryPage({ entryId: entries.public.id }),
        await profile(viewer),
        await caller.social.follows({ userId: author.id, kind: 'followers' }),
        await getLog(logs.public.id, null),
        ...(viewer ? [await caller.social.people({}), await caller.social.notifications()] : []),
      ];
      for (const answer of answers) {
        expect(everythingIn(answer)).not.toContain('@secret.example');
        expect(everythingIn(answer)).not.toContain(PASSWORD_HASH);
      }
    }
  });
});

describe('pages of activity', () => {
  it('neither skip nor repeat a row, also when many have the same time', async () => {
    const entry = await makeEntry();
    const writer = await makeUser('writer');
    const log = await logEntry(writer, entry);
    const createdAt = new Date('2024-01-01');
    await prisma.userActivity.createMany({
      data: Array.from({ length: 27 }, (_, i) => ({
        userId: writer.id, entryId: entry.id, userEntryId: log.id, type: 'statusUpdate' as const, additionalData: `watching|${i}`, createdAt,
      })),
    });
    const caller = await as(null);
    const ids: number[] = [];
    let cursor: string | undefined;
    do {
      const page = await caller.community.getUserActivity({ userId: writer.id, categories, cursor });
      ids.push(...page.activity.map(a => a.id));
      // The row a page ended with may be taken back before the next one is asked for.
      if (ids.length === 20) await prisma.userActivity.delete({ where: { id: ids[19] } });
      cursor = page.nextCursor;
    } while (cursor);
    expect(ids.length).toBe(27);
    expect(new Set(ids).size).toBe(27);
  });
});
