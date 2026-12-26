import { Prisma } from '@/prisma/generated/client';
import { createTRPCRouter, protectedProcedure, publicProcedure } from '@/server/api/trpc';
import { validateSessionTokenFromHeaders } from '@/server/auth/validateSession';
import { visibleSql } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { sqlRows } from '@/server/sql';
import { posters } from '@/server/discover';
import { isCurrentSql } from '@/server/library/query';
import { activityPage } from '@/server/social';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

const categories = z.array(z.enum(['Book', 'Movie', 'Series']));
const cursor = z.string().regex(/^\d+_\d+$/).nullish();

export const communityRouter = createTRPCRouter({
  getUserActivity: publicProcedure
    .input(z.object({ userId: z.number().int(), categories, cursor }))
    .query(async ({ input, ctx }) =>
      activityPage({ viewer: await validateSessionTokenFromHeaders(ctx.headers), ...input, limit: 20 })
    ),
  getFeed: publicProcedure
    .input(z.object({ categories, cursor, following: z.boolean().default(false) }))
    .query(async ({ input, ctx }) =>
      activityPage({ viewer: await validateSessionTokenFromHeaders(ctx.headers), ...input, limit: 50 })
    ),
  /** The titles most was done with in the last thirty days. */
  getTrending: publicProcedure
    .input(z.object({ categories }))
    .query(async ({ ctx, input }) => {
      if (input.categories.length === 0) return [];
      const viewer = await validateSessionTokenFromHeaders(ctx.headers);
      const rows = await sqlRows<{ id: number; average: number | null }>`
        SELECT a.entryId AS id, (SELECT AVG(ue.rating) FROM UserEntry ue WHERE ue.entryId = a.entryId AND ${visibleSql('ue', viewer)} AND ${isCurrentSql(viewer)}) AS average
        FROM UserActivity a JOIN Entry e ON e.id = a.entryId JOIN UserEntry l ON l.id = a.userEntryId
        WHERE a.createdAt > NOW() - INTERVAL 30 DAY AND e.category IN (${Prisma.join(input.categories)}) AND ${visibleSql('l', viewer)}
        GROUP BY a.entryId ORDER BY COUNT(DISTINCT a.userId) DESC, COUNT(*) DESC, MAX(a.createdAt) DESC LIMIT 4`;
      const average = new Map(rows.map(row => [row.id, row.average]));
      return (await posters(rows.map(row => row.id), viewer)).map(entry => ({ ...entry, averageRating: average.get(entry.id) ?? null }));
    }),
  /** Takes rows out of your own activity. What you logged stays. */
  removeActivity: protectedProcedure
    .input(z.object({ ids: z.array(z.number().int()).min(1).max(200) }))
    .mutation(async ({ input, ctx }) => {
      const { count } = await prisma.userActivity.deleteMany({ where: { id: { in: input.ids }, userId: ctx.user.id } });
      if (count === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'It is gone already' });
      return { count };
    }),
});
