import {
  UserList,
  UserListEntry,
} from '@/prisma/generated/browser';
import { validateSessionToken } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { format } from 'date-fns';
import { Clock, UserRound } from 'lucide-react';
import Link from 'next/link';
import CompletionProgress from '../progress';
import Widget from '../widget';
import EditTimedChallenge from './editTimedChallenge';

const TimedChallenges = async ({
  userEntries,
  list,
}: {
  userEntries: {
    id: number;
    entryId: number;
    watchedAt: Date | null;
  }[];
  list: UserList & { entries: UserListEntry[] };
}) => {
  const authUser = await validateSessionToken();
  if (!authUser) return;

  const timedChallenges = await prisma.userListChallengeTimed.findMany({
    where: {
      listId: list.id,
    },
  });

  const followerProgress: Record<
    number,
    {
      username: string;
      userEntries: {
        id: number;
      }[];
    }[]
  > = {};

  for (const challenge of timedChallenges) {
    if (!authUser) continue;
    const users = await prisma.user.findMany({
      where: {
        OR: [
          {
            followers: {
              some: {
                userId: authUser.id,
                isFollowing: true,
              },
            },
          },
          {
            id: authUser.id,
          },
        ],
      },
      select: {
        username: true,
        userEntries: {
          select: {
            id: true,
          },
          where: {
            entry: {
              userListEntries: {
                some: {
                  listId: list?.id,
                },
              },
            },
            status: 'completed',
            AND: [
              visibleTo(authUser),
              {
                watchedAt: {
                  gt: challenge.from,
                },
              },
              {
                watchedAt: {
                  lt: challenge.to,
                },
              },
            ],
          },
        },
      },
    });
    followerProgress[challenge.id] = users;
  }

  return timedChallenges.map(challenge => {
    const now = new Date();
    const isBetween = now >= challenge.from && now <= challenge.to;
    const completed = challenge.to < now;

    const completedBetweenDates = userEntries
      .filter(e => userEntries.find(f => f.entryId === e.entryId)!.id === e.id)
      .filter(e => !!e.watchedAt)
      .filter(
        e => e.watchedAt! > challenge.from && e.watchedAt! < challenge.to
      );

    const percentOfList = (count: number) =>
      list.entries.length > 0
        ? Math.floor((count / list.entries.length) * 100)
        : 0;

    return (
      <Widget
        key={challenge.id}
        icon={Clock}
        name={challenge.name}
        state={completed ? 'Ended' : isBetween ? 'Running' : 'Not started'}
        action={
          authUser.id === list.userId && (
            <EditTimedChallenge challenge={challenge} />
          )
        }
      >
        <p className="text-small text-fg-secondary">
          Complete everything between{' '}
          <span className="whitespace-nowrap font-medium text-fg">
            {format(challenge.from, 'MMM d, yyyy')}
          </span>{' '}
          and{' '}
          <span className="whitespace-nowrap font-medium text-fg">
            {format(challenge.to, 'MMM d, yyyy')}
          </span>
          .
        </p>
        {isBetween && (
          <>
            <CompletionProgress
              done={completedBetweenDates.length}
              total={list.entries.length}
            />
            <ul className="flex flex-col gap-1">
              {followerProgress[challenge.id]!.sort(
                (a, b) => b.userEntries.length - a.userEntries.length
              )
                .filter(e => e.userEntries.length > 0)
                .map(user => (
                  <li
                    key={user.username}
                    className="flex justify-between gap-2 text-small"
                  >
                    <Link
                      href={`/@${user.username}`}
                      className="flex min-w-0 items-center gap-1.5 rounded-tag font-medium hover:underline pointer-coarse:py-2"
                    >
                      {user.username === authUser.username && (
                        <UserRound className="size-3.5 shrink-0 text-fg-tertiary" />
                      )}
                      <span className="truncate">{user.username}</span>
                    </Link>
                    <span className="tabular-nums text-fg-secondary">
                      {percentOfList(user.userEntries.length)}%
                    </span>
                  </li>
                ))}
            </ul>
          </>
        )}
      </Widget>
    );
  });
};

export default TimedChallenges;
