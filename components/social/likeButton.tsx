'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { cn } from '@/lib/utils';
import { api } from '@/trpc/react';
import { Heart, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

const action =
  'inline-flex h-7 items-center gap-1.5 rounded-full px-2 text-small font-medium tabular-nums text-fg-secondary hover:bg-overlay hover:text-fg touch-target [&_svg]:size-4';

/** Like and comment, under what somebody logged. Visitors don't see them. */
export const Answers = ({
  log,
  username,
  className,
}: {
  log: { id: number; likes: number; comments: number; liked: boolean };
  username: string;
  className?: string;
}) => {
  const viewer = useAuthUser();
  if (!viewer) return null;
  return (
    <div className={cn('-ml-2 flex items-center gap-1', className)}>
      <LikeButton log={log} />
      <Link href={`/@${username}/log/${log.id}`} className={action} prefetch={false}>
        <MessageCircle />
        {log.comments > 0 && log.comments}
        <span className="sr-only">{log.comments === 1 ? 'comment' : log.comments ? 'comments' : 'Comment'}</span>
      </Link>
    </div>
  );
};

export const LikeButton = ({ log }: { log: { id: number; likes: number; liked: boolean } }) => {
  const utils = api.useUtils();
  // What was pressed here, until the numbers from the server have it.
  const [pressed, setPressed] = useState<{ liked: boolean; from: boolean } | null>(null);
  const liked = pressed && pressed.from === log.liked ? pressed.liked : log.liked;
  const count = log.likes + Number(liked) - Number(log.liked);

  const like = api.social.like.useMutation({
    onSuccess: () => {
      void utils.community.invalidate();
      void utils.entries.getEntryPage.invalidate();
    },
    onError: error => {
      setPressed(null);
      toast.error(error.message);
    },
  });

  return (
    <button
      type="button"
      aria-pressed={liked}
      className={cn(action, liked && 'text-accent-fg hover:text-accent-fg')}
      onClick={() => {
        setPressed({ liked: !liked, from: log.liked });
        like.mutate({ userEntryId: log.id, liked: !liked });
      }}
    >
      <Heart className={cn(liked && 'fill-accent')} />
      {count > 0 && count}
      <span className="sr-only">{count === 1 ? 'like' : count ? 'likes' : 'Like'}</span>
    </button>
  );
};
