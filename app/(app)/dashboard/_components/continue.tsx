'use client';

import { useEntryChange } from '@/components/editor/change';
import EditorWindow from '@/components/editor/window';
import { Poster } from '@/components/picture';
import StyleHeader from '@/components/styleHeader';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useLibraryChanged } from '@/components/useLibraryChanged';
import { cn } from '@/lib/utils';
import { progressText, progressUnit } from '@/lib/library';
import type { Category } from '@/prisma/generated/enums';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api, RouterOutputs } from '@/trpc/react';
import { notifyManager } from '@tanstack/react-query';
import { Check, Play, Plus } from 'lucide-react';
import { ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';

type Continued = RouterOutputs['dashboard']['getContinue'];

/** What you are in the middle of: the next episode is one tap away, a page or a minute a number. */
const Continue = ({ categories }: { categories: Category[] }) => {
  const query = api.dashboard.getContinue.useQuery({ categories });
  const [all, setAll] = useState(false);
  const [finished, setFinished] = useState<{ id: number; open: boolean } | null>(null);

  // The editor of what was just finished stays when its card is gone.
  const editor = finished && (
    <EditorWindow
      key={finished.id}
      id={{ userEntryId: finished.id }}
      open={finished.open}
      setOpen={open => setFinished({ ...finished, open })}
    />
  );

  if (query.isPending) {
    return (
      <section className="flex flex-col gap-3">
        <StyleHeader>Continue</StyleHeader>
        <div className={grid}>
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-28 rounded-card" />)}
        </div>
      </section>
    );
  }
  // Without it the page is what it always was.
  if (!query.data) return editor;
  const { inProgress, next } = query.data;
  const count = inProgress.length + next.length;
  if (count === 0) return editor;
  const shown = all ? inProgress : inProgress.slice(0, Math.max(6 - next.length, 3));

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader
        count={count}
        action={
          count > 4 ? (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={all}
              onClick={() => setAll(!all)}
              className={cn(shown.length === inProgress.length && !all && 'sm:hidden')}
            >
              {all ? 'Show fewer' : 'Show all'}
            </Button>
          ) : undefined
        }
      >
        Continue
      </StyleHeader>
      {/* On a phone the first four: your posters come after it. */}
      <div className={cn(grid, !all && 'max-sm:[&>*:nth-child(n+5)]:hidden')}>
        {next.map(entry => <NextSeason key={`next-${entry.id}`} entry={entry} />)}
        {shown.map(item => (
          <InProgress key={item.id} item={item} categories={categories} onFinished={() => setFinished({ id: item.id, open: true })} />
        ))}
      </div>
      {editor}
    </section>
  );
};

const grid = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3';

const Card = ({ poster, onOpen, title, detail, children }: { poster: { posterPath: string }; onOpen?: () => void; title: string; detail: ReactNode; children: ReactNode }) => (
  <article className="flex min-w-0 gap-3 rounded-card border bg-surface-2 p-3">
    <Poster entry={poster} sizes="60px" className="w-15" />
    <div className="flex min-w-0 flex-1 flex-col">
      {onOpen ? (
        <button type="button" onClick={onOpen} aria-haspopup="dialog" className="truncate rounded-tag text-left font-medium hover:underline">
          {title}
        </button>
      ) : (
        <span className="truncate font-medium">{title}</span>
      )}
      <span className="truncate text-small tabular-nums text-fg-secondary">{detail}</span>
      <div className="mt-auto flex flex-col gap-2 pt-2">{children}</div>
    </div>
  </article>
);

const InProgress = ({ item, categories, onFinished }: { item: Continued['inProgress'][number]; categories: Category[]; onFinished: () => void }) => {
  const { entry } = item;
  const title = getUserTitleFromEntry(entry);
  const update = useEntryChange();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<string | null>(null);
  const utils = api.useUtils();
  /** What was tapped, until the server has it. */
  const [wanted, setWanted] = useState<number | null>(null);
  const latest = useRef(item.progress);
  // Not `isPending`, which a tap on the next frame may not see yet.
  const sending = useRef(false);
  const progress = wanted ?? item.progress;

  // Two quick taps are two episodes: the second waits for the first, so they can't overtake each other.
  const send = async (to: number) => {
    setWanted(to);
    latest.current = to;
    if (sending.current) return;
    sending.current = true;
    try {
      for (let sent: number | null = null; sent !== latest.current; ) {
        sent = latest.current;
        const { userEntry } = await update.mutateAsync({ userEntryId: item.id, progress: sent });
        if (userEntry.status === 'completed') return onFinished();
        // Shown from here on by the list itself, which is on its way too.
        utils.dashboard.getContinue.setData({ categories }, old => old && {
          ...old,
          inProgress: old.inProgress.map(one => (one.id === item.id ? { ...one, progress: userEntry.progress } : one)),
        });
      }
    } catch {
      // The message says why; the number goes back to what is saved.
    } finally {
      sending.current = false;
      // After the list has told what is in it now. Before that, the old number would be back for a moment, and a tap then
      // would be the same episode again.
      notifyManager.schedule(() => {
        if (!sending.current) setWanted(null);
      });
    }
  };
  const finish = () =>
    update.mutate({ userEntryId: item.id, status: 'completed' }, { onSuccess: onFinished });

  const unit = progressUnit[entry.category];
  const isLast = entry.length > 0 && progress + 1 >= entry.length;

  return (
    <Card
      poster={entry}
      title={title}
      onOpen={() => setOpen(true)}
      detail={progress > 0 ? progressText(progress, entry) : 'Not begun yet'}
    >
      {entry.length > 0 && (
        <Progress value={Math.min(100, (progress / entry.length) * 100)} aria-label={`Progress in ${title}`} />
      )}
      {entry.category === 'Series' ? (
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          disabled={entry.length > 0 && progress >= entry.length}
          onClick={() => void send(progress + 1)}
        >
          {isLast ? <Check /> : <Plus />}
          {isLast ? 'Last episode' : `Episode ${progress + 1}`}
          <span className="sr-only"> of {title} watched</span>
        </Button>
      ) : (
        <form
          className="flex items-center gap-2"
          onSubmit={event => {
            event.preventDefault();
            const value = Number(typed);
            if (typed === null || typed.trim() === '' || !Number.isInteger(value) || value < 0) return;
            setTyped(null);
            if (value !== progress) void send(value);
          }}
        >
          <Input
            aria-label={`${unit.label} you are at in ${title}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={entry.length || undefined}
            placeholder={unit.label}
            value={typed ?? ''}
            onChange={event => setTyped(event.target.value)}
            className="w-20 pointer-coarse:h-10"
          />
          {typed ? (
            <Button type="submit" variant="outline" size="sm">Save</Button>
          ) : (
            <Button type="button" variant="outline" size="sm" disabled={update.isPending} onClick={finish}>
              <Check /> Finished
              <span className="sr-only"> {title}</span>
            </Button>
          )}
        </form>
      )}
      <EditorWindow id={{ userEntryId: item.id }} open={open} setOpen={setOpen} />
    </Card>
  );
};

/** The season after one you finished. */
const NextSeason = ({ entry }: { entry: Continued['next'][number] }) => {
  const title = getUserTitleFromEntry(entry);
  const changed = useLibraryChanged();
  const onError = (error: { message: string }) => void toast.error(error.message);
  const update = api.userEntry.update.useMutation({
    onSuccess: () => {
      toast.success(`Started ${title}`);
      changed();
    },
    onError,
  });
  const add = api.userEntry.create.useMutation({
    onSuccess: ({ userEntry }) => update.mutate({ userEntryId: userEntry.id, status: 'watching' }),
    onError,
  });
  return (
    <Card poster={entry} title={title} detail="Next season">
      <SubmitButton
        variant="outline"
        size="sm"
        className="w-fit"
        isPending={add.isPending || update.isPending}
        onClick={() => add.mutate({ entryId: entry.id })}
      >
        <Play /> Start<span className="sr-only"> {title}</span>
      </SubmitButton>
    </Card>
  );
};

export default Continue;
