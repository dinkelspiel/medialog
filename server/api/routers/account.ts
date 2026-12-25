import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc';
import { newPassword, passwordMatches } from '@/server/auth/password';
import { RateLimit } from '@/server/auth/rateLimit';
import { clearedSessionCookie } from '@/server/auth/session';
import { sessionTokenOf } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { TRPCError } from '@trpc/server';
import bcrypt from 'bcrypt';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import z from 'zod';

/** Tries at the password of an account that is signed in, by whoever sits at it. */
const passwordLimit = new RateLimit(10, 15 * 60 * 1000);
const checkPassword = async (userId: number, password: string) => {
  passwordLimit.use(String(userId));
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { password: true } });
  if (!(await passwordMatches(password, user.password))) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'That isn’t your password' });
  }
  passwordLimit.clear(String(userId));
};
const password = z.string().max(1000);

/**
 * The account itself. Everything here takes the person's own session: an app's token and the embedded editor don't get
 * this far (see validateSession), and what can't be undone asks for the password.
 */
export const accountRouter = createTRPCRouter({
  get: protectedProcedure.query(async ({ ctx }) => {
    const current = sessionTokenOf(ctx.headers);
    const [user, sessions, tokens] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: ctx.user.id }, select: { email: true, bio: true, avatar: { select: { hash: true } } } }),
      prisma.session.findMany({
        where: { userId: ctx.user.id, OR: [{ expiry: null }, { expiry: { gte: new Date() } }], NOT: { token: { startsWith: 'embed_' } } },
        select: { id: true, token: true, userAgent: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.oAuthToken.findMany({
        where: { userId: ctx.user.id, revokedAt: null, refreshExpiresAt: { gte: new Date() } },
        select: { createdAt: true, lastUsedAt: true, client: { select: { clientId: true, name: true } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const apps = new Map<string, { clientId: string; name: string; lastUsedAt: Date | null }>();
    for (const { client, lastUsedAt } of tokens) {
      const known = apps.get(client.clientId);
      if (!known || (lastUsedAt && (!known.lastUsedAt || lastUsedAt > known.lastUsedAt))) apps.set(client.clientId, { ...client, lastUsedAt });
    }
    return {
      ...user,
      sessions: sessions.map(({ token, ...session }) => ({ ...session, current: token === current })),
      apps: [...apps.values()],
    };
  }),

  setBio: protectedProcedure
    .input(z.object({ bio: z.string().trim().max(160, { message: 'At most 160 characters' }) }))
    .mutation(async ({ ctx, input }) => void (await prisma.user.update({ where: { id: ctx.user.id }, data: input }))),
  /** The browser has made it small already. It is written again here, which leaves out where a photo was taken. */
  setAvatar: protectedProcedure
    .input(z.object({ image: z.string().max(900_000, { message: 'The picture is too large' }).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, { message: 'Use a JPEG, PNG or WebP' }) }))
    .mutation(async ({ ctx, input }) => {
      const raw = Buffer.from(input.image.slice(input.image.indexOf(',') + 1), 'base64');
      const image = await sharp(raw, { limitInputPixels: 20_000_000 })
        .rotate()
        .resize(256, 256, { fit: 'cover' })
        .webp({ quality: 82 })
        .toBuffer()
        .catch(() => {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'That picture can’t be read' });
        });
      const data = { image: new Uint8Array(image), hash: createHash('sha256').update(image).digest('hex').slice(0, 16) };
      await prisma.userAvatar.upsert({ where: { userId: ctx.user.id }, create: { ...data, userId: ctx.user.id }, update: data });
      return { hash: data.hash };
    }),
  removeAvatar: protectedProcedure.mutation(async ({ ctx }) => void (await prisma.userAvatar.deleteMany({ where: { userId: ctx.user.id } }))),

  setEmail: protectedProcedure
    .input(z.object({ email: z.string().trim().max(191).pipe(z.email({ message: 'Enter a valid email address' })), password }))
    .mutation(async ({ ctx, input }) => {
      await checkPassword(ctx.user.id, input.password);
      const taken = await prisma.user.findFirst({ where: { email: input.email, id: { not: ctx.user.id } }, select: { id: true } });
      if (taken) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Another account has that email address' });
      await prisma.user.update({ where: { id: ctx.user.id }, data: { email: input.email } });
    }),
  /** Every other device has to sign in again. */
  setPassword: protectedProcedure
    .input(z.object({ password, newPassword }))
    .mutation(async ({ ctx, input }) => {
      await checkPassword(ctx.user.id, input.password);
      const hash = await bcrypt.hash(input.newPassword, 10);
      await prisma.$transaction([
        prisma.user.update({ where: { id: ctx.user.id }, data: { password: hash } }),
        prisma.session.deleteMany({ where: { userId: ctx.user.id, token: { not: sessionTokenOf(ctx.headers) } } }),
      ]);
    }),

  /** Ends the session itself, so a copy of the cookie is worth nothing. The browser then loads a page anew. */
  logOut: protectedProcedure.mutation(async ({ ctx }) => {
    await prisma.session.deleteMany({ where: { userId: ctx.user.id, token: sessionTokenOf(ctx.headers) } });
    ctx.res.setHeader('Set-Cookie', clearedSessionCookie());
  }),
  endSession: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => void (await prisma.session.deleteMany({ where: { id: input.id, userId: ctx.user.id } }))),
  endOtherSessions: protectedProcedure.mutation(async ({ ctx }) => {
    const { count } = await prisma.session.deleteMany({ where: { userId: ctx.user.id, token: { not: sessionTokenOf(ctx.headers) } } });
    return { count };
  }),
  /** The app has to ask again. Its open windows close with it (see embedSession). */
  disconnectApp: protectedProcedure
    .input(z.object({ clientId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await prisma.oAuthToken.updateMany({
        where: { userId: ctx.user.id, client: { clientId: input.clientId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }),

  /** The account and everything of it: library, activity, lists, likes, comments. */
  delete: protectedProcedure
    .input(z.object({ password, username: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (input.username !== ctx.user.username) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Type your username to confirm' });
      await checkPassword(ctx.user.id, input.password);
      await prisma.user.delete({ where: { id: ctx.user.id } });
      ctx.res.setHeader('Set-Cookie', clearedSessionCookie());
    }),
});
