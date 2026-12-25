'use client';

import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import InLibrary from '@/components/inLibrary';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import StyleHeader from '@/components/styleHeader';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import UserEntryCard from '@/components/userEntryCard';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import type { Category } from '@/prisma/generated/enums';
import type { PosterEntry } from '@/server/library/select';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { ReactNode, useMemo, useState } from 'react';
import { useDebounceValue } from 'usehooks-ts';
import { DiscoverFilters, DiscoverLibraryStatus, DiscoverSort } from './DiscoverFilters';

const Tile = ({ entry, rating, corner }: { entry: PosterEntry; rating: number | null; corner?: ReactNode }) => {
  const title = getUserTitleFromEntry(entry);
  return (
    <EntryLink entryId={entry.id} title={title} className="block w-full rounded-poster">
      <UserEntryCard
        entryTitle={title}
        backgroundImage={entry.posterPath}
        releaseDate={entry.releaseDate}
        category={entry.category}
        rating={rating}
        topRight={corner}
      />
    </EntryLink>
  );
};

const Discover = () => {
  const [sort, setSort] = useState<DiscoverSort>('rating');
  const [query, setQuery] = useState('');
  const [libraryStatus, setLibraryStatus] = useState<DiscoverLibraryStatus>('all');
  const [ratingRange, setRatingRange] = useState<[number, number]>([0, 100]);
  const [debouncedQuery] = useDebounceValue(query, 200);
  const { filters } = useMediaTypeFilters();
  const categories = mediaTypeFiltersToCategories(filters);

  const discover = api.entries.discover.useInfiniteQuery(
    { query: debouncedQuery, categories, sort, libraryStatus, ratingRange, limit: 60 },
    { getNextPageParam: page => page.nextCursor }
  );
  const entries = useMemo(() => discover.data?.pages.flatMap(page => page.items) ?? [], [discover.data]);
  const end = useInfiniteScroll({
    enabled: discover.hasNextPage && !discover.isFetchingNextPage && !discover.isFetchNextPageError,
    onLoadMore: discover.fetchNextPage,
  });

  const isSearching = query !== '' || libraryStatus !== 'all' || ratingRange[0] !== 0 || ratingRange[1] !== 100;
  const isFiltered = isSearching || categories.length < 3;

  return (
    <HeaderLayout>
      <Header titleComponent="Discover">
        <DiscoverFilters
          {...{ sort, setSort, query, setQuery, libraryStatus, setLibraryStatus, ratingRange, setRatingRange }}
        />
      </Header>
      <div className="mx-auto flex w-full max-w-328 flex-col gap-8 p-4 lg:p-6">
        {!isSearching && <ThroughFriends categories={categories} />}
        <section className="flex flex-col gap-3">
          <StyleHeader>{isSearching ? 'Found in Medialog' : 'Everything in Medialog'}</StyleHeader>
          {discover.isError && entries.length === 0 && (
            <Error title="Discover couldn’t be loaded">{discover.error.message}</Error>
          )}
          <PosterGrid>
            {entries.map(entry => (
              <Tile key={entry.id} entry={entry} rating={entry.averageRating} corner={entry.inLibrary && <InLibrary />} />
            ))}
            {(discover.isPending || discover.isFetchingNextPage) && (
              <PosterSkeletons count={discover.isPending ? 24 : 12} />
            )}
          </PosterGrid>
          <div ref={end} />
          {discover.isSuccess && entries.length === 0 && (
            <EmptyState title={isFiltered ? 'Nothing matches' : 'Nothing to discover yet'}>
              {isFiltered
                ? 'Try another title, or fewer filters. Log media also searches TMDB and Open Library.'
                : 'What people here log and rate turns up on this page.'}
            </EmptyState>
          )}
          {discover.isSuccess && !discover.hasNextPage && entries.length > 20 && <EndOfList />}
        </section>
      </div>
    </HeaderLayout>
  );
};

/** What the people you follow bring: what they loved, and what you all still want to see. */
const ThroughFriends = ({ categories }: { categories: Category[] }) => {
  const { data } = api.entries.throughFriends.useQuery({ categories });
  if (!data) return null;
  const names = (people: string[]) => (people.length > 2 ? `${people[0]} and ${people.length - 1} others` : people.join(' and '));

  return (
    <>
      {data.loved.length > 0 && (
        <Shelf title="Loved by people you follow" entries={data.loved} line={entry => names(entry.people)} />
      )}
      {data.together.length > 0 && (
        <Shelf title="On your watchlist and theirs" entries={data.together} line={entry => `With ${names(entry.people)}`} />
      )}
    </>
  );
};

/** A row of posters that scrolls sideways, each with a line of its own under it. */
const Shelf = <T extends PosterEntry & { averageRating: number | null }>({ title, entries, line }: { title: string; entries: T[]; line: (entry: T) => string }) => (
  <section className="flex flex-col gap-3">
    <StyleHeader>{title}</StyleHeader>
    <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 pt-1 lg:-mx-6 lg:scroll-px-6 lg:px-6">
      {entries.map(entry => (
        <li key={entry.id} className="flex w-29 shrink-0 snap-start flex-col gap-1.5 sm:w-37">
          <Tile entry={entry} rating={entry.averageRating} />
          <span className="truncate text-small text-fg-secondary">{line(entry)}</span>
        </li>
      ))}
    </ul>
  </section>
);

export default Discover;
