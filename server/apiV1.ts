import { createCaller } from '@/server/api/root';
import { getDefaultWhereForTranslations, getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import prisma from '@/server/db';
import { bearerOf, userFromAccessToken } from '@/server/oauth';
import { Prisma } from '@/prisma/generated/client';
import { UserEntryStatus } from '@/prisma/generated/browser';
import { NextApiRequest, NextApiResponse } from 'next';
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
  rating: z.number().int().min(0).max(100).optional(),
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

// tRPC procedures called on the token holder's behalf (the same Authorization header resolves the user).
export const callerFor = (request: Request) =>
  createCaller({
    headers: new Headers({ authorization: request.headers.get('authorization') ?? '' }),
    req: undefined as unknown as NextApiRequest,
    res: undefined as unknown as NextApiResponse,
  });

// The Medialog entry for a TMDB film or season, imported from TMDB when it isn't there yet. wantProgress: for a
// season, an episode count past what Medialog knows means new episodes aired, so the series is imported again.
export async function ensureEntry(request: Request, ref: TitleRef, wantProgress?: number) {
  let entry = await findEntry(ref);
  const stale = entry && ref.type === 'tv' && wantProgress !== undefined && wantProgress > entry.length;
  if (!entry || stale) {
    const caller = callerFor(request);
    try {
      if (ref.type === 'movie') await caller.import.movie({ tmdbId: ref.tmdbId });
      else await caller.import.series({ tmdbId: ref.tmdbId });
    } catch (e) {
      if (!entry) {
        console.error('[api/v1] import failed', ref, e);
        throw new ApiError(502, `Couldn't import that ${ref.type === 'movie' ? 'film' : 'series'} from TMDB`);
      }
    }
    entry = await findEntry(ref);
  }
  if (!entry) {
    throw new ApiError(404, ref.type === 'movie' ? 'No such film on TMDB' : 'No such season on TMDB');
  }
  return entry;
}

export const latestUserEntry = (user: User, entryId: number) =>
  prisma.userEntry.findFirst({
    where: { userId: user.id, entryId },
    orderBy: { id: 'desc' },
    include: entryInclude(user),
  });

// The token holder's latest user entry for the title, created (as "planning", like Medialog's own Add) if missing.
export async function ensureUserEntry(request: Request, user: User, ref: TitleRef, wantProgress?: number) {
  const entry = await ensureEntry(request, ref, wantProgress);
  const existing = await latestUserEntry(user, entry.id);
  if (existing) return existing;
  await callerFor(request).userEntry.create({ entryId: entry.id });
  return (await latestUserEntry(user, entry.id))!;
}

export const originOfRequest = (request: Request) => {
  const h = request.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? new URL(request.url).protocol.replace(':', '');
  return host ? `${proto}://${host.split(',')[0]!.trim()}` : new URL(request.url).origin;
};
