import { createTRPCRouter, protectedProcedure, publicProcedure } from '@/server/api/trpc';
import { validateSessionTokenFromHeaders } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { discover, posters, throughFriends } from '@/server/discover';
import { getEntryPage } from '@/server/entryPage';
import { searchEntryIds } from '@/server/meilisearch';
import { TRPCError } from '@trpc/server';
import z from 'zod';

const categories = z.array(z.enum(['Book', 'Movie', 'Series']));

export const entriesRouter = createTRPCRouter({
  discover: protectedProcedure
    .input(z.object({
      query: z.string().max(200).default(''),
      categories,
      sort: z.enum(['az', 'rating']),
      libraryStatus: z.enum(['all', 'in-library', 'not-in-library']).default('all'),
      ratingRange: z.tuple([z.number(), z.number()]).default([0, 100]),
      cursor: z.number().int().min(0).nullish(),
      limit: z.number().int().min(1).max(100).default(60),
    }))
    .query(({ input, ctx }) =>
      discover(ctx.user, {
        query: input.query, categories: input.categories, sort: input.sort, library: input.libraryStatus,
        ratings: input.ratingRange as [number, number], offset: input.cursor ?? 0, limit: input.limit,
      })
    ),
  throughFriends: protectedProcedure
    .input(z.object({ categories }))
    .query(({ input, ctx }) => throughFriends(ctx.user, input.categories)),
  /** What Medialog has, for the Log window. Without a query: what most people have. */
  search: protectedProcedure
    .input(z.object({ query: z.string().max(200), limit: z.number().int().min(1).max(50).default(10), categories }))
    .query(async ({ input, ctx }) => {
      const query = input.query.trim();
      if (query !== '') return posters(await searchEntryIds(query, input.limit, input.categories), ctx.user);
      const popular = await prisma.entry.findMany({
        where: { category: { in: input.categories } },
        select: { id: true },
        orderBy: [{ userEntries: { _count: 'desc' } }, { id: 'desc' }],
        take: input.limit,
      });
      return posters(popular.map(e => e.id), ctx.user);
    }),
  getEntryPage: publicProcedure
    .input(z.object({ entryId: z.number().int() }))
    .query(async ({ input, ctx }) => {
      const page = await getEntryPage(input.entryId, await validateSessionTokenFromHeaders(ctx.headers));
      if (!page) throw new TRPCError({ code: 'NOT_FOUND', message: 'There is no such title' });
      return page;
    }),
});
