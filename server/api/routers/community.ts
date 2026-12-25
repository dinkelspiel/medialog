import prisma from '@/server/db';
import { createTRPCRouter, publicProcedure } from '../trpc';
import { getDefaultWhereForTranslations } from './dashboard_';
import { validateSessionTokenFromHeaders } from '@/server/auth/validateSession';
import { visibleActivityIds } from '@/server/auth/visibility';
import { subMonths } from 'date-fns';
import { z } from 'zod';
import { Category } from '@/prisma/generated/browser';

const categoriesSchema = z.array(
  z.string().refine(e => ['Book', 'Movie', 'Series'].includes(e))
);

/** A page of what people did, as far as the viewer may see it. The cursor is the last row of the page before. */
const activityPage = async ({
  viewer,
  limit,
  ...filter
}: {
  viewer: Awaited<ReturnType<typeof validateSessionTokenFromHeaders>>;
  userId?: number;
  categories: string[];
  cursor?: number | null;
  limit: number;
}) => {
  const ids = await visibleActivityIds({ viewer, ...filter, take: limit + 1 });
  const activity = await prisma.userActivity.findMany({
    where: { id: { in: ids.slice(0, limit) } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      user: { select: { id: true, username: true } },
      entry: { include: { translations: getDefaultWhereForTranslations(viewer) } },
    },
  });

  return {
    activity,
    nextCursor: ids.length > limit ? ids[limit - 1] : undefined,
  };
};

export const communityRouter = createTRPCRouter({
  getUserActivity: publicProcedure
    .input(
      z.object({
        userId: z.number(),
        categories: categoriesSchema,
        cursor: z.number().nullish(),
      })
    )
    .query(async ({ input, ctx }) => {
      const authUser = await validateSessionTokenFromHeaders(ctx.headers);

      return activityPage({
        viewer: authUser,
        userId: input.userId,
        categories: input.categories,
        cursor: input.cursor,
        limit: 10,
      });
    }),
  getFeed: publicProcedure
    .input(
      z.object({
        categories: categoriesSchema,
        cursor: z.number().nullish(),
      })
    )
    .query(async ({ input, ctx }) => {
      const authUser = await validateSessionTokenFromHeaders(ctx.headers);

      return activityPage({
        viewer: authUser,
        categories: input.categories,
        cursor: input.cursor,
        limit: 50,
      });
    }),
  getTrending: publicProcedure
    .input(
      z.object({
        categories: categoriesSchema,
      })
    )
    .query(async ({ctx, input}) => {
    const authUser = await validateSessionTokenFromHeaders(ctx.headers);
    const oneMonthAgo = subMonths(new Date(), 1);

    const counts = await prisma.userActivity.groupBy({
      by: ['entryId'],
      where: {
        createdAt: { gte: oneMonthAgo },
        entry: {
          category: {
            in: input.categories as Category[],
          },
        },
      },
      _count: { entryId: true },
      orderBy: { _count: { entryId: 'desc' } },
      take: 4,
    });

    if (counts.length === 0) return [];

    const entryIds = counts.map(c => c.entryId);

    const entries = await prisma.entry.findMany({
      where: { id: { in: entryIds } },
      select: {
        id: true,
        originalTitle: true,
        posterPath: true,
        releaseDate: true,
        category: true,
        slug: true,
        _count: { select: { userEntries: true } },
        userEntries: authUser
          ? {
              where: { userId: authUser.id },
              take: 1,
              select: { id: true },
            }
          : false,
        translations: getDefaultWhereForTranslations(authUser),
      },
    });

    const averages = await prisma.userEntry.groupBy({
      by: ['entryId'],
      where: { entryId: { in: entryIds }, rating: { not: null } },
      _avg: { rating: true },
    });

    const avgMap = new Map(averages.map(a => [a.entryId, a._avg.rating]));
    const entryMap = new Map(entries.map(e => [e.id, e]));

    return counts
      .map(c => {
        const entry = entryMap.get(c.entryId)!;
        return {
          entry,
          userEntriesPastMonth: c._count.entryId,
          hasUserEntry:
            'userEntries' in entry &&
            Array.isArray(entry.userEntries) &&
            entry.userEntries.length > 0,
          averageRating: avgMap.get(c.entryId) ?? null,
        };
      })
      .filter(e => e.userEntriesPastMonth > 0);
  }),
});
