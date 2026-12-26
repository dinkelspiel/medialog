'use client';

import { useAuthUser, useZone } from '@/app/(app)/_components/AuthUserContext';
import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import { formatDay, releaseYear } from '@/lib/dates';
import { isOpen, progressText } from '@/lib/library';
import { getMinutesToHuman } from '@/lib/minutesToHuman';
import { cn } from '@/lib/utils';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { EntryPage } from '@/server/entryPage';
import { ListPlus, Lock, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { ReactNode } from 'react';
import AddToList from '../addToList';
import { CategoryIcon, categoryNames } from '../categoryIcon';
import { Backdrop, Poster } from '../picture';
import SmallRating from '../smallRating';
import { Answers } from '../social/likeButton';
import ReviewText from '../social/reviewText';
import { getStatusLabel, statuses } from '../status';
import StyleHeader from '../styleHeader';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import UserAvatar from '../userAvatar';
import CheckForUpdates from './checkForUpdates';
import OwnActions from './ownActions';

const typeVariant = { Movie: 'poster-movie', Book: 'poster-book', Series: 'poster-series' } as const;

/** Everything about a title: in its window, and on a page of its own. */
const EntryView = ({ page, className }: { page: EntryPage; className?: string }) => {
  const viewer = useAuthUser();
  const { entry, ratings, reviews, friends, siblings, cast, makers } = page;
  const midway = !!page.userEntry && isOpen(page.userEntry.status);

  return (
    <article className={className}>
      <div
        data-mode="dark"
        className="relative isolate flex h-55 items-end overflow-hidden bg-surface-1 lg:h-65"
      >
        <Backdrop entry={entry} sizes="1080px" />
        <div className="picture-shade flex w-full flex-col items-start gap-2 pb-4 pl-32 pr-4 pt-16 lg:pb-6 lg:pl-73 lg:pr-8">
          <Badge variant={typeVariant[entry.category]}>
            <CategoryIcon category={entry.category} />
            {categoryNames[entry.category]}
          </Badge>
          <h1 className="line-clamp-3 text-h3 font-semibold text-balance text-on-poster lg:text-h1">
            {entry.title}{' '}
            <span className="font-normal tabular-nums text-on-poster-secondary">
              {releaseYear(entry.releaseDate)}
            </span>
          </h1>
        </div>
      </div>

      <div className="grid gap-x-10 gap-y-6 px-4 pb-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:px-8">
        <div className="relative -mt-14 flex items-end gap-4 lg:-mt-42 lg:flex-col lg:items-stretch">
          <Poster entry={entry} className="w-24 shadow-2 lg:w-full" />
          <div className="flex min-w-0 flex-1 gap-2">
            {viewer ? (
              <>
                <OwnActions page={page} />
                <AddToList entryId={entry.id}>
                  <Button size="icon" variant="outline">
                    <ListPlus />
                    <span className="sr-only">Add to list</span>
                  </Button>
                </AddToList>
              </>
            ) : (
              <Button asChild className="flex-1">
                <Link href={`/auth/sign-up?redirect=${encodeURIComponent(`/entry/${entry.id}`)}`}>
                  Log it on Medialog
                </Link>
              </Button>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-8 lg:row-span-2 lg:pt-6">
          <div className="flex max-w-170 flex-col gap-4">
            {entry.tagline && (
              <p className="text-lead font-medium text-pretty">{entry.tagline}</p>
            )}
            {entry.overview && (
              <p className="text-lead text-pretty text-fg-secondary">{entry.overview}</p>
            )}
          </div>

          {friends.length > 0 && (
            <section className="flex flex-col gap-3">
              <StyleHeader count={friends.length}>People you follow</StyleHeader>
              <ul className="flex flex-wrap gap-2">
                {friends.map(friend => (
                  <Friend key={friend.id} friend={friend} entry={entry} />
                ))}
              </ul>
            </section>
          )}

          {reviews.length > 0 && (
            <section className="flex max-w-170 flex-col">
              <StyleHeader count={reviews.length}>Reviews</StyleHeader>
              {reviews.map(review => (
                <Review key={review.id} review={review} midway={midway && review.user.id !== viewer?.id} />
              ))}
            </section>
          )}

          {siblings.length > 1 && (
            <section className="flex flex-col gap-3">
              <StyleHeader count={siblings.length}>
                {entry.category === 'Series' ? 'Seasons' : page.collection?.name}
              </StyleHeader>
              <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 pt-1">
                {siblings.map(sibling => {
                  const title = getUserTitleFromEntry(sibling);
                  const status = sibling.status && statuses[sibling.status];
                  const isThis = sibling.id === entry.id;
                  return (
                    <EntryLink
                      key={sibling.id}
                      entryId={sibling.id}
                      title={title}
                      aria-current={isThis ? 'page' : undefined}
                      className="group flex w-24 shrink-0 flex-col gap-1.5 rounded-poster"
                    >
                      <span className={cn('relative rounded-poster', isThis && 'ring-2 ring-focus ring-offset-2 ring-offset-surface-2')}>
                        <Poster entry={sibling} sizes="96px" className="w-24" />
                        {status && (
                          <Badge variant="poster" className="absolute right-1 top-1 px-1" title={status.label}>
                            <status.icon />
                            <span className="sr-only">{status.label}</span>
                          </Badge>
                        )}
                      </span>
                      <span className="line-clamp-2 text-small font-medium text-fg-secondary group-hover:text-fg">
                        {sibling.season === null ? title : sibling.season === 0 ? 'Specials' : `Season ${sibling.season}`}
                      </span>
                    </EntryLink>
                  );
                })}
              </div>
            </section>
          )}

          {cast.length > 0 && (
            <section className="flex flex-col gap-3">
              <StyleHeader>Cast</StyleHeader>
              <ul className="grid gap-x-6 sm:grid-cols-2">
                {cast.map(one => (
                  <li key={one.id} className="flex items-baseline justify-between gap-4 border-b border-line-faint py-2">
                    <span className="font-medium">{one.name}</span>
                    <span className="min-w-0 truncate text-right text-small text-fg-secondary">{one.character}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {ratings.count > 0 && <Ratings ratings={ratings} />}
          <dl className="flex flex-col divide-y divide-line-faint border-y border-line-faint">
            {makers.map(({ job, names }) => (
              <Fact key={job} name={job === 'Original Music Composer' ? 'Music' : job}>{names.slice(0, 3).join(', ')}</Fact>
            ))}
            {entry.length > 0 && (
              <Fact name={{ Series: 'Episodes', Movie: 'Runtime', Book: 'Pages' }[entry.category]}>
                {entry.category === 'Movie' ? getMinutesToHuman(entry.length) : entry.length}
              </Fact>
            )}
            {releaseYear(entry.releaseDate) !== null && (
              <Fact name="Released">
                {entry.category === 'Book' ? releaseYear(entry.releaseDate) : formatDay(entry.releaseDate, 'UTC')}
              </Fact>
            )}
            {entry.originalTitle !== entry.title && <Fact name="Original title">{entry.originalTitle}</Fact>}
          </dl>
          {entry.genres.length > 0 && (
            <ul aria-label="Genres" className="flex flex-wrap gap-1.5">
              {entry.genres.map(genre => (
                <li key={genre.id}>
                  <Badge>{genre.name}</Badge>
                </li>
              ))}
            </ul>
          )}
          {viewer && entry.seriesTmdbId !== null && <CheckForUpdates tmdbId={entry.seriesTmdbId} />}
        </div>
      </div>
    </article>
  );
};

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 py-2">
    <dt className="shrink-0 text-small text-fg-secondary">{name}</dt>
    <dd className="text-right text-pretty tabular-nums wrap-anywhere">{children}</dd>
  </div>
);

/** Somebody you follow, and how far they are or what they thought. */
const Friend = ({ friend, entry }: { friend: EntryPage['friends'][number]; entry: EntryPage['entry'] }) => {
  const { icon: Icon, color } = statuses[friend.status];
  const open = isOpen(friend.status);
  return (
    <li>
      <Link
        href={`/@${friend.user.username}/log/${friend.id}`}
        className="flex items-center gap-2.5 rounded-card border bg-surface-2 py-2 pl-2 pr-3 hover:layer-overlay"
      >
        <UserAvatar user={friend.user} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{friend.user.username}</span>
          <span className="flex items-center gap-1.5 text-small text-fg-secondary">
            {friend.rating !== null ? (
              <SmallRating rating={friend.rating} />
            ) : (
              <>
                <Icon className={cn('size-3.5', color)} />
                {open && friend.progress > 0 ? progressText(friend.progress, entry) : getStatusLabel(friend.status, entry.category)}
              </>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
};

/** How people rated it: ten bars, from half a star to five. */
const Ratings = ({ ratings: { bars, count, average } }: { ratings: EntryPage['ratings'] }) => {
  const highest = Math.max(...bars);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-h4 font-semibold tabular-nums">{((average ?? 0) / 20).toFixed(1)}</span>
        <span className="text-small tabular-nums text-fg-secondary">
          {count} {count === 1 ? 'rating' : 'ratings'}
        </span>
      </div>
      <div
        role="img"
        aria-label={`Ratings from half a star to five: ${bars.join(', ')}`}
        className="flex h-16 items-end gap-0.5"
      >
        {bars.map((bar, idx) => (
          <div
            key={idx}
            className="min-h-0.5 flex-1 rounded-t-tag bg-accent"
            style={{ height: `${(bar / highest) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-caption tabular-nums text-fg-tertiary">
        <span>½</span>
        <span>5</span>
      </div>
    </div>
  );
};

const Review = ({ review, midway }: { review: EntryPage['reviews'][number]; midway: boolean }) => {
  const zone = useZone();
  return (
  <article className="flex flex-col gap-1.5 border-b border-line-faint py-3 last:border-b-0">
    <div className="flex items-center gap-2">
      <Link href={`/@${review.user.username}`} className="flex min-w-0 items-center gap-2 rounded-tag font-medium hover:underline">
        <UserAvatar user={review.user} className="size-6 text-caption" />
        <span className="truncate">{review.user.username}</span>
      </Link>
      <SmallRating rating={review.rating} />
      {review.visibility !== 'public' && (
        <span title={review.visibility === 'private' ? 'Only you see this' : 'For friends'}>
          {review.visibility === 'private' ? <Lock className="size-3.5 text-fg-tertiary" /> : <UsersRound className="size-3.5 text-fg-tertiary" />}
          <span className="sr-only">{review.visibility === 'private' ? 'Only you see this' : 'For friends'}</span>
        </span>
      )}
      <Link
        href={`/@${review.user.username}/log/${review.id}`}
        prefetch={false}
        className="ml-auto shrink-0 rounded-tag font-mono text-caption text-fg-tertiary hover:underline"
      >
        {formatDay(review.watchedAt ?? review.createdAt, zone)}
      </Link>
    </div>
    <ReviewText notes={review.notes} midway={midway} />
    <Answers log={review} username={review.user.username} />
  </article>
  );
};

export default EntryView;
