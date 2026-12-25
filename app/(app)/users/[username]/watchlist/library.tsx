'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import LibraryGrid, { useLibraryInput } from '@/components/libraryGrid';
import { UserEntryCardObject } from '@/components/userEntryCard';
import { entryPath } from '@/lib/library';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { FilterView } from '../../../dashboard/_components/FilterView';

/** Somebody's library, theirs or your own, as far as you may see it. */
const Library = ({ username }: { username: string }) => {
  const viewer = useAuthUser();
  const router = useRouter();
  const { input, isSearching } = useLibraryInput();
  const library = api.dashboard.getEntriesByUsername.useInfiniteQuery(
    { username, ...input },
    { getNextPageParam: page => page?.nextCursor }
  );
  const items = useMemo(() => library.data?.pages.flatMap(page => page?.userEntries ?? []) ?? [], [library.data]);

  return (
    <HeaderLayout>
      <Header titleComponent={viewer?.username === username ? 'Your media' : `${username}’s media`}>
        <FilterView
          onRandom={items.length > 0 ? () => router.push(entryPath(items[Math.floor(Math.random() * items.length)]!.entry)) : undefined}
        />
      </Header>
      <div className="p-4 lg:p-6">
        <LibraryGrid
          query={library}
          items={items}
          isSearching={isSearching}
          isEmpty={library.data?.pages[0]?.isEmpty ?? false}
          empty={
            <EmptyState title="No media yet">
              {viewer?.username === username ? 'What you log gathers here.' : `${username} hasn’t logged anything yet.`}
            </EmptyState>
          }
          poster={item => (
            <EntryLink
              key={item.id}
              entryId={item.entry.id}
              title={getUserTitleFromEntry(item.entry)}
              className="block w-full rounded-poster"
            >
              <UserEntryCardObject
                userEntry={item}
                dimmed={item.status === 'planning' && input.filterStatus === 'all'}
              />
            </EntryLink>
          )}
        />
      </div>
    </HeaderLayout>
  );
};

export default Library;
