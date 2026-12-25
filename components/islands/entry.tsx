import { getMinutesToHuman } from '@/lib/minutesToHuman';
import { AppRouter } from '@/server/api/root';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { SafeUser } from '@/server/auth/validateSession';
import { inferRouterOutputs } from '@trpc/server';
import { format } from 'date-fns';
import { ListPlus } from 'lucide-react';
import { ReactNode } from 'react';
import AddToList from '../addToList';
import { CategoryIcon, categoryNames } from '../categoryIcon';
import { Backdrop, Poster } from '../picture';
import SmallRating from '../smallRating';
import StyleHeader from '../styleHeader';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import CheckForUpdates from './entry/checkForUpdates';
import EditUserEntry from './entry/editUserEntry';

const EntryView = ({
  host,
  authUser,
  entryPage,
  addToListSuccess,
}: {
  host: 'client' | 'server';
  authUser?: SafeUser;
  entryPage: inferRouterOutputs<AppRouter>['entries']['getEntryPage'];
  addToListSuccess?: () => Promise<void>;
}) => {
  const { entry, ratings, reviews } = entryPage;
  const title = getUserTitleFromEntry(entry);

  return (
    <div>
      <div
        data-mode="dark"
        className="relative isolate flex h-55 items-end overflow-hidden bg-surface-1 lg:h-65"
      >
        <Backdrop entry={entry} sizes="1080px" />
        <div className="picture-shade flex w-full flex-col items-start gap-2 pb-4 pl-32 pr-4 pt-16 lg:pb-6 lg:pl-73 lg:pr-8">
          <Badge
            variant={
              (
                {
                  Movie: 'poster-movie',
                  Book: 'poster-book',
                  Series: 'poster-series',
                } as const
              )[entry.category]
            }
          >
            <CategoryIcon category={entry.category} />
            {categoryNames[entry.category]}
          </Badge>
          <h1 className="line-clamp-3 text-h3 font-semibold text-balance text-on-poster lg:text-h1">
            {title}{' '}
            <span className="font-normal tabular-nums text-on-poster-secondary">
              {entry.releaseDate.getUTCFullYear()}
            </span>
          </h1>
        </div>
      </div>

      <div className="grid gap-x-10 gap-y-6 px-4 pb-8 lg:grid-cols-[220px_1fr] lg:grid-rows-[auto_1fr] lg:px-8">
        <div className="relative -mt-14 flex items-end gap-4 lg:-mt-42 lg:flex-col lg:items-stretch">
          <Poster entry={entry} className="w-24 shadow-2 lg:w-full" />
          {authUser && (
            <div className="flex min-w-0 flex-1 gap-2">
              <EditUserEntry
                host={host}
                showAddAction={true}
                entryPage={entryPage}
              />
              <AddToList
                onSuccess={addToListSuccess}
                entryId={entry.id}
                userLists={entryPage.userListsByUser}
                userListsWithEntry={entryPage.userListsWithEntryByUser}
              >
                <Button size="icon" variant="outline">
                  <ListPlus />
                  <span className="sr-only">Add to list</span>
                </Button>
              </AddToList>
            </div>
          )}
        </div>

        <div className="flex max-w-170 flex-col gap-4 lg:row-span-2 lg:pt-6">
          {entry.tagline && (
            <p className="text-lead font-medium text-pretty">{entry.tagline}</p>
          )}
          {entry.overview && (
            <p className="text-lead text-pretty text-fg-secondary">
              {entry.overview}
            </p>
          )}
          {reviews.length > 0 && (
            <section className="mt-4 flex flex-col">
              <StyleHeader count={reviews.length}>Reviews</StyleHeader>
              {reviews.map(review => (
                <Review
                  key={review.id}
                  username={review.user.username}
                  rating={review.rating}
                  notes={review.notes}
                  title={title}
                />
              ))}
            </section>
          )}
        </div>

        <div className="flex flex-col gap-6">
          {Math.max(...ratings) > 0 && <Ratings ratings={ratings} />}
          <dl className="flex flex-col divide-y divide-line-faint border-y border-line-faint">
            <Fact name="Format">{entry.category}</Fact>
            {entry.length > 0 && (
              <Fact
                name={
                  { Series: 'Episodes', Movie: 'Runtime', Book: 'Pages' }[
                    entry.category
                  ]
                }
              >
                {entry.category === 'Movie'
                  ? getMinutesToHuman(entry.length)
                  : entry.length}
              </Fact>
            )}
            <Fact name="Released">
              {format(entry.releaseDate, 'MMM d, yyyy')}
            </Fact>
          </dl>
          {authUser && entry.category === 'Series' && (
            <CheckForUpdates entry={entry} />
          )}
        </div>
      </div>
    </div>
  );
};

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4 py-2">
    <dt className="text-small text-fg-secondary">{name}</dt>
    <dd className="text-right tabular-nums">{children}</dd>
  </div>
);

/** How everyone rated it: ten bars, from half a star to five. */
const Ratings = ({ ratings }: { ratings: number[] }) => {
  const highest = Math.max(...ratings);

  return (
    <div className="flex flex-col gap-1.5">
      <div
        role="img"
        aria-label={`Ratings, from lowest to highest: ${ratings.map(share => `${Math.round(share * 100)}%`).join(', ')}`}
        className="flex h-16 items-end gap-0.5"
      >
        {ratings.map((share, idx) => (
          <div
            key={idx}
            className="min-h-0.5 flex-1 rounded-t-tag bg-accent"
            style={{ height: `${(share / highest) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between text-caption tabular-nums text-fg-tertiary">
        <span>0</span>
        <span>5</span>
      </div>
    </div>
  );
};

const Review = ({
  username,
  rating,
  notes,
  title,
}: {
  username: string;
  rating: number | null;
  notes: string;
  title: string;
}) => {
  const [preview, endsWithSentence] = getReviewPreview(notes);

  return (
    <article className="flex flex-col gap-1 border-b border-line-faint py-3 last:border-b-0">
      <div className="flex items-center gap-2">
        <span className="font-medium">{username}</span>
        <SmallRating rating={rating} />
      </div>
      <p className="text-pretty text-fg-secondary">
        {preview}
        {notes.length > preview.length && (
          <>
            {!endsWithSentence && '…'}{' '}
            <Dialog>
              <DialogTrigger className="rounded-tag font-medium text-fg hover:underline">
                Read all
              </DialogTrigger>
              <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>
                    {username} on {title}
                  </DialogTitle>
                  <SmallRating rating={rating} />
                </DialogHeader>
                <p className="whitespace-pre-line text-pretty">{notes}</p>
              </DialogContent>
            </Dialog>
          </>
        )}
      </p>
    </article>
  );
};

// The second item in the array is if two periods was chosen
const getReviewPreview = (review: string): [string, boolean] => {
  const twoPeriods = review.split('.').slice(0, 2).join('.') + '.';
  const length128 = review.slice(0, 128);

  if (twoPeriods.length < 256) {
    return [twoPeriods, true];
  }
  return [length128, false];
};

export default EntryView;
