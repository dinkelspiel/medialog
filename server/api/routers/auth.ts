import { createTRPCRouter, publicProcedure } from '@/server/api/trpc';
import prisma from '@/server/db';
import { addressKey, RateLimit } from '@/server/auth/rateLimit';
import { findResetLink } from '@/server/auth/resetLink';
import { clearedSessionCookie, startSession } from '@/server/auth/session';
import { TRPCError } from '@trpc/server';
import bcrypt from 'bcrypt';
import z from 'zod';

const genericLoginError = 'Invalid email or password';

const MINUTE = 60 * 1000;

/**
 * Wrong passwords. One address gets ten tries on one account and forty over all accounts in a quarter of an hour. There
 * is no limit on the account itself: with one, anybody could lock somebody else out of theirs.
 */
export const loginLimits = {
  account: new RateLimit(10, 15 * MINUTE),
  address: new RateLimit(40, 15 * MINUTE),
};
export const signUpLimit = new RateLimit(10, 60 * MINUTE);
export const resetLimit = new RateLimit(20, 15 * MINUTE);

/** bcrypt reads 72 bytes and ignores the rest. */
export const newPassword = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters long' })
  .refine(password => Buffer.byteLength(password) <= 72, {
    message: 'Password must be at most 72 characters long',
  });

export const passwordMatches = (password: string, hash: string) =>
  // Accounts from before the move to Node have PHP's prefix for the same algorithm.
  bcrypt.compare(password, hash.replace(/^\$2y/, '$2a'));

/** Compared with when there is no such account, so that takes as long as a wrong password. */
const nobody = bcrypt.hashSync('nobody has this password', 10);

export const authRouter = createTRPCRouter({
  login: publicProcedure
    .input(z.object({ email: z.string().max(191), password: z.string().max(1000) }))
    .mutation(async ({ input, ctx }) => {
      const address = addressKey(ctx.headers);
      const account = `${address}|${input.email.trim().toLowerCase()}`;
      loginLimits.address.use(address);
      loginLimits.account.use(account);

      const user = await prisma.user.findFirst({
        where: { email: input.email },
        select: { id: true, password: true },
      });

      if (!(await passwordMatches(input.password, user?.password ?? nobody)) || !user) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: genericLoginError });
      }

      loginLimits.account.clear(account);
      loginLimits.address.giveBack(address);
      ctx.res.setHeader('Set-Cookie', await startSession(user.id, ctx.headers));

      return { message: 'Login successful' };
    }),
  signUp: publicProcedure
    .input(
      z.object({
        username: z
          .string()
          .min(3, { message: 'Username must be at least 3 characters long' })
          .max(25, { message: 'Username must not exceed 25 characters' })
          .regex(/^[a-zA-Z0-9_]+$/, {
            message:
              'Username may only contain letters, numbers, and underscores',
          }),
        email: z.string().max(191).email(),
        password: newPassword,
      })
    )
    .mutation(async ({ ctx, input }) => {
      signUpLimit.use(addressKey(ctx.headers));

      const existing = await prisma.user.findFirst({
        where: { OR: [{ username: input.username }, { email: input.email }] },
        select: { id: true },
      });

      if (existing) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'User already exists with same email or username',
        });
      }

      const user = await prisma.user.create({
        data: {
          username: input.username,
          email: input.email,
          password: await bcrypt.hash(input.password, 10),
          appearance: 'system',
        },
        select: { id: true },
      });

      ctx.res.setHeader('Set-Cookie', await startSession(user.id, ctx.headers));

      return { message: 'Sign up successfull' };
    }),
  forgotPassword: publicProcedure
    .input(
      z.object({
        password: newPassword,
        confirmPassword: z.string(),
        forgotPasswordId: z.string().min(1).max(36),
      })
    )
    .mutation(async ({ ctx, input }) => {
      resetLimit.use(addressKey(ctx.headers));

      if (input.password != input.confirmPassword) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: "Passwords don't match",
        });
      }

      const invalid = () =>
        new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid forgot password' });
      const link = await findResetLink(input.forgotPasswordId);
      if (!link) throw invalid();

      const password = await bcrypt.hash(input.password, 10);
      await prisma.$transaction(async tx => {
        // Of two requests with the same link only one gets through.
        const claimed = await tx.userForgotPassword.updateMany({
          where: { id: link.id, used: false },
          data: { used: true },
        });
        if (claimed.count !== 1) throw invalid();
        await tx.user.update({ where: { id: link.userId }, data: { password } });
        // Whoever knew the old password is out, and so is an app they connected.
        await tx.session.deleteMany({ where: { userId: link.userId } });
        await tx.oAuthToken.updateMany({
          where: { userId: link.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      });

      ctx.res.setHeader('Set-Cookie', clearedSessionCookie());

      return { message: 'Updated password' };
    }),
});
