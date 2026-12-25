import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import { Entry, UserActivity, UserEntryStatus } from '@/prisma/generated/browser';
import Image from 'next/image';
import { numberSuffix } from '@/lib/numberSuffix';
import { format } from 'date-fns';
import Link from 'next/link';
import SmallRating from './smallRating';
import { Skeleton } from './ui/skeleton';

const generateActivityInfo = (
  activity: UserActivity & { entry: Entry }
): string => {
  let text = '';
  switch (activity.type) {
    case 'statusUpdate':
      // eslint-disable-next-line no-case-declarations
      const rewatch = parseInt(activity.additionalData.split('|')[1]!);
      switch (activity.additionalData.split('|')[0] as UserEntryStatus) {
        case 'planning':
          {
            const verb = activity.entry.category === 'Book' ? 'read' : 'watch';
            if (rewatch === 0) {
              text = `Plans to ${verb}`;
            } else {
              text = `Plans to ${verb}, for the ${numberSuffix(rewatch)},`;
            }
          }
          break;
        case 'watching':
          {
            const verb =
              activity.entry.category === 'Book' ? 'reading' : 'watching';
            if (rewatch === 0) {
              text = `Started ${verb}`;
            } else {
              text = `Is for the ${numberSuffix(rewatch + 1)} time ${verb}`;
            }
          }
          break;
        case 'dnf':
          {
            const verb =
              activity.entry.category === 'Book' ? 'reread' : 'rewatch';
            if (rewatch === 0) {
              text = 'Did not finish';
            } else {
              text = `Did not finish their ${numberSuffix(rewatch)} ${verb}`;
            }
          }
          break;
        case 'paused':
          if (rewatch === 0) {
            text = `Paused ${activity.entry.category === 'Book' ? 'reading' : 'watching'}`;
          } else {
            text = `Paused their ${numberSuffix(rewatch)} ${activity.entry.category === 'Book' ? 'reread' : 'rewatch'}`;
          }
          break;
        case 'completed':
          if (rewatch === 0) {
            text = 'Completed';
          } else {
            text = `Completed their ${numberSuffix(rewatch)} ${activity.entry.category === 'Book' ? 'reread' : 'rewatch'}`;
          }
          break;
      }
      break;
    case 'reviewed':
      if (activity.additionalData.split('|')[0] == '0') {
        text = 'Reviewed';
      } else {
        text = `Reviewed their ${numberSuffix(parseInt(activity.additionalData.split('|')[0]!))} ${activity.entry.category === 'Book' ? 'reread' : 'rewatch'}`;
      }
      break;
    case 'rewatch':
      text = `Started their ${numberSuffix(parseInt(activity.additionalData))} ${activity.entry.category === 'Book' ? 'reread' : 'rewatch'}`;
      break;
    case 'completeReview':
      if (activity.additionalData.split('|')[0] == '0') {
        text = 'Completed and reviewed';
      } else {
        text = `Completed and reviewed their ${numberSuffix(parseInt(activity.additionalData.split('|')[0]!))} ${activity.entry.category === 'Book' ? 'reread' : 'rewatch'}`;
      }
      break;
  }
  return text;
};

/**
 * One line about something that happened to an entry. With `username` it names who did it, and the name and the title are
 * two links; without, the whole row opens the entry.
 */
const Activity = ({
  activity,
  title,
  username,
}: {
  activity: UserActivity & { entry: Entry };
  title: string;
  username?: string;
}) => {
  const info = generateActivityInfo(activity);
  const rating = parseInt(activity.additionalData.split('|')[1]!);
  const isReview =
    activity.type === 'reviewed' || activity.type === 'completeReview';
  const { entry } = activity;

  const row = (
    <div className="flex h-16 w-full items-center gap-3 px-2 hover:bg-overlay sm:h-14">
      <Image
        src={entry.posterPath}
        alt=""
        width={56}
        height={84}
        className="h-10.5 w-7 shrink-0 rounded-tag bg-overlay-strong object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-baseline sm:gap-[0.6ch]">
        <span className="truncate text-small text-fg-secondary sm:shrink-0 sm:text-body">
          {username && (
            <Link
              className="rounded-tag font-medium text-fg hover:underline"
              href={`/@${username}`}
            >
              {username}
            </Link>
          )}{' '}
          {username ? info.toLowerCase() : info}
        </span>
        <span className="flex min-w-0 items-baseline gap-[0.6ch]">
          {username ? (
            <EntryRedirect
              entryId={entry.id}
              entrySlug={entry.slug}
              className="min-w-0 truncate rounded-tag font-medium hover:underline"
            >
              {title}
            </EntryRedirect>
          ) : (
            <span className="truncate font-medium">{title}</span>
          )}
          <span className="shrink-0 tabular-nums text-fg-tertiary">
            {entry.releaseDate.getFullYear()}
          </span>
        </span>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
        {isReview && rating > 0 && (
          <SmallRating rating={rating} className="order-last sm:order-none" />
        )}
        <time
          dateTime={activity.createdAt.toISOString()}
          className="text-right font-mono text-caption text-fg-tertiary sm:w-24"
        >
          {format(activity.createdAt, 'MMM d, yyyy')}
        </time>
      </div>
    </div>
  );

  if (username) {
    return <div className="border-b border-line-faint last:border-b-0">{row}</div>;
  }

  return (
    <EntryRedirect
      entryId={entry.id}
      entrySlug={entry.slug}
      className="block w-full border-b border-line-faint -outline-offset-2 last:border-b-0"
    >
      {row}
    </EntryRedirect>
  );
};

/** While rows load. */
export const ActivitySkeletons = ({ count = 8 }: { count?: number }) => (
  <div>
    <span role="status" className="sr-only">
      Loading…
    </span>
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="flex h-16 items-center gap-3 px-2 sm:h-14">
        <Skeleton className="h-10.5 w-7 rounded-tag" />
        <Skeleton
          className="h-3.5"
          style={{ width: `${[46, 34, 52, 40][i % 4]}%` }}
        />
        <Skeleton className="ml-auto h-3 w-20" />
      </div>
    ))}
  </div>
);

export default Activity;
