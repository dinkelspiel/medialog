import { MEDIA_TYPE_FILTERS_SETTING_NAME, mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getSetting } from '@/server/settings';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Discover from './_components/discover';

export const metadata: Metadata = { title: 'Discover · Medialog' };

const Page = async () => {
  const user = await validateSessionToken();
  if (!user) redirect('/auth/login?redirect=/discover');

  const categories = mediaTypeFiltersToCategories(await getSetting(user.id, MEDIA_TYPE_FILTERS_SETTING_NAME));
  await Promise.all([
    api.entries.throughFriends.prefetch({ categories }),
    api.entries.discover.prefetchInfinite({ query: '', categories, sort: 'rating', libraryStatus: 'all', ratingRange: [0, 100], limit: 60 }),
  ]);

  return (
    <HydrateClient>
      <Discover />
    </HydrateClient>
  );
};

export default Page;
