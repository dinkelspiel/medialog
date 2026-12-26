'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { Button } from '@/components/ui/button';
import { useLibraryChanged } from '@/components/useLibraryChanged';
import { cn } from '@/lib/utils';
import { api } from '@/trpc/react';
import { useState } from 'react';
import { toast } from 'sonner';

const FollowButton = ({
  user,
  followed,
  prominent = false,
  className,
}: {
  user: { id: number; username: string };
  /** Whether the person looking follows them, as far as the page knows. */
  followed: boolean;
  /** Coral while not following: for the one person a page is about. */
  prominent?: boolean;
  className?: string;
}) => {
  const viewer = useAuthUser();
  const [pressed, setPressed] = useState<boolean | null>(null);
  const changed = useLibraryChanged();
  const following = pressed ?? followed;
  const follow = api.social.follow.useMutation({
    onSuccess: ({ following }) => {
      toast.success(following ? `You follow ${user.username}` : `You no longer follow ${user.username}`);
      changed();
    },
    onError: error => {
      setPressed(null);
      toast.error(`That didn’t work: ${error.message}`);
    },
  });
  if (!viewer || viewer.id === user.id) return null;

  return (
    <Button
      size="sm"
      variant={prominent && !following ? 'default' : 'outline'}
      disabled={follow.isPending}
      onClick={() => {
        setPressed(!following);
        follow.mutate({ userId: user.id, following: !following });
      }}
      className={cn('w-23', className)}
    >
      {following ? 'Unfollow' : 'Follow'}
      <span className="sr-only"> {user.username}</span>
    </Button>
  );
};

export default FollowButton;
