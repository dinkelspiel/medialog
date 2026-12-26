import { Prisma } from '@/prisma/generated/client';

/** Who is looking. Null is a visitor who isn't signed in. */
export type Viewer = { id: number } | null | undefined;

/**
 * The entries a viewer may see with their author's name beside them. Public ones are for everyone, friends-only ones for
 * the people their author follows now, private ones for the author alone. Every query that shows somebody's entry, or a
 * rating, a note or a number made of them, starts from this. (Following somebody gives you nothing: they follow you.)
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
export const visibleSql = (alias: string, viewer: Viewer) => {
  const ue = Prisma.raw(alias);
  return viewer
    ? Prisma.sql`(${ue}.visibility = 'public' OR ${ue}.userId = ${viewer.id} OR (${ue}.visibility = 'friends' AND EXISTS (
        SELECT 1 FROM UserFollow uf
        WHERE uf.userId = ${ue}.userId AND uf.followId = ${viewer.id} AND uf.isFollowing = 1)))`
    : Prisma.sql`(${ue}.visibility = 'public')`;
};

/** Activity is seen by whoever sees the entry it was done with. Without an entry it is for its owner alone. */
export const visibleActivity = (viewer: Viewer): Prisma.UserActivityWhereInput =>
  viewer
    ? { OR: [{ userId: viewer.id }, { userEntry: visibleTo(viewer) }] }
    : { userEntry: visibleTo(null) };
