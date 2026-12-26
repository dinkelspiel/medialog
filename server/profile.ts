import { calendarDays, dayOf } from '@/lib/days';
import { currentEntry } from '@/lib/library';
import { Prisma } from '@/prisma/generated/client';
import type { Category } from '@/prisma/generated/enums';
import type { SafeUser } from '@/server/auth/validateSession';
import { Viewer, visibleActivity, visibleSql, visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { sqlRows } from '@/server/sql';
import { posterSelect } from './library/select';
import { personSelect } from './people';
import { streakOf } from './streak';

/** A year, and the week it is now. */
const HEAT_WEEKS = 53;

/** How much somebody did on each day, from a Monday to today: an episode counts for one, and so does anything else. */
const heatOf = async (user: { id: number; timeZone: string | null }, viewer: Viewer, categories: Category[]) => {
  const today = dayOf(new Date(), user.timeZone);
  const days = calendarDays(today, HEAT_WEEKS);
  const since = new Date(Date.now() - (days.length + 1) * 86_400_000);
  const entry = { category: { in: categories } };
  const [activity, watched] = await Promise.all([
    prisma.userActivity.findMany({
      where: { AND: visibleActivity(viewer), userId: user.id, createdAt: { gte: since }, entry },
      select: { createdAt: true, progressFrom: true, progressTo: true, entryId: true, entry: { select: { category: true } } },
    }),
    prisma.userEntry.findMany({
      where: { AND: visibleTo(viewer), userId: user.id, watchedAt: { gte: since }, entry },
      select: { watchedAt: true, entryId: true },
    }),
  ]);
  const counts = new Map<string, number>();
  const told = new Set<string>();
  const add = (day: string, count: number) => counts.set(day, (counts.get(day) ?? 0) + count);
  for (const row of activity) {
    const day = dayOf(row.createdAt, user.timeZone);
    told.add(`${day}|${row.entryId}`);
    const episodes = row.entry.category === 'Series' && row.progressTo !== null ? row.progressTo - (row.progressFrom ?? 0) : 1;
    add(day, Math.max(1, Math.min(episodes, 50)));
  }
  // Something logged later for a day in the past is on that day too.
  for (const row of watched) {
    const day = dayOf(row.watchedAt!, user.timeZone);
    if (!told.has(`${day}|${row.entryId}`)) add(day, 1);
  }
  return days.map(day => ({ day, count: counts.get(day) ?? 0 }));
};

/** A profile as one viewer sees it: every number on it is made of what they may see. Null when there is nobody. */
export const getProfile = async (username: string, viewer: SafeUser, categories: Category[]) => {
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      ...personSelect, bio: true, createdAt: true, timeZone: true,
      dailyStreakLength: true, dailyStreakLongest: true, dailyStreakStarted: true, dailyStreakUpdated: true,
      followers: { where: { isFollowing: true }, select: { userId: true } },
      following: { where: { isFollowing: true }, select: { followId: true } },
    },
  });
  if (!user) return null;

  const mine = { userId: user.id, AND: visibleTo(viewer), entry: { category: { in: categories } } };
  const [all, heat, lists, genres] = await Promise.all([
    prisma.userEntry.findMany({
      where: mine,
      select: { id: true, entryId: true, status: true, rating: true, progress: true, watchedAt: true, createdAt: true, updatedAt: true },
    }),
    heatOf(user, viewer, categories),
    prisma.userList.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true, name: true,
        _count: { select: { entries: true } },
        entries: { orderBy: [{ order: 'asc' }, { id: 'asc' }], take: 4, select: { entry: { select: { posterPath: true } } } },
      },
    }),
    categories.length
      ? sqlRows<{ name: string; count: number }>`
          SELECT g.name, COUNT(DISTINCT ue.entryId) AS count FROM UserEntry ue
          JOIN Entry e ON e.id = ue.entryId JOIN EntryGenre eg ON eg.entryId = e.id JOIN Genre g ON g.id = eg.genreId
          WHERE ue.userId = ${user.id} AND ue.status = 'completed' AND e.category IN (${Prisma.join(categories)}) AND ${visibleSql('ue', viewer)}
          GROUP BY g.id, g.name ORDER BY count DESC, g.name`
      : [],
  ]);

  const byTitle = new Map<number, typeof all>();
  for (const entry of all) byTitle.set(entry.entryId, [...(byTitle.get(entry.entryId) ?? []), entry]);
  const current = [...byTitle.values()].map(times => currentEntry(times)!);
  const time = (date: Date | null) => date?.getTime() ?? 0;
  const completed = all.filter(e => e.status === 'completed').sort((a, b) => time(b.watchedAt) - time(a.watchedAt) || b.id - a.id);
  const once = <T extends { entryId: number }>(entries: T[]) => entries.filter((e, i) => entries.findIndex(o => o.entryId === e.entryId) === i);

  const favorites = once(completed.filter(e => e.rating !== null).sort((a, b) => b.rating! - a.rating! || time(b.watchedAt) - time(a.watchedAt))).slice(0, 4);
  const latest = once(completed).slice(0, 4);
  const diary = completed.filter(e => e.watchedAt).slice(0, 10);
  const planned = current.filter(e => e.status === 'planning').sort((a, b) => time(b.createdAt) - time(a.createdAt));
  const inProgress = current.filter(e => e.status === 'watching').sort((a, b) => time(b.updatedAt) - time(a.updatedAt));

  const shown = [...new Set([...favorites, ...latest, ...diary, ...planned.slice(0, 4), ...inProgress.slice(0, 12)].map(e => e.entryId))];
  const titles = new Map((await prisma.entry.findMany({ where: { id: { in: shown } }, select: posterSelect(viewer) })).map(e => [e.id, e]));
  const withTitle = <T extends { entryId: number }>(entries: T[]) => entries.flatMap(e => (titles.has(e.entryId) ? [{ ...e, entry: titles.get(e.entryId)! }] : []));

  const bars = Array<number>(10).fill(0);
  const ratings = once(completed).flatMap(e => (e.rating === null ? [] : [e.rating]));
  for (const rating of ratings) bars[Math.min(Math.max(Math.ceil(rating / 10), 1), 10) - 1]!++;

  const yearOf = (date: Date) => dayOf(date, user.timeZone).slice(0, 4);
  const years = [...new Set(completed.flatMap(e => (e.watchedAt ? [yearOf(e.watchedAt)] : [])))].map(Number).sort((a, b) => b - a);
  const thisYear = dayOf(new Date(), user.timeZone).slice(0, 4);

  return {
    user: { id: user.id, username: user.username, avatar: user.avatar, bio: user.bio },
    own: viewer?.id === user.id,
    followed: user.followers.some(f => f.userId === viewer?.id),
    followsYou: user.following.some(f => f.followId === viewer?.id),
    streak: { ...streakOf(user), longest: user.dailyStreakLongest },
    counts: {
      completed: completed.length,
      thisYear: completed.filter(e => e.watchedAt && yearOf(e.watchedAt) === thisYear).length,
      followers: user.followers.length,
      following: user.following.length,
    },
    favorites: withTitle(favorites),
    latest: withTitle(latest),
    diary: withTitle(diary).map(e => ({ id: e.id, day: dayOf(e.watchedAt!, user.timeZone), entry: e.entry })),
    planned: { count: planned.length, posters: withTitle(planned.slice(0, 4)).map(e => e.entry.posterPath) },
    inProgress: { count: inProgress.length, entries: withTitle(inProgress.slice(0, 12)) },
    ratings: { bars, count: ratings.length },
    genres: genres.map(g => ({ name: g.name, count: g.count })),
    lists: lists.map(l => ({ id: l.id, name: l.name, count: l._count.entries, posters: l.entries.map(e => e.entry.posterPath) })),
    heat,
    years,
  };
};
export type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** The people who follow somebody, or whom they follow, each with whether the viewer follows them. */
export const getFollows = async (userId: number, kind: 'followers' | 'following', viewer: Viewer) => {
  const select = {
    ...personSelect, bio: true,
    followers: { where: { userId: viewer?.id ?? 0, isFollowing: true }, select: { id: true } },
  } satisfies Prisma.UserSelect;
  const people =
    kind === 'followers'
      ? (await prisma.userFollow.findMany({ where: { followId: userId, isFollowing: true }, select: { user: { select } }, orderBy: { updatedAt: 'desc' } })).map(f => f.user)
      : (await prisma.userFollow.findMany({ where: { userId, isFollowing: true }, select: { follow: { select } }, orderBy: { updatedAt: 'desc' } })).map(f => f.follow);
  return people.map(({ followers, ...person }) => ({ ...person, followed: followers.length > 0 }));
};
