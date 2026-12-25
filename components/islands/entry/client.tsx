'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { useEntryIsland } from '@/app/(app)/_components/EntryIslandContext';
import Error from '@/components/error';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/trpc/react';
import EntryView from '../entry';

const EntryClient = () => {
  const entryIsland = useEntryIsland();
  const authUser = useAuthUser();
  const utils = api.useUtils();

  const entryPage = api.entries.getEntryPage.useQuery({
    entryId: entryIsland ? (entryIsland.entryId ?? 1) : 1,
  });

  if (!entryIsland || !entryIsland.entryId) return;
  if (entryPage.isPending) return <EntrySkeleton />;
  if (!entryPage.data) {
    return (
      <div className="p-4 pt-16 lg:p-8 lg:pt-16">
        <Error title="This entry couldn’t be loaded">
          {entryPage.error?.message ?? 'Close the window and try again.'}
        </Error>
      </div>
    );
  }

  return (
    <EntryView
      host={'client'}
      entryPage={entryPage.data}
      authUser={authUser}
      addToListSuccess={async () => {
        utils.entries.getEntryPage.invalidate();
      }}
    />
  );
};

/** The same places as EntryView, so nothing jumps when it arrives. */
const EntrySkeleton = () => (
  <div>
    <span role="status" className="sr-only">
      Loading…
    </span>
    <Skeleton className="h-55 rounded-none lg:h-65" />
    <div className="grid gap-x-10 gap-y-6 px-4 pb-8 lg:grid-cols-[220px_1fr] lg:px-8">
      <div className="relative -mt-14 flex items-end gap-4 lg:-mt-42 lg:block">
        <div className="aspect-2/3 w-24 rounded-poster bg-surface-3 lg:w-full">
          <Skeleton className="size-full rounded-poster" />
        </div>
        <Skeleton className="h-8.75 flex-1 rounded-control lg:mt-4" />
      </div>
      <div className="flex flex-col gap-3 lg:pt-6">
        <Skeleton className="mb-3 h-5 w-1/3" />
        <Skeleton className="h-4" />
        <Skeleton className="h-4" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  </div>
);

export default EntryClient;
