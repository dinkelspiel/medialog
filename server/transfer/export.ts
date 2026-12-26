import { releaseYear } from '@/lib/dates';
import { dayOf } from '@/lib/days';
import { getDefaultWhereForTranslations, getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { SafeUser } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';

/** Everything somebody logged, to take with them. Only ever their own. */
type Me = NonNullable<SafeUser>;

const titleSelect = (user: Me) =>
  ({
    category: true,
    originalTitle: true,
    foreignId: true,
    releaseDate: true,
    length: true,
    collection: { select: { foreignId: true } },
    translations: { ...getDefaultWhereForTranslations(user), select: { name: true }, take: 1 },
  }) as const;

type TitleRow = {
  category: 'Movie' | 'Series' | 'Book';
  originalTitle: string;
  foreignId: string;
  releaseDate: Date;
  collection: { foreignId: string } | null;
  translations: { name: string }[];
};

/** A series is in the database as one title per season: TMDB's number is that of the series. */
const identity = (entry: TitleRow) => ({
  title: getUserTitleFromEntry(entry),
  originalTitle: entry.originalTitle,
  category: entry.category,
  year: releaseYear(entry.releaseDate),
  tmdbId: entry.category === 'Movie' ? entry.foreignId : entry.category === 'Series' ? (entry.collection?.foreignId ?? null) : null,
  openLibraryId: entry.category === 'Book' ? entry.foreignId : null,
  season: entry.category === 'Series' ? Number(entry.foreignId) : null,
});

export const libraryOf = async (user: Me) => {
  const entries = await prisma.userEntry.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { entry: { select: titleSelect(user) } },
  });
  const day = (date: Date | null) => (date ? dayOf(date, user.timeZone) : null);
  return entries.map(e => ({
    ...identity(e.entry),
    status: e.status,
    rating: e.rating,
    stars: e.rating === null ? null : e.rating / 20,
    notes: e.notes,
    progress: e.progress,
    length: e.entry.length,
    started: day(e.startedAt),
    watched: day(e.watchedAt),
    visibility: e.visibility,
    added: e.createdAt.toISOString(),
  }));
};

export const everythingOf = async (user: Me) => {
  const [library, lists, follows, comments] = await Promise.all([
    libraryOf(user),
    prisma.userList.findMany({
      where: { userId: user.id },
      orderBy: { id: 'asc' },
      include: { entries: { orderBy: { order: 'asc' }, include: { entry: { select: titleSelect(user) } } } },
    }),
    prisma.userFollow.findMany({
      where: { userId: user.id, isFollowing: true },
      orderBy: { id: 'asc' },
      select: { follow: { select: { username: true } } },
    }),
    prisma.userEntryComment.findMany({ where: { userId: user.id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }),
  ]);
  // A comment may stand on something that has been hidden from its writer since: then only their own words are theirs.
  const seen = await prisma.userEntry.findMany({
    where: { AND: [{ id: { in: comments.map(c => c.userEntryId) } }, visibleTo(user)] },
    select: { id: true, user: { select: { username: true } }, entry: { select: titleSelect(user) } },
  });
  const on = new Map(seen.map(e => [e.id, { title: getUserTitleFromEntry(e.entry), username: e.user.username }]));

  return {
    username: user.username,
    exported: new Date().toISOString(),
    library,
    lists: lists.map(list => ({
      name: list.name,
      description: list.description,
      type: list.type,
      titles: list.entries.map(e => identity(e.entry)),
    })),
    follows: follows.map(f => f.follow.username),
    comments: comments.map(c => ({ body: c.body, written: c.createdAt.toISOString(), on: on.get(c.userEntryId) ?? null })),
  };
};

const columns = {
  title: 'title', original_title: 'originalTitle', category: 'category', year: 'year', tmdb_id: 'tmdbId',
  open_library_id: 'openLibraryId', season: 'season', status: 'status', rating: 'rating', stars: 'stars', notes: 'notes',
  progress: 'progress', length: 'length', started: 'started', watched: 'watched', visibility: 'visibility', added: 'added',
} as const;

/** A spreadsheet runs a cell that begins like a formula. An apostrophe makes it text. */
const cell = (value: string | number | null) => {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** With a byte order mark, without which Excel reads accents wrong. */
export const toCsv = (rows: Awaited<ReturnType<typeof libraryOf>>) =>
  '\uFEFF' +
  [Object.keys(columns).join(','), ...rows.map(row => Object.values(columns).map(key => cell(row[key])).join(','))].join('\r\n') +
  '\r\n';
