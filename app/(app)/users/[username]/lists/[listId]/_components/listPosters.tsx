'use client';

import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import AddLog from '@/components/addLog';
import EmptyState from '@/components/emptyState';
import PosterGrid from '@/components/posterGrid';
import { Badge } from '@/components/ui/badge';
import { onPicture } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import UserEntryCard from '@/components/userEntryCard';
import { cn } from '@/lib/utils';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { PosterEntry } from '@/server/library/select';
import { api } from '@/trpc/react';
import { ArrowLeft, ArrowRight, Check, ChevronsLeft, ChevronsRight, EllipsisVertical, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import { toast } from 'sonner';
import PosterNumber from './posterNumber';

type Change = { kind: 'move'; id: number; to: number } | { kind: 'remove'; id: number };

/** The titles of a list. Its owner adds, moves and removes them; everybody sees which they have completed. */
const ListPosters = ({
  list,
  entries: saved,
  own,
  done,
  author,
}: {
  list: { id: number; name: string; ordered: boolean };
  entries: PosterEntry[];
  own: boolean;
  /** Titles the person looking has completed. */
  done: number[];
  author: string;
}) => {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // On the screen at once; what the server says takes over when the page is fetched again, also when it refused.
  const [entries, change] = useOptimistic(saved, (now, step: Change) => {
    const others = now.filter(entry => entry.id !== step.id);
    if (step.kind === 'remove') return others;
    return [...others.slice(0, step.to), now.find(entry => entry.id === step.id)!, ...others.slice(step.to)];
  });
  const add = api.list.addEntry.useMutation();
  const move = api.list.moveEntry.useMutation();
  const remove = api.list.removeEntry.useMutation();

  const run = (step: Change | null, work: () => Promise<unknown>) =>
    startTransition(async () => {
      if (step) change(step);
      try {
        await work();
      } catch (error) {
        toast.error(`The list wasn’t changed: ${error instanceof Error ? error.message : ''}`);
      }
      startTransition(() => router.refresh());
    });

  return (
    <div>
      <PosterGrid>
        {entries.map((entry, idx) => {
          const title = getUserTitleFromEntry(entry);
          const place = (to: number) =>
            run({ kind: 'move', id: entry.id, to }, () => move.mutateAsync({ listId: list.id, entryId: entry.id, to }));
          return (
            <div key={entry.id} className="group/tile relative">
              <EntryLink entryId={entry.id} title={title} className="block w-full rounded-poster">
                <UserEntryCard
                  entryTitle={title}
                  backgroundImage={entry.posterPath}
                  category={entry.category}
                  releaseDate={entry.releaseDate}
                  rating={null}
                  topRight={
                    <span className="flex gap-1">
                      {done.includes(entry.id) && (
                        <Badge variant="poster" className="px-1" title="You completed it">
                          <Check /><span className="sr-only">You completed it</span>
                        </Badge>
                      )}
                      {list.ordered && !own && <PosterNumber number={idx + 1} />}
                    </span>
                  }
                />
              </EntryLink>
              {own && (
                <div data-mode="dark" className="absolute bottom-1.5 right-1.5 z-10">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      className={cn('flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-row px-1 text-caption font-medium tabular-nums touch-target', onPicture)}
                      aria-label={`Change ${title}${list.ordered ? `, number ${idx + 1}` : ''}`}
                    >
                      {list.ordered && idx + 1}
                      <EllipsisVertical className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem disabled={idx === 0} onSelect={() => place(0)}>
                        <ChevronsLeft /> Move to the start
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={idx === 0} onSelect={() => place(idx - 1)}>
                        <ArrowLeft /> Move earlier
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={idx === entries.length - 1} onSelect={() => place(idx + 1)}>
                        <ArrowRight /> Move later
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={idx === entries.length - 1} onSelect={() => place(entries.length - 1)}>
                        <ChevronsRight /> Move to the end
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => run({ kind: 'remove', id: entry.id }, () => remove.mutateAsync({ listId: list.id, entryId: entry.id }))}
                      >
                        <Trash2 /> Remove from list
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          );
        })}
        {own && (
          <AddLog
            override={{
              title: `Add to ${list.name}`,
              onPick: entryId =>
                run(null, async () => {
                  await add.mutateAsync({ listId: list.id, entryId });
                  toast.success(`Added to ${list.name}`);
                }),
            }}
          >
            <button
              type="button"
              className="flex aspect-2/3 w-full flex-col items-center justify-center gap-2 rounded-poster border border-dashed border-line-strong font-medium text-fg-secondary hover:bg-overlay hover:text-fg active:bg-overlay-strong"
            >
              <Plus className="size-5" />
              <span>Add<span className="sr-only"> media</span></span>
            </button>
          </AddLog>
        )}
      </PosterGrid>
      {!own && entries.length === 0 && (
        <EmptyState title="Nothing in this list yet">What {author} adds shows here.</EmptyState>
      )}
    </div>
  );
};

export default ListPosters;
