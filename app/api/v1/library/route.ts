import { entryInclude, json, toLibraryEntry, withApi } from '@/server/apiV1';
import prisma from '@/server/db';

// GET /api/v1/library: every film and season in the user's library, the latest user entry per title (rewatches
// are separate user entries; the newest one is the one that counts).
export const GET = (request: Request) =>
  withApi(request, async ({ user }) => {
    const rows = await prisma.userEntry.findMany({
      where: { userId: user.id, entry: { category: { in: ['Movie', 'Series'] } } },
      orderBy: { id: 'desc' },
      include: entryInclude(user),
    });
    const seen = new Set<number>();
    const entries = [];
    for (const row of rows) {
      if (seen.has(row.entryId)) continue;
      seen.add(row.entryId);
      entries.push(toLibraryEntry(row));
    }
    return json({ entries });
  });
