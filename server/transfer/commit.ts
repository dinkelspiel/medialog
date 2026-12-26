import { dayOf, noonOf } from '@/lib/days';
import type { Prisma } from '@/prisma/generated/client';
import type { UserEntryStatus, UserEntryVisibility } from '@/prisma/generated/enums';
import { inParallel } from '@/server/catalog/fetch';
import { importBook } from '@/server/catalog/openLibrary';
import { importMovie } from '@/server/catalog/tmdb';
import prisma from '@/server/db';
import logger from '@/server/logger';
import { TRPCError } from '@trpc/server';
import type { PreviewRow, Row, Target } from './rows';

/**
 * A history that is brought in. It isn't something done today, so it goes past server/library: no activity, no day in
 * the streak.
 *
 * An entry that an import made or filled has its import's moment as `updatedAt`, which every later change moves: that is
 * how undo knows what nobody has touched. Which ones it filled, and how they were, is in `Import.filled`.
 */
type Tx = Prisma.TransactionClient;
type Person = { id: number; timeZone: string | null };

/** The same lock as server/library takes, so that this waits for a tap elsewhere and the other way round. */
const forUser = <T>(userId: number, run: (tx: Tx) => Promise<T>, timeout = 20_000) =>
  prisma.$transaction(
    async tx => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
      return run(tx);
    },
    { timeout, maxWait: 10_000 }
  );

type Existing = {
  id: number; status: UserEntryStatus; watchedAt: Date | null; rating: number | null; notes: string; progress: number;
  visibility: UserEntryVisibility;
};

/**
 * What a row does to the times a title is in the library already: nothing, fill the empty plan to see it, or add one.
 * With a day, the same day is the same time; without one, the same status is. A plan is only added for a title that
 * isn't there at all, or it would come before what was really seen.
 */
export const decide = <T extends Existing>(existing: T[], row: { status: UserEntryStatus; day: string | null }, zone: string | null) => {
  if (row.status === 'planning') return existing.length ? ('skip' as const) : ('add' as const);
  const logged = existing.filter(e => e.status !== 'planning');
  const there = row.day
    ? logged.some(e => e.watchedAt && dayOf(e.watchedAt, zone) === row.day)
    : logged.some(e => e.status === row.status);
  if (there) return 'skip' as const;
  return existing.find(e => e.status === 'planning' && e.rating === null && !e.notes && e.progress === 0) ?? ('add' as const);
};

const keyOf = (target: Target) => `${target.category}:${target.foreignId}`;

/** What would happen to each row, in the order given, which is the order they are committed in. */
export const previewRows = async (user: Person, rows: PreviewRow[]) => {
  const ids = (category: Target['category']) => [...new Set(rows.filter(r => r.target.category === category).map(r => r.target.foreignId))];
  const entries = await prisma.entry.findMany({
    where: { OR: [{ category: 'Movie', foreignId: { in: ids('Movie') } }, { category: 'Book', foreignId: { in: ids('Book') } }] },
    select: { category: true, foreignId: true, userEntries: { where: { userId: user.id } } },
  });
  const library = new Map<string, Existing[]>(entries.map(e => [`${e.category}:${e.foreignId}`, e.userEntries]));

  return rows.map(row => {
    const key = keyOf(row.target);
    const existing = library.get(key) ?? [];
    const what = decide(existing, row, user.timeZone);
    if (what === 'skip') return 'present' as const;
    // The next row sees this one.
    const after: Existing = {
      id: 0, status: row.status, watchedAt: row.day ? noonOf(row.day, user.timeZone) : null,
      rating: null, notes: '', progress: row.status === 'completed' ? 1 : 0, visibility: 'public',
    };
    library.set(key, [...existing.filter(e => e !== what), after]);
    return what === 'add' ? ('new' as const) : ('fill' as const);
  });
};

export const startImport = async (userId: number, source: string) => {
  // Imports that never got an entry, after a day.
  await prisma.import.deleteMany({ where: { userId, entries: { none: {} }, createdAt: { lt: new Date(Date.now() - 86_400_000) } } });
  const { id } = await prisma.import.create({ data: { userId, source } });
  return { importId: id };
};

type Filled = { id: number; visibility: UserEntryVisibility; updatedAt: string; importId: number | null };
const filledBy = (run: { filled: Prisma.JsonValue }) => (run.filled ?? []) as Filled[];

const gone = () => new TRPCError({ code: 'NOT_FOUND', message: 'That import isn’t there any more' });

const strictness: Record<UserEntryVisibility, number> = { public: 0, friends: 1, private: 2 };
/** Filling a plan never shows it to more people than could see it. */
const stricter = (a: UserEntryVisibility, b: UserEntryVisibility) => (strictness[a] >= strictness[b] ? a : b);

export type Outcome = 'added' | 'filled' | 'skipped' | 'failed';

export const commitRows = async (user: Person, importId: number, visibility: UserEntryVisibility, rows: Row[]) => {
  if (!(await prisma.import.findFirst({ where: { id: importId, userId: user.id } }))) throw gone();

  // Titles first and outside the lock: they come from TMDB and Open Library, which take their time.
  const titles = await inParallel(rows, 3, async row => {
    try {
      const { entry } = await (row.target.category === 'Movie'
        ? importMovie(Number(row.target.foreignId))
        : importBook(row.target.foreignId));
      return entry;
    } catch (error) {
      logger.error(error);
      return null;
    }
  });

  const outcomes: Outcome[] = [];
  for (const [i, row] of rows.entries()) {
    const title = titles[i];
    if (!title) {
      outcomes.push('failed');
      continue;
    }
    try {
      outcomes.push(
        await forUser(user.id, async (tx): Promise<Outcome> => {
          const run = await tx.import.findFirst({ where: { id: importId, userId: user.id } });
          if (!run) throw gone();
          const existing = await tx.userEntry.findMany({ where: { userId: user.id, entryId: title.id } });
          const what = decide(existing, row, user.timeZone);
          if (what === 'skip') return 'skipped';

          const data = {
            status: row.status,
            rating: row.rating,
            notes: row.notes,
            watchedAt: row.day ? noonOf(row.day, user.timeZone) : null,
            progress: row.status === 'completed' ? title.length : 0,
            importId,
            updatedAt: run.createdAt,
          };
          if (what === 'add') {
            // Without a day it was some time before: not after what is being read or watched now.
            const earliest = Math.min(...existing.map(e => Math.min(e.createdAt.getTime(), e.watchedAt?.getTime() ?? Infinity)));
            const createdAt = !row.day && existing.length ? new Date(earliest - 1000) : run.createdAt;
            await tx.userEntry.create({ data: { ...data, visibility, userId: user.id, entryId: title.id, createdAt } });
            return 'added';
          }
          const filled = [...filledBy(run), { id: what.id, visibility: what.visibility, updatedAt: what.updatedAt.toISOString(), importId: what.importId }];
          await tx.import.update({ where: { id: run.id }, data: { filled } });
          await tx.userEntry.update({ where: { id: what.id }, data: { ...data, visibility: stricter(what.visibility, visibility) } });
          return 'filled';
        })
      );
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      logger.error(error);
      outcomes.push('failed');
    }
  }
  return outcomes;
};

export const listImports = async (userId: number) => {
  const imports = await prisma.import.findMany({
    where: { userId, entries: { some: {} } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { _count: { select: { entries: true } } },
  });
  return imports.map(i => ({ id: i.id, source: i.source, createdAt: i.createdAt, entries: i._count.entries }));
};

/** Takes back an import. What was changed, liked or commented on since stays, and is from then on the person's own. */
export const undoImport = (userId: number, importId: number) =>
  forUser(
    userId,
    async tx => {
      const run = await tx.import.findFirst({ where: { id: importId, userId } });
      if (!run) throw gone();
      const moment = run.createdAt.getTime();
      const entries = await tx.userEntry.findMany({
        where: { userId, importId },
        select: { id: true, createdAt: true, updatedAt: true, _count: { select: { likes: true, comments: true } } },
      });
      const untouched = entries.filter(e => e.updatedAt.getTime() === moment && !e._count.likes && !e._count.comments);
      const before = new Map(filledBy(run).map(f => [f.id, f]));
      const made = untouched.filter(e => !before.has(e.id));
      const filled = untouched.flatMap(e => before.get(e.id) ?? []);

      await tx.userEntry.deleteMany({ where: { userId, id: { in: made.map(e => e.id) } } });
      const imports = new Set((await tx.import.findMany({ where: { userId }, select: { id: true } })).map(i => i.id));
      for (const { id, visibility, updatedAt, importId: from } of filled) {
        await tx.userEntry.update({
          where: { id },
          data: {
            status: 'planning', progress: 0, rating: null, notes: '', watchedAt: null, startedAt: null,
            visibility, updatedAt: new Date(updatedAt),
            // The plan may itself have come from a file, which can then still be undone.
            importId: from !== null && imports.has(from) ? from : null,
          },
        });
      }
      await tx.import.delete({ where: { id: run.id } });
      return { removed: made.length, emptied: filled.length, kept: entries.length - untouched.length };
    },
    60_000
  );
