import type { Category } from '@/prisma/generated/enums';
import type { Prisma } from '@/prisma/generated/client';
import { getDefaultWhereForTranslations } from '@/server/api/routers/dashboard_';
import type { SafeUser } from '@/server/auth/validateSession';
import { visibleActivity, visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { posterSelect } from './library/select';
import { personSelect } from './people';

/** Rows from before December 2026 that only marked a day on the heatmap. */
const notAMarker: Prisma.UserActivityWhereInput = { NOT: { type: 'progressUpdate', additionalData: '' } };

/**
 * A page of what people did, newest first, as far as the viewer may see it. Every row has what its entry says now; `groupActivity` in lib/activity makes one line of a day's progress.
 */
export const activityPage = async ({
  viewer, userId, following = false, categories, cursor, limit,
}: {
  viewer: SafeUser;
  /** Of one person. */
  userId?: number;
  /** Of the people the viewer follows, and the viewer. */
  following?: boolean;
  categories: Category[];
  /** The last row of the page before: when and which. The row itself may be gone by now. */
  cursor?: string | null;
  limit: number;
}) => {
  const [at, id] = cursor?.split('_').map(Number) ?? [];
  const last = at && id ? { createdAt: new Date(at), id } : null;
  const rows = await prisma.userActivity.findMany({
    where: {
      AND: [
        visibleActivity(viewer),
        notAMarker,
        ...(last ? [{ OR: [{ createdAt: { lt: last.createdAt } }, { createdAt: last.createdAt, id: { lt: last.id } }] }] : []),
        ...(following && viewer
          ? [{ OR: [{ userId: viewer.id }, { user: { followers: { some: { userId: viewer.id, isFollowing: true } } } }] }]
          : []),
      ],
      userId,
      entry: { category: { in: categories } },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    select: {
      id: true, type: true, additionalData: true, progressFrom: true, progressTo: true, createdAt: true,
      user: { select: personSelect },
      entry: { select: posterSelect(viewer) },
      userEntry: {
        select: {
          id: true, rating: true, notes: true, status: true,
          _count: { select: { likes: true, comments: true } },
          likes: { where: { userId: viewer?.id ?? 0 }, select: { userId: true } },
        },
      },
    },
  });
  const activity = rows.slice(0, limit).map(({ userEntry, ...row }) => ({
    ...row,
    log: userEntry && {
      id: userEntry.id, rating: userEntry.rating, notes: userEntry.notes, status: userEntry.status,
      likes: viewer ? userEntry._count.likes : 0, comments: viewer ? userEntry._count.comments : 0, liked: userEntry.likes.length > 0,
    },
  }));

  // A review of something the viewer is in the middle of stays folded.
  const watching = viewer
    ? await prisma.userEntry.findMany({
        where: { userId: viewer.id, status: { in: ['watching', 'paused'] }, entryId: { in: activity.map(a => a.entry.id) } },
        select: { entryId: true },
      })
    : [];
  const midway = new Set(watching.map(w => w.entryId));
  return {
    activity: activity.map(a => ({ ...a, midway: midway.has(a.entry.id) && a.user.id !== viewer?.id })),
    nextCursor: rows.length > limit ? `${activity.at(-1)!.createdAt.getTime()}_${activity.at(-1)!.id}` : undefined,
  };
};
export type ActivityRow = Awaited<ReturnType<typeof activityPage>>['activity'][number];

/** One log with a page of its own. Null when there is none, or not for this viewer: the two look the same from outside. */
export const getLog = async (userEntryId: number, viewer: SafeUser) => {
  const log = await prisma.userEntry.findFirst({
    where: { id: userEntryId, AND: visibleTo(viewer) },
    select: {
      id: true, status: true, rating: true, notes: true, progress: true, watchedAt: true, createdAt: true, visibility: true,
      user: { select: personSelect },
      entry: { select: { ...posterSelect(viewer), backdropPath: true } },
      _count: { select: { comments: true } },
    },
  });
  if (!log) return null;
  // Who answered is for people with an account.
  const likes = viewer
    ? await prisma.userEntryLike.findMany({ where: { userEntryId: log.id }, select: { user: { select: personSelect } }, orderBy: { createdAt: 'desc' }, take: 100 })
    : [];
  const { _count, ...rest } = log;
  const midway =
    !!viewer && viewer.id !== log.user.id &&
    (await prisma.userEntry.count({ where: { userId: viewer.id, entryId: log.entry.id, status: { in: ['watching', 'paused'] } } })) > 0;
  return {
    ...rest,
    midway,
    likes: likes.map(l => l.user),
    comments: viewer ? _count.comments : 0,
  };
};

const seenEverything = new Date(0);

/**
 * What the bell shows: who followed somebody, and liked or commented on what they logged, or answered under a log they
 * commented on. It is made when it is read, from what is there and what the reader may see now. So taking back a like
 * takes it from the bell too, and an entry that was made private is not named.
 */
export const notificationsOf = async (user: NonNullable<SafeUser>, take = 50) => {
  const { notificationsSeenAt, createdAt } = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { notificationsSeenAt: true, createdAt: true },
  });
  const seenAt = notificationsSeenAt ?? createdAt ?? seenEverything;
  const newest = { orderBy: { createdAt: 'desc' as const }, take };
  const log = {
    select: {
      id: true, userId: true,
      user: { select: { username: true } },
      entry: { select: { id: true, category: true, originalTitle: true, posterPath: true, translations: { ...getDefaultWhereForTranslations(user), select: { name: true }, take: 1 } } },
    },
  };
  const [follows, likes, comments] = await Promise.all([
    prisma.userFollow.findMany({
      where: { followId: user.id, isFollowing: true },
      select: { id: true, createdAt: true, user: { select: { ...personSelect, followers: { where: { userId: user.id, isFollowing: true }, select: { id: true } } } } },
      ...newest,
    }),
    prisma.userEntryLike.findMany({
      where: { userEntry: { userId: user.id }, userId: { not: user.id } },
      select: { createdAt: true, user: { select: personSelect }, userEntry: log },
      ...newest,
    }),
    prisma.userEntryComment.findMany({
      where: {
        userId: { not: user.id },
        userEntry: { AND: [visibleTo(user), { OR: [{ userId: user.id }, { comments: { some: { userId: user.id } } }] }] },
      },
      select: { id: true, createdAt: true, body: true, user: { select: personSelect }, userEntry: log },
      ...newest,
    }),
  ]);
  const items = [
    ...follows.map(({ user: { followers, ...person }, ...f }) => ({ key: `follow-${f.id}`, kind: 'follow' as const, at: f.createdAt, person, followsBack: followers.length > 0, log: null, body: null })),
    ...likes.map(l => ({ key: `like-${l.user.id}-${l.userEntry.id}`, kind: 'like' as const, at: l.createdAt, person: l.user, followsBack: null, log: l.userEntry, body: null })),
    ...comments.map(c => ({ key: `comment-${c.id}`, kind: 'comment' as const, at: c.createdAt, person: c.user, followsBack: null, log: c.userEntry, body: c.body })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, take)
    .map(item => ({ ...item, unread: item.at > seenAt }));
  return { items, unread: items.filter(item => item.unread).length };
};
