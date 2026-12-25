'use client';

import { useAuthUser, useZone } from '@/app/(app)/_components/AuthUserContext';
import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import { ActivityGroup, groupActivity } from '@/lib/activity';
import { formatDay, formatTime, releaseYear } from '@/lib/dates';
import { dayOf } from '@/lib/days';
import { cn } from '@/lib/utils';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { ActivityRow } from '@/server/social';
import { api } from '@/trpc/react';
import { Ellipsis, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { Poster } from './picture';
import SmallRating from './smallRating';
import { Answers } from './social/likeButton';
import ReviewText from './social/reviewText';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Skeleton } from './ui/skeleton';
import UserAvatar from './userAvatar';

/** What people did, a line for each title and day. `person` says whose it is, for a page about more than one. */
const ActivityList = ({ rows, person = false }: { rows: ActivityRow[]; person?: boolean }) => {
  const zone = useZone() ?? 'UTC';
  const groups = useMemo(() => groupActivity(rows, date => dayOf(date, zone)), [rows, zone]);
  return groups.map(group => <Activity key={group.ids[0]} group={group} person={person} />);
};

const Activity = ({ group: { row, ids, text, isReview }, person }: { group: ActivityGroup; person: boolean }) => {
  const viewer = useAuthUser();
  const zone = useZone();
  const { entry, user, log } = row;
  const title = getUserTitleFromEntry(entry);
  const sentence = person ? text : text[0]!.toUpperCase() + text.slice(1);
  const review = isReview && log?.notes ? log.notes : null;
  const own = viewer?.id === user.id;
  // What was begun or planned is a line. What was finished asks for an answer, and so does what has one.
  const answers = viewer && log && (isReview || text.startsWith('completed') || log.likes + log.comments > 0) ? log : null;

  return (
    <article className="group/row border-b border-line-faint px-2 py-2 last:border-b-0 hover:bg-overlay">
      <div className="flex min-h-11 items-center gap-3">
        <EntryLink entryId={entry.id} title={title} tabIndex={-1} aria-hidden className="shrink-0 rounded-tag">
          <Poster entry={entry} className="w-7 rounded-tag" sizes="28px" />
        </EntryLink>
        <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-[0.6ch]">
          <span className="flex min-w-0 items-center gap-[0.6ch] text-small text-fg-secondary sm:shrink-0 sm:text-body">
            {person && (
              <Link
                className="flex shrink-0 items-center max-sm:max-w-1/2 gap-1.5 rounded-tag font-medium text-fg hover:underline"
                href={`/@${user.username}`}
              >
                <UserAvatar user={user} className="size-5 text-caption" />
                <span className="truncate">{user.username}</span>
              </Link>
            )}
            <span className="truncate">{sentence}</span>
          </span>
          <span className="flex min-w-0 items-baseline gap-[0.6ch]">
            <EntryLink entryId={entry.id} title={title} className="min-w-0 truncate rounded-tag font-medium hover:underline">
              {title}
            </EntryLink>
            <span className="shrink-0 tabular-nums text-fg-tertiary">{releaseYear(entry.releaseDate)}</span>
          </span>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
          {isReview && <SmallRating rating={log?.rating} className="order-last sm:order-none" />}
          <time
            dateTime={row.createdAt.toISOString()}
            title={formatTime(row.createdAt, zone)}
            className="text-right font-mono text-caption text-fg-tertiary sm:w-24"
          >
            {log ? (
              <Link href={`/@${user.username}/log/${log.id}`} prefetch={false} className="rounded-tag hover:underline">
                {formatDay(row.createdAt, zone)}
              </Link>
            ) : (
              formatDay(row.createdAt, zone)
            )}
          </time>
        </div>
        {own && <TakeBack ids={ids} title={title} className={cn(answers && 'max-sm:hidden')} />}
      </div>
      {(review || answers) && (
        <div className="flex flex-col gap-1 pl-10">
          {review && <ReviewText notes={review} midway={row.midway} className="max-w-170 pt-0.5" />}
          {answers && (
            <div className="flex items-center">
              <Answers log={answers} username={user.username} />
              {/* On a phone the line above has no room for it. */}
              {own && <TakeBack ids={ids} title={title} className="sm:hidden" />}
            </div>
          )}
        </div>
      )}
    </article>
  );
};

const TakeBack = ({ ids, title, className }: { ids: number[]; title: string; className?: string }) => {
  const utils = api.useUtils();
  const remove = api.community.removeActivity.useMutation({
    onSuccess: () => {
      toast.success('Removed from your activity');
      void utils.community.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className={cn('sm:opacity-0 sm:group-hover/row:opacity-100 sm:focus-visible:opacity-100 sm:data-[state=open]:opacity-100', className)}>
          <Ellipsis />
          <span className="sr-only">More about {title}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem disabled={remove.isPending} onSelect={() => remove.mutate({ ids })}>
          <Trash2 /> Remove from activity
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** While rows load. */
export const ActivitySkeletons = ({ count = 8 }: { count?: number }) => (
  <div>
    <span role="status" className="sr-only">
      Loading…
    </span>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex h-20 items-center gap-3 px-2">
        <Skeleton className="h-10.5 w-7 rounded-tag" />
        <Skeleton className="h-3.5" style={{ width: `${[46, 34, 52, 40][i % 4]}%` }} />
        <Skeleton className="ml-auto h-3 w-20" />
      </div>
    ))}
  </div>
);

export default ActivityList;
