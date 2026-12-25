'use client';

import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api, RouterOutputs } from '@/trpc/react';
import { formatDistanceToNowStrict } from 'date-fns';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import EmptyState from '../emptyState';
import Error from '../error';
import { Poster } from '../picture';
import { Button } from '../ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Skeleton } from '../ui/skeleton';
import UserAvatar from '../userAvatar';
import FollowButton from './followButton';


type Item = RouterOutputs['social']['notifications']['items'][number];

/** What happened to you, newest first. Being on the screen makes it read. */
export const NotificationList = ({ onNavigate }: { onNavigate?: () => void }) => {
  const utils = api.useUtils();
  const query = api.social.notifications.useQuery(undefined, { staleTime: 0 });
  const markSeen = api.social.markSeen.useMutation({
    onSuccess: () => utils.social.unread.setData(undefined, 0),
  });
  const newest = query.data?.items[0]?.at;
  const unread = query.data?.unread ?? 0;
  const { mutate } = markSeen;
  useEffect(() => {
    if (newest && unread > 0) mutate({ at: newest });
  }, [newest, unread, mutate]);

  if (query.isPending) {
    return (
      <div>
        <span role="status" className="sr-only">Loading…</span>
        {[1, 2, 3].map(i => (
          <div key={i} className="flex h-15 items-center gap-3 px-2">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-3.5 w-3/5" />
          </div>
        ))}
      </div>
    );
  }
  if (query.isError) return <Error title="This couldn’t be loaded">{query.error.message}</Error>;
  if (query.data.items.length === 0) {
    return (
      <EmptyState ghost="rows" title="Nothing yet" className="py-8">
        Who follows you, and what they say about what you log, shows here.
      </EmptyState>
    );
  }
  return (
    <ul>
      {query.data.items.map(item => <Notification key={item.key} item={item} onNavigate={onNavigate} />)}
    </ul>
  );
};

const Notification = ({ item, onNavigate }: { item: Item; onNavigate?: () => void }) => {
  const { person, log } = item;
  const title = log && getUserTitleFromEntry(log.entry);
  return (
    <li className="relative flex items-center gap-3 border-b border-line-faint px-2 py-2.5 last:border-b-0 hover:bg-overlay">
      {item.unread && (
        <span className="absolute left-0 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-accent">
          <span className="sr-only">New</span>
        </span>
      )}
      <UserAvatar user={person} />
      <p className="min-w-0 flex-1 text-small text-fg-secondary">
        {/* The whole row leads to where it happened. */}
        <Link
          href={log ? `/@${log.user.username}/log/${log.id}` : `/@${person.username}`}
          prefetch={false}
          onClick={onNavigate}
          className="after:absolute after:inset-0 rounded-tag"
        >
          <span className="font-medium text-fg">{person.username}</span>{' '}
          {item.kind === 'follow' ? 'follows you' : item.kind === 'like' ? 'likes what you logged:' : 'commented on'}{' '}
          {title && <span className="font-medium text-fg">{title}</span>}
        </Link>
        {item.body && <span className="line-clamp-2 text-pretty">“{item.body}”</span>}
        <time dateTime={item.at.toISOString()} className="block text-caption text-fg-tertiary">
          {formatDistanceToNowStrict(item.at, { addSuffix: true })}
        </time>
      </p>
      {log && <Poster entry={log.entry} sizes="28px" className="w-7 rounded-tag" />}
      {item.kind === 'follow' && !item.followsBack && (
        <span className="relative z-10">
          <FollowButton user={person} followed={false} />
        </span>
      )}
    </li>
  );
};

/** The bell in the top bar: a dot for news, and the news under it. On a phone it is a page. */
export const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const { data: unread = 0 } = api.social.unread.useQuery(undefined, { refetchInterval: 5 * 60 * 1000 });
  const bell = (
    <>
      <Bell />
      {unread > 0 && <span aria-hidden className="absolute right-1.5 top-1.5 size-2.5 rounded-full border-2 border-surface-1 bg-accent" />}
      <span className="sr-only">Notifications{unread > 0 && `, ${unread} new`}</span>
    </>
  );
  return (
    <>
      <Button asChild size="icon" variant="ghost" className="relative lg:hidden">
        <Link href="/notifications">{bell}</Link>
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="icon" variant="ghost" className="relative hidden lg:flex">{bell}</Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Notifications" className="max-h-[min(32rem,var(--radix-popover-content-available-height))] w-96 p-2">
          <NotificationList onNavigate={() => setOpen(false)} />
        </PopoverContent>
      </Popover>
    </>
  );
};
