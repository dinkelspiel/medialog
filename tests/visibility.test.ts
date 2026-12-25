import Profile from '@/app/(app)/users/[username]/page';
import ActivityHistory from '@/app/(app)/users/[username]/_components/activityHistory';
import GenreOverview from '@/app/(app)/users/[username]/_components/genreOverview';
import { getUserDiary } from '@/app/(app)/users/[username]/_components/diary';
import { DELETE as unfollow, POST as followRoute } from '@/app/api/user/follows/[followId]/route';
import { beforeAll, describe, expect, it } from 'vitest';
import { as, asRequest, everythingIn, logEntry, makeEntry, makeUser, PASSWORD_HASH, prisma, TestUser, wipe } from './helpers';

const categories = ['Movie', 'Book', 'Series'];
const library = {
  username: 'author', filterStatus: 'all', filterCategories: categories, filterStyle: 'updated',
  filterRatingRange: [0, 100] as [number, number],
} as const;

let author: TestUser, friend: TestUser, former: TestUser, fan: TestUser, stranger: TestUser;
const entries = {} as Record<'public' | 'friends' | 'private', { id: number }>;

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
    await logEntry(author, entry, { visibility, rating: 80, notes: `${visibility} title note` });
    await prisma.userActivity.create({
      data: { userId: author.id, entryId: entry.id, type: 'statusUpdate', additionalData: 'completed|0' },
    });
  }
  // Through the app's own buttons: unfollowing keeps the row and sets isFollowing to false.
  await asRequest(author);
  const params = (user: TestUser) => ({ params: Promise.resolve({ followId: String(user.id) }) });
  await followRoute(null as never, params(friend));
  await followRoute(null as never, params(former));
  await unfollow(null as never, params(former));
  await asRequest(fan);
  await followRoute(null as never, params(author));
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

  it('on the profile page, with its numbers, diary, genres and heatmap', async () => {
    for (const [name, viewer, allowed] of cases()) {
      await asRequest(viewer);
      const page = await Profile({ params: Promise.resolve({ username: 'author' }) });
      const all = everythingIn(page);
      expect(seen(page), name).toEqual(allowed);
      expect(all, name).toContain(`"totalRatings":${allowed.length}`);
      expect(Object.values(await getUserDiary(author.id, categories as never)).flat().length, name).toBe(allowed.length);
      expect(everythingIn(await GenreOverview({ profileUser: author })), name).toContain(`"count":${allowed.length}`);
      const heat = everythingIn(await ActivityHistory({ profileUser: author, categories: categories as never }));
      expect(heat, name).toContain(`"count":${allowed.length}`);
    }
  });

  it('a private rewatch hides what was done with the title, and so does removing it', async () => {
    const entry = await makeEntry({ originalTitle: 'secret title' });
    const activity = { userId: author.id, entryId: entry.id, type: 'statusUpdate', additionalData: 'completed|0' } as const;
    await logEntry(author, entry);
    await prisma.userActivity.create({ data: activity });
    const feed = async (viewer: TestUser | null) =>
      everythingIn(await (await as(viewer)).community.getFeed({ categories })).includes('secret title');
    expect(await feed(null)).toBe(true);
    const rewatch = await logEntry(author, entry, { visibility: 'private' });
    expect(await feed(null)).toBe(false);
    expect(await feed(friend)).toBe(false);
    expect(await feed(author)).toBe(true);
    await prisma.userEntry.deleteMany({ where: { entryId: entry.id } });
    expect(rewatch.id).toBeGreaterThan(0);
    expect(await feed(null)).toBe(false);
    await prisma.userActivity.deleteMany({ where: { entryId: entry.id } });
  });
});

describe('following and unfollowing', () => {
  it('twice each leaves nothing behind that still counts', async () => {
    const other = await makeUser();
    const params = { params: Promise.resolve({ followId: String(other.id) }) };
    await asRequest(author);
    await followRoute(null as never, params);
    await followRoute(null as never, params);
    // As an earlier version could leave it.
    await prisma.userFollow.create({ data: { userId: author.id, followId: other.id, isFollowing: true } });
    await unfollow(null as never, params);
    expect(await prisma.userFollow.count({ where: { followId: other.id, isFollowing: true } })).toBe(0);
    await asRequest(null);
    expect(everythingIn(await Profile({ params: Promise.resolve({ username: 'author' }) }))).not.toContain(other.username);
  });
});

describe('removing an entry', () => {
  it('takes its activity along, and leaves that of the other times', async () => {
    const entry = await makeEntry();
    const at = (day: number) => new Date(Date.UTC(2024, 0, day));
    const first = await logEntry(author, entry, { createdAt: at(1) });
    const second = await logEntry(author, entry, { createdAt: at(10), visibility: 'private' });
    for (const day of [2, 11]) {
      await prisma.userActivity.create({ data: { userId: author.id, entryId: entry.id, type: 'statusUpdate', additionalData: 'completed|0', createdAt: at(day) } });
    }
    const caller = await as(author);
    const left = async () => (await prisma.userActivity.findMany({ where: { entryId: entry.id } })).map(a => a.createdAt.getUTCDate());
    await caller.userEntry.remove({ userEntryId: second.id });
    expect(await left()).toEqual([2]);
    await expect((await as(friend)).userEntry.remove({ userEntryId: first.id })).rejects.toThrow('isn’t in your library');
    await caller.userEntry.remove({ userEntryId: first.id });
    expect(await left()).toEqual([]);
  });
});

describe('what an answer never has', () => {
  it('is an email address or a password hash of somebody else', async () => {
    // The person who invited you used to come along whole.
    await prisma.user.update({ where: { id: friend.id }, data: { invitedById: stranger.id } });
    for (const viewer of [null, friend]) {
      const caller = await as(viewer);
      await asRequest(viewer);
      const answers = [
        await caller.community.getFeed({ categories }),
        await caller.community.getUserActivity({ userId: author.id, categories }),
        await caller.dashboard.getUserByUsername({ username: 'author' }),
        await caller.dashboard.getEntriesByUsername(library),
        await caller.entries.getEntryPage({ entryId: entries.public.id }),
        await Profile({ params: Promise.resolve({ username: 'author' }) }),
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
    await logEntry(writer, entry);
    const createdAt = new Date('2024-01-01');
    await prisma.userActivity.createMany({
      data: Array.from({ length: 27 }, (_, i) => ({
        userId: writer.id, entryId: entry.id, type: 'statusUpdate' as const, additionalData: `watching|${i}`, createdAt,
      })),
    });
    const caller = await as(null);
    const ids: number[] = [];
    let cursor: number | undefined;
    do {
      const page = await caller.community.getUserActivity({ userId: writer.id, categories, cursor });
      ids.push(...page.activity.map(a => a.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(ids.length).toBe(27);
    expect(new Set(ids).size).toBe(27);
  });
});
