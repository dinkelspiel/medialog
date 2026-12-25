'use client';

import { AuthUserProvider } from '@/app/(app)/_components/AuthUserContext';
import { EmbeddedContext } from '@/components/embedded';
import EmptyState from '@/components/emptyState';
import EntryEditor from '@/components/editor/editor';
import { Button } from '@/components/ui/button';
import { Dialog, onPicture } from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { SafeUser } from '@/server/auth/validateSession';
import { setTRPCAuthToken } from '@/trpc/react';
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

const stateOf = ({ status, progress, rating, notes }: { status: string; progress: number; rating: number | null; notes: string }) => ({ status, progress, rating, notes });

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
        overPicture && onPicture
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
  // Before the first query: every call carries the embed session.
  useState(() => setTRPCAuthToken(sessionToken));

  return (
    <EmbeddedContext.Provider value={true}>
      <AuthUserProvider user={user}>
        <TooltipProvider>
          {/* An always-open Dialog root: the editor's title needs its context. */}
          <Dialog open modal={false}>
            <Frame overPicture>
              <EntryEditor
                id={{ userEntryId }}
                onClose={() => tell({ type: 'close' })}
                onUpdated={entry => tell({ type: 'updated', entry: stateOf(entry) })}
                // With an older time of the same title left, it is still in the library, as API v1 will say too.
                onRemoved={current =>
                  tell(current ? { type: 'updated', entry: stateOf(current) } : { type: 'removed' })
                }
              />
            </Frame>
          </Dialog>
        </TooltipProvider>
      </AuthUserProvider>
    </EmbeddedContext.Provider>
  );
};

export default EmbeddedUserEntry;
