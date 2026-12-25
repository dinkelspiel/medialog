import { serialize } from 'cookie';
import prisma from '@/server/db';
import { addMonths } from '@/lib/addMonths';
import { generateToken } from '@/lib/generateToken';
import { clientAddress } from './rateLimit';

export const SESSION_COOKIE = 'mlSessionToken';
/** How long a session lasts, and the cookie with it. */
const SESSION_MONTHS = 6;

/** Scripts can't read the cookie, and in production it only travels over https. */
export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;

/** Signs someone in: a row in `Session` and the Set-Cookie header that belongs to it. */
export const startSession = async (userId: number, headers: Headers) => {
  const expiry = addMonths(new Date(), SESSION_MONTHS);
  const session = await prisma.session.create({
    data: {
      userId,
      expiry,
      ipAddress: clientAddress(headers).slice(0, 190),
      userAgent: (headers.get('User-Agent') ?? 'No user agent found').slice(0, 190),
      token: generateToken(64),
    },
  });
  return serialize(SESSION_COOKIE, session.token, { ...sessionCookieOptions, expires: expiry });
};

/** The Set-Cookie header that signs a browser out. */
export const clearedSessionCookie = () =>
  serialize(SESSION_COOKIE, '', { ...sessionCookieOptions, expires: new Date(0) });
