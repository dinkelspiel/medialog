import crypto from 'node:crypto';
import prisma from '../../server/db';
import { RESET_LINK_HOURS } from '../../server/auth/resetLink';

/** There is no mail server: whoever runs Medialog makes the link and sends it to the person they know. */
export const makeResetLink = async (username: string, options: { url?: string }) => {
  const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (!user) {
    console.error(`There is no one called ${username}`);
    process.exit(1);
  }
  await prisma.userForgotPassword.updateMany({ where: { userId: user.id, used: false }, data: { used: true } });
  const { id } = await prisma.userForgotPassword.create({ data: { id: crypto.randomUUID(), userId: user.id, used: false } });
  console.log(`${(options.url ?? 'https://medialog.keii.dev').replace(/\/$/, '')}/auth/forgot-password?id=${id}`);
  console.log(`Works once, for ${RESET_LINK_HOURS} hours. Links made earlier for ${username} don't work any more.`);
  process.exit(0);
};
