import EmptyState from "@/components/emptyState";
import { Header } from "@/components/header";
import HeaderLayout from "@/components/layouts/header";
import { Button } from "@/components/ui/button";
import {
  publicUserSelect,
  validateSessionToken,
} from "@/server/auth/validateSession";
import { visibleTo } from "@/server/auth/visibility";
import prisma from "@/server/db";
import { getDailyStreak } from "@/server/user/user";
import Link from "next/link";
import { getUserDiary } from "./_components/diary";
import { ProfileHeader } from "./_components/header";
import { ProfileSidebar } from "./_components/sidebar";
import { getDefaultWhereForTranslations } from "@/server/api/routers/dashboard_";
import { getUserLists } from "./_components/lists";
import { Metadata } from "next";
import type { ComponentProps } from "react";
import ActivityHistory from "./_components/activityHistory";
import Showcase from "./_components/showcase";
import RecentActivity from "./_components/recentActivity";
import { getMediaTypeFiltersForUser } from "@/server/api/routers/settings";
import { mediaTypeFiltersToCategories } from "@/lib/mediaTypeFilters";

const Profile404 = async ({ username }: { username: string }) => {
  const user = await validateSessionToken();

  return (
    <HeaderLayout>
      <Header titleComponent="Profile" />
      <EmptyState
        ghost="none"
        className="py-24"
        title="User not found"
        action={
          user !== null && (
            <Button asChild variant="outline">
              <Link href={`/@${user.username}`}>Go to your profile</Link>
            </Button>
          )
        }
      >
        There is no one called {username} here.
      </EmptyState>
    </HeaderLayout>
  );
};

export type Props = {
  params: Promise<{ username: string }>;
};

export async function generateMetadata({
  params: _params,
}: Props): Promise<Metadata> {
  const params = await _params;
  return {
    title: `${params.username}'s profile - Medialog`,
  };
}

/** A follow, and a person in the lists of followers: nothing that isn't on the page. */
const follow = { userId: true, followId: true, isFollowing: true } as const;
const person = {
  id: true,
  username: true,
  followers: { where: { isFollowing: true }, select: follow },
  following: { where: { isFollowing: true }, select: follow },
} as const;

const Profile = async ({
  params: _params,
}: {
  params: Promise<{ username: string }>;
}) => {
  const params = await _params;
  const authUser = await validateSessionToken();
  const profileUserExists = await prisma.user.findFirst({
    where: {
      username: params.username,
    },
    select: publicUserSelect(),
  });

  if (profileUserExists === null)
    return <Profile404 username={decodeURIComponent(params.username)} />;

  await getDailyStreak(profileUserExists);
  const categoryFilters = await getMediaTypeFiltersForUser(authUser?.id);
  const categories = mediaTypeFiltersToCategories(categoryFilters);

  const profileUser = (await prisma.user.findFirst({
    where: {
      username: params.username,
    },
    select: {
      ...publicUserSelect(),
      userEntries: {
        where: {
          AND: visibleTo(authUser),
          entry: {
            category: {
              in: categories,
            },
          },
        },
        select: {
          id: true,
          rating: true,
          status: true,
          progress: true,
          watchedAt: true,
          entry: {
            select: {
              id: true,
              originalTitle: true,
              slug: true,
              posterPath: true,
              length: true,
              category: true,
            },
          },
        },
      },
      followers: {
        where: { isFollowing: true },
        select: { ...follow, user: { select: person } },
      },
      following: {
        where: { isFollowing: true },
        select: { ...follow, follow: { select: person } },
      },
    },
  }))!;

  // Whoever may not see an entry doesn't find it in the numbers either.
  const visible = visibleTo(authUser);

  const favorites = await prisma.userEntry.findMany({
    where: {
      AND: visible,
      userId: profileUser.id,
      status: "completed",
      entry: {
        category: {
          in: categories,
        },
      },
      rating: {
        not: null,
      },
    },
    orderBy: {
      rating: "desc",
    },
    take: 4,
    select: {
      notes: false,
      rating: true,
      entry: {
        include: {
          translations: getDefaultWhereForTranslations(authUser),
        },
      },
    },
  });

  const recentlyWatched = await prisma.userEntry.findMany({
    where: {
      AND: visible,
      userId: profileUser.id,
      status: "completed",
      entry: {
        category: {
          in: categories,
        },
      },
    },
    orderBy: {
      watchedAt: "desc",
    },
    take: 4,
    select: {
      notes: false,
      rating: true,
      entry: {
        include: {
          translations: getDefaultWhereForTranslations(authUser),
        },
      },
    },
  });

  const ratings = [];
  const totalRatings = await prisma.userEntry.count({
    where: {
      AND: visible,
      userId: profileUser.id,
      status: "completed",
      entry: {
        category: {
          in: categories,
        },
      },
      rating: {
        not: null,
      },
    },
  });
  for (let ratingThreshold = 0; ratingThreshold <= 10; ratingThreshold++) {
    if (totalRatings > 0) {
      ratings[ratingThreshold - 1] =
        (await prisma.userEntry.count({
          where: {
            AND: visible,
            userId: profileUser.id,
            status: "completed",
            entry: {
              category: {
                in: categories,
              },
            },
            rating: {
              gt: (ratingThreshold - 1) * 10,
              lte: ratingThreshold * 10,
            },
          },
        })) / totalRatings;
    } else {
      ratings[ratingThreshold - 1] = 0;
    }
  }

  ratings[0] = (ratings[0] ?? 0) + (ratings[-1] ?? 0);
  delete ratings[-1];

  const diary = await getUserDiary(profileUser.id, categories);

  const lists = await getUserLists(profileUser.id, categories);
  const profileHeaderUser = profileUser as unknown as ComponentProps<
    typeof ProfileHeader
  >['profileUser'];
  const profileSidebarUser = profileUser as unknown as ComponentProps<
    typeof ProfileSidebar
  >['profileUser'];

  return (
    <HeaderLayout>
      <ProfileHeader profileUser={profileHeaderUser} />
      {/* The side column comes after the showcases, so it isn't below an endless list on narrow screens. */}
      <div className="mx-auto grid w-full max-w-3xl grid-cols-[minmax(0,1fr)] gap-8 p-4 lg:p-6 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_280px] xl:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-8">
          <Showcase
            title="Favorites"
            emptyTitle="No favorites yet"
            emptyHint="Rate what you have completed, and the best of it shows here."
            offerLibrary
            userEntries={favorites}
            profileUser={profileUser}
          />
          <Showcase
            title="Latest completions"
            emptyTitle="Nothing completed yet"
            emptyHint="What you finish shows here."
            offerLibrary={false}
            userEntries={recentlyWatched}
            profileUser={profileUser}
          />
        </div>
        <ProfileSidebar
          profileUser={profileSidebarUser}
          ratings={ratings}
          totalRatings={totalRatings}
          className="xl:col-start-2 xl:row-span-2 xl:row-start-1"
          diary={diary}
          lists={lists}
        />
        <div className="flex min-w-0 flex-col gap-8">
          <ActivityHistory profileUser={profileUser} categories={categories} />
          <RecentActivity userId={profileUser.id} categories={categories} />
        </div>
      </div>
    </HeaderLayout>
  );
};

export default Profile;
