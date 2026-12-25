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

type Target = { userEntryId?: unknown; entryId?: unknown };
type Input = { userEntryId?: unknown; entryId?: unknown; id?: { userEntryId?: unknown } } | undefined;

/**
 * Every procedure the editor uses, with where in its input the entry or the title is that it works on. Both are held to
 * the ticket's. What isn't in here, the editor can't call.
 */
const PROCEDURES: Record<string, (input: Input) => Target> = {
  'userEntry.get': input => ({ userEntryId: input?.id?.userEntryId }),
  'userEntry.update': input => ({ userEntryId: input?.userEntryId }),
  'userEntry.restore': input => ({ userEntryId: input?.userEntryId }),
  'userEntry.remove': input => ({ userEntryId: input?.userEntryId }),
  'list.mine': input => ({ entryId: input?.entryId }),
  'list.create': input => ({ entryId: input?.entryId }),
  'list.addEntry': input => ({ entryId: input?.entryId }),
  'list.removeEntry': input => ({ entryId: input?.entryId }),
};

/** Whether an embed session may make this call. */
export const embedMayCall = (session: { userEntryId: number; entryId: number }, path: string, input: unknown) => {
  if (!Object.hasOwn(PROCEDURES, path)) return false;
  const target = PROCEDURES[path]!(input as Input);
  return 'userEntryId' in target
    ? target.userEntryId === session.userEntryId
    : target.entryId === session.entryId;
};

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
  if (!connected) return null;

  const entry = await prisma.userEntry.findFirst({
    where: { id: ticket.userEntryId, userId: ticket.userId },
    select: { entryId: true },
  });
  // Removed in the editor itself: the session has nothing left to work on.
  return { user: session.user, userEntryId: ticket.userEntryId, entryId: entry?.entryId ?? 0 };
};
