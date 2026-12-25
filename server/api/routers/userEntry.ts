import { byTime } from '@/lib/library';
import { UserEntryStatus, UserEntryVisibility } from '@/prisma/generated/enums';
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import type { SafeUser } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { addToLibrary, changeEntry, currentEntryOf, MAX_NOTES, removeFromLibrary, restoreEntry } from '@/server/library';
import { posterSelect } from '@/server/library/select';
import z from 'zod';

const status = z.enum(UserEntryStatus);
const id = z.number().int();

/** An entry as its owner edits it, with the other times they watched or read the title. */
const ownEntry = async (user: NonNullable<SafeUser>, userEntryId: number) => {
  const userEntry = await prisma.userEntry.findFirst({
    where: { id: userEntryId, userId: user.id },
    select: {
      id: true, entryId: true, status: true, rating: true, notes: true, progress: true, visibility: true,
      watchedAt: true, startedAt: true, createdAt: true, updatedAt: true,
      entry: { select: { ...posterSelect(user), backdropPath: true, tagline: true, overview: true } },
    },
  });
  if (!userEntry) return null;
  const times = await prisma.userEntry.findMany({
    where: { userId: user.id, entryId: userEntry.entryId },
    select: { id: true, status: true, rating: true, watchedAt: true, createdAt: true },
  });
  return { ...userEntry, times: times.sort(byTime) };
};
export type OwnEntry = NonNullable<Awaited<ReturnType<typeof ownEntry>>>;

export const userEntryRouter = createTRPCRouter({
  /** Puts a title in the library, or says which entry it has there. `again` begins another time. */
  create: protectedProcedure
    .input(z.object({ entryId: id, again: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const { id, created } = await addToLibrary(ctx.user.id, input.entryId, { again: input.again });
      return {
        message: created ? 'Added to your library' : 'It is in your library already',
        created,
        userEntry: (await ownEntry(ctx.user, id))!,
      };
    }),
  /** Only what is sent changes. `before` takes it back with `restore`. */
  update: protectedProcedure
    .input(z.object({
      userEntryId: id,
      status: status.optional(),
      rating: z.number().int().min(0).max(100).nullish(),
      notes: z.string().max(MAX_NOTES, { message: `Notes can have at most ${MAX_NOTES} characters` }).optional(),
      progress: z.number().int().min(0).max(65535).optional(),
      visibility: z.enum(UserEntryVisibility).optional(),
      watchedAt: z.date().nullish(),
    }))
    .mutation(async ({ ctx, input: { userEntryId, ...changes } }) => {
      const { before, changed } = await changeEntry(ctx.user.id, userEntryId, changes);
      return { message: 'Saved', changed, before, userEntry: (await ownEntry(ctx.user, userEntryId))! };
    }),
  restore: protectedProcedure
    .input(z.object({
      userEntryId: id,
      before: z.object({
        status, progress: z.number().int().min(0).max(65535), watchedAt: z.date().nullable(), startedAt: z.date().nullable(),
        activityIds: z.array(id).max(5),
      }),
    }))
    .mutation(async ({ ctx, input }) => {
      await restoreEntry(ctx.user.id, input.userEntryId, input.before);
      return { userEntry: (await ownEntry(ctx.user, input.userEntryId))! };
    }),
  remove: protectedProcedure
    .input(z.object({ userEntryId: id }))
    .mutation(async ({ ctx, input }) => {
      const { current } = await removeFromLibrary(ctx.user.id, input.userEntryId);
      return { message: 'Removed from your library', current: current && { id: current.id, status: current.status, progress: current.progress, rating: current.rating, notes: current.notes } };
    }),
  /** By its own number, or by its title: then the time that counts. */
  get: protectedProcedure
    .input(z.object({ id: z.object({ entryId: id }).or(z.object({ userEntryId: id })) }))
    .query(async ({ ctx, input }) => {
      const userEntryId = 'entryId' in input.id ? (await currentEntryOf(ctx.user.id, input.id.entryId))?.id : input.id.userEntryId;
      return userEntryId ? ownEntry(ctx.user, userEntryId) : null;
    }),
});
