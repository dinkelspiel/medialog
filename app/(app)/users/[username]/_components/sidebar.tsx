import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import { Poster } from '@/components/picture';
import SectionLabel from '@/components/sectionLabel';
import SmallRating from '@/components/smallRating';
import StyleHeader from '@/components/styleHeader';
import { Alert, AlertTitle } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { Entry, User, UserEntry, UserFollow } from '@/prisma/generated/browser';
import { Flame } from 'lucide-react';
import Link from 'next/link';
import { Diary } from './diary';
import GenreOverview from './genreOverview';
import { Lists } from './lists';
import { ServerEntryTitleForUser } from './serverUserEntryTitle';

/** The first few posters of a collection, overlapping. */
const PosterFan = ({ posters }: { posters: string[] }) => (
  <div aria-hidden className="flex">
    {posters.map((posterPath, idx) => (
      <Poster
        key={posterPath + idx}
        entry={{ posterPath }}
        sizes="80px"
        className="w-20 shadow-2 not-first:-ml-6"
      />
    ))}
  </div>
);

/** A link around a fan of posters. */
const fanLink = '-mx-2 flex flex-col gap-2 rounded-card p-2 hover:bg-overlay';

const Nothing = ({ children }: { children: string }) => (
  <p className="text-small text-fg-secondary">{children}</p>
);

export const ProfileSidebar = ({
  profileUser,
  ratings,
  totalRatings,
  className,
  diary,
  lists,
}: {
  profileUser: User & {
    userEntries: (UserEntry & { entry: Entry })[];
    followers: (UserFollow & { user: User })[];
    following: (UserFollow & { follow: User })[];
  };
  ratings: number[];
  totalRatings: number;
  className?: string;
  diary: Diary;
  lists: Lists;
}) => {
  const monthOrder = [
    'DEC',
    'NOV',
    'OCT',
    'SEP',
    'AUG',
    'JUL',
    'JUN',
    'MAY',
    'APR',
    'MAR',
    'FEB',
    'JAN',
  ];

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const planning = profileUser.userEntries.filter(e => e.status === 'planning');
  const watching = profileUser.userEntries.filter(e => e.status === 'watching');
  const tallest = Math.max(...ratings, 0);

  return (
    <div className={cn('flex min-w-0 flex-col gap-8', className)}>
      <section className="flex flex-col gap-3">
        <StyleHeader count={planning.length}>Watchlist</StyleHeader>
        {planning.length === 0 ? (
          <Nothing>Nothing planned yet.</Nothing>
        ) : (
          <Link className={fanLink} href={`/@${profileUser.username}/watchlist`}>
            <PosterFan
              posters={planning.slice(0, 4).map(e => e.entry.posterPath)}
            />
            <span className="text-small font-medium text-fg-secondary">
              Open watchlist
            </span>
          </Link>
        )}
      </section>

      {watching.length > 0 && (
        <section className="flex flex-col gap-3">
          <StyleHeader count={watching.length}>In progress</StyleHeader>
          <ul className="flex flex-col gap-2">
            {watching.map(entry => {
              const percent =
                entry.entry.length > 0
                  ? Math.min(100, (entry.progress / entry.entry.length) * 100)
                  : 0;
              return (
                <li className="flex flex-col gap-1.5" key={entry.id}>
                  <EntryRedirect
                    entryId={entry.entry.id}
                    entrySlug={entry.entry.slug}
                    className="w-fit max-w-full rounded-tag text-small font-medium hover:underline pointer-coarse:py-2"
                  >
                    <ServerEntryTitleForUser entryId={entry.entry.id} />
                  </EntryRedirect>
                  <Progress
                    value={percent}
                    aria-label={`Progress in ${entry.entry.originalTitle}`}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <StyleHeader count={totalRatings}>Ratings</StyleHeader>
        {totalRatings === 0 ? (
          <Nothing>No ratings yet.</Nothing>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div
              role="img"
              aria-label={`Share of each rating: ${ratings
                .map(
                  (share, idx) =>
                    `${(idx + 1) / 2} stars ${Math.round(share * 100)}%`
                )
                .join(', ')}`}
              className="flex h-20 items-end gap-0.5 border-b border-line-faint"
            >
              {ratings.map((share, idx) => (
                <div
                  key={idx}
                  title={`${(idx + 1) / 2} stars: ${Math.round(share * 100)}%`}
                  className="flex-1 rounded-t-[3px] bg-accent"
                  style={{ height: `${(share / tallest) * 100}%` }}
                />
              ))}
            </div>
            <div aria-hidden className="flex justify-between">
              <SmallRating rating={20} />
              <SmallRating rating={100} />
            </div>
          </div>
        )}
      </section>

      <GenreOverview profileUser={profileUser} />

      <section className="flex flex-col gap-3">
        <StyleHeader
          action={
            <span className="flex shrink-0 items-center gap-1 text-small tabular-nums text-fg-secondary">
              <Flame className="size-4" />
              {profileUser.dailyStreakLength} day streak
            </span>
          }
        >
          Diary
        </StyleHeader>
        {profileUser.dailyStreakLength != 0 &&
          !(
            profileUser.dailyStreakUpdated.getTime() > startOfDay.getTime()
          ) && (
            <Alert variant="warning" role="status">
              <Flame />
              <AlertTitle className="text-small">
                The daily streak hasn’t been updated today
              </AlertTitle>
            </Alert>
          )}
        {Object.keys(diary).length === 0 && (
          <Nothing>Nothing completed yet.</Nothing>
        )}
        {Object.keys(diary)
          .sort((a, b) => {
            const aMonth = a.split('-')[0]!;
            const aYear = Number(a.split('-')[1]!);

            const bMonth = b.split('-')[0]!;
            const bYear = Number(b.split('-')[1]!);

            if (aYear !== bYear) {
              return bYear - aYear;
            }

            return monthOrder.indexOf(aMonth) - monthOrder.indexOf(bMonth);
          })
          .map(month => (
            <div className="flex flex-col gap-1" key={month}>
              <SectionLabel>{month.replace('-', ' ')}</SectionLabel>
              <ul className="-mx-2">
                {diary[month]!.map((day, idx) => (
                  <li
                    key={month + day.entryId + idx}
                    className="border-b border-line-faint last:border-b-0"
                  >
                    <EntryRedirect
                      entryId={day.entryId}
                      entrySlug={day.entrySlug}
                      className="flex w-full items-baseline gap-2 px-2 py-1.5 text-small -outline-offset-2 hover:bg-overlay pointer-coarse:py-3"
                    >
                      <span className="w-5 shrink-0 font-mono text-caption text-fg-tertiary">
                        {day.day}
                      </span>
                      <span className="min-w-0 font-medium">{day.title}</span>
                    </EntryRedirect>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </section>

      <section className="flex flex-col gap-3">
        <StyleHeader count={lists.length}>Lists</StyleHeader>
        {lists.length === 0 && <Nothing>No lists yet.</Nothing>}
        <ul className="flex flex-col gap-2">
          {lists.map(list => (
            <li key={list.id}>
              <Link
                className={fanLink}
                href={`/@${profileUser.username}/lists/${list.id}`}
              >
                <PosterFan posters={list.posterUrls} />
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">
                    {list.name}
                  </span>
                  <span className="text-small tabular-nums text-fg-tertiary">
                    {list.mediaCount}
                    <span className="sr-only"> items</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
