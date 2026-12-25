'use client';
import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import { ExtendedUserEntry } from '@/app/(app)/dashboard/state';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { capitalizeFirst } from '@/lib/capitalizeFirst';
import { cn } from '@/lib/utils';
import {
  UserEntryStatus,
  UserEntryVisibility,
  UserList,
} from '@/prisma/generated/browser';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { format } from 'date-fns';
import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  ListPlus,
  Trash2,
  UsersRound,
} from 'lucide-react';
import Image from 'next/image';
import { useEffect, useId, useState } from 'react';
import { toast } from 'sonner';
import AddToList from './addToList';
import SmallRating from './smallRating';
import { getStatusLabel, statuses } from './status';
import { DateTimePicker } from './ui/date-time-picker';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Progress } from './ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';

const visibilities = {
  public: { icon: Eye, description: 'Everyone' },
  friends: { icon: UsersRound, description: 'People you follow' },
  private: { icon: EyeOff, description: 'Only you' },
} satisfies Record<UserEntryVisibility, unknown>;

/** What `progress` counts for each kind of media. */
const progressUnit = {
  Book: 'Page',
  Series: 'Episode',
  Movie: 'Minute',
};

/**
 * The editor of an entry in your library: its status, progress, rating, notes, date, visibility and lists. It fills
 * whatever it is put in, so that `EditorWindow` and the page other sites embed (/embed/user-entry) look the same.
 */
const ModifyUserEntry = ({
  userEntry,
  userLists,
  userListsWithEntry,
  refetchUserLists,
  setOpen,
  setUserEntry,
  removeUserEntry: removeUserEntryClient,
}: {
  userEntry: ExtendedUserEntry;
  userLists: UserList[];
  userListsWithEntry: UserList[];
  refetchUserLists: () => Promise<void>;
  setOpen: (value: boolean) => void;
  setUserEntry: (userEntry: ExtendedUserEntry) => void;
  removeUserEntry: (userEntry: ExtendedUserEntry) => void;
}) => {
  const [rating, setRating] = useState(userEntry.rating);
  const [ratingTouched, setRatingTouched] = useState(false);
  const [notes, setNotes] = useState(userEntry.notes);
  const [watchedAt, setWatchedAt] = useState<Date | null>(
    userEntry.watchedAt ? userEntry.watchedAt : new Date()
  );
  const [activeTab, setActiveTab] = useState<string>(
    userEntry.watchedAt !== null ? 'review' : 'status'
  );

  const id = useId();
  const utils = api.useUtils();
  const [removeUserEntryOpen, setRemoveUserEntryOpen] = useState(false);

  // Sync local state when userEntry changes
  const userEntryId = userEntry.id;
  useEffect(() => {
    setNotes(userEntry.notes);
    setRating(userEntry.rating);
    setRatingTouched(false);
    setActiveTab(userEntry.watchedAt !== null ? 'review' : 'status');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEntryId]);

  const updateUserEntry = api.userEntry.update.useMutation({
    onSuccess(data) {
      toast.success('Saved', { id: 'entry-saved' });
      setUserEntry({
        ...data.userEntry,
        entry: {
          ...data.userEntry.entry,
          releaseDate: new Date(data.userEntry.entry.releaseDate),
        },
      });
      utils.entries.getEntryPage.invalidate();
    },
    onError(error) {
      toast.error(error.message);
    },
  });

  const removeUserEntry = api.userEntry.remove.useMutation({
    onSuccess() {
      toast.success('Removed from your library');
      utils.dashboard.invalidate();
      utils.entries.getEntryPage.invalidate();
      removeUserEntryClient(userEntry);
      setOpen(false);
    },
    onError(error) {
      toast.error(error.message);
    },
  });

  const updateStatus = async (status: UserEntryStatus) => {
    setUserEntry({
      ...userEntry,
      watchedAt: status === 'completed' ? new Date() : null,
      status,
    });
    updateUserEntry.mutate({
      userEntryId: userEntry.id,
      status,
    });
  };

  const updateProgress = async (progress: number) => {
    if (progress === userEntry.progress) return;
    setUserEntry({
      ...userEntry,
      watchedAt: progress >= userEntry.entry.length ? new Date() : null,
      status:
        progress >= userEntry.entry.length ? 'completed' : userEntry.status,
      progress,
    });
    updateUserEntry.mutate({
      userEntryId: userEntry.id,
      progress,
    });
  };

  const updateVisibility = async (visibility: UserEntryVisibility) => {
    setUserEntry({
      ...userEntry,
      visibility,
    });
    updateUserEntry.mutate({
      userEntryId: userEntry.id,
      visibility,
    });
  };

  const { entry } = userEntry;
  const title = getUserTitleFromEntry(entry);
  const VisibilityIcon = visibilities[userEntry.visibility].icon;
  const verb = entry.category === 'Book' ? 'Read' : 'Watched';

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {/* data-mode: a picture is the same in both modes, and so are the text and the shade on it. */}
      <div
        data-mode="dark"
        className="relative isolate flex shrink-0 items-end gap-4 overflow-hidden bg-surface-1 p-4 pt-8 sm:p-5 sm:pt-10"
      >
        {entry.backdropPath && (
          <Image
            src={entry.backdropPath}
            alt=""
            fill
            sizes="720px"
            className="-z-20 object-cover"
          />
        )}
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-poster-shade via-poster-shade/80 to-poster-shade/45" />
        <Image
          src={entry.posterPath}
          alt=""
          width={176}
          height={264}
          className="aspect-2/3 w-20 shrink-0 rounded-poster bg-overlay-strong object-cover shadow-2 sm:w-24"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <DialogTitle className="text-h4 sm:text-h3">
            <EntryRedirect
              entryId={entry.id}
              entrySlug={entry.slug}
              className="line-clamp-2 rounded-tag text-on-poster hover:underline"
            >
              {title}
            </EntryRedirect>
          </DialogTitle>
          <p className="truncate text-small text-on-poster-secondary">
            {entry.releaseDate.getFullYear()}
            {entry.tagline && ` · ${entry.tagline}`}
          </p>
          <p className="line-clamp-2 text-small text-on-poster-secondary">
            {entry.overview}
          </p>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="flex min-h-0 flex-1 flex-col"
      >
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
                  onValueChange={value =>
                    updateVisibility(value as UserEntryVisibility)
                  }
                >
                  {Object.values(UserEntryVisibility).map(visibility => {
                    const { icon: Icon, description } =
                      visibilities[visibility];
                    return (
                      <DropdownMenuRadioItem
                        key={visibility}
                        value={visibility}
                      >
                        <Icon />
                        {capitalizeFirst(visibility)}
                        <span className="text-small text-fg-tertiary">
                          {description}
                        </span>
                      </DropdownMenuRadioItem>
                    );
                  })}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <AddToList
              onSuccess={() => refetchUserLists()}
              entryId={userEntry.entryId}
              userLists={userLists}
              userListsWithEntry={userListsWithEntry}
            >
              <Button variant="ghost" size="sm" className="px-2">
                <ListPlus /> Add to list
              </Button>
            </AddToList>

            <Dialog
              open={removeUserEntryOpen}
              onOpenChange={setRemoveUserEntryOpen}
            >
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
                  <DialogTitle>Remove from library?</DialogTitle>
                  <DialogDescription>
                    Your rating, notes and progress for {title} are deleted.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Cancel</Button>
                  </DialogClose>
                  <SubmitButton
                    variant="destructive"
                    className="sm:w-auto"
                    isPending={removeUserEntry.isPending}
                    onClick={() =>
                      removeUserEntry.mutate({ userEntryId: userEntry.id })
                    }
                  >
                    Remove
                  </SubmitButton>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <TabsList>
            <TabsTrigger value="status">Status</TabsTrigger>
            <TabsTrigger value="review">Review</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent
          value="status"
          className="min-h-0 flex-1 overflow-y-auto p-4 sm:px-5"
        >
          <div className="flex flex-col gap-1">
            {(Object.keys(statuses) as UserEntryStatus[]).map(status => {
              const { icon: Icon, color, tint } = statuses[status];
              const isActive = userEntry.status === status;
              const showProgress =
                isActive && status !== 'planning' && status !== 'completed';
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
                    onClick={() => updateStatus(status)}
                    className={cn(
                      'flex h-11 w-full items-center gap-3 rounded-[inherit] px-2.5 text-left font-medium',
                      isActive
                        ? 'text-fg'
                        : 'text-fg-secondary hover:bg-overlay hover:text-fg'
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
                    {isActive && (
                      <Check className="ml-auto mr-1 size-4 text-accent-fg" />
                    )}
                  </button>

                  {showProgress && (
                    <div className="flex flex-col gap-3 px-3 pb-3 pt-1">
                      <div className="flex items-center gap-2 text-fg-secondary">
                        <Label htmlFor={`${id}-progress`}>
                          {progressUnit[entry.category]}
                        </Label>
                        <Input
                          key={userEntry.id}
                          id={`${id}-progress`}
                          defaultValue={userEntry.progress}
                          className="w-18 text-center tabular-nums"
                          onBlur={e => {
                            const val = Number(e.target.value);
                            if (val >= 0) updateProgress(val);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          type="number"
                          min={0}
                          max={entry.length}
                        />
                        <span className="text-small tabular-nums">
                          of {entry.length}
                        </span>
                      </div>
                      {entry.length > 0 && (
                        <Progress
                          aria-label="Progress"
                          value={Math.min(
                            100,
                            (userEntry.progress / entry.length) * 100
                          )}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent
          value="review"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:px-5">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-3">
                <Label id={`${id}-rating`}>Rating</Label>
                <span
                  className={cn(
                    'ml-auto tabular-nums',
                    rating === null
                      ? 'text-small text-fg-tertiary'
                      : 'font-medium'
                  )}
                >
                  {rating === null ? 'Not rated' : (rating / 20).toFixed(1)}
                </span>
                <SmallRating
                  rating={rating ?? 0}
                  className="[&_svg]:size-4.5"
                />
              </div>
              <Slider
                aria-label="Rating"
                value={[rating ?? 0]}
                onValueChange={e => {
                  setRating(Number(e[0]));
                  setRatingTouched(true);
                }}
                step={1}
                min={0}
                max={100}
              />
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor={`${id}-notes`}>Notes</Label>
              <Textarea
                id={`${id}-notes`}
                className="min-h-28 flex-1 resize-none"
                placeholder="What did you think?"
                value={notes}
                onChange={e => setNotes(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-date`}>{verb}</Label>
              <DateTimePicker
                id={`${id}-date`}
                date={watchedAt}
                setDate={setWatchedAt}
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-4 border-t border-line-faint px-4 py-3 sm:px-5">
            <span className="text-small text-fg-tertiary max-sm:hidden">
              Added {format(new Date(userEntry.createdAt), 'MMM d, yyyy')}
            </span>
            <SubmitButton
              isPending={updateUserEntry.isPending}
              onClick={() =>
                updateUserEntry.mutate({
                  userEntryId: userEntry.id,
                  rating:
                    ratingTouched || userEntry.rating !== null
                      ? (rating ?? 0)
                      : undefined,
                  notes,
                  watchedAt: watchedAt ?? undefined,
                })
              }
              className="sm:w-auto sm:min-w-28"
            >
              Save
            </SubmitButton>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default ModifyUserEntry;
