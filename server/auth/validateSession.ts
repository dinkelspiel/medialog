import { cookies, headers } from 'next/headers';
import prisma from '../db';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { bearerOf, userFromAccessToken } from '../oauth';

export type SafeUser = Awaited<ReturnType<typeof validateSessionToken>>;

export const validateSessionToken = cache(async () => {
  // A Bearer token (an embedded view's session, or an OAuth app) speaks for the request instead of the cookie.
  // (headers() isn't available in pages/api, where tRPC's fallback ends up here: cookies() below decides then.)
  let requestHeaders: Headers | null = null;
  try {
    requestHeaders = await headers();
  } catch {
    // outside a request scope
  }
  if (requestHeaders && bearerOf(requestHeaders)) {
    return validateSessionTokenFromHeaders(requestHeaders);
  }

  const sessionToken = (await cookies()).get('mlSessionToken');

  if (sessionToken === null || sessionToken === undefined) {
    return null;
  }

  // Single query with include instead of two separate queries
  const session = await prisma.session.findFirst({
    where: {
      token: sessionToken.value,
    },
    include: {
      user: {
        select: safeUserSelect(),
      },
    },
  });

  if (session === null) {
    return null;
  }

  if (session.expiry && session.expiry < new Date()) {
    redirect('/auth/logout');
    return null;
  }

  return session.user;
});

// Validate a session token using the raw request headers (useful for HTTP handlers
// such as tRPC fetch adapters where next/headers cookies() isn't available).
export async function validateSessionTokenFromHeaders(
  headers?: Headers | null,
) {
  // Apps connected over OAuth (and embedded views they open) send `Authorization: Bearer <token>`:
  // an OAuth access token, or the token of a short embed session (a normal Session row).
  const bearer = bearerOf(headers);
  if (bearer) {
    const viaOAuth = await userFromAccessToken(bearer);
    if (viaOAuth) return viaOAuth.user;
    const session = await prisma.session.findFirst({
      where: { token: bearer },
      include: { user: { select: safeUserSelect() } },
    });
    if (session && (!session.expiry || session.expiry >= new Date())) {
      return session.user;
    }
    return null;
  }

  const cookieHeader = headers?.get('cookie') ?? '';
  if (!cookieHeader) return null;

  // Parse cookies from the Cookie header
  const cookiesMap: Record<string, string> = {};
  cookieHeader.split(';').forEach((cookie) => {
    const idx = cookie.indexOf('=');
    if (idx === -1) return;
    const name = cookie.slice(0, idx).trim();
    // Only our own: another cookie on the domain may hold a % that can't be decoded.
    if (name === 'mlSessionToken') cookiesMap[name] = cookie.slice(idx + 1).trim();
  });

  const sessionToken = cookiesMap['mlSessionToken'];
  if (!sessionToken) return null;

  // Single query with include instead of two separate queries
  const session = await prisma.session.findFirst({
    where: {
      token: sessionToken,
    },
    include: {
      user: {
        select: safeUserSelect(),
      },
    },
  });

  if (session === null) return null;
  if (session.expiry && session.expiry < new Date()) return null;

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
