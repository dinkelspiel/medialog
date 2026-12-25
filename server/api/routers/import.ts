import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import { RateLimit } from '@/server/auth/rateLimit';
import { SourceError } from '@/server/catalog/fetch';
import { importBook } from '@/server/catalog/openLibrary';
import { searchBooks, searchTmdb, withoutKnown } from '@/server/catalog/search';
import { importMovie, importSeries } from '@/server/catalog/tmdb';
import logger from '@/server/logger';
import { TRPCError } from '@trpc/server';
import z from 'zod';

const HOUR = 60 * 60 * 1000;
/** Each import asks TMDB or Open Library several things. Nobody types this fast; a file goes its own way. */
export const importLimit = new RateLimit(120, HOUR);
const searchLimit = new RateLimit(1200, HOUR);

/** What went wrong, for the person who asked. */
const failed = (what: string, error: unknown): TRPCError => {
  logger.error(error);
  if (error instanceof SourceError) {
    return error.status === 404
      ? new TRPCError({ code: 'NOT_FOUND', message: `${error.source} doesn’t have it any more` })
      : new TRPCError({ code: 'BAD_GATEWAY', message: `${error.source} can’t be reached. Try again in a moment.` });
  }
  return new TRPCError({ code: 'BAD_REQUEST', message: `The ${what} couldn’t be imported. Send feedback if it keeps failing.` });
};

const limited = protectedProcedure.use(({ ctx, next }) => {
  importLimit.use(String(ctx.user.id), 'That is a lot of imports. Wait a while before the next.');
  return next();
});

const category = z.enum(['Book', 'Movie', 'Series']);

export const importRouter = createTRPCRouter({
  book: limited
    .input(z.object({ olId: z.string().regex(/^OL\d+W$/) }))
    .mutation(async ({ input }) => {
      const { entry } = await importBook(input.olId).catch(error => {
        throw failed('book', error);
      });
      return { message: `Imported book ${entry.originalTitle}`, entry };
    }),
  movie: limited
    .input(z.object({ tmdbId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const { entry } = await importMovie(input.tmdbId).catch(error => {
        throw failed('film', error);
      });
      return { message: `Imported movie ${entry.originalTitle}`, entry };
    }),
  series: limited
    .input(z.object({ tmdbId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const { name, entry, isUpdate, newSeasons, updatedSeasons } = await importSeries(input.tmdbId).catch(error => {
        throw failed('series', error);
      });
      if (!entry) throw new TRPCError({ code: 'BAD_REQUEST', message: `TMDB has no seasons of ${name} yet` });
      const parts = [
        ...(newSeasons.length ? [`${newSeasons.join(', ')} added`] : []),
        ...(updatedSeasons.length ? [`new episodes in ${updatedSeasons.join(', ')}`] : []),
      ];
      return {
        message: !isUpdate ? `Imported series ${name}` : parts.length ? `${name}: ${parts.join('; ')}` : `${name} is up to date`,
        entry, isUpdate, newSeasons, updatedSeasons,
      };
    }),
  /** One source at a time, so that a slow or broken one doesn't hold up the other. */
  search: protectedProcedure
    .input(z.object({
      source: z.enum(['tmdb', 'books']),
      query: z.string().trim().min(1).max(200),
      take: z.number().int().min(1).max(20).default(12),
      categories: z.array(category),
    }))
    .query(async ({ input, ctx }) => {
      searchLimit.use(String(ctx.user.id));
      try {
        const found = input.source === 'books'
          ? input.categories.includes('Book') ? await searchBooks(input.query, input.take) : []
          : input.categories.some(c => c !== 'Book') ? await searchTmdb(input.query, input.categories) : [];
        return (await withoutKnown(found)).slice(0, input.take);
      } catch (error) {
        if (error instanceof SourceError) throw failed('title', error);
        throw error;
      }
    }),
});
