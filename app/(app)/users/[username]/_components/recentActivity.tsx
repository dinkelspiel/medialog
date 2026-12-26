'use client';

import ActivityList, { ActivitySkeletons } from '@/components/activity';
import EmptyState from '@/components/emptyState';
import EndOfList from '@/components/endOfList';
import Error from '@/components/error';
import StyleHeader from '@/components/styleHeader';
import { useInfiniteScroll } from '@/components/useInfiniteScroll';
import type { Category } from '@/prisma/generated/enums';
import { api } from '@/trpc/react';

const RecentActivity = ({ userId, categories }: { userId: number; categories: Category[] }) => {
  const activity = api.community.getUserActivity.useInfiniteQuery(
    { userId, categories },
    { getNextPageParam: page => page.nextCursor }
  );
  const rows = activity.data?.pages.flatMap(page => page.activity) ?? [];
  const end = useInfiniteScroll({
    enabled: activity.hasNextPage && !activity.isFetchingNextPage && !activity.isFetchNextPageError,
    onLoadMore: activity.fetchNextPage,
  });

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Recent activity</StyleHeader>
      {activity.isError && rows.length === 0 && (
        <Error title="Recent activity couldn’t be loaded">Reload the page to try again.</Error>
      )}
      <div className="-mx-2">
        <ActivityList rows={rows} />
        {(activity.isPending || activity.isFetchingNextPage) && <ActivitySkeletons count={activity.isPending ? 8 : 3} />}
      </div>
      <div ref={end} />
      {activity.isSuccess && rows.length === 0 && (
        <EmptyState ghost="rows" title="No activity yet">What gets started, finished and reviewed shows here.</EmptyState>
      )}
      {activity.isSuccess && !activity.hasNextPage && rows.length > 20 && <EndOfList />}
    </section>
  );
};

export default RecentActivity;
