import { getDefaultWhereForTranslations, getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { SourceError } from '@/server/catalog/fetch';
import { importMovie, importSeries } from '@/server/catalog/tmdb';
import prisma from '@/server/db';
import { addToLibrary, currentEntryOf } from '@/server/library';
import { TRPCError } from '@trpc/server';
import { bearerOf, userFromAccessToken } from '@/server/oauth';
import { Prisma } from '@/prisma/generated/client';
import { UserEntryStatus } from '@/prisma/generated/browser';
import z from 'zod';

// The v1 API for apps connected over OAuth (Bearer access token). Films and series only: books are left out.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

const NO_STORE = { 'Cache-Control': 'no-store' };
export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: NO_STORE });

// Runs a handler with the token's user; errors become { error } with their status.
export async function withApi(
  request: Request,
  handler: (auth: NonNullable<Awaited<ReturnType<typeof userFromAccessToken>>>) => Promise<Response>
) {
  try {
    const token = bearerOf(request.headers);
    const auth = token ? await userFromAccessToken(token) : null;
    if (!auth) {
      return Response.json(
        { error: 'A valid OAuth access token is required' },
        { status: 401, headers: { ...NO_STORE, 'WWW-Authenticate': 'Bearer realm="medialog"' } }
      );
    }
    return await handler(auth);
  } catch (e) {
    if (e instanceof ApiError) return json({ error: e.message }, e.status);
    if (e instanceof z.ZodError) {
      return json({ error: e.issues.map(i => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') }, 400);
    }
    if (e instanceof TRPCError && e.code !== 'INTERNAL_SERVER_ERROR') {
      return json({ error: e.message }, e.code === 'NOT_FOUND' ? 404 : e.code === 'TOO_MANY_REQUESTS' ? 429 : 400);
    }
    console.error('[api/v1]', e);
    return json({ error: 'Something went wrong' }, 500);
  }
}

type User = NonNullable<Awaited<ReturnType<typeof userFromAccessToken>>>['user'];

export const entryInclude = (user: User) =>
  ({
    entry: {
      include: {
        collection: true,
        translations: getDefaultWhereForTranslations(user),
      },
    },
  }) satisfies Prisma.UserEntryInclude;

type UserEntryWithEntry = Prisma.UserEntryGetPayload<{ include: ReturnType<typeof entryInclude> }>;

export function toLibraryEntry(ue: UserEntryWithEntry) {
  const series = ue.entry.category === 'Series';
  return {
    userEntryId: ue.id,
    entryId: ue.entryId,
    type: series ? ('tv' as const) : ('movie' as const),
    tmdbId: Number(series ? ue.entry.collection?.foreignId : ue.entry.foreignId),
    season: series ? Number(ue.entry.foreignId) : null,
    title: getUserTitleFromEntry(ue.entry),
    posterPath: ue.entry.posterPath,
    backdropPath: ue.entry.backdropPath,
    length: ue.entry.length,
    status: ue.status,
    progress: ue.progress,
    rating: ue.rating,
    notes: ue.notes,
    watchedAt: ue.watchedAt ? ue.watchedAt.toISOString() : null,
    updatedAt: ue.updatedAt.toISOString(),
  };
}

export const titleRef = z
  .object({
    type: z.enum(['movie', 'tv']),
    tmdbId: z.coerce.number().int().positive(),
    season: z.coerce.number().int().min(0).optional().nullable(),
  })
  .refine(v => v.type === 'movie' || (v.season !== undefined && v.season !== null), {
    message: 'season is required for tv',
    path: ['season'],
  });
export type TitleRef = z.infer<typeof titleRef>;

export const entryUpdate = z.object({
  status: z.enum(Object.values(UserEntryStatus) as [UserEntryStatus, ...UserEntryStatus[]]).optional(),
  progress: z.number().int().min(0).max(65535).optional(),
  // 0 was how a client said "none" before there was null, and still is.
  rating: z.number().int().min(0).max(100).nullable().transform(rating => rating || null).optional(),
  notes: z.string().max(10000).optional(),
});

export const findEntry = (ref: TitleRef) =>
  ref.type === 'movie'
    ? prisma.entry.findFirst({ where: { category: 'Movie', foreignId: String(ref.tmdbId) } })
    : prisma.entry.findFirst({
        where: {
          category: 'Series',
          foreignId: String(ref.season),
          collection: { foreignId: String(ref.tmdbId) },
        },
      });

const staleSince = new Map<number, number>();
const SIX_HOURS = 6 * 3600 * 1000;
/** An app that counts further than TMDB does would ask for the same series on every episode. */
const mayAskAgain = (tmdbId: number) => {
  if (Date.now() - (staleSince.get(tmdbId) ?? 0) < SIX_HOURS) return false;
  if (staleSince.size > 5000) staleSince.clear();
  staleSince.set(tmdbId, Date.now());
  return true;
};

// The Medialog entry for a TMDB film or season, imported from TMDB when it isn't there yet. wantProgress: for a
// season, an episode count past what Medialog knows means new episodes aired, so the series is imported again.
export async function ensureEntry(ref: TitleRef, wantProgress?: number) {
  const known = await findEntry(ref);
  const stale = known && ref.type === 'tv' && wantProgress !== undefined && wantProgress > known.length && mayAskAgain(ref.tmdbId);
  if (known && !stale) return known;
  try {
    if (ref.type === 'movie') await importMovie(ref.tmdbId);
    else await importSeries(ref.tmdbId);
  } catch (e) {
    const gone = e instanceof SourceError && e.status === 404;
    if (!known && !gone) {
      console.error('[api/v1] import failed', ref, e);
      throw new ApiError(502, `Couldn't import that ${ref.type === 'movie' ? 'film' : 'series'} from TMDB`);
    }
  }
  const entry = known ? ((await findEntry(ref)) ?? known) : await findEntry(ref);
  if (!entry) {
    throw new ApiError(404, ref.type === 'movie' ? 'No such film on TMDB' : 'No such season on TMDB');
  }
  return entry;
}

/** The user entry that counts for a title: the newest time they watched it (see currentEntry in lib/library). */
export const latestUserEntry = async (user: User, entryId: number) => {
  const current = await currentEntryOf(user.id, entryId);
  return current && prisma.userEntry.findUnique({ where: { id: current.id }, include: entryInclude(user) });
};

// The token holder's user entry for the title, created (as "planning", like Medialog's own Add) if missing.
export async function ensureUserEntry(user: User, ref: TitleRef, wantProgress?: number) {
  const entry = await ensureEntry(ref, wantProgress);
  await addToLibrary(user.id, entry.id);
  return (await latestUserEntry(user, entry.id))!;
}

/** Where this Medialog is, as the one who asks knows it: "https://medialog.keii.dev". */
export const originOf = (headers: Headers): string | null => {
  const host = (headers.get('x-forwarded-host') ?? headers.get('host'))?.split(',')[0]!.trim();
  return host ? `${headers.get('x-forwarded-proto')?.split(',')[0]!.trim() || 'http'}://${host}` : null;
};
export const originOfRequest = (request: Request) => originOf(request.headers) ?? new URL(request.url).origin;
