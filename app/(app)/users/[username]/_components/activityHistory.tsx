import StyleHeader from '@/components/styleHeader';
import { Category } from '@/prisma/generated/browser';
import { Prisma } from '@/prisma/generated/client';
import { validateSessionToken } from '@/server/auth/validateSession';
import { visibleActivitySql } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { format, subDays } from 'date-fns';
import Heatmap from './heatmap';

const ActivityHistory = async ({
  profileUser,
  categories,
}: {
  profileUser: { id: number };
  categories: Category[];
}) => {
  const authUser = await validateSessionToken();
  const activity = categories.length
    ? await prisma.$queryRaw<{ createdAt: Date }[]>`
        SELECT a.createdAt FROM UserActivity a
        JOIN Entry e ON e.id = a.entryId
        WHERE a.userId = ${profileUser.id}
          AND a.createdAt >= ${subDays(new Date(), 200)}
          AND e.category IN (${Prisma.join(categories)})
          AND ${visibleActivitySql(authUser)}`
    : [];

  const countMap: Record<string, number> = {};
  for (const item of activity) {
    const date = item.createdAt.toDateString();
    countMap[date] = (countMap[date] ?? 0) + 1;
  }

  const days = Array.from({ length: 200 }, (_, i) => {
    const date = subDays(new Date(), i);
    return {
      date: format(date, 'MMM d, yyyy'),
      count: countMap[date.toDateString()] || 0,
    };
  });

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Activity history</StyleHeader>
      <Heatmap days={days} />
    </section>
  );
};

export default ActivityHistory;
