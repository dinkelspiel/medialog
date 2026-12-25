import { Appearance, Theme } from '@/prisma/generated/browser';
import { safeUserSelect } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { createEmbedSession } from '@/server/auth/embedSession';
import { clientAddress } from '@/server/auth/rateLimit';
import { sha256 } from '@/server/oauth';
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
    ticketId: row.id,
    userId: row.userId,
    clientName: row.client.name,
    ipAddress: clientAddress(h),
  });

  return (
    <>
      <EmbedAppearance theme={row.user.theme} appearance={row.user.appearance} />
      <EmbeddedUserEntry
        sessionToken={session.token}
        userEntryId={row.userEntryId}
        // The app around the page can read all of this, and it wasn't given the address.
        user={{ ...row.user, email: '' }}
      />
    </>
  );
};

/**
 * Gives <html> the user's theme and mode. The layout can't: it never sees the ticket. Inline and before the editor, so it
 * has run when the editor is painted, and menus, dialogs and toasts, which sit outside the page's own element, follow.
 */
const EmbedAppearance = ({
  theme,
  appearance,
}: {
  theme: Theme;
  appearance: Appearance;
}) => (
  <script
    dangerouslySetInnerHTML={{
      __html: `document.documentElement.classList.replace('theme-neutral','theme-${theme}');document.documentElement.dataset.mode='${appearance}'`,
    }}
  />
);

export default Page;
