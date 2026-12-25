import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { MEDIA_TYPE_FILTERS_SETTING_NAME, mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { NO_FILTERS } from '@/app/(app)/dashboard/state';
import { validateSessionToken } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { getSetting } from '@/server/settings';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import Library from './library';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${decodeURIComponent((await params).username)}'s media · Medialog`, robots: { index: false } };
}

const Page = async ({ params }: Props) => {
  const username = decodeURIComponent((await params).username);
  const [viewer, user] = await Promise.all([
    validateSessionToken(),
    prisma.user.findUnique({ where: { username }, select: { username: true } }),
  ]);
  if (!user) {
    return (
      <HeaderLayout>
        <Header titleComponent="Media" />
        <EmptyState ghost="none" className="py-24" title="User not found">
          There is no one called {username} here.
        </EmptyState>
      </HeaderLayout>
    );
  }
  const filterCategories = mediaTypeFiltersToCategories(await getSetting(viewer?.id, MEDIA_TYPE_FILTERS_SETTING_NAME));
  await api.dashboard.getEntriesByUsername.prefetchInfinite({ username: user.username, limit: 60, filterCategories, ...NO_FILTERS });
  return (
    <HydrateClient>
      <Library username={user.username} />
    </HydrateClient>
  );
};

export default Page;
