import { Prisma } from '@/prisma/generated/client';
import prisma from '@/server/db';

/** Who is looking. Null is a visitor who isn't signed in. */
export type Viewer = { id: number } | null | undefined;

/**
 * The entries a viewer may see with their author's name beside them. Public ones are for everyone, friends-only ones for
 * the people their author follows now, private ones for the author alone. Every query that shows somebody's entry, or a
 * rating, a note or a number made of them, starts from this.
 */
export const visibleTo = (viewer: Viewer): Prisma.UserEntryWhereInput =>
  viewer
    ? {
        OR: [
          { visibility: 'public' },
          { userId: viewer.id },
          {
            visibility: 'friends',
            user: {
              following: { some: { followId: viewer.id, isFollowing: true } },
            },
          },
        ],
      }
    : { visibility: 'public' };

/** The same rule in SQL, for a `UserEntry` that goes by `alias`. */
const visibleSql = (alias: 'ue', viewer: Viewer) => {
  const ue = Prisma.raw(alias);
  return viewer
    ? Prisma.sql`(${ue}.visibility = 'public' OR ${ue}.userId = ${viewer.id} OR (${ue}.visibility = 'friends' AND EXISTS (
        SELECT 1 FROM UserFollow uf
        WHERE uf.userId = ${ue}.userId AND uf.followId = ${viewer.id} AND uf.isFollowing = 1)))`
    : Prisma.sql`(${ue}.visibility = 'public')`;
};

/**
 * Limits a query on `UserActivity a`. An activity knows its title and not which entry it came from, so it is shown when
 * its author has the title in their library and nothing about that title is hidden from the viewer. What someone removed
 * is gone for others too: it may have been private.
 */
export const visibleActivitySql = (viewer: Viewer) => {
  const allowed = Prisma.sql`(
    EXISTS (SELECT 1 FROM UserEntry ue WHERE ue.userId = a.userId AND ue.entryId = a.entryId)
    AND NOT EXISTS (
      SELECT 1 FROM UserEntry ue
      WHERE ue.userId = a.userId AND ue.entryId = a.entryId AND NOT ${visibleSql('ue', viewer)}))`;
  return viewer
    ? Prisma.sql`(a.userId = ${viewer.id} OR ${allowed})`
    : allowed;
};

/** One page of activity a viewer may see, newest first, as ids. `cursor` is the last id of the page before. */
export const visibleActivityIds = async ({
  viewer,
  userId,
  categories,
  cursor,
  take,
}: {
  viewer: Viewer;
  userId?: number;
  categories: string[];
  cursor?: number | null;
  take: number;
}): Promise<number[]> => {
  if (categories.length === 0) return [];
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT a.id FROM UserActivity a
    JOIN Entry e ON e.id = a.entryId
    WHERE a.type <> 'progressUpdate'
      AND e.category IN (${Prisma.join(categories)})
      AND ${visibleActivitySql(viewer)}
      ${userId ? Prisma.sql`AND a.userId = ${userId}` : Prisma.empty}
      ${
        cursor
          ? Prisma.sql`AND (a.createdAt, a.id) < (SELECT c.createdAt, c.id FROM UserActivity c WHERE c.id = ${cursor})`
          : Prisma.empty
      }
    ORDER BY a.createdAt DESC, a.id DESC
    LIMIT ${take}`;
  return rows.map(row => Number(row.id));
};
