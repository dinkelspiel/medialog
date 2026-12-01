import { ensureUserEntry, json, originOfRequest, titleRef, withApi } from '@/server/apiV1';
import prisma from '@/server/db';
import { EMBED_TICKET_TTL_MS, randomToken, sha256 } from '@/server/oauth';

// POST /api/v1/embed { type, tmdbId, season? }: a one-time link (2 minutes) to Medialog's own entry editor for that
// title, for the app to show in an iframe. The title is imported and added to the library first if needed.
export const POST = (request: Request) =>
  withApi(request, async ({ user, client }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'Send a JSON body' }, 400);
    const ref = titleRef.parse(body);
    const userEntry = await ensureUserEntry(request, user, ref);
    const ticket = randomToken();
    await prisma.oAuthEmbedTicket.create({
      data: {
        ticketHash: sha256(ticket),
        clientId: client.id,
        userId: user.id,
        userEntryId: userEntry.id,
        expiresAt: new Date(Date.now() + EMBED_TICKET_TTL_MS),
      },
    });
    return json({ url: `${originOfRequest(request)}/embed/user-entry?ticket=${ticket}` });
  });
