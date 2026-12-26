'use client';

import Error from '@/components/error';
import StyleHeader from '@/components/styleHeader';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import UserAvatar from '@/components/userAvatar';
import { api } from '@/trpc/react';
import { formatDistanceToNowStrict } from 'date-fns';
import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

const Comments = ({ userEntryId }: { userEntryId: number }) => {
  const utils = api.useUtils();
  const [body, setBody] = useState('');
  const comments = api.social.comments.useQuery({ userEntryId });
  const changed = () => {
    void utils.social.comments.invalidate({ userEntryId });
    void utils.community.invalidate();
    void utils.entries.getEntryPage.invalidate();
  };
  const add = api.social.comment.useMutation({
    onSuccess: () => {
      setBody('');
      changed();
    },
    onError: error => toast.error(error.message),
  });
  const remove = api.social.removeComment.useMutation({
    onSuccess: changed,
    onError: error => toast.error(error.message),
  });
  const send = () => {
    if (body.trim() && !add.isPending) add.mutate({ userEntryId, body });
  };

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader count={comments.data?.length}>Comments</StyleHeader>
      {comments.isError && <Error title="Comments couldn’t be loaded">{comments.error.message}</Error>}
      {comments.isPending && <Skeleton className="h-14 rounded-field" />}
      {!!comments.data?.length && (
        <ul>
          {comments.data.map(comment => (
            <li key={comment.id} className="flex gap-3 border-b border-line-faint py-3 last:border-b-0">
              <UserAvatar user={comment.user} />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2">
                  <Link href={`/@${comment.user.username}`} className="truncate rounded-tag font-medium hover:underline">
                    {comment.user.username}
                  </Link>
                  <time dateTime={comment.createdAt.toISOString()} className="shrink-0 text-caption text-fg-tertiary">
                    {formatDistanceToNowStrict(comment.createdAt, { addSuffix: true })}
                  </time>
                </p>
                <p className="whitespace-pre-line text-pretty text-fg-secondary wrap-anywhere">{comment.body}</p>
              </div>
              {comment.removable && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate({ id: comment.id })}
                >
                  <Trash2 />
                  <span className="sr-only">Delete the comment by {comment.user.username}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-col items-end gap-2"
        onSubmit={event => {
          event.preventDefault();
          send();
        }}
      >
        <Textarea
          aria-label="Your comment"
          placeholder="Say something about it"
          value={body}
          maxLength={2000}
          onChange={event => setBody(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) send();
          }}
        />
        <SubmitButton type="submit" className="w-fit" isPending={add.isPending} disabled={!body.trim()}>
          Comment
        </SubmitButton>
      </form>
    </section>
  );
};

export default Comments;
