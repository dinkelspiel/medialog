'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { EntryRedirect, useEntryIsland } from '@/app/(app)/_components/EntryIslandContext';
import AddLog from '@/components/addLog';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import { Button } from '@/components/ui/button';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import { UserEntryCardObject } from '@/components/userEntryCard';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { api } from '@/trpc/react';
import { Plus } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDebounceValue } from 'usehooks-ts';
import { FilterView } from '../../../dashboard/_components/FilterView';
import { useDashboardStore } from '../../../dashboard/state';

const Page = () => {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params?.username ?? '');
  const user = api.dashboard.getUserByUsername.useQuery({ username });

  if (user.isPending || !user.data) {
    return (
      <HeaderLayout>
        <Header titleComponent={`${username}'s media`} />
        <div className="p-4 lg:p-6">
          {user.isPending && (
            <PosterGrid>
              <PosterSkeletons />
            </PosterGrid>
          )}
          {user.isError && (
            <Error title="This library couldn’t be loaded">
              {user.error.message}
            </Error>
          )}
          {user.isSuccess && (
            <EmptyState ghost="none" title="User not found">
              There is no one called {username} here.
            </EmptyState>
          )}
        </div>
      </HeaderLayout>
    );
  }

  return <Watchlist username={user.data.username} />;
};

const Watchlist = ({ username }: { username: string }) => {
  const entryIsland = useEntryIsland();
  const authUser = useAuthUser();
  const [logging, setLogging] = useState(false);
  const {
    filterStatus,
    filterTitle,
    filterStyle,
    filterRatingRange,
    userEntries,
    setUserEntries,
    selectedUserEntry,
    setSelectedUserEntry,
  } = useDashboardStore();
  const { filters: mediaTypeFilters } = useMediaTypeFilters();

  const debouncedFilterTitle = useDebounceValue(filterTitle, 200);
  const entries = api.dashboard.getEntriesByUsername.useInfiniteQuery(
    {
      username,
      limit: 60,
      filterStatus,
      filterCategories: mediaTypeFiltersToCategories(mediaTypeFilters),
      filterTitle: debouncedFilterTitle[0],
      filterStyle,
      filterRatingRange,
    },
    {
      initialCursor: 0,
      getNextPageParam: lastPage => lastPage?.nextCursor,
    }
  );
  const pagedUserEntries = useMemo(
    () => entries.data?.pages.flatMap(page => page?.userEntries ?? []) ?? [],
    [entries.data]
  );

  useEffect(() => {
    setUserEntries(pagedUserEntries);
  }, [pagedUserEntries, setUserEntries]);

  useEffect(() => {
    setSelectedUserEntry(undefined);
  }, [setSelectedUserEntry, username]);

  const loadMore = useCallback(() => {
    void entries.fetchNextPage();
  }, [entries]);

  useInfiniteScroll({
    enabled: !!entries.hasNextPage && !entries.isFetchingNextPage,
    onLoadMore: loadMore,
  });

  useEffect(() => {
    if (selectedUserEntry === undefined) {
      return;
    }

    const userEntry = userEntries.find(e => e.id === selectedUserEntry);

    if (!userEntry) {
      return;
    }

    setSelectedUserEntry(undefined);
    entryIsland?.setOpen(true, userEntry.entry.id, userEntry.entry.slug);
  }, [entryIsland, selectedUserEntry, setSelectedUserEntry, userEntries]);

  const { movie, book, series } = mediaTypeFilters;
  const isFiltered =
    filterTitle !== '' ||
    filterStatus !== 'all' ||
    filterRatingRange[0] !== 0 ||
    filterRatingRange[1] !== 100 ||
    !(movie && book && series);

  return (
    <HeaderLayout>
      <Header titleComponent={`${username}'s media`}>
        <FilterView />
      </Header>
      <div className="p-4 lg:p-6">
        {entries.isError && (
          <Error title="This library couldn’t be loaded">
            {entries.error.message}
          </Error>
        )}
        <PosterGrid>
          {userEntries.map(userEntry => (
            <EntryRedirect
              key={'ue' + userEntry.id}
              entryId={userEntry.entry.id}
              entrySlug={userEntry.entry.slug}
              className="block w-full rounded-poster"
            >
              <UserEntryCardObject
                userEntry={userEntry}
                dimmed={userEntry.status === 'planning' && filterStatus === 'all'}
              />
            </EntryRedirect>
          ))}
          {(entries.isLoading || entries.isFetchingNextPage) && (
            <PosterSkeletons count={entries.isLoading ? 24 : 12} />
          )}
        </PosterGrid>
        {entries.isSuccess &&
          pagedUserEntries.length === 0 &&
          (isFiltered ? (
            <EmptyState title="Nothing matches">
              Try another title, or fewer filters.
            </EmptyState>
          ) : (
            <EmptyState
              title="No media yet"
              action={
                authUser?.username === username && (
                  <Button variant="outline" onClick={() => setLogging(true)}>
                    <Plus /> Log media
                  </Button>
                )
              }
            >
              {authUser?.username === username
                ? 'Films, series and books you log or plan to see gather here.'
                : `${username} hasn’t logged anything yet.`}
            </EmptyState>
          ))}
        {/* Outside the empty state, which is gone after the first entry. */}
        <AddLog controlled={[logging, setLogging]} />
        {entries.isSuccess && !entries.hasNextPage && userEntries.length > 20 && (
          <EndOfList />
        )}
      </div>
    </HeaderLayout>
  );
};

export default Page;
