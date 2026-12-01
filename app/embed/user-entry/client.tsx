'use client';

import { AuthUserProvider } from '@/app/(app)/_components/AuthUserContext';
import { EmbeddedContext } from '@/components/embedded';
import ModifyUserEntry from '@/components/modifyUserEntry';
import { Dialog } from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SafeUser } from '@/server/auth/validateSession';
import { api, RouterOutputs, setTRPCAuthToken } from '@/trpc/react';
import { Cross2Icon } from '@radix-ui/react-icons';
import { Loader2 } from 'lucide-react';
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

// The same close X as Medialog's dialogs.
const CloseButton = () => (
  <button
    type="button"
    onClick={() => tell({ type: 'close' })}
    className="absolute right-4 top-4 z-10 rounded-sm opacity-70 ring-offset-white transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-base-950 focus:ring-offset-2"
  >
    <Cross2Icon className="h-4 w-4" />
    <span className="sr-only">Close</span>
  </button>
);

// What DialogContent would be, filling the iframe instead of floating over a page.
const Frame = ({ children }: { children: ReactNode }) => (
  <div className="relative flex h-dvh w-full flex-col overflow-hidden border border-transparent bg-white p-4">
    {children}
    <CloseButton />
  </div>
);

export const EmbedExpired = () => (
  <Frame>
    <div className="grid flex-1 place-items-center">
      <p className="max-w-xs text-center text-sm text-base-500">
        This view has expired. Close it and open it again.
      </p>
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
            <Frame>
              {(userEntryQuery.isPending || userLists.isPending || userListsWithEntry.isPending) && (
                <Loader2 className="animate-spin" />
              )}
              {userEntry && userLists.data && userListsWithEntry.data && (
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
              )}
            </Frame>
          </Dialog>
        </TooltipProvider>
      </AuthUserProvider>
    </EmbeddedContext.Provider>
  );
};

export default EmbeddedUserEntry;
