import { dayOf } from '@/lib/days';
import { currentEntry } from '@/lib/library';
import type { Prisma } from '@/prisma/generated/client';
import type { UserEntryStatus, UserEntryVisibility } from '@/prisma/generated/enums';
import prisma from '@/server/db';
import { pushStreak } from '@/server/streak';
import { getSetting } from '@/server/settings';
import { TRPCError } from '@trpc/server';

/**
 * Everything that changes what somebody logged goes through here: the editor, Continue, API v1, the embedded editor and
 * imports. Each call is one transaction that holds the person's row, so two quick taps come one after the other.
 */
type Tx = Prisma.TransactionClient;
const forUser = <T>(userId: number, run: (tx: Tx) => Promise<T>) =>
  prisma.$transaction(
    async tx => {
      await tx.$queryRaw`SELECT id FROM User WHERE id = ${userId} FOR UPDATE`;
      return run(tx);
    },
    { timeout: 20_000, maxWait: 10_000 }
  );

/** What the column can hold. */
const MAX_PROGRESS = 65535;
export const MAX_NOTES = 20_000;

export type EntryChanges = {
  status?: UserEntryStatus;
  progress?: number;
  /** 1 to 100, or null for none. */
  rating?: number | null;
  notes?: string;
  visibility?: UserEntryVisibility;
  watchedAt?: Date | null;
};

const missing = () => new TRPCError({ code: 'NOT_FOUND', message: 'It isn’t in your library any more' });

/** How many times the person had logged the title before this one: 0 for the first. */
const timesBefore = (tx: Tx, entry: { id: number; userId: number; entryId: number; createdAt: Date }) =>
  tx.userEntry.count({
    where: {
      userId: entry.userId,
      entryId: entry.entryId,
      OR: [{ createdAt: { lt: entry.createdAt } }, { createdAt: entry.createdAt, id: { lt: entry.id } }],
    },
  });

/**
 * Puts a title in someone's library, or finds it there. `again` begins another time of something they know: a film is
 * watched now, a series or a book begun.
 */
export const addToLibrary = (userId: number, entryId: number, { again = false } = {}) =>
  forUser(userId, async tx => {
    const entry = await tx.entry.findUnique({ where: { id: entryId }, select: { id: true, category: true, length: true } });
    if (!entry) throw new TRPCError({ code: 'NOT_FOUND', message: 'There is no such title' });

    const existing = await tx.userEntry.findMany({ where: { userId, entryId } });
    const current = currentEntry(existing);
    if (current && !again) return { id: current.id, created: false };
    // A second tap on "again" finds what the first one began.
    if (again && current && existing.length > 1 && Date.now() - current.createdAt.getTime() < 5000) return { id: current.id, created: false };

    const now = new Date();
    const visibility = current?.visibility ?? ((await getSetting(userId, 'defaultVisibility', tx)) as UserEntryVisibility);
    const seen = again && entry.category === 'Movie';
    const created = await tx.userEntry.create({
      data: {
        userId, entryId, visibility, notes: '',
        ...(again
          ? seen
            ? { status: 'completed', watchedAt: now, progress: entry.length }
            : { status: 'watching', startedAt: now, progress: 0 }
          : { progress: 0 }),
      },
    });
    if (again) {
      await tx.userActivity.create({
        data: {
          userId, entryId, userEntryId: created.id, type: 'statusUpdate',
          additionalData: `${created.status}|${await timesBefore(tx, created)}`,
        },
      });
      await pushStreak(tx, userId, now);
    }
    return { id: created.id, created: true };
  });

/** What an entry was before a change, to go back to. */
export type EntryBefore = {
  status: UserEntryStatus;
  progress: number;
  watchedAt: Date | null;
  startedAt: Date | null;
  activityIds: number[];
};

/**
 * Changes an entry of `userId`. What follows from what:
 * - progress up to the end finishes it, and finishing it fills the progress;
 * - progress on something planned, put aside or finished picks it up again;
 * - a date it was watched on means it was watched;
 * - what doesn't change does nothing: no new date, no activity, no day in the streak.
 */
export const changeEntry = (
  userId: number,
  userEntryId: number,
  changes: EntryChanges,
  /**
   * For API v1, which apps relied on before there were these rules: progress on something finished only moves the number,
   * and the day it was finished stays.
   */
  { fromApp = false } = {}
) =>
  forUser(userId, async tx => {
    const old = await tx.userEntry.findFirst({
      where: { id: userEntryId, userId },
      include: { entry: { select: { length: true } } },
    });
    if (!old) throw missing();
    const { length } = old.entry;
    const now = new Date();

    let { status, progress, watchedAt, startedAt } = old;
    if (changes.progress !== undefined) {
      const wanted = Math.min(Math.max(Math.trunc(changes.progress), 0), length > 0 ? length : MAX_PROGRESS);
      if (wanted !== progress) {
        progress = wanted;
        if (length > 0 && progress >= length) status = 'completed';
        else if (progress > 0 && !(fromApp && old.status === 'completed')) status = 'watching';
      }
    }
    if (changes.watchedAt && old.status !== 'dnf') status = 'completed';
    // Reaching the end finishes it, also for an app that says "watching" with every episode.
    const atTheEnd = changes.progress !== undefined && length > 0 && progress >= length;
    if (changes.status) status = changes.status;
    if (atTheEnd && status !== 'dnf') status = 'completed';

    const finished = status === 'completed' && old.status !== 'completed';
    if (finished && length > 0) progress = length;
    // Finishing sets the date once. Something that isn't finished any more has none.
    if (finished) watchedAt = now;
    else if (status !== old.status && old.status === 'completed' && !fromApp) watchedAt = null;
    if (changes.watchedAt !== undefined) watchedAt = changes.watchedAt;
    if (!startedAt && status === 'watching' && old.status !== 'completed') startedAt = now;
    if (startedAt && watchedAt && watchedAt < startedAt) startedAt = null;

    const rating = changes.rating === undefined ? old.rating : changes.rating || null;
    const notes = changes.notes === undefined ? old.notes : changes.notes.slice(0, MAX_NOTES);
    const visibility = changes.visibility ?? old.visibility;

    const next = { status, progress, watchedAt, startedAt, rating, notes, visibility };
    const changed = (Object.keys(next) as (keyof typeof next)[]).filter(
      key => (next[key] instanceof Date ? next[key].getTime() : next[key]) !== (old[key] instanceof Date ? (old[key] as Date).getTime() : old[key])
    );
    const before: EntryBefore = {
      status: old.status, progress: old.progress, watchedAt: old.watchedAt, startedAt: old.startedAt, activityIds: [],
    };
    if (changed.length === 0) return { changed: false, before };

    await tx.userEntry.update({
      where: { id: old.id },
      data: Object.fromEntries(changed.map(key => [key, next[key]])),
    });

    const log = async (data: Pick<Prisma.UserActivityUncheckedCreateInput, 'type' | 'additionalData' | 'progressFrom' | 'progressTo'>) => {
      const { id } = await tx.userActivity.create({
        data: { ...data, userId, entryId: old.entryId, userEntryId: old.id, createdAt: now },
      });
      before.activityIds.push(id);
    };
    const steps = progress !== old.progress ? { progressFrom: old.progress, progressTo: progress } : {};
    if (status !== old.status) {
      await log({ type: 'statusUpdate', additionalData: `${status}|${await timesBefore(tx, old)}`, ...steps });
    } else if (progress !== old.progress) {
      await log({ type: 'progressUpdate', additionalData: String(progress), ...steps });
    }

    const firstNote = !old.notes && !!notes;
    const firstRating = old.rating === null && rating !== null;
    if (firstNote || firstRating) {
      const [last, { timeZone }] = await Promise.all([
        tx.userActivity.findFirst({
          where: { userEntryId: old.id, type: { not: 'progressUpdate' } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
        tx.user.findUniqueOrThrow({ where: { id: userId }, select: { timeZone: true } }),
      ]);
      const isToday = !!last && dayOf(last.createdAt, timeZone) === dayOf(now, timeZone);
      const additionalData = String(await timesBefore(tx, old));
      const isReview = last?.type === 'reviewed' || last?.type === 'completeReview';
      if (isToday && last.type === 'statusUpdate' && last.additionalData.startsWith('completed')) {
        // Finishing something and saying what you thought of it, on one day, is one piece of news.
        await tx.userActivity.update({ where: { id: last.id }, data: { type: 'completeReview', additionalData } });
      } else if (!(isToday && isReview) && (firstNote || !isReview)) {
        // Written later, it is news of its own. A rating added to a review isn't.
        await log({ type: 'reviewed', additionalData });
      }
    }

    // Who may see it and which day it was are corrections, not something done today.
    if (changed.some(key => !['visibility', 'watchedAt', 'startedAt'].includes(key))) await pushStreak(tx, userId, now);
    return { changed: true, before };
  });

/** Takes back a change of status or progress, with what it told others. */
export const restoreEntry = (userId: number, userEntryId: number, before: EntryBefore) =>
  forUser(userId, async tx => {
    const { activityIds, ...fields } = before;
    const { count } = await tx.userEntry.updateMany({ where: { id: userEntryId, userId }, data: fields });
    if (count === 0) throw missing();
    await tx.userActivity.deleteMany({ where: { id: { in: activityIds }, userId, userEntryId } });
  });

/** Takes an entry out of the library, with its activity, likes and comments. Says whether another time is left. */
export const removeFromLibrary = (userId: number, userEntryId: number) =>
  forUser(userId, async tx => {
    const entry = await tx.userEntry.findFirst({ where: { id: userEntryId, userId } });
    if (!entry) throw missing();
    await tx.userEntry.delete({ where: { id: entry.id } });
    const others = await tx.userEntry.findMany({ where: { userId, entryId: entry.entryId } });
    // Activity from before December 2026 that couldn't be linked to an entry goes with the last one.
    if (others.length === 0) await tx.userActivity.deleteMany({ where: { userId, entryId: entry.entryId } });
    return { current: currentEntry(others) ?? null };
  });

/** The time that counts of a title somebody may have logged more than once. */
export const currentEntryOf = async (userId: number, entryId: number) =>
  currentEntry(await prisma.userEntry.findMany({ where: { userId, entryId } })) ?? null;
