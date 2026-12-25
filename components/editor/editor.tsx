'use client';

import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { capitalizeFirst } from '@/lib/capitalizeFirst';
import { releaseYear } from '@/lib/dates';
import { progressUnit } from '@/lib/library';
import { numberSuffix } from '@/lib/numberSuffix';
import { cn } from '@/lib/utils';
import { UserEntryStatus, UserEntryVisibility } from '@/prisma/generated/enums';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api, RouterInputs, RouterOutputs } from '@/trpc/react';
import { useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { format } from 'date-fns';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  ListPlus,
  Repeat2,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import { Ref, useEffect, useId, useImperativeHandle, useState } from 'react';
import { toast } from 'sonner';
import AddToList from '../addToList';
import { useEmbedded } from '../embedded';
import Error from '../error';
import { Backdrop, Poster } from '../picture';
import SmallRating from '../smallRating';
import StarInput from '../starInput';
import { getStatusLabel, statuses } from '../status';
import { DateTimePicker } from '../ui/date-time-picker';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Progress } from '../ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { useLibraryChanged } from '../useLibraryChanged';
import { readDraft, writeDraft } from './draft';
import { EditorSkeleton } from './frame';

export type OwnEntry = NonNullable<RouterOutputs['userEntry']['get']>;
type Changes = Omit<RouterInputs['userEntry']['update'], 'userEntryId'>;

export const visibilities = {
  public: { icon: Eye, description: 'Everyone' },
  friends: { icon: UsersRound, description: 'People you follow' },
  private: { icon: EyeOff, description: 'Only you' },
} satisfies Record<UserEntryVisibility, unknown>;

/**
 * Changes an entry: on the screen at once, back again when it fails, and everywhere else when it is saved. A change of
 * status or progress can be taken back from its message.
 */
export const useEntryChange = (onUpdated?: (entry: OwnEntry) => void) => {
  const queryClient = useQueryClient();
  const changed = useLibraryChanged();
  // An entry can be open by its own number and by its title's: both are the same query with another input.
  const queries = { queryKey: getQueryKey(api.userEntry.get) };
  const patch = (userEntryId: number, changes: Partial<OwnEntry>) =>
    queryClient.setQueriesData<OwnEntry | null>(queries, old => (old?.id === userEntryId ? { ...old, ...changes } : old));
  const show = (entry: OwnEntry) => {
    patch(entry.id, entry);
    onUpdated?.(entry);
    changed();
  };
  const restore = api.userEntry.restore.useMutation({
    onSuccess: ({ userEntry }) => {
      show(userEntry);
      toast.success('Taken back', { id: 'entry-saved' });
    },
    onError: error => toast.error(error.message),
  });
  const update = api.userEntry.update.useMutation({
    onMutate: async ({ userEntryId, ...changes }) => {
      await queryClient.cancelQueries(queries);
      const previous = queryClient.getQueriesData<OwnEntry | null>(queries).map(([, data]) => data).find(data => data?.id === userEntryId);
      patch(userEntryId, Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)));
      return { previous };
    },
    onError: (error, { userEntryId }, context) => {
      if (context?.previous) patch(userEntryId, context.previous);
      toast.error(`It wasn’t saved: ${error.message}`);
    },
    onSuccess: ({ userEntry, before, changed: didChange }, input) => {
      show(userEntry);
      if (!didChange) return;
      const moved = input.status !== undefined || input.progress !== undefined;
      const finished = userEntry.status === 'completed' && before.status !== 'completed';
      toast.success(finished ? 'Completed' : 'Saved', {
        id: 'entry-saved',
        ...(moved && {
          action: { label: 'Undo', onClick: () => restore.mutate({ userEntryId: userEntry.id, before }) },
        }),
      });
    },
  });
  return update;
};

/** What the window around the editor asks before it closes. */
export type EditorHandle = { isDirty: () => boolean; save: () => Promise<unknown>; discard: () => void };

/**
 * The editor of an entry in your library: its status, progress, rating, notes, date, visibility and lists, and the other
 * times you logged it. It fills whatever it is put in, so that a window and the page other sites embed look the same.
 */
const EntryEditor = ({
  id,
  onId,
  onClose,
  onUpdated,
  onRemoved,
  handle,
}: {
  id: { userEntryId: number } | { entryId: number };
  /** Another time of the same title was chosen or begun. */
  onId?: (userEntryId: number) => void;
  onClose: () => void;
  onUpdated?: (entry: OwnEntry) => void;
  /** `current` is the time that counts now, when the title was logged more than once. */
  onRemoved?: (current: RouterOutputs['userEntry']['remove']['current']) => void;
  handle?: Ref<EditorHandle>;
}) => {
  const query = api.userEntry.get.useQuery({ id }, { staleTime: 0 });

  if (query.data) {
    return (
      <Loaded
        key={query.data.id}
        entry={query.data}
        {...{ onId, onClose, onUpdated, onRemoved, handle }}
      />
    );
  }
  if (query.isPending) return <EditorSkeleton />;
  return (
    <div className="p-4 pt-14 sm:p-5 sm:pt-14">
      <DialogTitle className="sr-only">Entry</DialogTitle>
      <Error title={query.isError ? 'This entry couldn’t be loaded' : 'This isn’t in your library any more'}>
        {query.error?.message}
      </Error>
    </div>
  );
};

const Loaded = ({
  entry: userEntry,
  onId,
  onClose,
  onUpdated,
  onRemoved,
  handle,
}: Omit<React.ComponentProps<typeof EntryEditor>, 'id'> & { entry: OwnEntry }) => {
  const { entry } = userEntry;
  const planning = userEntry.status === 'planning';
  const finished = userEntry.status === 'completed' || userEntry.status === 'dnf';

  // What was changed here and isn't saved. The rest is always what the server has.
  const [draft] = useState(() => readDraft(userEntry.id));
  const [rating, setRating] = useState<number | null | undefined>();
  const [notes, setNotes] = useState<string | undefined>(draft !== null && draft !== userEntry.notes ? draft : undefined);
  const [watchedAt, setWatchedAt] = useState<Date | null | undefined>();
  const [restored, setRestored] = useState(notes !== undefined);
  const [tab, setTab] = useState(finished || notes !== undefined ? 'review' : 'status');
  const [removing, setRemoving] = useState(false);

  const id = useId();
  const embedded = useEmbedded();
  const changed = useLibraryChanged();
  const update = useEntryChange(onUpdated);
  const change = (changes: Changes) => update.mutate({ userEntryId: userEntry.id, ...changes });

  const shownRating = rating === undefined ? userEntry.rating : rating;
  const shownNotes = notes ?? userEntry.notes;
  const shownDate = watchedAt === undefined ? userEntry.watchedAt : watchedAt;
  const isDirty =
    (rating !== undefined && rating !== userEntry.rating) ||
    (notes !== undefined && notes !== userEntry.notes) ||
    (watchedAt !== undefined && watchedAt?.getTime() !== userEntry.watchedAt?.getTime());
  const marksWatched = planning && (!!rating || !!watchedAt);

  useEffect(() => {
    if (notes !== undefined) writeDraft(userEntry.id, notes === userEntry.notes ? null : notes);
  }, [notes, userEntry.id, userEntry.notes]);

  const discard = () => {
    writeDraft(userEntry.id, null);
    setRating(undefined);
    setNotes(undefined);
    setWatchedAt(undefined);
    setRestored(false);
  };
  const save = async () => {
    await update.mutateAsync({
      userEntryId: userEntry.id,
      // Only what was touched: a rating that lies between two half stars isn't rounded by writing a note.
      rating,
      notes,
      watchedAt: watchedAt ?? undefined,
      status: marksWatched ? 'completed' : undefined,
    });
    discard();
  };
  useImperativeHandle(handle, () => ({ isDirty: () => isDirty, save, discard }));

  const again = api.userEntry.create.useMutation({
    onSuccess: data => {
      changed();
      onId?.(data.userEntry.id);
      toast.success(entry.category === 'Movie' ? 'Logged again' : 'Begun again');
    },
    onError: error => toast.error(error.message),
  });
  const remove = api.userEntry.remove.useMutation({
    onSuccess: ({ message, current }) => {
      writeDraft(userEntry.id, null);
      toast.success(message);
      changed();
      setRemoving(false);
      onRemoved?.(current);
      onClose();
    },
    onError: error => toast.error(error.message),
  });

  const title = getUserTitleFromEntry(entry);
  const VisibilityIcon = visibilities[userEntry.visibility].icon;
  const read = entry.category === 'Book';

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {/* data-mode: a picture is the same in both modes, and so are the text and the shade on it. */}
      <div
        data-mode="dark"
        className="relative isolate flex shrink-0 items-end gap-4 overflow-hidden bg-surface-1 p-4 pt-8 sm:p-5 sm:pt-10"
      >
        <Backdrop entry={entry} sizes="720px" />
        <div className="picture-shade absolute inset-x-0 bottom-0 -z-10 h-full [--fade:25%]" />
        <Poster entry={entry} className="w-20 shadow-2 sm:w-24" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <DialogTitle className="text-h4 sm:text-h3">
            <EntryLink
              entryId={entry.id}
              title={title}
              onClick={embedded ? undefined : onClose}
              className="picture-focus line-clamp-2 rounded-tag text-on-poster hover:underline"
            >
              {title}
            </EntryLink>
          </DialogTitle>
          <p className="truncate text-small text-on-poster-secondary">
            {[releaseYear(entry.releaseDate), entry.tagline].filter(Boolean).join(' · ')}
          </p>
          <p className="line-clamp-2 text-small text-on-poster-secondary">
            {entry.overview}
          </p>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-col gap-2 px-4 pt-3 sm:px-5">
          <div className="-mx-2 flex items-center gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="px-2">
                  <VisibilityIcon />
                  {capitalizeFirst(userEntry.visibility)}
                  <ChevronDown className="size-3.5 text-fg-tertiary" />
                  <span className="sr-only">Who can see this</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-64">
                <DropdownMenuRadioGroup
                  value={userEntry.visibility}
                  onValueChange={value => change({ visibility: value as UserEntryVisibility })}
                >
                  {Object.values(UserEntryVisibility).map(visibility => {
                    const { icon: Icon, description } = visibilities[visibility];
                    return (
                      <DropdownMenuRadioItem key={visibility} value={visibility}>
                        <Icon />
                        {capitalizeFirst(visibility)}
                        <span className="text-small text-fg-secondary">{description}</span>
                      </DropdownMenuRadioItem>
                    );
                  })}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <AddToList entryId={entry.id}>
              <Button variant="ghost" size="sm" className="px-2">
                <ListPlus /> <span className="max-sm:sr-only">Add to list</span>
              </Button>
            </AddToList>

            {/* Not in another site's window: that is there for one entry. */}
            {finished && !embedded && (
              <Button
                variant="ghost"
                size="sm"
                className="px-2"
                disabled={again.isPending}
                onClick={() => again.mutate({ entryId: entry.id, again: true })}
              >
                <Repeat2 /> {read ? 'Read again' : 'Watch again'}
              </Button>
            )}

            <Dialog open={removing} onOpenChange={setRemoving}>
              <DialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto px-2 hover:bg-danger-tint hover:text-danger"
                >
                  <Trash2 />
                  <span className="max-sm:sr-only">Remove</span>
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>
                    {userEntry.times.length > 1 ? 'Remove this time?' : 'Remove from library?'}
                  </DialogTitle>
                  <DialogDescription>
                    Your rating, notes and progress for {title} are deleted
                    {userEntry.times.length > 1 ? ', for this time only.' : '.'}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <SubmitButton
                    variant="destructive"
                    className="sm:w-auto"
                    isPending={remove.isPending}
                    onClick={() => remove.mutate({ userEntryId: userEntry.id })}
                  >
                    Remove
                  </SubmitButton>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {userEntry.times.length > 1 && !embedded && (
            <Times entry={userEntry} onId={onId} />
          )}

          <TabsList>
            <TabsTrigger value="status">Status</TabsTrigger>
            <TabsTrigger value="review">
              Review
              {isDirty && <span className="size-1.5 rounded-full bg-accent"><span className="sr-only">, not saved</span></span>}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="status" className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-5">
          <div className="flex flex-col gap-1">
            {(Object.keys(statuses) as UserEntryStatus[]).map(status => {
              const { icon: Icon, color, tint } = statuses[status];
              const isActive = userEntry.status === status;
              const showProgress = isActive && status !== 'planning' && status !== 'completed';
              return (
                <div
                  key={status}
                  className={cn(
                    'rounded-control border border-transparent',
                    isActive && 'border-line bg-surface-raised shadow-1'
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => !isActive && change({ status })}
                    className={cn(
                      'flex h-11 w-full items-center gap-3 rounded-[inherit] px-2.5 text-left font-medium',
                      isActive ? 'text-fg' : 'text-fg-secondary hover:bg-overlay hover:text-fg'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-7 items-center justify-center rounded-poster [&_svg]:size-4',
                        color,
                        tint
                      )}
                    >
                      <Icon />
                    </span>
                    {getStatusLabel(status, entry.category)}
                    {isActive && <Check className="ml-auto mr-1 size-4 text-accent-fg" />}
                  </button>
                  {showProgress && <ProgressField entry={userEntry} onChange={progress => change({ progress })} />}
                </div>
              );
            })}
          </div>
          {(userEntry.startedAt || userEntry.watchedAt) && (
            <p className="px-3 pt-3 text-small text-fg-tertiary">
              {[
                userEntry.startedAt && `Started ${format(userEntry.startedAt, 'MMM d, yyyy')}`,
                finished && userEntry.watchedAt && `Finished ${format(userEntry.watchedAt, 'MMM d, yyyy')}`,
              ].filter(Boolean).join(' · ')}
            </p>
          )}
        </TabsContent>

        <TabsContent
          value="review"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <form
            className="contents"
            onSubmit={event => {
              event.preventDefault();
              // What went wrong is in a message; what was written stays.
              void save().catch(() => {});
            }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:px-5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <Label id={`${id}-rating`}>Rating</Label>
                  <span
                    className={cn(
                      'ml-auto tabular-nums',
                      shownRating === null ? 'text-small text-fg-tertiary' : 'font-medium'
                    )}
                  >
                    {shownRating === null ? 'Not rated' : (shownRating / 20).toFixed(shownRating % 10 ? 2 : 1)}
                  </span>
                  {shownRating !== null && (
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => setRating(null)}>
                      <X />
                      <span className="sr-only">Remove the rating</span>
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-5 max-sm:flex-col max-sm:items-stretch max-sm:gap-3">
                  <StarInput labelledBy={`${id}-rating`} rating={shownRating} onChange={setRating} />
                  <Slider
                    aria-label="Rating, exactly"
                    value={[shownRating ?? 0]}
                    onValueChange={([value]) => setRating(value || null)}
                    step={1}
                    min={0}
                    max={100}
                    className="flex-1"
                  />
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <Label htmlFor={`${id}-notes`}>Notes</Label>
                  {restored && (
                    <span className="text-small text-fg-secondary">
                      Not saved last time.{' '}
                      <button
                        type="button"
                        className="rounded-tag font-medium text-accent-fg underline underline-offset-4 touch-target"
                        onClick={discard}
                      >
                        Discard
                      </button>
                    </span>
                  )}
                </div>
                <Textarea
                  id={`${id}-notes`}
                  className="min-h-28 flex-1 resize-none"
                  placeholder="What did you think?"
                  maxLength={20_000}
                  value={shownNotes}
                  onChange={e => setNotes(e.target.value)}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-date`}>{read ? 'Read' : 'Watched'}</Label>
                <DateTimePicker
                  id={`${id}-date`}
                  date={shownDate}
                  setDate={next => setWatchedAt(typeof next === 'function' ? next(shownDate) : next)}
                />
                {marksWatched && (
                  <p className="text-small text-fg-secondary">
                    Saving marks it as completed.
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-4 border-t border-line-faint px-4 py-3 sm:px-5">
              <span className="text-small text-fg-tertiary max-sm:hidden">
                Added {format(userEntry.createdAt, 'MMM d, yyyy')}
              </span>
              <SubmitButton
                type="submit"
                isPending={update.isPending}
                disabled={!isDirty}
                className="sm:w-auto sm:min-w-28"
              >
                Save
              </SubmitButton>
            </div>
          </form>
        </TabsContent>
      </Tabs>
    </div>
  );
};

/** The times you logged a title, newest first. */
const Times = ({ entry, onId }: { entry: OwnEntry; onId?: (id: number) => void }) => (
  <div role="group" aria-label="The times you logged it" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1 no-scrollbar sm:-mx-5 sm:px-5">
    {entry.times.map((time, idx) => {
      const { icon: Icon, color } = statuses[time.status];
      return (
        <button
          key={time.id}
          type="button"
          aria-pressed={time.id === entry.id}
          onClick={() => time.id !== entry.id && onId?.(time.id)}
          className="flex h-8.25 shrink-0 items-center gap-1.5 rounded-full border px-3 text-small font-medium text-fg-secondary hover:bg-overlay aria-pressed:bg-overlay-strong aria-pressed:text-fg pointer-coarse:h-10"
        >
          <Icon className={cn('size-3.5', color)} />
          {numberSuffix(entry.times.length - idx)} time
          <span className="font-mono text-caption text-fg-tertiary">
            {format(time.watchedAt ?? time.createdAt, 'MMM yyyy')}
          </span>
          <SmallRating rating={time.rating} className="[&_svg]:size-3" />
        </button>
      );
    })}
  </div>
);

const ProgressField = ({ entry: { id: userEntryId, entry, progress }, onChange }: { entry: OwnEntry; onChange: (progress: number) => void }) => {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const commit = () => {
    const value = Number(typed);
    // Left empty, or left as it was: nothing happened.
    if (typed !== null && typed.trim() !== '' && Number.isInteger(value) && value >= 0 && value !== progress) onChange(value);
    setTyped(null);
  };
  return (
    <div className="flex flex-col gap-3 px-3 pb-3 pt-1">
      <div className="flex items-center gap-2 text-fg-secondary">
        <Label htmlFor={id}>{progressUnit[entry.category].label}</Label>
        <Input
          key={userEntryId}
          id={id}
          value={typed ?? progress}
          onChange={e => setTyped(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className="w-20 text-center tabular-nums"
          type="number"
          inputMode="numeric"
          min={0}
          max={entry.length || undefined}
        />
        {entry.length > 0 && <span className="text-small tabular-nums">of {entry.length}</span>}
        {entry.category === 'Series' && (
          <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={() => onChange(progress + 1)}>
            +1 episode
          </Button>
        )}
      </div>
      {entry.length > 0 && (
        <Progress aria-label="Progress" value={Math.min(100, (progress / entry.length) * 100)} />
      )}
    </div>
  );
};

export default EntryEditor;
