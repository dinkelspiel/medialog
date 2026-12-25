import { hasPicture, Poster } from '@/components/picture';
import UserAvatar from '@/components/userAvatar';
import type { Year } from '@/server/year';
import Link from 'next/link';
import { amount, number } from './words';

/** Up to five posters held like a hand of cards, the best in the middle. They are all on the page again, with names. */
const Fan = ({ year }: { year: Year }) => {
  const chosen = [...new Map([...year.best, ...[...year.wall].reverse()].map(v => [v.entry.id, v.entry])).values()]
    // Some books have an address for a cover without the cover's number, which would be a blank card here.
    .filter(entry => hasPicture(entry.posterPath) && !entry.posterPath.endsWith('/id/-L.jpg'))
    .slice(0, 5);
  if (chosen.length === 0) return null;
  // Best first, then by turns to its left and right.
  const hand = chosen.reduce<typeof chosen>((cards, entry, idx) => (idx % 2 ? [entry, ...cards] : [...cards, entry]), []);
  const middle = (hand.length - 1) / 2;

  return (
    <div aria-hidden className="flex justify-center px-2 pb-4 pt-2">
      {hand.map((entry, idx) => (
        <div
          key={entry.id}
          className="relative w-21 shrink-0 not-first:-ml-6 sm:w-36 sm:not-first:-ml-8 lg:w-40"
          style={{
            rotate: `${(idx - middle) * 5}deg`,
            translate: `0 ${Math.abs(idx - middle) ** 2 * 6}px`,
            zIndex: 5 - Math.round(Math.abs(idx - middle)),
          }}
        >
          <Poster entry={entry} sizes="(max-width: 640px) 96px, 160px" className="shadow-2" />
        </div>
      ))}
    </div>
  );
};

/** The first screen: whose year it is, and the few big numbers. */
const Hero = ({ year }: { year: Year }) => {
  const { user, counts, minutes, episodes, pages, unknown } = year;
  const big = [
    { count: counts.films, one: 'film', many: 'films' },
    { count: counts.seasons, one: 'season', many: 'seasons' },
    { count: counts.books, one: 'book', many: 'books' },
  ].filter(n => n.count > 0);

  const sums = [
    minutes >= 60 && `${amount(Math.round(minutes / 60), 'hour', 'hours')} of film`,
    episodes > 0 && amount(episodes, 'episode', 'episodes'),
    pages > 0 && amount(pages, 'page', 'pages'),
  ].filter(line => line !== false);
  // A title without a known length adds nothing to these, and the page says how many that is.
  const without = [
    unknown.films > 0 && amount(unknown.films, 'film', 'films'),
    unknown.seasons > 0 && amount(unknown.seasons, 'season', 'seasons'),
    unknown.books > 0 && amount(unknown.books, 'book', 'books'),
  ].filter(part => part !== false);

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <Fan year={year} />
      <div className="flex flex-col items-center gap-2">
        <Link href={`/@${user.username}`} className="flex max-w-full items-center gap-2 rounded-tag text-lead font-medium hover:underline touch-target">
          <UserAvatar user={user} className="size-6 text-caption" />
          <span className="truncate">{user.username}</span>
        </Link>
        <h2 className="text-display font-semibold tabular-nums">
          <span className="sr-only">{user.username}’s year </span>
          {year.year}
        </h2>
      </div>
      <dl className="flex flex-wrap justify-center gap-x-8 gap-y-3 sm:gap-x-16">
        {big.map(({ count, one, many }) => (
          <div key={one} className="flex flex-col-reverse items-center">
            <dt className="text-body text-fg-secondary">{count === 1 ? one : many}</dt>
            <dd className="text-display tabular-nums">{number(count)}</dd>
          </div>
        ))}
      </dl>
      {sums.length > 0 && (
        <p className="flex flex-col gap-0.5 text-lead text-pretty text-fg-secondary sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6">
          {sums.map(line => <span key={line}>{line}</span>)}
        </p>
      )}
      {without.length > 0 && (
        <p className="-mt-4 text-small text-fg-tertiary">
          Length unknown, so not added up: {new Intl.ListFormat('en-US').format(without)}.
        </p>
      )}
    </div>
  );
};

export default Hero;
