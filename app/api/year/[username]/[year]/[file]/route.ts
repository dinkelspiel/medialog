import { originOfRequest } from '@/server/apiV1';
import { addressKey, RateLimit } from '@/server/auth/rateLimit';
import { getYear } from '@/server/year';
import { Busy, isKind, yearPicture } from '@/server/yearPicture';

/** For both kinds together. Drawing one takes about as long as twenty pages. Those that are made already cost nothing and aren't counted. */
const drawn = new RateLimit(30, 10 * 60 * 1000);

/**
 * Somebody's year as `picture.png` or `card.png`: what everyone may see of it, whoever asks. The owner's page asks for the
 * card with HEAD, which is this without the body, so that it is ready for the first chat app.
 */
export const GET = async (request: Request, { params }: { params: Promise<{ username: string; year: string; file: string }> }) => {
  const { username, year: asked, file } = await params;
  const kind = file.replace(/\.png$/, '');
  if (!file.endsWith('.png') || !isKind(kind)) return new Response('Not found', { status: 404 });
  const year = await getYear(username, asked, null);
  if (!year || year.wall.length === 0) return new Response('Not found', { status: 404 });

  try {
    const { png, complete } = await yearPicture(year, kind, new URL(originOfRequest(request)).host, () => {
      const key = addressKey(request.headers);
      if (drawn.isUsedUp(key)) return false;
      drawn.count(key);
      return true;
    });
    return new Response(new Uint8Array(png), {
      headers: {
        'Content-Type': 'image/png',
        'Content-Length': String(png.length),
        'Content-Disposition': `inline; filename="medialog-${year.user.username}-${year.year}.png"`,
        // Not for long: what somebody makes private has to go from it.
        'Cache-Control': complete ? 'public, max-age=300' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (!(error instanceof Busy)) throw error;
    return new Response('Too many pictures at once. Try again in a moment.', { status: 429, headers: { 'Retry-After': '30' } });
  }
};
