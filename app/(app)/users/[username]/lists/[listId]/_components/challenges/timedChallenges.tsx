import UserAvatar from '@/components/userAvatar';
import { validateSessionToken } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import { formatDay } from '@/lib/dates';
import prisma from '@/server/db';
import { personSelect } from '@/server/people';
import { Clock } from 'lucide-react';
import Link from 'next/link';
import CompletionProgress from '../progress';
import Widget from '../widget';
import TimedChallengeForm from './createTimedChallenge';

/** How far you and the people you follow are with a list, between two dates. */
const TimedChallenges = async ({ list }: { list: { id: number; userId: number; titles: number[] } }) => {
  const viewer = await validateSessionToken();
  if (!viewer) return null;

  const challenges = await prisma.userListChallengeTimed.findMany({ where: { listId: list.id }, orderBy: { to: 'desc' } });
  if (challenges.length === 0) return null;

  const from = new Date(Math.min(...challenges.map(c => c.from.getTime())));
  const to = new Date(Math.max(...challenges.map(c => c.to.getTime())));
  const completed = await prisma.userEntry.findMany({
    where: {
      AND: visibleTo(viewer),
      entryId: { in: list.titles },
      status: 'completed',
      watchedAt: { gte: from, lte: to },
      OR: [{ userId: viewer.id }, { user: { followers: { some: { userId: viewer.id, isFollowing: true } } } }],
    },
    select: { entryId: true, watchedAt: true, user: { select: personSelect } },
  });

  const now = new Date();
  return challenges.map(challenge => {
    const state = now < challenge.from ? 'Not started' : now > challenge.to ? 'Ended' : 'Running';
    const people = new Map<number, { user: (typeof completed)[number]['user']; titles: Set<number> }>();
    for (const { entryId, watchedAt, user } of completed) {
      if (watchedAt! < challenge.from || watchedAt! > challenge.to) continue;
      const known = people.get(user.id) ?? { user, titles: new Set() };
      people.set(user.id, { user, titles: known.titles.add(entryId) });
    }
    const others = [...people.values()].filter(p => p.user.id !== viewer.id).sort((a, b) => b.titles.size - a.titles.size);

    return (
      <Widget
        key={challenge.id}
        icon={Clock}
        name={challenge.name}
        state={state}
        action={viewer.id === list.userId && <TimedChallengeForm key={challenge.updatedAt.getTime()} listId={list.id} challenge={challenge} />}
      >
        <p className="text-small text-fg-secondary">
          Complete everything between{' '}
          <span className="whitespace-nowrap font-medium text-fg">{formatDay(challenge.from, viewer.timeZone)}</span> and{' '}
          <span className="whitespace-nowrap font-medium text-fg">{formatDay(challenge.to, viewer.timeZone)}</span>.
        </p>
        {state !== 'Not started' && list.titles.length > 0 && (
          <>
            <CompletionProgress done={people.get(viewer.id)?.titles.size ?? 0} total={list.titles.length} />
            {others.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {others.map(({ user, titles }) => (
                  <li key={user.id} className="flex items-center justify-between gap-2 text-small">
                    <Link href={`/@${user.username}`} className="flex min-w-0 items-center gap-1.5 rounded-tag font-medium hover:underline pointer-coarse:py-2">
                      <UserAvatar user={user} className="size-5 text-caption" />
                      <span className="truncate">{user.username}</span>
                    </Link>
                    <span className="tabular-nums text-fg-secondary">{titles.size} of {list.titles.length}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Widget>
    );
  });
};

export default TimedChallenges;
