'use client';

import Activity, { ActivitySkeletons } from '@/components/activity';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import StyleHeader from '@/components/styleHeader';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import { Category } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import { useCallback } from 'react';

const RecentActivity = ({
  userId,
  categories,
}: {
  userId: number;
  categories: Category[];
}) => {
  const activity = api.community.getUserActivity.useInfiniteQuery(
    {
      userId,
      categories,
    },
    {
      initialCursor: null,
      getNextPageParam: lastPage => lastPage.nextCursor,
    }
  );

  const entries = activity.data?.pages.flatMap(page => page.activity) ?? [];
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = activity;

  const loadMore = useCallback(() => {
    void fetchNextPage();
  }, [fetchNextPage]);

  useInfiniteScroll({
    enabled: !!hasNextPage && !isFetchingNextPage,
    onLoadMore: loadMore,
  });

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Recent activity</StyleHeader>
      {activity.isError && (
        <Error title="Recent activity couldn’t be loaded">
          Reload the page to try again.
        </Error>
      )}
      <div className="-mx-2">
        {entries.map(item => (
          <Activity
            activity={item}
            title={item.entry.translations[0]?.name || item.entry.originalTitle}
            key={item.id}
          />
        ))}
        {(activity.isLoading || activity.isFetchingNextPage) && (
          <ActivitySkeletons count={activity.isLoading ? 8 : 3} />
        )}
      </div>
      {!activity.isLoading && !activity.isError && entries.length === 0 && (
        <EmptyState ghost="rows" title="No activity yet">
          What gets started, finished and reviewed shows here.
        </EmptyState>
      )}
      {!activity.hasNextPage && entries.length > 20 && <EndOfList />}
    </section>
  );
};

export default RecentActivity;
