'use client';

import EmptyState from '@/components/emptyState';
import Error from '@/components/error';
import PersonRow from '@/components/social/personRow';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { Profile } from '@/server/profile';
import { api } from '@/trpc/react';
import { useState } from 'react';

const kinds = [
  { kind: 'following', label: 'Following', empty: 'Not following anyone yet' },
  { kind: 'followers', label: 'Followers', empty: 'No followers yet' },
] as const;
type Kind = (typeof kinds)[number]['kind'];

const stat = 'flex min-w-0 flex-col items-center justify-center rounded-row px-3 py-0.5';
const Stat = ({ value, label }: { value: number; label: string }) => (
  <>
    <span className="text-h4 font-semibold leading-6 tabular-nums">{value}</span>
    <span className="whitespace-nowrap text-small leading-4 text-fg-secondary">{label}</span>
  </>
);

/** The four numbers of a profile. Two of them open the people behind them. */
const Stats = ({ user, counts, className }: { user: Profile['user']; counts: Profile['counts']; className?: string }) => {
  const [kind, setKind] = useState<Kind>('followers');
  const [open, setOpen] = useState(false);

  return (
    <div className={cn('grid w-full grid-cols-4 gap-1 lg:flex lg:w-auto', className)}>
      <div className={stat}><Stat value={counts.completed} label="Completed" /></div>
      <div className={stat}><Stat value={counts.thisYear} label="This year" /></div>
      {kinds.map(({ kind, label }) => (
        <button
          key={kind}
          type="button"
          aria-haspopup="dialog"
          className={cn(stat, '-outline-offset-2 hover:bg-overlay')}
          onClick={() => {
            setKind(kind);
            setOpen(true);
          }}
        >
          <Stat value={counts[kind]} label={label} />
        </button>
      ))}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{user.username}</SheetTitle>
            <SheetDescription className="sr-only">Who they follow and who follows them.</SheetDescription>
          </SheetHeader>
          <Tabs value={kind} onValueChange={value => setKind(value as Kind)} className="flex flex-col gap-2">
            <TabsList>
              {kinds.map(({ kind, label }) => <TabsTrigger key={kind} value={kind}>{label}</TabsTrigger>)}
            </TabsList>
            {kinds.map(({ kind, empty }) => (
              <TabsContent key={kind} value={kind}>
                <People userId={user.id} kind={kind} empty={empty} />
              </TabsContent>
            ))}
          </Tabs>
        </SheetContent>
      </Sheet>
    </div>
  );
};

const People = ({ userId, kind, empty }: { userId: number; kind: Kind; empty: string }) => {
  const people = api.social.follows.useQuery({ userId, kind });
  if (people.isPending) return <Skeleton className="mt-2 h-10" />;
  if (people.isError) return <Error title="This couldn’t be loaded">{people.error.message}</Error>;
  if (people.data.length === 0) return <EmptyState ghost="rows" title={empty} />;
  return <ul>{people.data.map(person => <PersonRow key={person.id} person={person} />)}</ul>;
};

export default Stats;
