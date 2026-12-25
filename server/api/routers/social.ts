import { createTRPCRouter, protectedProcedure, publicProcedure } from '@/server/api/trpc';
import { RateLimit } from '@/server/auth/rateLimit';
import { validateSessionTokenFromHeaders } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { sqlRows } from '@/server/sql';
import { like } from '@/server/library/query';
import { personSelect } from '@/server/people';
import { getFollows } from '@/server/profile';
import { notificationsOf } from '@/server/social';
import { TRPCError } from '@trpc/server';
import z from 'zod';

const HOUR = 60 * 60 * 1000;
const commentLimit = new RateLimit(60, HOUR);
const likeLimit = new RateLimit(600, HOUR);
const followLimit = new RateLimit(200, HOUR);

const id = z.number().int();
/** The log, if this person may see it now. If not, it looks as if it weren't there. */
const seeLog = async (viewer: { id: number }, userEntryId: number) => {
  const log = await prisma.userEntry.findFirst({ where: { id: userEntryId, AND: visibleTo(viewer) }, select: { id: true, userId: true } });
  if (!log) throw new TRPCError({ code: 'NOT_FOUND', message: 'This isn’t here any more' });
  return log;
};

export const socialRouter = createTRPCRouter({
  like: protectedProcedure
    .input(z.object({ userEntryId: id, liked: z.boolean() }))
    .mutation(async ({ ctx, input: { userEntryId, liked } }) => {
      likeLimit.use(String(ctx.user.id));
      const key = { userId: ctx.user.id, userEntryId };
      if (liked) {
        await seeLog(ctx.user, userEntryId);
        await prisma.userEntryLike.upsert({ where: { userId_userEntryId: key }, create: key, update: {} });
      } else {
        await prisma.userEntryLike.deleteMany({ where: key });
      }
      return { liked };
    }),
  comments: protectedProcedure
    .input(z.object({ userEntryId: id }))
    .query(async ({ ctx, input }) => {
      const log = await seeLog(ctx.user, input.userEntryId);
      const comments = await prisma.userEntryComment.findMany({
        where: { userEntryId: log.id },
        select: { id: true, body: true, createdAt: true, user: { select: personSelect } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 500,
      });
      return comments.map(c => ({ ...c, removable: c.user.id === ctx.user.id || log.userId === ctx.user.id }));
    }),
  comment: protectedProcedure
    .input(z.object({ userEntryId: id, body: z.string().trim().min(1, { message: 'Write something first' }).max(2000, { message: 'A comment can have at most 2000 characters' }) }))
    .mutation(async ({ ctx, input }) => {
      commentLimit.use(String(ctx.user.id), 'That is a lot of comments. Wait a while before the next.');
      await seeLog(ctx.user, input.userEntryId);
      return prisma.userEntryComment.create({ data: { ...input, userId: ctx.user.id }, select: { id: true } });
    }),
  /** Your own, also under a log you can't see any more, and anybody's under yours. */
  removeComment: protectedProcedure
    .input(z.object({ id }))
    .mutation(async ({ ctx, input }) => {
      const { count } = await prisma.userEntryComment.deleteMany({
        where: { id: input.id, OR: [{ userId: ctx.user.id }, { userEntry: { userId: ctx.user.id } }] },
      });
      if (count === 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'It is gone already' });
    }),

  notifications: protectedProcedure.query(({ ctx }) => notificationsOf(ctx.user)),
  unread: protectedProcedure.query(async ({ ctx }) => (await notificationsOf(ctx.user, 20)).unread),
  /** `at` is the newest one on the screen: what came after it stays unread. */
  markSeen: protectedProcedure
    .input(z.object({ at: z.date() }))
    .mutation(async ({ ctx, input }) => {
      const at = new Date(Math.min(input.at.getTime(), Date.now()));
      await prisma.user.updateMany({
        where: { id: ctx.user.id, OR: [{ notificationsSeenAt: null }, { notificationsSeenAt: { lt: at } }] },
        data: { notificationsSeenAt: at },
      });
    }),

  follow: protectedProcedure
    .input(z.object({ userId: id, following: z.boolean() }))
    .mutation(async ({ ctx, input: { userId: followId, following } }) => {
      followLimit.use(String(ctx.user.id));
      if (followId === ctx.user.id) throw new TRPCError({ code: 'BAD_REQUEST', message: 'You can’t follow yourself' });
      const key = { userId: ctx.user.id, followId };
      if (!following) {
        await prisma.userFollow.updateMany({ where: key, data: { isFollowing: false } });
        return { following };
      }
      if (!(await prisma.user.findUnique({ where: { id: followId }, select: { id: true } }))) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'There is no such person' });
      }
      await prisma.userFollow.upsert({ where: { userId_followId: key }, create: { ...key, isFollowing: true }, update: { isFollowing: true } });
      return { following };
    }),
  follows: publicProcedure
    .input(z.object({ userId: id, kind: z.enum(['followers', 'following']) }))
    .query(async ({ ctx, input }) => getFollows(input.userId, input.kind, await validateSessionTokenFromHeaders(ctx.headers))),
  /** Everyone here, those with the most in their library first. */
  people: protectedProcedure
    .input(z.object({ query: z.string().trim().max(50).default('') }))
    .query(async ({ ctx, input }) => {
      const name = like(input.query);
      const rows = await sqlRows<{ id: number; titles: number }>`
        SELECT u.id, COUNT(DISTINCT ue.entryId) AS titles FROM User u
        LEFT JOIN UserEntry ue ON ue.userId = u.id AND ue.visibility = 'public'
        WHERE u.id <> ${ctx.user.id} AND u.username LIKE ${name}
        GROUP BY u.id ORDER BY titles DESC, u.username LIMIT 50`;
      const users = await prisma.user.findMany({
        where: { id: { in: rows.map(r => r.id) } },
        select: {
          ...personSelect, bio: true,
          followers: { where: { userId: ctx.user.id, isFollowing: true }, select: { id: true } },
          following: { where: { followId: ctx.user.id, isFollowing: true }, select: { id: true } },
        },
      });
      const byId = new Map(users.map(u => [u.id, u]));
      return rows.flatMap(({ id, titles }) => {
        const user = byId.get(id);
        if (!user) return [];
        const { followers, following, ...person } = user;
        return [{ ...person, titles: titles, followed: followers.length > 0, followsYou: following.length > 0 }];
      });
    }),
});
