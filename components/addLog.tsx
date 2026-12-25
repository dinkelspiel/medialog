'use client';

import { ExtendedUserEntry } from '@/app/(app)/dashboard/state';
import { Category } from '@/prisma/generated/browser';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { CircleAlert, LoaderCircle, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { useDebounceValue, useMediaQuery } from 'usehooks-ts';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import ContainedModifyUserEntry from './containedModifyUserEntry';
import EmptyState from './emptyState';
import Error from './error';
import InLibrary from './inLibrary';
import PosterGrid, { PosterSkeletons } from './posterGrid';
import SectionLabel from './sectionLabel';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from './ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from './ui/drawer';
import { Input } from './ui/input';
import { useMediaTypeFilters } from './useMediaTypeFilters';
import UserEntryCard from './userEntryCard';
import ExternalUserEntry from './userEntryExternal';

const AddLog = ({
  children,
  controlled,
  override,
}: {
  /** The button that opens the window. */
  children?: ReactNode;
  /** Instead of `children`, for a button that disappears once something is logged. */
  controlled?: [open: boolean, setOpen: (open: boolean) => void];
  override?: {
    addAction?: (entryId: number) => Promise<void>;
    title?: string;
  };
}) => {
  const [activeUserEntry, setActiveUserEntry] = useState<
    ExtendedUserEntry | undefined
  >(undefined);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const own = useState(false);
  const [open, setOpen] = controlled ?? own;
  const [userEntryOpen, setUserEntryOpen] = useState(false);

  const router = useRouter();
  const utils = api.useUtils();

  const addUserEntry = api.userEntry.create.useMutation({
    onSuccess: async data => {
      if (!('message' in data)) {
        return;
      } else if (data.message) {
        toast.success(data.message);
        data.userEntry.entry.releaseDate = new Date(
          data.userEntry.entry.releaseDate
        );

        setUserEntryOpen(true);
        setActiveUserEntry(data.userEntry);
        utils.entries.search.invalidate();
        utils.dashboard.invalidate();

        router.refresh();
      }
    },
    onError: error => {
      toast.error('Failed to add user entry! ' + error.message);
    },
  });

  const addAction = override?.addAction
    ? (entryId: number) => {
        setOpen(false);
        override.addAction!(entryId);
      }
    : (entryId: number) => addUserEntry.mutate({ entryId });

  const title = override?.title ?? 'Log media';
  const content = (
    <AddLogContent
      addAction={addAction}
      addingEntryId={
        addUserEntry.isPending ? addUserEntry.variables.entryId : undefined
      }
    />
  );

  return (
    <>
      {isDesktop ? (
        <Dialog open={open} onOpenChange={setOpen}>
          {children && <DialogTrigger asChild>{children}</DialogTrigger>}
          {/* A fixed height, so that the window stays in place while the results change. */}
          <DialogContent
            aria-describedby={undefined}
            className="flex h-[min(44rem,calc(100dvh-4rem))] max-w-175 flex-col gap-3 overflow-hidden"
          >
            <DialogTitle className="truncate pr-10">{title}</DialogTitle>
            {content}
          </DialogContent>
        </Dialog>
      ) : (
        <Drawer open={open} onOpenChange={setOpen} handleOnly>
          {children && <DrawerTrigger asChild>{children}</DrawerTrigger>}
          <DrawerContent
            aria-describedby={undefined}
            className="h-[calc(100dvh-2.5rem)] gap-3 px-4 pb-0"
          >
            <DrawerTitle className="shrink-0 truncate">{title}</DrawerTitle>
            {content}
          </DrawerContent>
        </Drawer>
      )}

      {activeUserEntry !== undefined && (
        <ExternalUserEntry
          openOverride={[userEntryOpen, setUserEntryOpen]}
          userEntry={activeUserEntry}
        />
      )}
    </>
  );
};

/** Lies over the one poster that is being added. */
const Working = () => (
  <div
    aria-hidden
    data-mode="dark"
    className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-poster bg-poster-chip"
  >
    <LoaderCircle className="size-6 animate-spin text-on-poster" />
  </div>
);

const AddLogContent = ({
  addAction,
  addingEntryId,
}: {
  addAction: (entryId: number) => void;
  addingEntryId: number | undefined;
}) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const { filters: queryCategories } = useMediaTypeFilters();
  const [queryTitle, setQueryTitle] = useState('');
  /** The posters from TMDB and Open Library that are being imported, by `externalKey`. */
  const [importing, setImporting] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  /** The editor of a poster you already have. It stays mounted once closed, so that it can leave. */
  const [editing, setEditing] = useState<{ entryId: number; open: boolean }>();

  const categories: string[] = mediaTypeFiltersToCategories(queryCategories);
  const [debouncedQueryTitle] = useDebounceValue(queryTitle, 500);

  const local = api.entries.search.useQuery({
    query: debouncedQueryTitle,
    limit: 8,
    categories,
  });

  const external = api.import.search.useQuery({
    query: debouncedQueryTitle,
    categories,
    take: 12,
    excludeExisting: true,
  });

  const startImport = (key: string) =>
    setImporting(keys => [...keys, key]);
  const stopImport = (key: string) =>
    setImporting(keys => keys.filter(k => k !== key));

  const importOptions = <Input,>(keyOf: (input: Input) => string) => ({
    onMutate: (input: Input) => startImport(keyOf(input)),
    onSettled: (_: unknown, __: unknown, input: Input) =>
      stopImport(keyOf(input)),
    onSuccess: (data: { entry: { id?: number } }) => {
      setAnnouncement('Imported.');
      addAction(data.entry.id!);
    },
    onError: (error: { message: string }) => {
      setAnnouncement('The import failed.');
      toast.error(error.message);
    },
  });

  const importBook = api.import.book.useMutation(
    importOptions((data: { olId: string }) => externalKey('Book', data.olId))
  );
  const importMovie = api.import.movie.useMutation(
    importOptions((data: { tmdbId: number }) =>
      externalKey('Movie', data.tmdbId)
    )
  );
  const importSeries = api.import.series.useMutation(
    importOptions((data: { tmdbId: number }) =>
      externalKey('Series', data.tmdbId)
    )
  );

  const localResults = local.data?.slice(0, isDesktop ? 8 : 6) ?? [];
  const externalResults = external.data ?? [];
  const searchesExternally = debouncedQueryTitle !== '';
  const nothingFound =
    local.isSuccess &&
    external.isSuccess &&
    localResults.length === 0 &&
    externalResults.length === 0;

  return (
    <>
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" />
        <Input
          type="search"
          aria-label="Search films, series and books"
          placeholder="Search films, series and books"
          className="pl-8.5"
          value={queryTitle}
          onChange={e => setQueryTitle(e.target.value)}
        />
      </div>

      <span role="status" className="sr-only">
        {announcement}
      </span>

      {/* The padding keeps focus rings and lifted posters from being cut off. */}
      <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-4 pt-1">
        {local.isError && (
          <Error title="Your search failed">{local.error.message}</Error>
        )}

        {nothingFound ? (
          <EmptyState
            title={categories.length === 0 ? 'Nothing matches' : 'Nothing found'}
          >
            {categories.length === 0
              ? 'Turn on a category to see results.'
              : searchesExternally
                ? 'Try the original title, or another spelling.'
                : 'Search for the title you want to log.'}
          </EmptyState>
        ) : (
          (local.isLoading || localResults.length > 0) && (
            <PosterGrid className="shrink-0">
              {local.isLoading && (
                <PosterSkeletons count={isDesktop ? 8 : 6} />
              )}
              {localResults.map(entry => {
                const inLibrary = entry.userEntries.length > 0;
                const adding = addingEntryId === entry.id;
                // One button for both, so that it keeps the focus when a poster turns into one you have.
                return (
                  <div key={entry.id} className="relative">
                    <UserEntryCard
                      entryTitle={getUserTitleFromEntry(entry)}
                      backgroundImage={entry.posterPath}
                      releaseDate={new Date(entry.releaseDate)}
                      category={entry.category}
                      rating={null}
                      aria-busy={adding}
                      aria-haspopup={inLibrary ? 'dialog' : undefined}
                      onClick={() => {
                        if (inLibrary) {
                          setEditing({ entryId: entry.id, open: true });
                        } else if (!adding) {
                          addAction(entry.id);
                        }
                      }}
                      topRight={inLibrary && <InLibrary />}
                    />
                    {adding && <Working />}
                  </div>
                );
              })}
            </PosterGrid>
          )
        )}

        {local.isSuccess && external.isError && localResults.length === 0 && (
          <p className="text-small text-fg-secondary">
            Nothing in Medialog matches.
          </p>
        )}

        {searchesExternally && !nothingFound && (
          <section className="flex flex-col gap-2">
            <h3>
              <SectionLabel>From TMDB and Open Library</SectionLabel>
            </h3>
            {external.isLoading && (
              <PosterGrid>
                <PosterSkeletons count={isDesktop ? 8 : 6} />
              </PosterGrid>
            )}
            {external.isError && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-card bg-overlay p-3 text-small text-fg-secondary"
              >
                <CircleAlert className="size-4 shrink-0" />
                TMDB and Open Library couldn’t be searched. Try again in a
                moment.
              </p>
            )}
            {external.isSuccess && externalResults.length === 0 && (
              <p className="text-small text-fg-secondary">
                Nothing more to import.
              </p>
            )}
            {externalResults.length > 0 && (
              <PosterGrid>
                {externalResults.map(result => {
                  const key = externalKey(result.category, result.foreignId);
                  const busy = importing.includes(key);
                  return (
                    <div key={key} className="relative">
                      <UserEntryCard
                        entryTitle={result.title}
                        backgroundImage={result.posterPath}
                        releaseDate={new Date(result.releaseDate)}
                        category={result.category as Category}
                        rating={null}
                        aria-busy={busy}
                        onClick={() => {
                          if (busy) return;
                          setAnnouncement(`Importing ${result.title}…`);
                          switch (result.category) {
                            case 'Series':
                              importSeries.mutate({
                                tmdbId: result.foreignId as number,
                              });
                              break;
                            case 'Movie':
                              importMovie.mutate({
                                tmdbId: result.foreignId as number,
                              });
                              break;
                            case 'Book':
                              importBook.mutate({
                                olId: result.foreignId as string,
                              });
                              break;
                          }
                        }}
                      />
                      {busy && <Working />}
                    </div>
                  );
                })}
              </PosterGrid>
            )}
          </section>
        )}
      </div>

      {editing && (
        <ContainedModifyUserEntry
          key={editing.entryId}
          id={{ entryId: editing.entryId }}
          open={editing.open}
          setOpen={open => setEditing({ ...editing, open })}
        />
      )}
    </>
  );
};

/** TMDB numbers its films and its series separately, so the number alone is not unique. */
const externalKey = (category: string, foreignId: string | number) =>
  `${category}-${foreignId}`;

export default AddLog;
