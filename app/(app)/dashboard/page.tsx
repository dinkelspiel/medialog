import { MEDIA_TYPE_FILTERS_SETTING_NAME, mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getSetting } from '@/server/settings';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Dashboard from './_components/dashboard';
import { NO_FILTERS } from './state';

export const metadata: Metadata = { title: 'Home · Medialog' };

const Page = async () => {
  const user = await validateSessionToken();
  if (!user) redirect('/auth/login?redirect=/dashboard');

  const categories = mediaTypeFiltersToCategories(await getSetting(user.id, MEDIA_TYPE_FILTERS_SETTING_NAME));
  await Promise.all([
    api.dashboard.getContinue.prefetch({ categories }),
    api.dashboard.getEntries.prefetchInfinite({ limit: 60, filterCategories: categories, ...NO_FILTERS }),
  ]);

  return (
    <HydrateClient>
      <Dashboard />
    </HydrateClient>
  );
};

export default Page;
