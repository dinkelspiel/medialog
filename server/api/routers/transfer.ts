import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import { RateLimit } from '@/server/auth/rateLimit';
import { commitRows, listImports, previewRows, startImport, undoImport } from '@/server/transfer/commit';
import { matchTitles } from '@/server/transfer/match';
import { previewRowSchema, rowSchema, sourceSchema, titleSchema, visibilitySchema } from '@/server/transfer/rows';
import z from 'zod';

const DAY = 24 * 60 * 60 * 1000;
/** Counted by the line, apart from the hourly limit on importing one title: a file of 3000 goes through, and again. */
export const matchLimit = new RateLimit(8000, DAY);
export const commitLimit = new RateLimit(8000, DAY);
const startLimit = new RateLimit(50, DAY);

const use = (limit: RateLimit, userId: number, times: number) => {
  for (let i = 0; i < times; i++) limit.use(String(userId), 'That is a lot of imports for one day. Carry on tomorrow.');
};

const importId = z.number().int().positive();

/** Bringing a history in from another service, and undoing it. */
export const transferRouter = createTRPCRouter({
  match: protectedProcedure
    .input(z.object({ titles: z.array(titleSchema).min(1).max(10) }))
    .mutation(({ input, ctx }) => {
      use(matchLimit, ctx.user.id, input.titles.length);
      return matchTitles(input.titles);
    }),
  /** Says what each row would do. A mutation only because a file is too long for an address. */
  preview: protectedProcedure
    .input(z.object({ rows: z.array(previewRowSchema).max(5000) }))
    .mutation(({ input, ctx }) => previewRows(ctx.user, input.rows)),
  start: protectedProcedure.input(z.object({ source: sourceSchema })).mutation(({ input, ctx }) => {
    use(startLimit, ctx.user.id, 1);
    return startImport(ctx.user.id, input.source);
  }),
  commit: protectedProcedure
    .input(z.object({ importId, visibility: visibilitySchema, rows: z.array(rowSchema).min(1).max(10) }))
    .mutation(({ input, ctx }) => {
      use(commitLimit, ctx.user.id, input.rows.length);
      return commitRows(ctx.user, input.importId, input.visibility, input.rows);
    }),
  imports: protectedProcedure.query(({ ctx }) => listImports(ctx.user.id)),
  undo: protectedProcedure.input(z.object({ importId })).mutation(({ input, ctx }) => undoImport(ctx.user.id, input.importId)),
});
