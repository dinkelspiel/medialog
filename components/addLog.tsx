'use client';

import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { CircleAlert, LoaderCircle, Search } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { useDebounceValue, useMediaQuery } from 'usehooks-ts';
import { mediaTypeFiltersToCategories } from '@/lib/mediaTypeFilters';
import EditorWindow from './editor/window';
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
import { useLibraryChanged } from './useLibraryChanged';
import { useMediaTypeFilters } from './useMediaTypeFilters';
import UserEntryCard from './userEntryCard';

const AddLog = ({
  children,
  controlled,
  override,
}: {
  /** The button that opens the window. */
  children?: ReactNode;
  /** Instead of `children`, for a button that disappears once something is logged. */
  controlled?: [open: boolean, setOpen: (open: boolean) => void];
  /** Instead of logging what is picked. */
  override?: {
    title: string;
    onPick: (entryId: number) => void;
  };
}) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const own = useState(false);
  const [open, setOpen] = controlled ?? own;
  /** The entry in the editor. It keeps it while the window closes. */
  const [editing, setEditing] = useState<{ entryId: number; open: boolean }>();
  const changed = useLibraryChanged();

  const addUserEntry = api.userEntry.create.useMutation({
    onSuccess: ({ message, userEntry }) => {
      toast.success(message);
      setEditing({ entryId: userEntry.entryId, open: true });
      changed();
    },
    onError: error => toast.error(`It wasn’t added: ${error.message}`),
  });

  const title = override?.title ?? 'Log media';
  const content = (
    <AddLogContent
      picking={!!override}
      onPick={entryId => {
        if (!override) return addUserEntry.mutate({ entryId });
        setOpen(false);
        override.onPick(entryId);
      }}
      onEdit={entryId => setEditing({ entryId, open: true })}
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

      {editing && (
        <EditorWindow
          key={editing.entryId}
          id={{ entryId: editing.entryId }}
          open={editing.open}
          setOpen={open => setEditing({ ...editing, open })}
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
  picking,
  onPick,
  onEdit,
  addingEntryId,
}: {
  /** Picking a title for something else: what is in the library can be picked too. */
  picking: boolean;
  onPick: (entryId: number) => void;
  onEdit: (entryId: number) => void;
  addingEntryId: number | undefined;
}) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [queryTitle, setQueryTitle] = useState('');
  /** The posters from TMDB and Open Library that are being imported, by `externalKey`. */
  const [importing, setImporting] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const { filters } = useMediaTypeFilters();
  const categories = mediaTypeFiltersToCategories(filters);
  const [debounced] = useDebounceValue(queryTitle, 300);
  const debouncedQueryTitle = debounced.trim();

  const local = api.entries.search.useQuery({
    query: debouncedQueryTitle,
    limit: 8,
    categories,
  });

  const searchesExternally = debouncedQueryTitle !== '';
  // Two questions, because one of the two is often slow and sometimes down.
  const ask = (source: 'tmdb' | 'books') => ({ source, query: debouncedQueryTitle || ' ', categories, take: 12 });
  const tmdb = api.import.search.useQuery(ask('tmdb'), {
    enabled: searchesExternally && categories.some(category => category !== 'Book'),
    retry: false,
  });
  const books = api.import.search.useQuery(ask('books'), {
    enabled: searchesExternally && categories.includes('Book'),
    retry: false,
  });
  const sources = [tmdb, books].filter(source => source.isEnabled);
  const isAsking = sources.some(source => source.isFetching && !source.data);
  const isUnavailable = sources.filter(source => source.isError);

  const startImport = (key: string) =>
    setImporting(keys => [...keys, key]);
  const stopImport = (key: string) =>
    setImporting(keys => keys.filter(k => k !== key));

  const importOptions = <Input,>(keyOf: (input: Input) => string) => ({
    onMutate: (input: Input) => startImport(keyOf(input)),
    onSettled: (_: unknown, __: unknown, input: Input) =>
      stopImport(keyOf(input)),
    onSuccess: (data: { entry: { id: number } }) => {
      setAnnouncement('Imported.');
      onPick(data.entry.id);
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
  // Three films or series, then a book, so that neither hides the other.
  const externalResults = searchesExternally ? mix(tmdb.data ?? [], books.data ?? []) : [];
  const nothingFound =
    local.isSuccess && !isAsking && isUnavailable.length === 0 && localResults.length === 0 && externalResults.length === 0;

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
                const { inLibrary } = entry;
                const adding = addingEntryId === entry.id;
                const edits = inLibrary && !picking;
                // One button for both, so that it keeps the focus when a poster turns into one you have.
                return (
                  <div key={entry.id} className="relative">
                    <UserEntryCard
                      entryTitle={getUserTitleFromEntry(entry)}
                      backgroundImage={entry.posterPath}
                      releaseDate={entry.releaseDate}
                      category={entry.category}
                      rating={null}
                      aria-busy={adding}
                      aria-haspopup={edits ? 'dialog' : undefined}
                      onClick={() => {
                        if (edits) onEdit(entry.id);
                        else if (!adding) onPick(entry.id);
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

        {searchesExternally && !nothingFound && (
          <section className="flex flex-col gap-2">
            <h3>
              <SectionLabel>From TMDB and Open Library</SectionLabel>
            </h3>
            {isUnavailable.map(source => (
              <p
                key={source.error?.message}
                role="status"
                className="flex items-start gap-2 rounded-card bg-overlay p-3 text-small text-fg-secondary"
              >
                <CircleAlert className="size-4 shrink-0" />
                {source.error?.message}
              </p>
            ))}
            {!isAsking && isUnavailable.length === 0 && externalResults.length === 0 && (
              <p className="text-small text-fg-secondary">
                Nothing more to import.
              </p>
            )}
            {(externalResults.length > 0 || isAsking) && (
              <PosterGrid>
                {externalResults.map(result => {
                  const key = externalKey(result.category, result.foreignId);
                  const busy = importing.includes(key);
                  return (
                    <div key={key} className="relative">
                      <UserEntryCard
                        entryTitle={result.author ? `${result.title}, ${result.author}` : result.title}
                        backgroundImage={result.posterPath}
                        releaseDate={result.year ? new Date(Date.UTC(result.year, 6, 1)) : new Date(0)}
                        category={result.category}
                        rating={null}
                        aria-busy={busy}
                        onClick={() => {
                          if (busy) return;
                          setAnnouncement(`Importing ${result.title}…`);
                          switch (result.category) {
                            case 'Series':
                              importSeries.mutate({
                                tmdbId: Number(result.foreignId),
                              });
                              break;
                            case 'Movie':
                              importMovie.mutate({
                                tmdbId: Number(result.foreignId),
                              });
                              break;
                            case 'Book':
                              importBook.mutate({
                                olId: result.foreignId,
                              });
                              break;
                          }
                        }}
                      />
                      {busy && <Working />}
                    </div>
                  );
                })}
                {isAsking && <PosterSkeletons count={isDesktop ? 4 : 3} />}
              </PosterGrid>
            )}
          </section>
        )}
      </div>

    </>
  );
};

/** TMDB numbers its films and its series separately, so the number alone is not unique. */
const externalKey = (category: string, foreignId: string | number) =>
  `${category}-${foreignId}`;

const mix = <T,>(first: T[], second: T[]): T[] => {
  const [a, b, mixed] = [[...first], [...second], [] as T[]];
  while (a.length || b.length) mixed.push(...a.splice(0, 3), ...b.splice(0, 1));
  return mixed;
};

export default AddLog;
