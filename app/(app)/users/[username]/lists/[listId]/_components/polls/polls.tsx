import { Progress } from '@/components/ui/progress';
import prisma from '@/server/db';
import { UserList } from '@/prisma/generated/browser';
import { Vote } from 'lucide-react';
import Widget from '../widget';
import EditPoll from './editPoll';
import SubmitVote from './submitVote';
import { validateSessionToken } from '@/server/auth/validateSession';
import {
  getDefaultWhereForTranslations,
  getUserTitleFromEntry,
} from '@/server/api/routers/dashboard_';
import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';

const Polls = async ({ list }: { list: UserList }) => {
  const authUser = await validateSessionToken();
  const polls = await prisma.userListPoll.findMany({
    where: {
      listId: list.id,
    },
  });

  const authUserHasVoted: Record<number, boolean> = {};

  const totalVotes: Record<number, number> = {};
  const votes: Record<
    number,
    Record<
      string,
      {
        votes: number;
        entryId: number;
        entrySlug: string;
      }
    >
  > = {};

  for (const poll of polls) {
    const voteCounts = await prisma.userListPollVote.groupBy({
      by: ['entryId'],
      where: {
        pollId: poll.id,
      },
      _count: {
        entryId: true,
      },
    });
    votes[poll.id] = Object.fromEntries(
      await Promise.all(
        voteCounts.map(async count => {
          const entry = (await prisma.entry.findFirst({
            where: {
              id: count.entryId,
            },
            include: {
              translations: getDefaultWhereForTranslations(authUser),
            },
          }))!;

          totalVotes[poll.id] =
            (totalVotes[poll.id] ?? 0) + count._count.entryId;

          return [
            getUserTitleFromEntry(entry),
            {
              votes: count._count.entryId,
              entryId: entry.id,
              entrySlug: entry.slug,
            },
          ];
        })
      )
    );

    if (authUser) {
      authUserHasVoted[poll.id] = !!(await prisma.userListPollVote.findFirst({
        where: {
          pollId: poll.id,
          userId: authUser.id,
        },
      }));
    }
  }

  return polls.map(poll => {
    const now = new Date();
    const isBetween = now >= poll.from && now <= poll.to;
    const completed = poll.to < now;
    const before = now < poll.from;

    const millisecondsPerDay = 1000 * 60 * 60 * 24;

    const daysUntil = Math.ceil(
      (poll.from.getTime() - now.getTime()) / millisecondsPerDay
    );
    const daysLeft = Math.ceil(
      (poll.to.getTime() - now.getTime()) / millisecondsPerDay
    );

    const results = Object.entries(votes[poll.id]!)
      .sort((a, b) => b[1].votes - a[1].votes)
      .filter(e => e[1].votes > 0);

    return (
      <Widget
        key={poll.id}
        icon={Vote}
        name={poll.name}
        state={
          completed
            ? 'Voting has ended'
            : before
              ? `Starts in ${daysUntil}d`
              : `${daysLeft}d left`
        }
        action={
          authUser && authUser.id === list.userId && <EditPoll poll={poll} />
        }
      >
        {authUser && isBetween && (
          <SubmitVote poll={poll} hasVoted={authUserHasVoted[poll.id]!} />
        )}
        {results.length > 0 && (
          <ol className="flex flex-col gap-2">
            {results.map(([title, result], idx) => {
              const percent = Math.floor(
                (result.votes / totalVotes[poll.id]!) * 100
              );
              return (
                <li key={result.entryId} className="flex flex-col gap-1">
                  <div className="flex items-baseline gap-2 text-small">
                    <span className="tabular-nums text-fg-tertiary">
                      {idx + 1}
                    </span>
                    <EntryRedirect
                      entryId={result.entryId}
                      entrySlug={result.entrySlug}
                      className="min-w-0 rounded-tag font-medium hover:underline pointer-coarse:py-2"
                    >
                      {title}
                    </EntryRedirect>
                    <span className="ml-auto tabular-nums text-fg-secondary">
                      {percent}%
                    </span>
                  </div>
                  <Progress value={percent} aria-label={`Votes for ${title}`} />
                </li>
              );
            })}
          </ol>
        )}
        {before ? (
          <p className="text-small text-fg-secondary">
            Voting hasn’t opened yet.
          </p>
        ) : (
          !totalVotes[poll.id] && (
            <p className="text-small text-fg-secondary">No votes yet.</p>
          )
        )}
      </Widget>
    );
  });
};

export default Polls;
