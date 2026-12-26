import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import { hasPicture, Poster } from '@/components/picture';
import SectionLabel from '@/components/sectionLabel';
import SmallRating from '@/components/smallRating';
import StyleHeader from '@/components/styleHeader';
import { Progress } from '@/components/ui/progress';
import { progressText } from '@/lib/library';
import { cn } from '@/lib/utils';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { Profile } from '@/server/profile';
import { CalendarRange, ChevronRight, Flame } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';
import Genres from './genres';
import NewList from './newList';

/** The first few posters of a collection, overlapping. */
const PosterFan = ({ posters }: { posters: string[] }) => (
  <div aria-hidden className="flex">
    {posters.filter(hasPicture).map((posterPath, idx) => (
      <Poster key={posterPath + idx} entry={{ posterPath }} sizes="80px" className="w-20 shadow-2 not-first:-ml-6" />
    ))}
  </div>
);

/** A link around a fan of posters. */
const fanLink = '-mx-2 flex flex-col gap-2 rounded-card p-2 hover:bg-overlay';
const Nothing = ({ children }: { children: ReactNode }) => <p className="text-small text-fg-secondary">{children}</p>;

const month = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', year: 'numeric' });

export const ProfileSidebar = ({ profile, className }: { profile: Profile; className?: string }) => {
  const { user, own, streak, diary, planned, inProgress, ratings, lists, years } = profile;
  const tallest = Math.max(...ratings.bars);
  // The diary comes newest first, so each month is one run of days.
  const months: { name: string; days: typeof diary }[] = [];
  for (const entry of diary) {
    const name = month(entry.day);
    const last = months.at(-1);
    if (last?.name === name) last.days.push(entry);
    else months.push({ name, days: [entry] });
  }

  return (
    <div className={cn('flex min-w-0 flex-col gap-8', className)}>
      {years.length > 0 && (
        <nav aria-label="Years" className="flex flex-col gap-3">
          <StyleHeader>Year in review</StyleHeader>
          <ul className="flex flex-wrap gap-2">
            {years.slice(0, 8).map(year => (
              <li key={year}>
                <Link
                  href={`/@${user.username}/year/${year}`}
                  className="flex h-8.25 items-center gap-1.5 rounded-full border px-3 text-small font-medium tabular-nums hover:bg-overlay pointer-coarse:h-10"
                >
                  <CalendarRange className="size-4 text-fg-secondary" /> {year}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {inProgress.count > 0 && (
        <section className="flex flex-col gap-3">
          <StyleHeader count={inProgress.count}>In progress</StyleHeader>
          <ul className="flex flex-col gap-3">
            {inProgress.entries.map(({ id, entry, progress }) => {
              const title = getUserTitleFromEntry(entry);
              return (
                <li className="flex flex-col gap-1.5" key={id}>
                  <div className="flex items-baseline justify-between gap-3 text-small">
                    <EntryLink entryId={entry.id} title={title} className="min-w-0 truncate rounded-tag font-medium hover:underline pointer-coarse:py-2">
                      {title}
                    </EntryLink>
                    <span className="shrink-0 tabular-nums text-fg-secondary">
                      {progress > 0 ? progressText(progress, entry).replace(/^\w+ /, '') : 'Not begun'}
                    </span>
                  </div>
                  <Progress
                    value={entry.length > 0 ? Math.min(100, (progress / entry.length) * 100) : 0}
                    aria-label={`Progress in ${title}`}
                  />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <StyleHeader count={planned.count}>Watchlist</StyleHeader>
        {planned.count === 0 ? (
          <Nothing>Nothing planned yet.</Nothing>
        ) : (
          <Link className={fanLink} href={`/@${user.username}/watchlist`}>
            <PosterFan posters={planned.posters} />
            <span className="flex items-center gap-1 text-small font-medium text-fg-secondary">
              All of {own ? 'your' : 'their'} media <ChevronRight className="size-4" />
            </span>
          </Link>
        )}
      </section>

      {ratings.count > 0 && (
        <section className="flex flex-col gap-3">
          <StyleHeader count={ratings.count}>Ratings</StyleHeader>
          <div className="flex flex-col gap-1.5">
            <div
              role="img"
              aria-label={`How many of each rating: ${ratings.bars.map((count, idx) => `${(idx + 1) / 2} stars ${count}`).join(', ')}`}
              className="flex h-20 items-end gap-0.5 border-b border-line-faint"
            >
              {ratings.bars.map((count, idx) => (
                <div
                  key={idx}
                  title={`${(idx + 1) / 2} stars: ${count}`}
                  className="flex-1 rounded-t-[3px] bg-accent"
                  style={{ height: `${(count / tallest) * 100}%` }}
                />
              ))}
            </div>
            <div aria-hidden className="flex justify-between">
              <SmallRating rating={10} />
              <SmallRating rating={100} />
            </div>
          </div>
        </section>
      )}

      <Genres genres={profile.genres} />

      <section className="flex flex-col gap-3">
        <StyleHeader
          action={
            <span className="flex shrink-0 items-center gap-1 text-small tabular-nums text-fg-secondary" title={`Longest: ${streak.longest} days`}>
              <Flame className={cn('size-4', streak.length > 0 && 'text-accent-fg')} />
              {streak.length} day streak
            </span>
          }
        >
          Diary
        </StyleHeader>
        {own && streak.length > 0 && !streak.today && (
          <Nothing>Nothing logged today. The streak ends at midnight.</Nothing>
        )}
        {diary.length === 0 && <Nothing>Nothing completed yet.</Nothing>}
        {months.map(({ name, days }) => (
          <div className="flex flex-col gap-1" key={name}>
            <SectionLabel>{name}</SectionLabel>
            <ul className="-mx-2">
              {days.map(({ id, day, entry }) => {
                const title = getUserTitleFromEntry(entry);
                return (
                  <li key={id} className="border-b border-line-faint last:border-b-0">
                    <EntryLink
                      entryId={entry.id}
                      title={title}
                      className="flex w-full items-baseline gap-2 px-2 py-1.5 text-small -outline-offset-2 hover:bg-overlay pointer-coarse:py-3"
                    >
                      <span className="w-5 shrink-0 font-mono text-caption text-fg-tertiary">{Number(day.slice(8))}</span>
                      <span className="min-w-0 font-medium">{title}</span>
                    </EntryLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <StyleHeader count={lists.length} action={own && <NewList username={user.username} />}>Lists</StyleHeader>
        {lists.length === 0 && <Nothing>No lists yet.</Nothing>}
        <ul className="flex flex-col gap-2">
          {lists.map(list => (
            <li key={list.id}>
              <Link className={fanLink} href={`/@${user.username}/lists/${list.id}`}>
                <PosterFan posters={list.posters} />
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate font-medium">{list.name}</span>
                  <span className="text-small tabular-nums text-fg-tertiary">
                    {list.count}
                    <span className="sr-only"> titles</span>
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
