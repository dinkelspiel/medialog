import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import FollowButton from '@/components/social/followButton';
import StyleHeader from '@/components/styleHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import UserAvatar from '@/components/userAvatar';
import { MEDIA_TYPE_FILTERS_SETTING_NAME, mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getProfile } from '@/server/profile';
import { getSetting } from '@/server/settings';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import Link from 'next/link';
import Heatmap from './_components/heatmap';
import RecentActivity from './_components/recentActivity';
import Showcase from './_components/showcase';
import { ProfileSidebar } from './_components/sidebar';
import Stats from './_components/stats';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return {
    title: `${decodeURIComponent((await params).username)} · Medialog`,
    robots: { index: false },
  };
}

const Page = async ({ params }: Props) => {
  const username = decodeURIComponent((await params).username);
  const viewer = await validateSessionToken();
  const categories = mediaTypeFiltersToCategories(await getSetting(viewer?.id, MEDIA_TYPE_FILTERS_SETTING_NAME));
  const profile = await getProfile(username, viewer, categories);

  if (!profile) {
    return (
      <HeaderLayout>
        <Header titleComponent="Profile" />
        <EmptyState
          ghost="none"
          className="py-24"
          title="User not found"
          action={
            viewer && (
              <Button asChild variant="outline">
                <Link href="/community/people">Find people</Link>
              </Button>
            )
          }
        >
          There is no one called {username} here.
        </EmptyState>
      </HeaderLayout>
    );
  }

  const { user, own } = profile;
  await api.community.getUserActivity.prefetchInfinite({ userId: user.id, categories });

  return (
    <HeaderLayout>
      <Header titleComponent={own ? 'Your profile' : `${user.username}’s profile`} />
      {/* The side column comes after the showcases, so it isn't below an endless list on narrow screens. */}
      <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-8 p-4 lg:p-6 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_280px] xl:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-4">
            <UserAvatar user={user} className="size-16 text-h3" />
            <div className="flex min-w-0 flex-1 basis-40 flex-col gap-0.5">
              <h2 className="flex items-center gap-2 text-h3 font-semibold">
                <span className="truncate">{user.username}</span>
                {profile.followsYou && <Badge>Follows you</Badge>}
              </h2>
              {user.bio && <p className="text-pretty text-fg-secondary wrap-anywhere">{user.bio}</p>}
            </div>
            <Stats user={user} counts={profile.counts} className="max-sm:order-last" />
            <FollowButton user={user} followed={profile.followed} prominent className="max-sm:w-full" />
          </div>
          <Showcase
            title="Favorites"
            entries={profile.favorites}
            empty={own ? 'Rate what you have completed, and the best of it shows here.' : 'Nothing rated yet.'}
          />
          <Showcase title="Latest completions" entries={profile.latest} empty={own ? 'What you finish shows here.' : 'Nothing completed yet.'} />
        </div>
        <ProfileSidebar profile={profile} className="xl:col-start-2 xl:row-span-2 xl:row-start-1" />
        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-3">
            <StyleHeader>Activity history</StyleHeader>
            <Heatmap days={profile.heat} />
          </section>
          <HydrateClient>
            <RecentActivity userId={user.id} categories={categories} />
          </HydrateClient>
        </div>
      </div>
    </HeaderLayout>
  );
};

export default Page;
