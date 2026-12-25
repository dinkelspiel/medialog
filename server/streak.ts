import { dayOf, daysBetween } from '@/lib/days';
import type { Prisma } from '@/prisma/generated/client';

export type StreakUser = {
  id: number;
  createdAt: Date;
  timeZone: string | null;
  dailyStreakUpdated: Date;
  dailyStreakLength: number;
  dailyStreakLongest: number;
  dailyStreakStarted: Date;
};

/** An account begins with both dates set to its first moment, without having logged anything. */
const neverLogged = (user: StreakUser) =>
  user.dailyStreakLength === 0 && Math.abs(user.dailyStreakUpdated.getTime() - user.createdAt.getTime()) < 5000;

/** Days in a row up to today, or up to yesterday while today can still be saved. Only reads. */
export const streakOf = (user: StreakUser, now = new Date()) => {
  const day = (date: Date) => dayOf(date, user.timeZone);
  const last = day(user.dailyStreakUpdated);
  const missed = daysBetween(last, day(now));
  if (neverLogged(user) || missed > 1) return { length: 0, today: false };
  return { length: daysBetween(day(user.dailyStreakStarted), last) + 1, today: missed <= 0 };
};

/** Counts today. The record only ever goes up. */
export const pushStreak = async (tx: Prisma.TransactionClient, userId: number, now = new Date()) => {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true, createdAt: true, timeZone: true, dailyStreakUpdated: true, dailyStreakLength: true,
      dailyStreakLongest: true, dailyStreakStarted: true,
    },
  });
  const { length, today } = streakOf(user, now);
  if (today && user.dailyStreakLength === length) return;
  const next = today ? length : length + 1;
  await tx.user.update({
    where: { id: userId },
    data: {
      dailyStreakStarted: length === 0 ? now : undefined,
      dailyStreakUpdated: now,
      dailyStreakLength: next,
      dailyStreakLongest: Math.max(user.dailyStreakLongest, next),
    },
  });
};
