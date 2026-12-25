import {
  ensureUserEntry,
  entryUpdate,
  findEntry,
  json,
  latestUserEntry,
  titleRef,
  toLibraryEntry,
  withApi,
} from '@/server/apiV1';
import { changeEntry } from '@/server/library';
import z from 'zod';

// GET /api/v1/entry?type=movie|tv&tmdbId=N[&season=S]: the user's entry for a film or season, or null.
export const GET = (request: Request) =>
  withApi(request, async ({ user }) => {
    const sp = new URL(request.url).searchParams;
    const ref = titleRef.parse({
      type: sp.get('type'),
      tmdbId: sp.get('tmdbId'),
      season: sp.get('season') ?? undefined,
    });
    const entry = await findEntry(ref);
    const userEntry = entry ? await latestUserEntry(user, entry.id) : null;
    return json({ entry: userEntry ? toLibraryEntry(userEntry) : null });
  });

// POST /api/v1/entry { type, tmdbId, season?, status?, progress?, rating?, notes? }: imports the title when Medialog
// doesn't have it, adds it to the library when the user hasn't, then changes only what differs, through the same
// update Medialog's own editor uses (activity, watched date, streak).
export const POST = (request: Request) =>
  withApi(request, async ({ user }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'Send a JSON body' }, 400);
    const ref = titleRef.parse(body);
    const update = entryUpdate.parse(body);

    let userEntry = await ensureUserEntry(user, ref, update.progress);
    const changes: z.infer<typeof entryUpdate> = {};
    if (update.status !== undefined && update.status !== userEntry.status) changes.status = update.status;
    if (update.progress !== undefined && update.progress !== userEntry.progress) changes.progress = update.progress;
    if (update.rating !== undefined && update.rating !== userEntry.rating) changes.rating = update.rating;
    if (update.notes !== undefined && update.notes !== userEntry.notes) changes.notes = update.notes;

    if (Object.keys(changes).length) {
      await changeEntry(user.id, userEntry.id, changes, { fromApp: true });
      userEntry = (await latestUserEntry(user, userEntry.entryId))!;
    }
    return json({ entry: toLibraryEntry(userEntry) });
  });
