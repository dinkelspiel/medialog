import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import SmallRating from '@/components/smallRating';
import StyleHeader from '@/components/styleHeader';
import SectionLabel from '@/components/sectionLabel';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { Year } from '@/server/year';
import Link from 'next/link';
import { Card, Fact } from './titles';
import { amount, shortDay, stars } from './words';

const five = 'grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3';

export const Best = ({ best }: { best: Year['best'] }) => {
  if (best.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Best rated</StyleHeader>
      {/* Three to a row on a phone, five from there: the first of five is larger there, so no row has a hole. */}
      <ol className={best.length === 5 ? 'grid grid-cols-6 gap-2 sm:grid-cols-5 sm:gap-3' : five}>
        {best.map(({ id, entry, rating }) => (
          <li key={id} className={best.length === 5 ? 'col-span-2 flex flex-col gap-1.5 max-sm:nth-[-n+2]:col-span-3 sm:col-span-1' : 'flex flex-col gap-1.5'}>
            <Card entry={entry} rating={rating} />
            <SmallRating rating={rating} className="self-center" />
          </li>
        ))}
      </ol>
    </section>
  );
};

export const FirstAndLast = ({ first, last }: { first: Year['first']; last: Year['last'] }) => {
  if (!first || !last) return null;
  return (
    <section className="grid gap-6 sm:grid-cols-2">
      <h2 className="sr-only">First and last</h2>
      <Fact label="The first of the year" entry={first.entry}>{shortDay(first.day)}</Fact>
      <Fact label="The last of the year" entry={last.entry}>{shortDay(last.day)}</Fact>
    </section>
  );
};

export const Longest = ({ longest }: { longest: Year['longest'] }) => {
  const { film, book } = longest;
  if (!film && !book) return null;
  return (
    <section className="grid gap-6 sm:grid-cols-2">
      <h2 className="sr-only">Longest</h2>
      {film && (
        <Fact label="The longest film" entry={film.entry}>
          {film.entry.length >= 60 && `${Math.floor(film.entry.length / 60)} h `}
          {film.entry.length % 60} min
        </Fact>
      )}
      {book && <Fact label="The longest book" entry={book.entry}>{amount(book.entry.length, 'page', 'pages')}</Fact>}
    </section>
  );
};

export const People = ({ year }: { year: Year }) => {
  const groups = [
    { label: 'Directors', people: year.directors },
    { label: 'Authors', people: year.authors },
    { label: 'Actors', people: year.actors },
  ].filter(group => group.people.length > 0);
  if (groups.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Seen most</StyleHeader>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
        {groups.map(({ label, people }) => (
          <div key={label} className="flex min-w-0 flex-col gap-1">
            <SectionLabel>{label}</SectionLabel>
            <ul>
              {people.map(person => (
                <li key={person.id} className="flex items-baseline justify-between gap-3 border-b border-line-faint py-1.5 last:border-b-0">
                  <span className="min-w-0 truncate">{person.name}</span>
                  <span className="shrink-0 text-small tabular-nums text-fg-tertiary">{amount(person.count, 'title', 'titles')}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};

const AGAIN = 10;
export const Again = ({ again }: { again: Year['again'] }) => {
  if (again.length === 0) return null;
  const list = (items: Year['again']) => (
    <ul className={five}>
      {items.map(({ id, entry, rating, times }) => (
        <li key={id} className="flex flex-col gap-1.5">
          <Card entry={entry} rating={rating} />
          <span className="text-center text-small tabular-nums text-fg-secondary">{amount(times, 'time', 'times')} in all</span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader count={again.length}>Seen again</StyleHeader>
      {list(again.slice(0, AGAIN))}
      {again.length > AGAIN && <More count={again.length}>{list(again.slice(AGAIN))}</More>}
    </section>
  );
};

const More = ({ count, children }: { count: number; children: React.ReactNode }) => (
  <details className="group flex flex-col">
    <summary className="w-fit cursor-pointer list-none rounded-tag py-1 text-small font-medium text-fg-secondary touch-target hover:text-fg [&::-webkit-details-marker]:hidden">
      <span className="group-open:hidden">Show all {count}</span>
      <span className="hidden group-open:inline">Show fewer</span>
    </summary>
    <div className="pt-2">{children}</div>
  </details>
);

export const Rating = ({ year }: { year: Year }) => {
  const { rating, ratingBefore } = year;
  if (!rating) return null;
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Average rating</StyleHeader>
      <dl className="flex flex-wrap gap-x-12 gap-y-3">
        <div className="flex flex-col gap-1">
          <dt className="text-small text-fg-secondary">
            {year.year}, from {amount(rating.count, 'rating', 'ratings')}
          </dt>
          <dd className="flex items-center gap-3">
            <span className="text-display tabular-nums">{stars(rating.value)}</span>
            <SmallRating rating={rating.value} className="[&_svg]:size-5" />
          </dd>
        </div>
        {ratingBefore && (
          <div className="flex flex-col gap-1 text-fg-secondary">
            <dt className="text-small">
              {year.year - 1}, from {amount(ratingBefore.count, 'rating', 'ratings')}
            </dt>
            <dd className="text-display tabular-nums">{stars(ratingBefore.value)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
};

const QUOTE = 320;
export const Review = ({ review, username }: { review: Year['review']; username: string }) => {
  if (!review) return null;
  const title = getUserTitleFromEntry(review.entry);
  const { notes } = review;
  const cut = notes.slice(0, QUOTE);
  const quote = notes.length > QUOTE ? `${cut.slice(0, Math.max(cut.lastIndexOf(' '), QUOTE / 2)).trimEnd()}…` : notes;
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>The longest review</StyleHeader>
      <figure className="flex flex-col gap-3">
        <blockquote className="line-clamp-10 whitespace-pre-line text-h4 font-normal text-pretty wrap-anywhere">{quote}</blockquote>
        <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-secondary">
          <span>
            On{' '}
            <EntryLink entryId={review.entry.id} title={title} className="rounded-tag font-medium text-fg hover:underline">
              {title}
            </EntryLink>
          </span>
          <SmallRating rating={review.rating} />
          <Link href={`/@${username}/log/${review.id}`} className="rounded-tag text-accent-fg underline underline-offset-4 touch-target">
            Read it all
          </Link>
        </figcaption>
      </figure>
    </section>
  );
};

const COMMON = 10;
export const Common = ({ common, username }: { common: Year['common']; username: string }) => {
  if (common.length === 0) return null;
  const list = (items: Year['common']) => (
    <ul className={five}>
      {items.map(({ id, entry, rating, viewerRating }) => (
        <li key={id} className="flex flex-col gap-1.5">
          <Card entry={entry} rating={rating} />
          <dl className="flex flex-col gap-0.5 text-small text-fg-secondary">
            {[{ who: username, value: rating }, { who: 'You', value: viewerRating }].map(({ who, value }) =>
              value === null ? null : (
                <div key={who} className="flex flex-wrap items-center justify-between gap-x-2">
                  <dt className="min-w-0 truncate">{who}</dt>
                  <dd><SmallRating rating={value} className="[&_svg]:size-3" /></dd>
                </div>
              )
            )}
          </dl>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader count={common.length}>You both</StyleHeader>
      {list(common.slice(0, COMMON))}
      {common.length > COMMON && <More count={common.length}>{list(common.slice(COMMON))}</More>}
    </section>
  );
};

/** Everything, in the order it happened. */
export const Wall = ({ wall }: { wall: Year['wall'] }) => (
  <section className="flex flex-col gap-3">
    <StyleHeader count={wall.length}>The whole year</StyleHeader>
    <ol className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 max-sm:grid-cols-4">
      {wall.map(({ id, entry, rating }) => (
        <li key={id}>
          <Card entry={entry} rating={rating} variant="sm" />
        </li>
      ))}
    </ol>
  </section>
);
