'use client';

import AddLog from '@/components/addLog';
import EditorWindow from '@/components/editorWindow';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import ModifyUserEntry from '@/components/modifyUserEntry';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import { Button } from '@/components/ui/button';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import { UserEntryCardObject } from '@/components/userEntryCard';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { api } from '@/trpc/react';
import { UserList } from '@/prisma/generated/browser';
import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { FilterView } from './_components/FilterView';
import { useDashboardStore } from './state';
import { useDebounceValue } from 'usehooks-ts';

const Page = () => {
  return <Dashboard />;
};

const Dashboard = () => {
  const {
    filterStatus,
    filterTitle,
    filterStyle,
    filterRatingRange,

    userEntries,
    setUserEntries,
    setUserEntry,
    removeUserEntry,

    selectedUserEntry,
    setSelectedUserEntry,
  } = useDashboardStore();
  const { filters: mediaTypeFilters } = useMediaTypeFilters();

  const debouncedFilterTitle = useDebounceValue(filterTitle, 200);
  const entries = api.dashboard.getEntries.useInfiniteQuery(
    {
      limit: 60,
      filterStatus,
      filterCategories: mediaTypeFiltersToCategories(mediaTypeFilters),
      filterTitle: debouncedFilterTitle[0],
      filterStyle,
      filterRatingRange,
    },
    {
      initialCursor: 0,
      getNextPageParam: lastPage => lastPage.nextCursor,
    }
  );
  const pagedUserEntries = useMemo(
    () => entries.data?.pages.flatMap(page => page.userEntries) ?? [],
    [entries.data]
  );

  useEffect(() => {
    setUserEntries(pagedUserEntries);
  }, [pagedUserEntries, setUserEntries]);

  const loadMore = useCallback(() => {
    void entries.fetchNextPage();
  }, [entries]);

  useInfiniteScroll({
    enabled: !!entries.hasNextPage && !entries.isFetchingNextPage,
    onLoadMore: loadMore,
  });

  const [logging, setLogging] = useState(false);

  // Lists
  const [listsWithUserEntry, setListsWithUserEntry] = useState<UserList[]>([]);
  const [userLists, setUserLists] = useState<UserList[]>([]);

  const fetchUserLists = useCallback(async () => {
    const listsResponse = await (await fetch(`/api/user/lists`)).json();

    if (listsResponse.error) {
      toast.error(`Your lists couldn’t be loaded: ${listsResponse.error}`);
    } else {
      setUserLists(listsResponse);
    }
  }, []);

  const fetchUserListsWithEntry = useCallback(async (userEntryId: number) => {
    // Fetch both in parallel instead of sequentially
    const [entryListsResponse, listsResponse] = await Promise.all([
      fetch(`/api/user/entries/${userEntryId}/lists`).then(r => r.json()),
      fetch(`/api/user/lists`).then(r => r.json()),
    ]);

    if (entryListsResponse.error) {
      toast.error(
        `Your lists couldn’t be loaded: ${entryListsResponse.error}`
      );
    } else {
      setListsWithUserEntry(entryListsResponse);
    }

    if (listsResponse.error) {
      toast.error(`Your lists couldn’t be loaded: ${listsResponse.error}`);
    } else {
      setUserLists(listsResponse);
    }
  }, []);

  useEffect(() => {
    if (selectedUserEntry === undefined) {
      return;
    }

    const animationFrame = window.requestAnimationFrame(() => {
      fetchUserListsWithEntry(selectedUserEntry ?? 0);
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [fetchUserListsWithEntry, selectedUserEntry]);

  // Memoize click handler to prevent recreation on each render
  const handleCardClick = useCallback(
    (userEntryId: number) => {
      setSelectedUserEntry(userEntryId);
      setListsWithUserEntry([]);
      fetchUserListsWithEntry(userEntryId);
    },
    [setSelectedUserEntry, fetchUserListsWithEntry]
  );

  const { movie, book, series } = mediaTypeFilters;
  const isFiltered =
    filterTitle !== '' ||
    filterStatus !== 'all' ||
    filterRatingRange[0] !== 0 ||
    filterRatingRange[1] !== 100 ||
    !(movie && book && series);
  const openedUserEntry = userEntries.find(e => e.id === selectedUserEntry);

  return (
    <HeaderLayout>
      <Header titleComponent="My media">
        <FilterView />
      </Header>
      <div className="p-4 lg:p-6">
        {entries.isError && (
          <Error title="Your media couldn’t be loaded">
            {entries.error.message}
          </Error>
        )}
        <PosterGrid>
          {userEntries.map(userEntry => (
            <UserEntryCardObject
              key={'ue' + userEntry.id}
              userEntry={userEntry}
              onClick={() => handleCardClick(userEntry.id)}
              dimmed={userEntry.status === 'planning' && filterStatus === 'all'}
            />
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
                <Button variant="outline" onClick={() => setLogging(true)}>
                  <Plus /> Log media
                </Button>
              }
            >
              Films, series and books you log or plan to see gather here.
            </EmptyState>
          ))}
        {/* Outside the empty state, which is gone after the first entry. */}
        <AddLog controlled={[logging, setLogging]} />
        {entries.isSuccess && !entries.hasNextPage && userEntries.length > 20 && (
          <EndOfList />
        )}
      </div>

      <EditorWindow
        open={!!selectedUserEntry}
        setOpen={() => setSelectedUserEntry(undefined)}
      >
        {openedUserEntry && (
          <ModifyUserEntry
            userEntry={openedUserEntry}
            setOpen={() => {
              setSelectedUserEntry(undefined);
            }}
            setUserEntry={setUserEntry}
            removeUserEntry={removeUserEntry}
            userLists={userLists ?? []}
            userListsWithEntry={listsWithUserEntry}
            refetchUserLists={async () => {
              fetchUserLists();
              fetchUserListsWithEntry(selectedUserEntry ?? 0);
            }}
          />
        )}
      </EditorWindow>
    </HeaderLayout>
  );
};

export default Page;
