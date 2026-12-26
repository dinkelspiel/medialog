import { createCaller } from '@/server/api/root';
import prisma from '@/server/db';
import { startSession } from '@/server/auth/session';
import type { Prisma } from '@/prisma/generated/client';
import type { NextApiRequest, NextApiResponse } from 'next';
import { current } from './setup/next';

let n = 0;
export const PASSWORD_HASH = '$2b$10$' + 'x'.repeat(53);

export const makeUser = (name = `user${++n}`, data: Partial<Prisma.UserCreateInput> = {}) =>
  prisma.user.create({
    data: { username: name, email: `${name}@secret.example`, password: PASSWORD_HASH, ...data },
  });
export type TestUser = Awaited<ReturnType<typeof makeUser>>;

const language = () =>
  prisma.language.upsert({
    where: { id: 1 },
    create: { id: 1, name: 'English', iso_639_1: 'en', iso_639_2: 'eng' },
    update: {},
  });

export const makeEntry = async (data: Partial<Prisma.EntryUncheckedCreateInput> = {}) => {
  await language();
  const title = data.originalTitle ?? `Title ${++n}`;
  return prisma.entry.create({
    data: {
      category: 'Movie', foreignId: String(100_000 + ++n), posterPath: '', tagline: '', originalTitle: title,
      overview: '', backdropPath: '', releaseDate: new Date('2020-05-05'), length: 100,
      originalLanguageId: 1, ...data,
    },
  });
};

export const logEntry = (
  user: { id: number },
  entry: { id: number },
  data: Partial<Prisma.UserEntryUncheckedCreateInput> = {}
) =>
  prisma.userEntry.create({
    data: {
      userId: user.id, entryId: entry.id, status: 'completed', watchedAt: new Date(), progress: 100, notes: '', ...data,
    },
  });

export const follow = (from: { id: number }, to: { id: number }, isFollowing = true) =>
  prisma.userFollow.upsert({
    where: { userId_followId: { userId: from.id, followId: to.id } },
    create: { userId: from.id, followId: to.id, isFollowing },
    update: { isFollowing },
  });

/** Activity as the app writes it: tied to the entry it was done with. */
export const didSomething = (
  entry: { id: number; userId: number; entryId: number },
  data: Partial<Prisma.UserActivityUncheckedCreateInput> = {}
) =>
  prisma.userActivity.create({
    data: { userId: entry.userId, entryId: entry.entryId, userEntryId: entry.id, type: 'statusUpdate', additionalData: 'completed|0', ...data },
  });

const tokens = new Map<number, string>();
export const tokenOf = async (user: { id: number }) => {
  const known = tokens.get(user.id);
  if (known) return known;
  const token = /mlSessionToken=([^;]+)/.exec(await startSession(user.id, new Headers()))![1]!;
  tokens.set(user.id, token);
  return token;
};

export const headersOf = async (user: { id: number } | null, extra: Record<string, string> = {}) =>
  new Headers({ ...(user && { cookie: `mlSessionToken=${await tokenOf(user)}` }), ...extra });

/** What the last procedure set as a cookie. */
export let lastCookie = '';

/** Calls procedures as someone, or as a visitor with null. */
export const as = async (user: { id: number } | null, extra: Record<string, string> = {}) =>
  createCaller({
    headers: await headersOf(user, extra),
    req: undefined as unknown as NextApiRequest,
    res: { setHeader: (_: string, value: string) => void (lastCookie = value) } as unknown as NextApiResponse,
  });

/** Makes the following server components, actions and route handlers run in someone's request. */
export const asRequest = async (user: { id: number } | null, headers: Record<string, string> = {}) => {
  current.headers = new Headers(headers);
  current.cookies = new Map(user ? [['mlSessionToken', await tokenOf(user)]] : []);
};

/** Everything in a value a browser could be sent, as one string: a page's elements with their props, or an answer. */
export const everythingIn = (value: unknown): string =>
  JSON.stringify(value, (key, v) => (key === '_owner' || key === '_store' || key === '_debugInfo' || key === '_debugStack' || key === '_debugTask' ? undefined : typeof v === 'bigint' ? String(v) : v)) ?? '';

export const wipe = async () => {
  tokens.clear();
  await prisma.user.deleteMany();
  await prisma.entry.deleteMany();
  await prisma.collection.deleteMany();
};
export { prisma };
