'use client';

import { useAuthUser, useZone } from '@/app/(app)/_components/AuthUserContext';
import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import ActivityList, { ActivitySkeletons } from '@/components/activity';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import { Header } from '@/components/header';
import InLibrary from '@/components/inLibrary';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid, { PosterSkeletons } from '@/components/posterGrid';
import SectionLabel from '@/components/sectionLabel';
import StyleHeader from '@/components/styleHeader';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import UserEntryCard from '@/components/userEntryCard';
import { formatMonth } from '@/lib/dates';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { UserSearch } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';

/** Two columns beside the feed. Above it one row, which scrolls sideways on phones. */
const trendingGrid =
  'max-xl:mx-0 max-sm:-mx-4 max-sm:-my-1 max-sm:w-auto max-sm:auto-cols-[104px] max-sm:grid-flow-col max-sm:grid-cols-none max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 no-scrollbar sm:grid-cols-[repeat(4,148px)] xl:grid-cols-2';

const Community = ({ startWithFollowing }: { startWithFollowing: boolean }) => {
  const viewer = useAuthUser();
  const zone = useZone();
  const [whose, setWhose] = useState(startWithFollowing ? 'following' : 'everyone');
  const { filters } = useMediaTypeFilters();
  const categories = mediaTypeFiltersToCategories(filters);
  const feed = api.community.getFeed.useInfiniteQuery(
    { categories, following: whose === 'following' },
    { getNextPageParam: page => page.nextCursor }
  );
  const trending = api.community.getTrending.useQuery({ categories });
  const end = useInfiniteScroll({
    enabled: feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError,
    onLoadMore: feed.fetchNextPage,
  });

  const id = useId();
  const isFiltered = categories.length < 3;
  const activities = feed.data?.pages.flatMap(page => page.activity) ?? [];
  // The feed comes newest first, so each month is one run of rows.
  const months: { month: string; rows: typeof activities }[] = [];
  for (const activity of activities) {
    const month = formatMonth(activity.createdAt, zone);
    const last = months.at(-1);
    if (last?.month === month) last.rows.push(activity);
    else months.push({ month, rows: [activity] });
  }

  return (
    <HeaderLayout>
      <Header titleComponent="Community" />
      <div className="mx-auto grid w-full max-w-296 grid-cols-[minmax(0,1fr)] gap-8 p-4 lg:p-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        {/* First, because the feed has no end: nobody would reach what comes after it. */}
        {(trending.data?.length !== 0 || trending.isError) && (
          <aside
            aria-labelledby={`${id}-trending`}
            className="mx-auto flex w-full max-w-210 flex-col gap-3 xl:sticky xl:top-18 xl:order-last xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto xl:p-1 xl:-m-1"
          >
            <div id={`${id}-trending`}>
              <StyleHeader>This month</StyleHeader>
            </div>
            {trending.isError ? (
              <Error title="Trending couldn’t be loaded">{trending.error.message}</Error>
            ) : (
              <PosterGrid className={trendingGrid}>
                {trending.isPending && <PosterSkeletons count={4} />}
                {trending.data?.map(entry => {
                  const title = getUserTitleFromEntry(entry);
                  return (
                    <EntryLink key={entry.id} entryId={entry.id} title={title} className="block w-full self-start rounded-poster">
                      <UserEntryCard
                        entryTitle={title}
                        rating={entry.averageRating}
                        backgroundImage={entry.posterPath}
                        releaseDate={entry.releaseDate}
                        category={entry.category}
                        topRight={entry.inLibrary && <InLibrary />}
                      />
                    </EntryLink>
                  );
                })}
              </PosterGrid>
            )}
          </aside>
        )}

        <section aria-label="Feed" className="mx-auto w-full max-w-210">
          {viewer ? (
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <Tabs value={whose} onValueChange={setWhose} className="w-full sm:w-64">
                <TabsList aria-label="Whose activity">
                  <TabsTrigger value="following">Following</TabsTrigger>
                  <TabsTrigger value="everyone">Everyone</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button asChild variant="ghost" size="sm" className="sm:ml-auto">
                <Link href="/community/people">
                  <UserSearch /> Find people
                </Link>
              </Button>
            </div>
          ) : (
            <StyleHeader className="pb-2">Feed</StyleHeader>
          )}
          {feed.isError && activities.length === 0 && (
            <Error title="The feed couldn’t be loaded">{feed.error.message}</Error>
          )}
          {months.map(({ month, rows }) => (
            <div key={month} className="-mx-2">
              <h2 className="px-2 pb-1 pt-4">
                <SectionLabel>{month}</SectionLabel>
              </h2>
              <div className="border-t border-line-faint">
                <ActivityList rows={rows} person />
              </div>
            </div>
          ))}
          {(feed.isPending || feed.isFetchingNextPage) && (
            <div className="-mx-2">
              <ActivitySkeletons count={feed.isPending ? 8 : 3} />
            </div>
          )}
          <div ref={end} />
          {feed.isSuccess && activities.length === 0 && (
            <EmptyState
              ghost="rows"
              title={isFiltered ? 'Nothing matches' : 'No activity yet'}
              action={
                viewer && !isFiltered && (
                  <Button asChild variant="outline">
                    <Link href="/community/people">Find people to follow</Link>
                  </Button>
                )
              }
            >
              {isFiltered
                ? 'Turn on more categories to see more activity.'
                : whose === 'following'
                  ? 'What the people you follow log, finish and review shows up here.'
                  : 'What people log, finish and review shows up here.'}
            </EmptyState>
          )}
          {feed.isSuccess && !feed.hasNextPage && activities.length > 0 && <EndOfList />}
        </section>
      </div>
    </HeaderLayout>
  );
};

export default Community;
