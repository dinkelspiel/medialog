import { NextRequest, NextResponse } from 'next/server';
import { generateToken } from '@/lib/generateToken';
import prisma from '@/server/db';

/**
 * Sessions from before 25 December 2026 have a token that wasn't random enough, in a cookie that scripts can read. The
 * first page someone opens exchanges it: a new token, out of the reach of scripts, for the same person until the same
 * day, so nobody has to sign in again. The old one works for ten more minutes, for other tabs and for a page that never
 * arrived. A second cookie says that a browser has been through this. The file can go when the last of those sessions has
 * expired, in July 2027.
 */
const DONE = 'mlSessionFresh';
const FIXED_ON = new Date('2026-12-25T18:00:00Z');
const TEN_MINUTES = 10 * 60 * 1000;

const exchange = async (token: string) => {
  const session = await prisma.session.findFirst({ where: { token } });
  // An embedded editor's token is no login, whatever cookie it is put in.
  if (!session || session.createdAt >= FIXED_ON || token.startsWith('embed_')) return null;
  if (session.userAgent.startsWith('Embedded in ')) return null;

  const soon = new Date(Date.now() + TEN_MINUTES);
  if (session.expiry && session.expiry < soon) return null;

  const { userId, expiry, ipAddress, userAgent } = session;
  const fresh = generateToken(64);
  await prisma.$transaction([
    prisma.session.create({ data: { token: fresh, userId, expiry, ipAddress, userAgent } }),
    prisma.session.update({ where: { id: session.id }, data: { expiry: soon } }),
  ]);
  return { token: fresh, expires: expiry ?? undefined };
};

export const proxy = async (request: NextRequest) => {
  const response = NextResponse.next();
  const token = request.cookies.get('mlSessionToken')?.value;

  if (token && !request.cookies.has(DONE)) {
    const options = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    } as const;
    try {
      const fresh = await exchange(token);
      if (fresh) response.cookies.set('mlSessionToken', fresh.token, { ...options, expires: fresh.expires });
      response.cookies.set(DONE, '1', { ...options, maxAge: 60 * 60 * 24 * 365 });
    } catch (error) {
      // The page itself will say what is wrong. The next one tries again.
      console.error('A session could not be exchanged', error);
    }
  }

  return response;
};

// Pages that a person opens, not the ones Next fetches ahead. Those under /auth set the cookie themselves.
export const config = {
  matcher: [
    {
      source: '/((?!api|auth|embed|_next|.*\\.).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
