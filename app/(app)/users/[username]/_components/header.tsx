'use client';

import { Header } from '@/components/header';
import { User, UserEntry, UserFollow } from '@/prisma/generated/browser';
import { useAuthUser } from '../../../_components/AuthUserContext';
import FollowButton from './followButton';
import { Stats } from './stats';

export const ProfileHeader = ({
  profileUser,
}: {
  profileUser: User & {
    userEntries: UserEntry[];
    followers: (UserFollow & {
      user: User & { following: UserFollow[]; followers: UserFollow[] };
    })[];
    following: (UserFollow & {
      follow: User & { following: UserFollow[]; followers: UserFollow[] };
    })[];
  };
}) => {
  const authUser = useAuthUser();

  return (
    // On a phone the numbers scroll away with the title; only filters are worth keeping in sight.
    <Header
      titleComponent={
        authUser && authUser.username === profileUser.username
          ? 'Your profile'
          : `${profileUser.username}'s profile`
      }
      className="max-lg:static"
    >
      <div className="flex w-full flex-col gap-2 lg:flex-row lg:items-center lg:gap-3">
        <Stats profileUser={profileUser} />
        {authUser && authUser.id !== profileUser.id && (
          <FollowButton
            user={profileUser}
            prominent
            className="w-full lg:w-23"
          />
        )}
      </div>
    </Header>
  );
};
