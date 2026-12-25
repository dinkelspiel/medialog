import StyleHeader from '@/components/styleHeader';
import { Category } from '@/prisma/generated/browser';
import { SafeUser } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { format, subDays } from 'date-fns';
import Heatmap from './heatmap';

const ActivityHistory = async ({
  profileUser,
  categories,
}: {
  profileUser: NonNullable<SafeUser>;
  categories: Category[];
}) => {
  const activity = await prisma.userActivity.findMany({
    where: {
      userId: profileUser.id,
      createdAt: {
        gte: subDays(new Date(), 200),
      },
      entry: {
        category: {
          in: categories,
        },
      },
    },
    select: {
      createdAt: true,
    },
  });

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
