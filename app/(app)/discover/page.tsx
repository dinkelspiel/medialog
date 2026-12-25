'use client';

import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import AddLog from '@/components/addLog';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import InLibrary from '@/components/inLibrary';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import { Button } from '@/components/ui/button';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import UserEntryCard from '@/components/userEntryCard';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { api } from '@/trpc/react';
import { Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useDebounceValue } from 'usehooks-ts';
import {
  DiscoverFilters,
  DiscoverLibraryStatus,
  DiscoverSort,
} from './_components/DiscoverFilters';

const Page = () => {
  const [sort, setSort] = useState<DiscoverSort>('rating');
  const [query, setQuery] = useState('');
  const [libraryStatus, setLibraryStatus] =
    useState<DiscoverLibraryStatus>('all');
  const [ratingRange, setRatingRange] = useState<[number, number]>([0, 100]);
  const debouncedQuery = useDebounceValue(query, 200);
  const { filters } = useMediaTypeFilters();

  const discover = api.entries.discover.useInfiniteQuery(
    {
      query: debouncedQuery[0],
      categories: mediaTypeFiltersToCategories(filters),
      sort,
      libraryStatus,
      ratingRange,
      limit: 60,
    },
    {
      initialCursor: 0,
      getNextPageParam: lastPage => lastPage.nextCursor,
    }
  );
  const entries = useMemo(
    () => discover.data?.pages.flatMap(page => page.items) ?? [],
    [discover.data]
  );

  const loadMore = useCallback(() => {
    void discover.fetchNextPage();
  }, [discover]);

  useInfiniteScroll({
    enabled: !!discover.hasNextPage && !discover.isFetchingNextPage,
    onLoadMore: loadMore,
  });

  const isFiltered =
    query !== '' ||
    libraryStatus !== 'all' ||
    ratingRange[0] !== 0 ||
    ratingRange[1] !== 100 ||
    !(filters.movie && filters.book && filters.series);

  return (
    <HeaderLayout>
      <Header titleComponent="Discover">
        <DiscoverFilters
          sort={sort}
          setSort={setSort}
          query={query}
          setQuery={setQuery}
          libraryStatus={libraryStatus}
          setLibraryStatus={setLibraryStatus}
          ratingRange={ratingRange}
          setRatingRange={setRatingRange}
        />
      </Header>
      <div className="p-4 lg:p-6">
        {discover.isError && (
          <Error title="Discover couldn’t be loaded">
            {discover.error.message}
          </Error>
        )}
        <PosterGrid>
          {entries.map(entry => {
            const inLibrary = entry.userEntries.length > 0;
            return (
              <EntryRedirect
                key={entry.id}
                entryId={entry.id}
                entrySlug={entry.slug}
                className="block w-full rounded-poster"
              >
                <UserEntryCard
                  entryTitle={
                    entry.translations.length !== 0
                      ? entry.translations[0]!.name
                      : entry.originalTitle
                  }
                  backgroundImage={entry.posterPath}
                  releaseDate={entry.releaseDate}
                  category={entry.category}
                  rating={entry.ratingCount > 0 ? entry.averageRating : null}
                  topRight={inLibrary && <InLibrary />}
                  // The button is around the card, so the card can't see its focus by itself.
                />
              </EntryRedirect>
            );
          })}
          {(discover.isLoading || discover.isFetchingNextPage) && (
            <PosterSkeletons count={discover.isLoading ? 24 : 12} />
          )}
        </PosterGrid>
        {discover.isSuccess &&
          entries.length === 0 &&
          (isFiltered ? (
            <EmptyState title="Nothing matches">
              Try another title, or fewer filters.
            </EmptyState>
          ) : (
            <EmptyState
              title="Nothing to discover yet"
              action={
                <AddLog>
                  <Button variant="outline">
                    <Plus /> Log media
                  </Button>
                </AddLog>
              }
            >
              What people here log and rate turns up on this page.
            </EmptyState>
          ))}
        {discover.isSuccess && !discover.hasNextPage && entries.length > 20 && (
          <EndOfList />
        )}
      </div>
    </HeaderLayout>
  );
};

export default Page;
