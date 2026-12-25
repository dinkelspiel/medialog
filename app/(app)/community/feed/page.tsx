'use client';

import Activity, { ActivitySkeletons } from '@/components/activity';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import InLibrary from '@/components/inLibrary';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import SectionLabel from '@/components/sectionLabel';
import StyleHeader from '@/components/styleHeader';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import UserEntryCard from '@/components/userEntryCard';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { api } from '@/trpc/react';
import { format } from 'date-fns';
import { useCallback, useId } from 'react';
import { EntryRedirect } from '../../_components/EntryIslandContext';

export const dynamic = 'force-dynamic';

/** Two columns beside the feed. Above it one row, which scrolls sideways on phones. */
const trendingGrid =
  'max-xl:mx-0 max-sm:-mx-4 max-sm:-my-1 max-sm:w-auto max-sm:auto-cols-[104px] max-sm:grid-flow-col max-sm:grid-cols-none max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 no-scrollbar sm:grid-cols-[repeat(4,148px)] xl:grid-cols-2';

const Page = () => {
  const { filters } = useMediaTypeFilters();
  const categories = mediaTypeFiltersToCategories(filters);
  const feed = api.community.getFeed.useInfiniteQuery(
    {
      categories,
    },
    {
      initialCursor: null,
      getNextPageParam: lastPage => lastPage.nextCursor,
    }
  );

  const trending = api.community.getTrending.useQuery({ categories });

  const loadMore = useCallback(() => {
    void feed.fetchNextPage();
  }, [feed]);

  useInfiniteScroll({
    enabled: !!feed.hasNextPage && !feed.isFetchingNextPage,
    onLoadMore: loadMore,
  });

  const id = useId();
  const isFiltered = !(filters.movie && filters.book && filters.series);
  const activities = feed.data?.pages.flatMap(page => page.activity) ?? [];
  // The feed comes newest first, so each month is one run of rows.
  const months: { month: string; activities: typeof activities }[] = [];
  for (const activity of activities) {
    const month = format(activity.createdAt, 'MMMM yyyy');
    const last = months.at(-1);
    if (last?.month === month) last.activities.push(activity);
    else months.push({ month, activities: [activity] });
  }

  return (
    <HeaderLayout>
      <Header titleComponent="Community" />
      <div className="mx-auto grid w-full max-w-296 grid-cols-[minmax(0,1fr)] gap-8 p-4 lg:p-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        {/* First, because the feed has no end: nobody would reach what comes after it. */}
        <aside
          aria-labelledby={`${id}-trending`}
          className="mx-auto flex w-full max-w-210 flex-col gap-3 xl:sticky xl:top-18 xl:order-last xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto xl:p-1 xl:-m-1"
        >
          <div id={`${id}-trending`}>
            <StyleHeader>Trending</StyleHeader>
          </div>
          {trending.isError ? (
            <Error title="Trending couldn’t be loaded">
              {trending.error.message}
            </Error>
          ) : trending.isLoading ? (
            <PosterGrid className={trendingGrid}>
              <PosterSkeletons count={4} />
            </PosterGrid>
          ) : trending.data?.length === 0 ? (
            <p className="text-small text-fg-secondary">
              {isFiltered
                ? 'Nothing in these categories is trending.'
                : 'Nothing is trending this month.'}
            </p>
          ) : (
            <PosterGrid className={trendingGrid}>
              {trending.data?.map(entry => (
                <EntryRedirect
                  key={entry.entry.id}
                  className="block w-full self-start rounded-poster"
                  entryId={entry.entry.id}
                  entrySlug={entry.entry.slug}
                >
                  <UserEntryCard
                    entryTitle={
                      entry.entry.translations[0]?.name ||
                      entry.entry.originalTitle
                    }
                    rating={entry.averageRating}
                    backgroundImage={entry.entry.posterPath}
                    releaseDate={entry.entry.releaseDate}
                    category={entry.entry.category}
                    topRight={entry.hasUserEntry && <InLibrary />}
                  />
                </EntryRedirect>
              ))}
            </PosterGrid>
          )}
        </aside>

        <section
          aria-labelledby={`${id}-feed`}
          className="mx-auto w-full max-w-210"
        >
          <div id={`${id}-feed`} className="pb-2">
            <StyleHeader>Feed</StyleHeader>
          </div>
          {feed.isError && (
            <Error title="The feed couldn’t be loaded">
              {feed.error.message}
            </Error>
          )}
          {months.map(({ month, activities }) => (
            <div key={month} className="-mx-2">
              <h3 className="px-2 pb-1 pt-4">
                <SectionLabel>{month}</SectionLabel>
              </h3>
              <div className="border-t border-line-faint">
                {activities.map(activity => (
                  <Activity
                    key={activity.id}
                    activity={activity}
                    title={
                      activity.entry.translations[0]?.name ||
                      activity.entry.originalTitle
                    }
                    username={activity.user.username}
                  />
                ))}
              </div>
            </div>
          ))}
          {(feed.isLoading || feed.isFetchingNextPage) && (
            <div className="-mx-2">
              <ActivitySkeletons count={feed.isLoading ? 10 : 3} />
            </div>
          )}
          {feed.isSuccess &&
            activities.length === 0 &&
            (isFiltered ? (
              <EmptyState ghost="rows" title="Nothing matches">
                Turn on more categories to see more activity.
              </EmptyState>
            ) : (
              <EmptyState ghost="rows" title="No activity yet">
                What people log, finish and review shows up here.
              </EmptyState>
            ))}
          {feed.isSuccess && !feed.hasNextPage && activities.length > 0 && (
            <EndOfList />
          )}
        </section>
      </div>
    </HeaderLayout>
  );
};

export default Page;
