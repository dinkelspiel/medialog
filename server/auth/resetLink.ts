import prisma from '@/server/db';

/** How long a password reset link works. */
export const RESET_LINK_HOURS = 24;

/** The unused, unexpired reset link with this id. No id, no link: Prisma leaves out a condition that is undefined. */
export const findResetLink = async (id: unknown) => {
  if (typeof id !== 'string' || id === '') return null;
  return prisma.userForgotPassword.findFirst({
    where: {
      id,
      used: false,
      createdAt: { gte: new Date(Date.now() - RESET_LINK_HOURS * 3600 * 1000) },
    },
    select: { id: true, userId: true, user: { select: { username: true } } },
  });
};
