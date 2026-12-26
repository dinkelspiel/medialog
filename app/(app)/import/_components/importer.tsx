'use client';

import EmptyState from '@/components/emptyState';
import CustomError from '@/components/error';
import StyleHeader from '@/components/styleHeader';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useLibraryChanged } from '@/components/useLibraryChanged';
import { cn } from '@/lib/utils';
import type { Candidate, Match, Row, Target, Title } from '@/server/transfer/rows';
import { api, RouterOutputs } from '@/trpc/react';
import { Download, FileUp } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { FileRow, Parsed, readUpload } from '../parse';
import EarlierImports, { count, sourceNames, UndoButton, undoneText } from './earlier';
import { Numbers, Unsures, Visibility, WhoSees } from './preview';

/** Small enough that the bar moves, and that a request which fails doesn't cost much. */
const MATCH_BATCH = { letterboxd: 8, goodreads: 4 };
const COMMIT_BATCH = 8;
const PREVIEW_FIELDS = (row: FileRow, target: Target) => ({ target, status: row.status, day: row.day });

type Preview = RouterOutputs['transfer']['preview'];
type Ready = FileRow & { target: Target };
type Review = {
  parsed: Parsed;
  matches: Map<string, Match>;
  /** What the person picked for a title that wasn't certain. */
  choices: Map<string, Candidate>;
  rows: Ready[];
  preview: Preview;
};
type Totals = { added: number; filled: number; skipped: number; leftOut: number };

type Stage =
  | { name: 'idle' }
  | { name: 'reading' }
  | { name: 'matching'; done: number; total: number }
  | ({ name: 'preview' } & Review)
  | { name: 'importing'; done: number; total: number }
  | { name: 'done'; importId: number; totals: Totals; failed: Ready[]; titles: Map<string, Title>; visibility: Visibility }
  | { name: 'undone'; text: string };

const targetOf = ({ category, foreignId }: Candidate): Target => ({ category, foreignId });

const resolve = (parsed: Parsed, matches: Map<string, Match>, choices: Map<string, Candidate>): Ready[] =>
  parsed.rows.flatMap(row => {
    const match = matches.get(row.key);
    const found = match?.status === 'found' ? match.match : choices.get(row.key);
    return found ? [{ ...row, target: targetOf(found) }] : [];
  });

const tooMany = (error: unknown) =>
  (error as { data?: { code?: string } } | null)?.data?.code === 'TOO_MANY_REQUESTS';
const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong. Try again in a moment.');

const Working = ({ label, done, total, children }: { label: string; done: number; total: number; children?: ReactNode }) => (
  <div className="flex flex-col gap-3 py-8">
    <div className="flex items-baseline justify-between gap-4">
      <p className="font-medium" role="status">
        {label}
      </p>
      <p className="font-mono text-small text-fg-tertiary tabular-nums">
        {done} of {total}
      </p>
    </div>
    <Progress value={total ? (done / total) * 100 : 0} aria-label={label} />
    {children}
  </div>
);

const DropArea = ({ onFiles, busy }: { onFiles: (files: File[]) => void; busy: boolean }) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-busy={busy}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={event => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={event => {
          event.preventDefault();
          setOver(false);
          onFiles([...event.dataTransfer.files]);
        }}
        className={cn(
          'flex w-full flex-col items-center gap-1 rounded-card border border-dashed border-line-strong px-4 py-10 text-center hover:bg-overlay active:bg-overlay-strong',
          over && 'bg-overlay-strong'
        )}
      >
        <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-accent-tint text-accent-fg">
          <FileUp className="size-5" />
        </span>
        <span className="font-medium">{busy ? 'Reading the file' : 'Drop your export here, or choose a file'}</span>
        <span className="text-small text-fg-secondary">Letterboxd’s ZIP or CSV files, or Goodreads’ CSV.</span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept=".zip,.csv,text/csv,application/zip"
        className="hidden"
        onChange={event => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          onFiles(files);
        }}
      />
    </>
  );
};

const Where = ({ name, path, href }: { name: string; path: string[]; href: string }) => (
  <div className="flex flex-col gap-0.5 border-b border-line-faint py-3 last:border-b-0 sm:flex-row sm:gap-4">
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="w-32 shrink-0 self-start rounded-tag font-medium underline-offset-4 hover:underline"
    >
      {name}
    </a>
    <p className="text-fg-secondary">{path.join(', then ')}.</p>
  </div>
);

const Importer = () => {
  const [stage, setStage] = useState<Stage>({ name: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [chosenVisibility, setVisibility] = useState<Visibility | null>(null);
  const [recounting, setRecounting] = useState(false);
  /** Goes up when the person cancels, so that what is still under way is dropped. */
  const run = useRef(0);
  const recount = useRef(0);
  const top = useRef<HTMLDivElement>(null);

  const { data: defaultVisibility } = api.settings.getDefaultVisibility.useQuery();
  const visibility = chosenVisibility ?? defaultVisibility ?? 'public';
  const match = api.transfer.match.useMutation();
  const preview = api.transfer.preview.useMutation();
  const start = api.transfer.start.useMutation();
  const commit = api.transfer.commit.useMutation();
  const utils = api.useUtils();
  const libraryChanged = useLibraryChanged();

  const importing = stage.name === 'importing';
  useEffect(() => {
    if (!importing) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [importing]);

  // Each step replaces the last: bring its start into view.
  useEffect(() => {
    if (stage.name === 'preview' || stage.name === 'done') top.current?.focus();
  }, [stage.name]);

  const reset = () => {
    run.current++;
    setError(null);
    setStage({ name: 'idle' });
  };

  /** A request that fails is sent once more: matching writes nothing, and committing twice makes no doubles. */
  const twice = async <T,>(send: () => Promise<T>): Promise<T> => {
    try {
      return await send();
    } catch (error) {
      if (tooMany(error)) throw error;
      return send();
    }
  };

  const lookUp = async (parsed: Parsed, earlier?: Review) => {
    const id = ++run.current;
    const matches = new Map(earlier?.matches);
    const titles = parsed.titles.filter(t => (matches.get(t.key)?.status ?? 'unreachable') === 'unreachable');
    const size = MATCH_BATCH[parsed.source];
    for (let i = 0; i < titles.length; i += size) {
      setStage({ name: 'matching', done: i, total: titles.length });
      const batch = titles.slice(i, i + size);
      try {
        for (const found of await twice(() => match.mutateAsync({ titles: batch }))) matches.set(found.key, found);
      } catch (error) {
        if (tooMany(error)) throw error;
        for (const title of batch) matches.set(title.key, { key: title.key, status: 'unreachable' });
      }
      if (run.current !== id) return;
    }
    const choices = earlier?.choices ?? new Map<string, Candidate>();
    const rows = resolve(parsed, matches, choices);
    const result = await preview.mutateAsync({ rows: rows.map(r => PREVIEW_FIELDS(r, r.target)) });
    if (run.current === id) setStage({ name: 'preview', parsed, matches, choices, rows, preview: result });
  };

  const fail = (error: unknown) => {
    setError(messageOf(error));
    setStage({ name: 'idle' });
  };

  const read = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    setStage({ name: 'reading' });
    try {
      await lookUp(await readUpload(files));
    } catch (error) {
      fail(error);
    }
  };

  const choose = async (review: Review, key: string, candidate: Candidate | null) => {
    const choices = new Map(review.choices);
    if (candidate) choices.set(key, candidate);
    else choices.delete(key);
    const rows = resolve(review.parsed, review.matches, choices);
    const id = ++recount.current;
    const current = run.current;
    setRecounting(true);
    setStage({ name: 'preview', ...review, choices });
    try {
      const result = await preview.mutateAsync({ rows: rows.map(r => PREVIEW_FIELDS(r, r.target)) });
      if (recount.current !== id || run.current !== current) return;
      setStage({ name: 'preview', ...review, choices, rows, preview: result });
    } catch (error) {
      setError(messageOf(error));
    }
    if (recount.current === id) setRecounting(false);
  };

  /** Sends the rows in batches. One that fails is counted and the rest goes on. */
  const send = async (importId: number, rows: Ready[], who: Visibility, totals: Totals, titles: Map<string, Title>) => {
    const failed: Ready[] = [];
    for (let i = 0; i < rows.length; i += COMMIT_BATCH) {
      setStage({ name: 'importing', done: i, total: rows.length });
      const batch = rows.slice(i, i + COMMIT_BATCH);
      const payload: Row[] = batch.map(({ target, status, day, rating, notes }) => ({ target, status, day, rating, notes }));
      try {
        const outcomes = await twice(() => commit.mutateAsync({ importId, visibility: who, rows: payload }));
        outcomes.forEach((outcome, n) => {
          if (outcome === 'failed') failed.push(batch[n]!);
          else totals[outcome]++;
        });
      } catch (error) {
        failed.push(...batch);
        // Nothing after this would go through either.
        if (tooMany(error)) {
          setError(messageOf(error));
          failed.push(...rows.slice(i + COMMIT_BATCH));
          break;
        }
      }
    }
    void utils.transfer.imports.invalidate();
    libraryChanged();
    setStage({ name: 'done', importId, totals, failed, titles, visibility: who });
  };

  const bringIn = async (review: Review) => {
    setError(null);
    const rows = review.rows.filter((_, i) => review.preview[i] !== 'present');
    const titles = new Map(review.parsed.titles.map(t => [t.key, t]));
    const left = review.parsed.titles.filter(
      t => review.matches.get(t.key)?.status !== 'found' && !review.choices.has(t.key)
    ).length;
    try {
      const { importId } = await start.mutateAsync({ source: review.parsed.source });
      await send(importId, rows, visibility, { added: 0, filled: 0, skipped: review.rows.length - rows.length, leftOut: left }, titles);
    } catch (error) {
      setError(messageOf(error));
    }
  };

  const content = () => {
    switch (stage.name) {
      case 'idle':
      case 'reading':
        return (
          <>
            <section className="flex flex-col gap-4">
              <div>
                <StyleHeader>Bring your history</StyleHeader>
                <p className="mt-1 text-fg-secondary">
                  Ratings, dates and reviews from Letterboxd or Goodreads. You see what will happen before anything is
                  added, and it can be undone.
                </p>
              </div>
              <DropArea onFiles={read} busy={stage.name === 'reading'} />
              <div className="flex flex-col">
                <Where name="Letterboxd" href="https://letterboxd.com/settings/data/" path={['Settings', 'Data', 'Export your data']} />
                <Where name="Goodreads" href="https://www.goodreads.com/review/import" path={['My Books', 'Import and export', 'Export library']} />
              </div>
            </section>
            <EarlierImports />
            <section className="flex flex-col gap-3">
              <div>
                <StyleHeader>Take it with you</StyleHeader>
                <p className="mt-1 text-fg-secondary">
                  Everything you have logged. CSV opens in a spreadsheet; JSON also has your lists, who you follow and your
                  comments.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['csv', 'json'] as const).map(format => (
                  <Button key={format} asChild variant="outline">
                    <a href={`/api/export?format=${format}`} download>
                      <Download /> Download {format.toUpperCase()}
                    </a>
                  </Button>
                ))}
              </div>
            </section>
          </>
        );
      case 'matching':
        return (
          <Working label="Looking up your titles" done={stage.done} total={stage.total}>
            <Button variant="outline" size="sm" className="self-start" onClick={reset}>
              Cancel
            </Button>
          </Working>
        );
      case 'importing':
        return (
          <Working label="Importing" done={stage.done} total={stage.total}>
            <p className="text-small text-fg-secondary">Leave this page open until it is done.</p>
          </Working>
        );
      case 'preview': {
        const { parsed, matches, choices } = stage;
        const books = parsed.source === 'goodreads';
        const unsure = parsed.titles.flatMap(title => {
          const found = matches.get(title.key);
          return found?.status === 'notFound' ? [{ title, match: found }] : [];
        });
        const unreachable = [...matches.values()].filter(m => m.status === 'unreachable').length;
        const present = stage.preview.filter(p => p === 'present').length;
        const fresh = stage.preview.length - present;
        const filled = stage.preview.filter(p => p === 'fill').length;
        const unfound = unsure.filter(u => !choices.has(u.title.key)).length + unreachable;
        if (!fresh && !unsure.length && !unreachable) {
          return (
            <EmptyState
              title="Nothing new in it"
              action={
                <Button variant="outline" onClick={reset}>
                  Choose another file
                </Button>
              }
            >
              {present === 1 ? 'The one entry in the file is' : `All ${present} entries in the file are`} in your library already.
            </EmptyState>
          );
        }
        return (
          <>
            <section className="flex flex-col gap-4">
              <StyleHeader>Before you import from {sourceNames[parsed.source]}</StyleHeader>
              <Numbers
                values={[
                  [books ? 'Books in the file' : 'Films in the file', parsed.titles.length],
                  ['Entries to import', fresh],
                  ['Already in your library', present],
                  ['Titles left out', unfound],
                ]}
              />
              {filled > 0 && (
                <p className="text-small text-fg-secondary">
                  {count(filled, 'entry', 'entries')} of those to import {filled === 1 ? 'fills a title' : 'fill titles'} you
                  had planned.
                </p>
              )}
              {unreachable > 0 && (
                <CustomError title={`${count(unreachable, 'title')} couldn’t be looked up`}>
                  {books ? 'Open Library' : 'TMDB'} didn’t answer.{' '}
                  <Button variant="link" onClick={() => lookUp(parsed, stage).catch(fail)}>
                    Try them again
                  </Button>
                </CustomError>
              )}
            </section>
            <Unsures items={unsure} choices={choices} onChoose={(key, candidate) => choose(stage, key, candidate)} />
            {fresh > 0 && <WhoSees value={visibility} onChange={setVisibility} />}
            <div className="sticky bottom-14 -mx-4 flex gap-2 border-t border-line-faint bg-surface-1 px-4 py-3 lg:bottom-0 lg:mx-0 lg:px-0">
              <SubmitButton
                className="w-auto"
                isPending={start.isPending}
                disabled={!fresh || recounting}
                onClick={() => bringIn(stage)}
              >
                {fresh ? `Import ${count(fresh, 'entry', 'entries')}` : 'Nothing new to import'}
              </SubmitButton>
              <Button variant="ghost" onClick={reset}>
                Cancel
              </Button>
            </div>
          </>
        );
      }
      case 'done': {
        const { totals, failed, importId, titles } = stage;
        const names = [...new Set(failed.map(row => titles.get(row.key)?.title ?? row.key))];
        const added = totals.added + totals.filled;
        return (
          <section className="flex flex-col gap-4">
            <StyleHeader>{added ? `${count(added, 'entry', 'entries')} imported` : 'Nothing was imported'}</StyleHeader>
            <Numbers
              values={[
                ['Added', totals.added],
                ['Filled in', totals.filled],
                ['Already there', totals.skipped],
                ['Titles left out', totals.leftOut],
              ]}
            />
            {failed.length > 0 && (
              <CustomError title={`${count(failed.length, 'entry', 'entries')} failed`}>
                <span className="break-words">
                  {names.slice(0, 8).join(', ')}
                  {names.length > 8 && ` and ${names.length - 8} more`}.
                </span>{' '}
                <Button
                  variant="link"
                  onClick={() => {
                    setError(null);
                    void send(importId, failed, stage.visibility, { ...totals }, titles);
                  }}
                >
                  Try them again
                </Button>
              </CustomError>
            )}
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/dashboard">See your library</Link>
              </Button>
              {added > 0 && (
                <UndoButton
                  importId={importId}
                  label="Undo this import"
                  variant="outline"
                  onUndone={result => setStage({ name: 'undone', text: undoneText(result) })}
                />
              )}
              <Button variant="ghost" onClick={reset}>
                Import another file
              </Button>
            </div>
          </section>
        );
      }
      case 'undone':
        return (
          <section className="flex flex-col gap-3">
            <StyleHeader>Import undone</StyleHeader>
            <p className="text-fg-secondary" role="status">
              {stage.text}
            </p>
            <Button variant="outline" className="self-start" onClick={reset}>
              Import another file
            </Button>
          </section>
        );
    }
  };

  return (
    <div
      ref={top}
      tabIndex={-1}
      className="mx-auto flex w-full max-w-170 scroll-mt-28 flex-col gap-8 p-4 outline-none lg:p-6"
      // A file dropped beside the area would otherwise replace the page with its text.
      onDragOver={event => event.preventDefault()}
      onDrop={event => event.preventDefault()}
    >
      {error && <CustomError title="That didn’t work">{error}</CustomError>}
      {content()}
    </div>
  );
};

export default Importer;
