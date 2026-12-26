import { byTime } from '@/lib/library';
import { entryInclude, json, toLibraryEntry, withApi } from '@/server/apiV1';
import prisma from '@/server/db';

// GET /api/v1/library: every film and season in the user's library, one entry a title: the newest time they watched it.
export const GET = (request: Request) =>
  withApi(request, async ({ user }) => {
    const rows = await prisma.userEntry.findMany({
      where: { userId: user.id, entry: { category: { in: ['Movie', 'Series'] } } },
      include: entryInclude(user),
    });
    const seen = new Set<number>();
    const entries = rows
      .sort(byTime)
      .filter(row => !seen.has(row.entryId) && seen.add(row.entryId))
      .map(toLibraryEntry);
    return json({ entries });
  });
