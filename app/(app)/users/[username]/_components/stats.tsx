'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import EmptyState from '@/components/emptyState';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { User, UserEntry, UserFollow } from '@/prisma/generated/browser';
import Link from 'next/link';
import { useState } from 'react';
import FollowButton from './followButton';

type Person = User & { following: UserFollow[]; followers: UserFollow[] };

const UserRow = ({ user }: { user: Person }) => {
  const authUser = useAuthUser();
  const followers = user.followers.filter(e => e.isFollowing).length;
  return (
    <li className="flex min-h-14 items-center gap-3 border-b border-line-faint py-2 last:border-b-0">
      <Link
        href={`/@${user.username}`}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-row"
      >
        <span
          aria-hidden
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-tint text-small font-semibold uppercase text-accent-fg"
        >
          {user.username[0]}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium group-hover:underline">
            {user.username}
          </span>
          <span className="truncate text-small text-fg-secondary">
            {followers} {followers === 1 ? 'follower' : 'followers'}, following{' '}
            {user.following.filter(e => e.isFollowing).length}
          </span>
        </span>
      </Link>
      {authUser && authUser.username !== user.username && (
        <FollowButton user={user} />
      )}
    </li>
  );
};

const UserList = ({
  users,
  empty,
}: {
  users: (UserFollow & { follow?: Person; user?: Person })[];
  empty: string;
}) => {
  const people = users
    .filter(e => e.isFollowing)
    .map(e => e.follow ?? e.user)
    .filter(e => e !== undefined);

  if (people.length === 0) return <EmptyState ghost="rows" title={empty} />;

  return (
    <ul>
      {people.map(person => (
        <UserRow key={person.id} user={person} />
      ))}
    </ul>
  );
};

const stat =
  'flex min-w-0 flex-col items-center justify-center rounded-row px-3 py-0.5';

const Stat = ({ value, label }: { value: number; label: string }) => (
  <>
    <span className="text-h4 font-semibold leading-6 tabular-nums">{value}</span>
    <span className="whitespace-nowrap text-small leading-4 text-fg-secondary">
      {label}
    </span>
  </>
);

export const Stats = ({
  profileUser,
  className,
}: {
  profileUser: User & {
    userEntries: UserEntry[];
    followers: (UserFollow & { user: Person })[];
    following: (UserFollow & { follow: Person })[];
  };
  className?: string;
}) => {
  const [page, setPage] = useState<'Following' | 'Followers'>('Followers');
  const [open, setOpen] = useState(false);

  const completed = profileUser.userEntries.filter(
    e => e.status === 'completed'
  );
  const startOfYear = new Date(new Date().getFullYear().toString()).getTime();
  const thisYear = completed.filter(
    e => !!e.watchedAt && e.watchedAt.getTime() > startOfYear
  );

  const connections = [
    { name: 'Following', users: profileUser.following },
    { name: 'Followers', users: profileUser.followers },
  ] as const;

  return (
    <div
      className={cn('grid w-full grid-cols-4 gap-1 lg:flex lg:w-auto', className)}
    >
      <div className={stat}>
        <Stat value={completed.length} label="Watched" />
      </div>
      <div className={stat}>
        <Stat value={thisYear.length} label="This year" />
      </div>
      {connections.map(({ name, users }) => (
        <button
          key={name}
          type="button"
          aria-haspopup="dialog"
          className={cn(stat, '-outline-offset-2 hover:bg-overlay')}
          onClick={() => {
            setPage(name);
            setOpen(true);
          }}
        >
          <Stat value={users.filter(e => e.isFollowing).length} label={name} />
        </button>
      ))}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{profileUser.username}</SheetTitle>
            <SheetDescription className="sr-only">
              Who they follow and who follows them.
            </SheetDescription>
          </SheetHeader>
          <Tabs
            value={page}
            onValueChange={value => setPage(value as typeof page)}
            className="flex flex-col gap-2"
          >
            <TabsList>
              {connections.map(({ name }) => (
                <TabsTrigger key={name} value={name}>
                  {name}
                </TabsTrigger>
              ))}
            </TabsList>
            {connections.map(({ name, users }) => (
              <TabsContent key={name} value={name}>
                <UserList
                  users={users}
                  empty={
                    name === 'Following'
                      ? 'Not following anyone yet'
                      : 'No followers yet'
                  }
                />
              </TabsContent>
            ))}
          </Tabs>
        </SheetContent>
      </Sheet>
    </div>
  );
};
