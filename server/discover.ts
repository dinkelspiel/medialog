import { Prisma } from '@/prisma/generated/client';
import type { Category } from '@/prisma/generated/enums';
import type { SafeUser } from '@/server/auth/validateSession';
import { visibleSql } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { sqlRows } from '@/server/sql';
import { isCurrentSql, titleSql } from './library/query';
import { posterSelect } from './library/select';

/** Titles as posters in the order of `ids`, each with whether the viewer has it. */
export const posters = async (ids: number[], viewer: SafeUser) => {
  const entries = await prisma.entry.findMany({
    where: { id: { in: ids } },
    select: {
      ...posterSelect(viewer),
      userEntries: { where: { userId: viewer?.id ?? 0 }, select: { id: true }, take: 1 },
    },
  });
  const byId = new Map(entries.map(({ userEntries, ...entry }) => [entry.id, { ...entry, inLibrary: userEntries.length > 0 }]));
  return ids.flatMap(id => byId.get(id) ?? []);
};

export type DiscoverInput = {
  query: string;
  categories: Category[];
  sort: 'az' | 'rating';
  library: 'all' | 'in-library' | 'not-in-library';
  ratings: [number, number];
  offset: number;
  limit: number;
};

/** Everything in Medialog. Averages only count what the viewer may see: with two ratings, they give away the second. */
export const discover = async (viewer: NonNullable<SafeUser>, { query, categories, sort, library, ratings: [low, high], offset, limit }: DiscoverInput) => {
  if (categories.length === 0) return { items: [], nextCursor: undefined };
  const has = Prisma.sql`EXISTS (SELECT 1 FROM UserEntry m WHERE m.entryId = e.id AND m.userId = ${viewer.id})`;
  const rated = low > 0 || high < 100;
  const rows = await sqlRows<{ id: number; average: number | null; count: number }>`
    SELECT e.id, r.average, COALESCE(r.count, 0) AS count
    FROM Entry e
    LEFT JOIN (
      SELECT ue.entryId, AVG(ue.rating) AS average, COUNT(*) AS count FROM UserEntry ue
      WHERE ue.rating IS NOT NULL AND ${visibleSql('ue', viewer)} GROUP BY ue.entryId
    ) r ON r.entryId = e.id
    WHERE e.category IN (${Prisma.join(categories)})
      ${library === 'all' ? Prisma.empty : library === 'in-library' ? Prisma.sql`AND ${has}` : Prisma.sql`AND NOT ${has}`}
      ${sort === 'rating' ? Prisma.sql`AND r.average IS NOT NULL` : Prisma.empty}
      ${rated ? Prisma.sql`AND r.average BETWEEN ${low} AND ${high}` : Prisma.empty}
      ${titleSql(query)}
    ORDER BY ${sort === 'rating' ? Prisma.sql`r.average DESC, r.count DESC, e.id` : Prisma.sql`e.originalTitle, e.id`}
    LIMIT ${limit + 1} OFFSET ${offset}`;

  const page = rows.slice(0, limit);
  const numbers = new Map(page.map(row => [row.id, row]));
  const items = (await posters(page.map(row => row.id), viewer)).map(entry => {
    const { average, count } = numbers.get(entry.id)!;
    return { ...entry, averageRating: average, ratingCount: count };
  });
  return { items, nextCursor: rows.length > limit ? offset + limit : undefined };
};

/**
 * What the people somebody follows bring to Discover: what they loved and the viewer doesn't have, and what is on the
 * viewer's watchlist and theirs. Whom you follow chooses the people; what of theirs you may see is `visibleSql` as always.
 */
export const throughFriends = async (viewer: NonNullable<SafeUser>, categories: Category[]) => {
  if (categories.length === 0) return { loved: [], together: [] };
  const followed = Prisma.sql`JOIN UserFollow f ON f.userId = ${viewer.id} AND f.followId = ue.userId AND f.isFollowing = 1`;
  const base = Prisma.sql`
    FROM UserEntry ue JOIN Entry e ON e.id = ue.entryId ${followed} JOIN User u ON u.id = ue.userId
    WHERE e.category IN (${Prisma.join(categories)}) AND ${visibleSql('ue', viewer)} AND ${isCurrentSql(viewer)}`;
  type Row = { id: number; people: string; average: number | null };
  const [loved, together] = await Promise.all([
    sqlRows<Row>`
      SELECT e.id, GROUP_CONCAT(u.username ORDER BY ue.rating DESC, u.username) AS people, AVG(ue.rating) AS average ${base}
        AND ue.status = 'completed' AND ue.rating >= 80
        AND NOT EXISTS (SELECT 1 FROM UserEntry m WHERE m.userId = ${viewer.id} AND m.entryId = e.id)
      GROUP BY e.id ORDER BY COUNT(*) DESC, average DESC, MAX(ue.watchedAt) DESC LIMIT 12`,
    sqlRows<Row>`
      SELECT e.id, GROUP_CONCAT(u.username ORDER BY u.username) AS people, NULL AS average ${base}
        AND ue.status = 'planning'
        AND EXISTS (SELECT 1 FROM UserEntry m WHERE m.userId = ${viewer.id} AND m.entryId = e.id AND m.status = 'planning')
      GROUP BY e.id ORDER BY COUNT(*) DESC, MAX(ue.createdAt) DESC LIMIT 12`,
  ]);
  const withPeople = async (rows: Row[]) => {
    const byId = new Map(rows.map(row => [row.id, row]));
    return (await posters(rows.map(row => row.id), viewer)).map(entry => ({
      ...entry,
      people: byId.get(entry.id)!.people.split(','),
      averageRating: byId.get(entry.id)!.average,
    }));
  };
  return { loved: await withPeople(loved), together: await withPeople(together) };
};
