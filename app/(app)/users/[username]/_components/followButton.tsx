'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { User, UserFollow } from '@/prisma/generated/browser';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const FollowButton = ({
  user,
  prominent = false,
  className,
}: {
  user: User & { followers: UserFollow[] };
  /** Coral while not following: for the one person a page is about. */
  prominent?: boolean;
  className?: string;
}) => {
  const [following, setFollowing] = useState(false);
  const authUser = useAuthUser();

  const toggleFollow = async () => {
    if (!authUser) {
      return;
    }

    const oldFollowingState = Boolean(following);

    setFollowing(!following);

    const response = await fetch(`/api/user/follows/${user.id}`, {
      method: following ? 'DELETE' : 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (response.status !== 200) {
      toast.error(
        `Failed ${following ? 'unfollowing' : 'following'} user with error "${(await response.json()).error}"`
      );
      setFollowing(oldFollowingState);
    } else {
      toast.success(
        `Successfully ${following ? 'unfollowed' : 'followed'} user`
      );
    }
  };

  useEffect(() => {
    setFollowing(
      authUser
        ? user.followers.find(
            e => e.userId === authUser.id && e.isFollowing
          ) !== undefined
        : false
    );
  }, [authUser, user]);

  return (
    <Button
      size="sm"
      variant={prominent && !following ? 'default' : 'outline'}
      onClick={() => toggleFollow()}
      className={cn('w-23', className)}
    >
      {following ? 'Unfollow' : 'Follow'}
      <span className="sr-only"> {user.username}</span>
    </Button>
  );
};

export default FollowButton;
