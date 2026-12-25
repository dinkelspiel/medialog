import { cookies, headers } from 'next/headers';
import prisma from '../db';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { bearerOf } from '../oauth';
import { embedSessionFrom } from './embedSession';

export type SafeUser = Awaited<ReturnType<typeof validateSessionToken>>;

/**
 * There are three ways to be someone here, and they aren't worth the same:
 * - the session cookie is the person, and may do everything;
 * - an OAuth access token is an app the person connected. It works in /api/v1 and nowhere else (see server/apiV1);
 * - an embed session is that app's window with the editor of one entry (see embedSession).
 * What reads the session here only takes the cookie, unless it says otherwise.
 */
const sessionOf = async (token: string | undefined) => {
  // An embed session is a row in the same table. It is no login, so it doesn't work as the cookie.
  if (!token || token.startsWith('embed_')) return null;
  return prisma.session.findFirst({
    where: { token },
    select: { expiry: true, user: { select: safeUserSelect() } },
  });
};

/** The signed-in user, for pages, server actions and route handlers. */
export const validateSessionToken = cache(async () => {
  // A request that names itself with a Bearer token isn't the person's own browser.
  if (bearerOf(await headers())) return null;

  const session = await sessionOf((await cookies()).get('mlSessionToken')?.value);
  if (!session) return null;

  if (session.expiry && session.expiry < new Date()) {
    redirect('/auth/logout');
    return null;
  }

  return session.user;
});

/** The signed-in user or, in an app's window with the editor, the person whose entry it is. */
export const validateSessionOrEmbed = async () =>
  (await embedSessionFrom(await headers()))?.user ?? (await validateSessionToken());

/** The same from raw request headers, for tRPC, which has no request scope for cookies() in pages/api. */
export async function validateSessionTokenFromHeaders(headers?: Headers | null) {
  if (!headers || bearerOf(headers)) return null;

  // Only our own cookie is read: another one on the domain may hold anything.
  const token = headers
    .get('cookie')
    ?.split(';')
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith('mlSessionToken='))
    ?.slice('mlSessionToken='.length);

  const session = await sessionOf(token);
  if (!session || (session.expiry && session.expiry < new Date())) return null;

  return session.user;
}

/** The signed-in user, for that user alone: it has their email address. */
export const safeUserSelect = () => ({
  id: true,
  username: true,
  email: true,
  ratingStyle: true,
  theme: true,
  appearance: true,
  showMediaMetaIn: true,
  showMediaMetaInId: true,

  dailyStreakLength: true,
  dailyStreakLongest: true,
  dailyStreakStarted: true,
  dailyStreakUpdated: true,

  createdAt: true,
});

/** What anyone may know about anyone. For every query whose answer reaches somebody else than the user it is about. */
export const publicUserSelect = () => ({
  id: true,
  username: true,

  dailyStreakLength: true,
  dailyStreakLongest: true,
  dailyStreakStarted: true,
  dailyStreakUpdated: true,

  createdAt: true,
});
export type PublicUser = {
  id: number;
  username: string;
  dailyStreakLength: number;
  dailyStreakLongest: number;
  dailyStreakStarted: Date;
  dailyStreakUpdated: Date;
  createdAt: Date;
};
