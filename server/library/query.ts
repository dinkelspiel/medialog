import { Prisma } from '@/prisma/generated/client';
import type { Category, UserEntryStatus } from '@/prisma/generated/enums';
import type { SafeUser } from '@/server/auth/validateSession';
import { Viewer, visibleSql } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { sqlRows } from '@/server/sql';
import { posterSelect } from './select';

/** The text somebody searches for, with LIKE's own signs taken literally. */
export const like = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/** Titles whose name, in any language, has this in it. */
export const titleSql = (query: string) => {
  const text = query.trim();
  return text === ''
    ? Prisma.empty
    : Prisma.sql`AND (e.originalTitle LIKE ${like(text)} OR EXISTS (
        SELECT 1 FROM EntryTranslation t WHERE t.entryId = e.id AND t.name LIKE ${like(text)}))`;
};

/** When an entry counts from: `when` of lib/library in SQL. */
const when = (alias: string) => {
  const a = Prisma.raw(alias);
  return Prisma.sql`IF(${a}.status IN ('completed', 'dnf'), COALESCE(${a}.watchedAt, ${a}.createdAt), ${a}.createdAt)`;
};

/** `ue` is the time that counts among those of the same title that the viewer may see: `currentEntry` in SQL. */
export const isCurrentSql = (viewer: Viewer) => Prisma.sql`NOT EXISTS (
  SELECT 1 FROM UserEntry o
  WHERE o.userId = ue.userId AND o.entryId = ue.entryId AND o.id <> ue.id AND ${visibleSql('o', viewer)}
    AND (${when('o')} > ${when('ue')} OR (${when('o')} = ${when('ue')} AND o.id > ue.id)))`;

export const librarySortings = ['updated', 'rating-desc', 'rating-asc', 'az', 'completed'] as const;
export type LibrarySort = (typeof librarySortings)[number];

const order: Record<LibrarySort, Prisma.Sql> = {
  // Without a rating comes last, both ways.
  'rating-desc': Prisma.sql`ue.rating IS NULL, ue.rating DESC, ue.id DESC`,
  'rating-asc': Prisma.sql`ue.rating IS NULL, ue.rating ASC, ue.id DESC`,
  az: Prisma.sql`COALESCE((SELECT t.name FROM EntryTranslation t JOIN Language l ON l.id = t.languageId WHERE t.entryId = e.id AND l.iso_639_1 = 'en' ORDER BY t.id LIMIT 1), e.originalTitle), ue.id DESC`,
  completed: Prisma.sql`ue.watchedAt IS NULL, ue.watchedAt DESC, ue.id DESC`,
  updated: Prisma.sql`ue.updatedAt DESC, ue.id DESC`,
};

/** A page of someone's library as far as the viewer may see it: one entry per title, the one that counts. */
export const libraryPage = async ({
  viewer, userId, status, categories, query, sort, ratings, offset, limit,
}: {
  viewer: SafeUser;
  userId: number;
  status: UserEntryStatus | 'all';
  categories: Category[];
  query: string;
  sort: LibrarySort;
  ratings: [number, number];
  offset: number;
  limit: number;
}) => {
  /** Nothing at all that the viewer may see, whatever is searched and hidden. */
  const isEmpty = async () => {
    const [any] = await sqlRows<{ id: number }>`SELECT ue.id FROM UserEntry ue WHERE ue.userId = ${userId} AND ${visibleSql('ue', viewer)} LIMIT 1`;
    return !any;
  };
  if (categories.length === 0) return { userEntries: [], nextCursor: undefined, isEmpty: await isEmpty() };
  const [low, high] = ratings;
  const rated = status !== 'planning' && (low > 0 || high < 100);
  const rows = await sqlRows<{ id: number; times: number }>`
    SELECT ue.id, (SELECT COUNT(*) FROM UserEntry o WHERE o.userId = ue.userId AND o.entryId = ue.entryId AND ${visibleSql('o', viewer)}) AS times
    FROM UserEntry ue JOIN Entry e ON e.id = ue.entryId
    WHERE ue.userId = ${userId} AND ${visibleSql('ue', viewer)} AND ${isCurrentSql(viewer)}
      AND e.category IN (${Prisma.join(categories)})
      ${status === 'all' ? Prisma.empty : Prisma.sql`AND ue.status = ${status}`}
      ${rated ? Prisma.sql`AND ue.rating BETWEEN ${low} AND ${high}` : Prisma.empty}
      ${titleSql(query)}
    ORDER BY ${order[sort]}
    LIMIT ${limit + 1} OFFSET ${offset}`;

  const page = rows.slice(0, limit);
  const entries = await prisma.userEntry.findMany({
    where: { id: { in: page.map(row => row.id) } },
    select: { id: true, status: true, rating: true, progress: true, watchedAt: true, entry: { select: posterSelect(viewer) } },
  });
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  return {
    userEntries: page.flatMap(({ id, times }) => {
      const entry = byId.get(id);
      return entry ? [{ ...entry, times: times }] : [];
    }),
    nextCursor: rows.length > limit ? offset + limit : undefined,
    isEmpty: rows.length === 0 && offset === 0 && (await isEmpty()),
  };
};

/**
 * What somebody is in the middle of, the last touched first, and seasons that come after one they finished in the last
 * three months and don't have yet.
 */
export const continueOf = async (viewer: NonNullable<SafeUser>, categories: Category[]) => {
  if (categories.length === 0) return { inProgress: [], next: [] };
  const rows = await sqlRows<{ id: number }>`
    SELECT ue.id FROM UserEntry ue JOIN Entry e ON e.id = ue.entryId
    WHERE ue.userId = ${viewer.id} AND ue.status = 'watching' AND e.category IN (${Prisma.join(categories)}) AND ${isCurrentSql(viewer)}
    ORDER BY ue.updatedAt DESC, ue.id DESC LIMIT 24`;
  const nextRows = categories.includes('Series')
    ? await sqlRows<{ id: number }>`
        SELECT n.id FROM UserEntry ue
        JOIN Entry e ON e.id = ue.entryId AND e.category = 'Series'
        JOIN Entry n ON n.collectionId = e.collectionId AND n.category = 'Series' AND CAST(n.foreignId AS SIGNED) = CAST(e.foreignId AS SIGNED) + 1
        WHERE ue.userId = ${viewer.id} AND ue.status = 'completed' AND ue.watchedAt > NOW() - INTERVAL 90 DAY
          AND CAST(e.foreignId AS SIGNED) > 0 AND n.releaseDate <= NOW() AND n.length > 0
          AND NOT EXISTS (SELECT 1 FROM UserEntry o WHERE o.userId = ue.userId AND o.entryId = n.id)
        GROUP BY n.id ORDER BY MAX(ue.watchedAt) DESC LIMIT 6`
    : [];
  const select = posterSelect(viewer);
  const [entries, next] = await Promise.all([
    prisma.userEntry.findMany({
      where: { id: { in: rows.map(r => r.id) } },
      select: { id: true, progress: true, rating: true, updatedAt: true, entry: { select } },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    }),
    prisma.entry.findMany({ where: { id: { in: nextRows.map(r => r.id) } }, select }),
  ]);
  const place = new Map(nextRows.map((r, i) => [r.id, i]));
  return { inProgress: entries, next: next.sort((a, b) => place.get(a.id)! - place.get(b.id)!) };
};
