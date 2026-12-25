import { NextRequest, NextResponse } from 'next/server';

/**
 * Sessions from before December 2026 are in a cookie that scripts can read. The first page someone opens sets the same
 * cookie again, now out of the reach of scripts, so nobody has to sign in again. A second cookie remembers that it was
 * done. This file can go when the last of those sessions has expired, in July 2027.
 */
const DONE = 'mlSessionHttpOnly';

export const proxy = (request: NextRequest) => {
  const response = NextResponse.next();
  const token = request.cookies.get('mlSessionToken')?.value;

  if (token && !request.cookies.has(DONE)) {
    const options = {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 31 * 6,
    } as const;
    response.cookies.set('mlSessionToken', token, options);
    response.cookies.set(DONE, '1', options);
  }

  return response;
};

// Pages only. Those under /auth sign people in and out, and set the cookie themselves.
export const config = {
  matcher: ['/((?!api|auth|embed|_next|.*\\.).*)'],
};
