import type { Prisma } from '@/prisma/generated/client';

/** A person beside something they did: a name and a picture. */
export const personSelect = {
  id: true,
  username: true,
  avatar: { select: { hash: true } },
} satisfies Prisma.UserSelect;
export type Person = Prisma.UserGetPayload<{ select: typeof personSelect }>;
