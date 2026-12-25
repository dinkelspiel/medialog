'use client';

import { useDashboardStore } from '@/app/(app)/dashboard/state';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { RouterOutputs } from '@/trpc/react';
import { ReactNode } from 'react';
import { useDebounceValue } from 'usehooks-ts';
import EmptyState from './emptyState';
import EndOfList from './endOfList';
import Error from './error';
import PosterGrid, { PosterSkeletons } from './posterGrid';
import { useInfiniteScroll } from './useInfiniteScroll';
import { useMediaTypeFilters } from './useMediaTypeFilters';

export type LibraryItem = RouterOutputs['dashboard']['getEntries']['userEntries'][number];

/** The question a library is asked, from the search, the sorting and the filters. */
export const useLibraryInput = () => {
  const { filterStatus, filterTitle, filterStyle, filterRatingRange } = useDashboardStore();
  const { filters } = useMediaTypeFilters();
  const [title] = useDebounceValue(filterTitle, 200);
  return {
    input: { limit: 60, filterStatus, filterCategories: mediaTypeFiltersToCategories(filters), filterTitle: title, filterStyle, filterRatingRange },
    /** Looking for something now. A category that is off is no search: it stays off for months. */
    isSearching: filterTitle !== '' || filterStatus !== 'all' || filterRatingRange[0] !== 0 || filterRatingRange[1] !== 100,
    hidesCategories: !(filters.movie && filters.book && filters.series),
  };
};

/** The posters of a library, more of them as you scroll, and what is said when there are none. */
const LibraryGrid = ({
  query,
  items,
  isSearching,
  hidesCategories,
  poster,
  empty,
}: {
  query: {
    isPending: boolean; isError: boolean; isSuccess: boolean; error: { message: string } | null;
    hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; fetchNextPage: () => unknown;
  };
  items: LibraryItem[];
  isSearching: boolean;
  hidesCategories: boolean;
  poster: (item: LibraryItem) => ReactNode;
  /** Instead of posters, for a library without anything in it. */
  empty: ReactNode;
}) => {
  const end = useInfiniteScroll({
    enabled: query.hasNextPage && !query.isFetchingNextPage && !query.isFetchNextPageError,
    onLoadMore: query.fetchNextPage,
  });

  return (
    <>
      {query.isError && items.length === 0 && (
        <Error title="This library couldn’t be loaded">{query.error?.message}</Error>
      )}
      <PosterGrid>
        {items.map(poster)}
        {(query.isPending || query.isFetchingNextPage) && <PosterSkeletons count={query.isPending ? 24 : 12} />}
      </PosterGrid>
      <div ref={end} />
      {query.isSuccess && items.length === 0 && (isSearching ? (
        <EmptyState title="Nothing matches">Try another title, or fewer filters.</EmptyState>
      ) : hidesCategories ? (
        <EmptyState title="Nothing in these categories">Turn on more of them, or log something new.</EmptyState>
      ) : (
        empty
      ))}
      {query.isSuccess && !query.hasNextPage && items.length > 20 && <EndOfList />}
    </>
  );
};

export default LibraryGrid;
