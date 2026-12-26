import { currentEntry } from '@/lib/library';
import { getDefaultWhereForTranslations, getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { SafeUser } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { posterSelect } from './library/select';
import { personSelect } from './people';

/** Jobs worth a line, in the order they are shown. */
const JOBS = ['Author', 'Creator', 'Director', 'Series Director', 'Screenplay', 'Writer', 'Novel', 'Original Story', 'Original Music Composer'];

/** Everything on the page of a title, for one viewer. Null when there is no such title. */
export const getEntryPage = async (entryId: number, viewer: SafeUser) => {
  const entry = await prisma.entry.findUnique({
    where: { id: entryId },
    select: {
      id: true, category: true, originalTitle: true, posterPath: true, backdropPath: true, releaseDate: true, length: true,
      overview: true, tagline: true, foreignId: true, collectionId: true,
      collection: { select: { name: true, foreignId: true } },
      translations: { ...getDefaultWhereForTranslations(viewer), select: { name: true, overview: true, tagline: true }, take: 1 },
      genres: { select: { genre: { select: { id: true, name: true } } } },
      cast: { select: { id: true, character: true, person: { select: { id: true, name: true, profilePath: true } } }, orderBy: { id: 'asc' }, take: 12 },
      crew: { where: { job: { name: { in: JOBS } } }, select: { job: { select: { name: true } }, person: { select: { id: true, name: true } } }, orderBy: { id: 'asc' } },
    },
  });
  if (!entry) return null;

  const [visible, siblings, own, lists] = await Promise.all([
    prisma.userEntry.findMany({
      where: { entryId, AND: visibleTo(viewer) },
      select: {
        id: true, userId: true, status: true, rating: true, progress: true, notes: true, watchedAt: true, createdAt: true, visibility: true,
        user: { select: { ...personSelect, followers: { where: { userId: viewer?.id ?? 0, isFollowing: true }, select: { id: true } } } },
        _count: { select: { likes: true, comments: true } },
        likes: { where: { userId: viewer?.id ?? 0 }, select: { userId: true } },
      },
    }),
    entry.collectionId
      ? prisma.entry.findMany({
          where: { collectionId: entry.collectionId },
          select: { ...posterSelect(viewer), foreignId: true, userEntries: { where: { userId: viewer?.id ?? 0 }, select: { id: true, status: true, watchedAt: true, createdAt: true } } },
        })
      : [],
    viewer ? prisma.userEntry.findMany({ where: { userId: viewer.id, entryId } }) : [],
    viewer
      ? prisma.userList.findMany({ where: { userId: viewer.id }, select: { id: true, name: true, entries: { where: { entryId }, select: { id: true } } }, orderBy: { updatedAt: 'desc' } })
      : [],
  ]);

  // One voice a person: the time that counts.
  const people = new Map<number, typeof visible>();
  for (const one of visible) people.set(one.userId, [...(people.get(one.userId) ?? []), one]);
  const currents = [...people.values()].map(times => currentEntry(times)!);
  const ratings = currents.flatMap(e => (e.rating === null ? [] : [e.rating]));
  const bars = Array<number>(10).fill(0);
  for (const rating of ratings) bars[Math.min(Math.ceil(rating / 10), 10) - 1]!++;

  const makers = new Map<string, { id: number; name: string }[]>();
  for (const { job, person } of [...entry.crew].sort((a, b) => JOBS.indexOf(a.job.name) - JOBS.indexOf(b.job.name))) {
    const known = makers.get(job.name) ?? [];
    if (!known.some(p => p.id === person.id)) makers.set(job.name, [...known, person]);
  }

  const { translations, genres, cast, collection, collectionId } = entry;
  const { id, category, originalTitle, posterPath, backdropPath, releaseDate, length } = entry;
  return {
    entry: {
      id, category, originalTitle, posterPath, backdropPath, releaseDate, length,
      translations,
      title: getUserTitleFromEntry(entry),
      overview: translations[0]?.overview || entry.overview,
      tagline: translations[0]?.tagline || entry.tagline,
      genres: genres.map(g => g.genre),
      /** What `import.series` asks for, to look for new episodes. */
      seriesTmdbId: entry.category === 'Series' && collection ? Number(collection.foreignId) : null,
    },
    cast: cast.map(c => ({ id: c.id, character: c.character, name: c.person.name, profilePath: c.person.profilePath })),
    makers: [...makers].map(([job, people]) => ({ job, names: people.map(p => p.name) })).slice(0, 5),
    collection: collection && collectionId ? { name: collection.name } : null,
    siblings: siblings
      .sort((a, b) => (a.category === 'Series' ? Number(a.foreignId) - Number(b.foreignId) : a.releaseDate.getTime() - b.releaseDate.getTime()))
      .map(({ userEntries, foreignId, ...sibling }) => ({
        ...sibling,
        season: sibling.category === 'Series' ? Number(foreignId) : null,
        status: currentEntry(userEntries)?.status ?? null,
      })),
    /** Counted from what the viewer may see. */
    ratings: { bars, count: ratings.length, average: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null },
    people: currents.length,
    friends: currents
      .filter(e => e.user.followers.length > 0)
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
      .map(({ id, status, rating, progress, notes, user }) => ({
        id, status, rating, progress, hasNotes: notes !== '', user: { id: user.id, username: user.username, avatar: user.avatar },
      })),
    reviews: visible
      .filter(e => e.notes !== '')
      // People you follow first, then the newest.
      .sort((a, b) => b.user.followers.length - a.user.followers.length || (b.watchedAt ?? b.createdAt).getTime() - (a.watchedAt ?? a.createdAt).getTime())
      .slice(0, 50)
      .map(({ id, status, rating, notes, watchedAt, createdAt, visibility, user, _count, likes }) => ({
        id, status, rating, notes, watchedAt, createdAt, visibility,
        user: { id: user.id, username: user.username, avatar: user.avatar },
        // Who answered is for people with an account.
        likes: viewer ? _count.likes : 0, comments: viewer ? _count.comments : 0, liked: likes.length > 0,
      })),
    userEntry: currentEntry(own) ?? null,
    times: own.length,
    lists: lists.map(({ entries, ...list }) => ({ ...list, has: entries.length > 0 })),
  };
};
export type EntryPage = NonNullable<Awaited<ReturnType<typeof getEntryPage>>>;
