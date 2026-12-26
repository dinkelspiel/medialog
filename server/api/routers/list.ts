import { UserListType } from '@/prisma/generated/enums';
import type { Prisma } from '@/prisma/generated/client';
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import prisma from '@/server/db';
import { TRPCError } from '@trpc/server';
import z from 'zod';

const id = z.number().int();
const name = z.string().trim().min(1, { message: 'A list needs a name' }).max(191, { message: 'The name is too long' });
const description = z.string().trim().max(256, { message: 'The description can have at most 256 characters' });
const range = { name, from: z.coerce.date(), to: z.coerce.date() };

const notYours = () => new TRPCError({ code: 'NOT_FOUND', message: 'You have no such list' });
type Tx = Prisma.TransactionClient;

/** Changes a list of `userId`, one change at a time. */
const onList = <T>(userId: number, listId: number, run: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<unknown[]>`SELECT id FROM UserList WHERE id = ${listId} AND userId = ${userId} FOR UPDATE`;
    if (rows.length === 0) throw notYours();
    const result = await run(tx);
    await tx.userList.update({ where: { id: listId }, data: { updatedAt: new Date() } });
    return result;
  });

const inOrder = (tx: Tx, listId: number) =>
  tx.userListEntry.findMany({ where: { listId }, orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { id: true, order: true } });

/** Writes places 0, 1, 2… */
const number = async (tx: Tx, entries: { id: number; order: number }[]) => {
  for (const [order, entry] of entries.entries()) {
    if (entry.order !== order) await tx.userListEntry.update({ where: { id: entry.id }, data: { order } });
  }
};

const inTime = <T extends { from: Date; to: Date }>(range: T) => {
  if (range.to < range.from) throw new TRPCError({ code: 'BAD_REQUEST', message: 'It can’t end before it begins' });
  return range;
};
const ownChallenge = async (userId: number, challengeId: number) => {
  const challenge = await prisma.userListChallengeTimed.findFirst({ where: { id: challengeId, list: { userId } } });
  if (!challenge) throw new TRPCError({ code: 'NOT_FOUND', message: 'You have no such challenge' });
  return challenge;
};

export const listRouter = createTRPCRouter({
  /** Your lists, and which of them have a title. */
  mine: protectedProcedure
    .input(z.object({ entryId: id.optional() }))
    .query(async ({ ctx, input }) => {
      const lists = await prisma.userList.findMany({
        where: { userId: ctx.user.id },
        select: { id: true, name: true, entries: { where: { entryId: input.entryId ?? 0 }, select: { id: true } } },
        orderBy: { updatedAt: 'desc' },
      });
      return lists.map(({ entries, ...list }) => ({ ...list, has: entries.length > 0 }));
    }),
  create: protectedProcedure
    .input(z.object({ name, entryId: id.optional() }))
    .mutation(async ({ ctx, input }) => {
      const list = await prisma.userList.create({
        data: {
          name: input.name, userId: ctx.user.id, type: 'unordered',
          entries: input.entryId ? { create: { entryId: input.entryId, order: 0 } } : undefined,
        },
        select: { id: true, name: true },
      });
      return { ...list, message: `${list.name} created` };
    }),
  update: protectedProcedure
    .input(z.object({ listId: id, name: name.optional(), description: description.optional(), type: z.enum(UserListType).optional() }))
    .mutation(async ({ ctx, input: { listId, ...data } }) => {
      const { count } = await prisma.userList.updateMany({ where: { id: listId, userId: ctx.user.id }, data });
      if (count === 0) throw notYours();
    }),
  delete: protectedProcedure
    .input(z.object({ listId: id }))
    .mutation(async ({ ctx, input }) => {
      const { count } = await prisma.userList.deleteMany({ where: { id: input.listId, userId: ctx.user.id } });
      if (count === 0) throw notYours();
    }),
  addEntry: protectedProcedure
    .input(z.object({ listId: id, entryId: id }))
    .mutation(({ ctx, input: { listId, entryId } }) =>
      onList(ctx.user.id, listId, async tx => {
        if (!(await tx.entry.findUnique({ where: { id: entryId }, select: { id: true } }))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'There is no such title' });
        }
        const entries = await inOrder(tx, listId);
        await number(tx, entries);
        await tx.userListEntry.upsert({
          where: { listId_entryId: { listId, entryId } },
          create: { listId, entryId, order: entries.length },
          update: {},
        });
      })
    ),
  removeEntry: protectedProcedure
    .input(z.object({ listId: id, entryId: id }))
    .mutation(({ ctx, input: { listId, entryId } }) =>
      onList(ctx.user.id, listId, async tx => {
        await tx.userListEntry.deleteMany({ where: { listId, entryId } });
        await number(tx, await inOrder(tx, listId));
      })
    ),
  /** Puts a title at a place, 0 being the first. The others keep their order. */
  moveEntry: protectedProcedure
    .input(z.object({ listId: id, entryId: id, to: z.number().int().min(0) }))
    .mutation(({ ctx, input: { listId, entryId, to } }) =>
      onList(ctx.user.id, listId, async tx => {
        const moved = await tx.userListEntry.findUnique({ where: { listId_entryId: { listId, entryId } }, select: { id: true, order: true } });
        if (!moved) throw new TRPCError({ code: 'NOT_FOUND', message: 'It isn’t in this list any more' });
        const others = (await inOrder(tx, listId)).filter(e => e.id !== moved.id);
        others.splice(Math.min(to, others.length), 0, moved);
        await number(tx, others);
      })
    ),

  createChallengeTimed: protectedProcedure
    .input(z.object({ listId: id, ...range }))
    .mutation(({ ctx, input: { listId, ...data } }) =>
      onList(ctx.user.id, listId, async tx => void (await tx.userListChallengeTimed.create({ data: { ...inTime(data), listId } })))
    ),
  editChallengeTimed: protectedProcedure
    .input(z.object({ challengeId: id, ...range }))
    .mutation(async ({ ctx, input: { challengeId, ...data } }) => {
      await ownChallenge(ctx.user.id, challengeId);
      await prisma.userListChallengeTimed.update({ where: { id: challengeId }, data: inTime(data) });
    }),
  deleteChallengeTimed: protectedProcedure
    .input(z.object({ challengeId: id }))
    .mutation(async ({ ctx, input }) => {
      await ownChallenge(ctx.user.id, input.challengeId);
      await prisma.userListChallengeTimed.delete({ where: { id: input.challengeId } });
    }),
});
