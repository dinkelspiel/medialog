import prisma from '@/server/db';
import { generateToken } from '@/lib/generateToken';
import { bearerOf, EMBED_SESSION_TTL_MS } from '@/server/oauth';
import { safeUserSelect } from './validateSession';

/**
 * The session of the editor in another app's iframe (/embed/user-entry). The app can read its token, so it is good for
 * what the editor does and nothing more: the one entry its ticket was for, and the person's lists. It is a `Session` row
 * whose token starts with the ticket it came from, which leads to the entry and to the app. When the person disconnects
 * the app, or the app gives up its tokens, it ends too.
 */
export const createEmbedSession = (opts: {
  ticketId: number;
  userId: number;
  clientName: string;
  ipAddress: string;
}) =>
  prisma.session.create({
    data: {
      userId: opts.userId,
      token: `embed_${opts.ticketId}_${generateToken(43)}`,
      expiry: new Date(Date.now() + EMBED_SESSION_TTL_MS),
      ipAddress: opts.ipAddress.slice(0, 190),
      userAgent: `Embedded in ${opts.clientName}`.slice(0, 190),
    },
  });

/** Every procedure the editor uses. `userEntry` ones are held to the entry of the ticket. */
export const EMBED_PROCEDURES = [
  'userEntry.get',
  'userEntry.update',
  'userEntry.remove',
  'userList.getListsByUser',
  'userList.getListsWithEntryByUser',
];

export const embedSessionFrom = async (headers?: Headers | null) => {
  const token = bearerOf(headers);
  const ticketId = Number(/^embed_(\d+)_/.exec(token ?? '')?.[1]);
  if (!token || !ticketId) return null;

  const [session, ticket] = await Promise.all([
    prisma.session.findFirst({
      where: { token, expiry: { gte: new Date() } },
      select: { userId: true, user: { select: safeUserSelect() } },
    }),
    prisma.oAuthEmbedTicket.findUnique({
      where: { id: ticketId },
      select: { userId: true, clientId: true, userEntryId: true },
    }),
  ]);
  if (!session || !ticket || ticket.userId !== session.userId) return null;

  const connected = await prisma.oAuthToken.findFirst({
    where: {
      clientId: ticket.clientId,
      userId: ticket.userId,
      revokedAt: null,
      refreshExpiresAt: { gte: new Date() },
    },
    select: { id: true },
  });
  return connected ? { user: session.user, userEntryId: ticket.userEntryId } : null;
};
