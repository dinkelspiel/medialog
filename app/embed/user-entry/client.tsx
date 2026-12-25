'use client';

import { AuthUserProvider } from '@/app/(app)/_components/AuthUserContext';
import { EmbeddedContext } from '@/components/embedded';
import EmptyState from '@/components/emptyState';
import { EditorSkeleton } from '@/components/editorWindow';
import Error from '@/components/error';
import ModifyUserEntry from '@/components/modifyUserEntry';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { SafeUser } from '@/server/auth/validateSession';
import { api, RouterOutputs, setTRPCAuthToken } from '@/trpc/react';
import { X } from 'lucide-react';
import { ReactNode, useState } from 'react';

type Message =
  | { type: 'updated'; entry: { status: string; progress: number; rating: number | null; notes: string } }
  | { type: 'removed' }
  | { type: 'close' };

// Tells the page around the iframe what happened (nothing secret: no tokens, just the entry's state).
const tell = (message: Message) => {
  if (typeof window !== 'undefined' && window.parent !== window) {
    window.parent.postMessage({ source: 'medialog', ...message }, '*');
  }
};

// What the editor's window would be, filling the iframe instead of floating over a page.
const Frame = ({
  children,
  overPicture = false,
}: {
  children: ReactNode;
  overPicture?: boolean;
}) => (
  <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-surface-3">
    {children}
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={() => tell({ type: 'close' })}
      className={cn(
        'absolute right-3.5 top-3.5 z-20',
        overPicture &&
          'bg-poster-chip text-on-poster hover:bg-poster-chip hover:text-on-poster'
      )}
    >
      <X />
      <span className="sr-only">Close</span>
    </Button>
  </div>
);

export const EmbedExpired = () => (
  <Frame>
    <div className="grid flex-1 place-items-center">
      <EmptyState ghost="none" title="This view has expired">
        Close it and open it again.
      </EmptyState>
    </div>
  </Frame>
);

const EmbeddedUserEntry = ({
  sessionToken,
  userEntryId,
  user,
}: {
  sessionToken: string;
  userEntryId: number;
  user: NonNullable<SafeUser>;
}) => {
  // Before the first query: every tRPC call, and the list endpoints Add to list fetches, carry the embed session.
  useState(() => {
    setTRPCAuthToken(sessionToken);
    if (typeof window !== 'undefined') {
      const plain = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
        if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
          if (!headers.has('authorization')) headers.set('authorization', `Bearer ${sessionToken}`);
          return plain(input, { ...init, headers });
        }
        return plain(input, init);
      };
    }
    return null;
  });

  const utils = api.useUtils();
  const userEntryQuery = api.userEntry.get.useQuery({ id: { userEntryId } });
  // What the editor last set (it updates optimistically), else what the server sent.
  const [edited, setUserEntry] = useState<RouterOutputs['userEntry']['get'] | null>(null);
  const userEntry = edited ?? userEntryQuery.data ?? null;

  const entryId = userEntryQuery.data?.entryId;
  const userLists = api.userList.getListsByUser.useQuery();
  const userListsWithEntry = api.userList.getListsWithEntryByUser.useQuery(
    { entryId: entryId ?? 0 },
    { enabled: !!entryId }
  );

  if (userEntryQuery.isSuccess && !userEntryQuery.data) return <EmbedExpired />;

  return (
    <EmbeddedContext.Provider value={true}>
      <AuthUserProvider user={user}>
        <TooltipProvider>
          {/* An always-open Dialog root: ModifyUserEntry's DialogHeader/DialogTitle need its context. */}
          <Dialog open modal={false}>
            <Frame overPicture={!!userEntry}>
              {userEntry && userLists.data && userListsWithEntry.data ? (
                <ModifyUserEntry
                  userEntry={userEntry}
                  setOpen={open => {
                    if (!open) tell({ type: 'close' });
                  }}
                  setUserEntry={next => {
                    setUserEntry(next);
                    tell({
                      type: 'updated',
                      entry: { status: next.status, progress: next.progress, rating: next.rating, notes: next.notes },
                    });
                  }}
                  removeUserEntry={() => {
                    tell({ type: 'removed' });
                  }}
                  userLists={userLists.data}
                  userListsWithEntry={userListsWithEntry.data}
                  refetchUserLists={async () => {
                    await utils.userList.getListsByUser.invalidate();
                    await utils.userList.getListsWithEntryByUser.invalidate();
                  }}
                />
              ) : userEntryQuery.isError ? (
                <div className="p-4 pt-14">
                  <Error title="This entry couldn’t be loaded">
                    {userEntryQuery.error.message}
                  </Error>
                </div>
              ) : (
                <EditorSkeleton />
              )}
            </Frame>
          </Dialog>
        </TooltipProvider>
      </AuthUserProvider>
    </EmbeddedContext.Provider>
  );
};

export default EmbeddedUserEntry;
