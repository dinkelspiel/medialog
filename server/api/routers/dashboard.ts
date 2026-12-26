import { createTRPCRouter, protectedProcedure, publicProcedure } from '@/server/api/trpc';
import { validateSessionTokenFromHeaders } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { continueOf, libraryPage, librarySortings } from '@/server/library/query';
import z from 'zod';

const category = z.enum(['Book', 'Movie', 'Series']);

const libraryInput = z.object({
  cursor: z.number().int().min(0).nullish(),
  limit: z.number().int().min(1).max(100).default(60),
  filterStatus: z.enum(['all', 'planning', 'watching', 'paused', 'dnf', 'completed']),
  filterCategories: z.array(category),
  filterTitle: z.string().max(200).default(''),
  filterStyle: z.enum(librarySortings),
  filterRatingRange: z.tuple([z.number(), z.number()]),
});
const pageOf = (input: z.infer<typeof libraryInput>) => ({
  status: input.filterStatus,
  categories: input.filterCategories,
  query: input.filterTitle,
  sort: input.filterStyle,
  ratings: input.filterRatingRange as [number, number],
  offset: input.cursor ?? 0,
  limit: input.limit,
});

/** Libraries: your own on Home, and other people's. */
export const dashboardRouter = createTRPCRouter({
  getEntries: protectedProcedure
    .input(libraryInput)
    .query(({ ctx, input }) => libraryPage({ viewer: ctx.user, userId: ctx.user.id, ...pageOf(input) })),
  getContinue: protectedProcedure
    .input(z.object({ categories: z.array(category) }))
    .query(({ ctx, input }) => continueOf(ctx.user, input.categories)),
  /** Null when there is nobody of that name. */
  getEntriesByUsername: publicProcedure
    .input(libraryInput.extend({ username: z.string() }))
    .query(async ({ ctx, input }) => {
      const [viewer, user] = await Promise.all([
        validateSessionTokenFromHeaders(ctx.headers),
        prisma.user.findUnique({ where: { username: input.username }, select: { id: true } }),
      ]);
      return user && libraryPage({ viewer, userId: user.id, ...pageOf(input) });
    }),
});
