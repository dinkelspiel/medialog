import { MEDIA_TYPE_FILTERS_SETTING_NAME, mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { validateSessionToken } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { getSetting } from '@/server/settings';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import Community from './community';

export const metadata: Metadata = { title: 'Community | Medialog', robots: { index: false } };

const Page = async () => {
  const user = await validateSessionToken();
  const categories = mediaTypeFiltersToCategories(await getSetting(user?.id, MEDIA_TYPE_FILTERS_SETTING_NAME));
  // Somebody who follows nobody yet would find an empty page.
  const following = !!user && (await prisma.userFollow.count({ where: { userId: user.id, isFollowing: true } })) > 0;
  await Promise.all([
    api.community.getFeed.prefetchInfinite({ categories, following }),
    api.community.getTrending.prefetch({ categories }),
  ]);

  return (
    <HydrateClient>
      <Community startWithFollowing={following} />
    </HydrateClient>
  );
};

export default Page;
