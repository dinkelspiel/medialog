import { safeUserSelect } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { createEmbedSession, sha256 } from '@/server/oauth';
import { headers } from 'next/headers';
import EmbeddedUserEntry, { EmbedExpired } from './client';

export const dynamic = 'force-dynamic';

// /embed/user-entry?ticket=...: Medialog's own entry editor for an app's iframe. The one-time ticket (from
// POST /api/v1/embed) becomes a short session of its own, which the page's API calls carry as a Bearer token.
const Page = async ({
  searchParams,
}: {
  searchParams: Promise<{ ticket?: string | string[] }>;
}) => {
  const ticket = (await searchParams).ticket;
  if (typeof ticket !== 'string' || !ticket) return <EmbedExpired />;

  const row = await prisma.oAuthEmbedTicket.findUnique({
    where: { ticketHash: sha256(ticket) },
    include: { client: true, user: { select: safeUserSelect() } },
  });
  if (!row || row.usedAt || row.expiresAt < new Date()) return <EmbedExpired />;
  const claimed = await prisma.oAuthEmbedTicket.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return <EmbedExpired />;

  const h = await headers();
  const session = await createEmbedSession({
    userId: row.userId,
    clientName: row.client.name,
    ipAddress: (h.get('x-forwarded-for') ?? '127.0.0.1').split(',')[0]!.trim(),
  });

  return (
    <div className={`theme-${row.user.theme} h-dvh bg-white`}>
      <EmbeddedUserEntry
        sessionToken={session.token}
        userEntryId={row.userEntryId}
        user={row.user}
      />
    </div>
  );
};

export default Page;
