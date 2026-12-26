import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { Button } from '@/components/ui/button';
import { validateSessionToken } from '@/server/auth/validateSession';
import { originOf } from '@/server/apiV1';
import { getYear, type Year } from '@/server/year';
import { pageOfYear, pictureAddress } from '@/server/yearPicture';
import { CARD } from '@/server/yearPicture/draw';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { cache } from 'react';
import Genres from '../../_components/genres';
import Compared from './_components/compared';
import Hero from './_components/hero';
import Months from './_components/months';
import { Again, Best, Common, FirstAndLast, Longest, People, Rating, Review, Wall } from './_components/sections';
import ShareButton from './_components/share';
import ShareOwn from './_components/shareOwn';
import { amount } from './_components/words';

type Props = { params: Promise<{ username: string; year: string }> };

const load = cache(async (username: string, year: string) => getYear(username, year, await validateSessionToken()));
/** The part of it that everyone may see, which is all that leaves the site: in a picture, or in a card of the address. */
const loadPublic = cache((username: string, year: string) => getYear(username, year, null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username, year } = await params;
  const shared = await loadPublic(decodeURIComponent(username), year);
  if (!shared) return { title: 'Not found | Medialog', robots: { index: false } };

  const title = `${shared.user.username}’s ${shared.year}`;
  const { films, seasons, books } = shared.counts;
  const parts = [
    films > 0 && amount(films, 'film', 'films'),
    seasons > 0 && amount(seasons, 'season', 'seasons'),
    books > 0 && amount(books, 'book', 'books'),
  ].filter(part => part !== false);
  const description = parts.length
    ? `${new Intl.ListFormat('en-US').format(parts)} on Medialog.`
    : 'A year on Medialog.';

  // Whoever makes a card of the address needs a whole one, not a path.
  const address = pictureAddress(shared, 'card');
  const origin = originOf(await headers());
  const picture = address && origin && { url: `${origin}${address}`, ...CARD, type: 'image/png', alt: `${title} on Medialog: ${description}` };

  return {
    title: `${title} | Medialog`,
    description,
    robots: { index: false },
    openGraph: { title, description, siteName: 'Medialog', ...(picture && { images: [picture] }) },
    ...(picture && { twitter: { card: 'summary_large_image', images: [picture] } }),
  };
}

/** The other years, when there is something in them. */
const Neighbours = ({ year }: { year: Year }) => {
  const link = (to: number) => `/@${year.user.username}/year/${to}`;
  if (!year.previous && !year.next) return null;
  return (
    <nav aria-label="Other years" className="flex gap-2">
      {year.previous && (
        <Button asChild variant="ghost">
          <Link href={link(year.previous)}>
            <ChevronLeft /> {year.previous}
          </Link>
        </Button>
      )}
      {year.next && (
        <Button asChild variant="ghost">
          <Link href={link(year.next)}>
            {year.next} <ChevronRight />
          </Link>
        </Button>
      )}
    </nav>
  );
};

/** Whose part of the year this is, when it may not be all of it. */
const note = (year: Year) => {
  if (year.own) return year.hidden ? 'Some of this isn’t public, so others see less than you do.' : null;
  return year.friend
    ? `What ${year.user.username} shares with you.`
    : `What ${year.user.username} shares with everyone.`;
};

/** A year to look back on, and to send to somebody. */
const Page = async ({ params }: Props) => {
  const { username: raw, year: asked } = await params;
  const username = decodeURIComponent(raw);
  const [year, viewer] = await Promise.all([load(username, asked), validateSessionToken()]);

  if (!year) {
    return (
      <HeaderLayout>
        <Header titleComponent="Year in review" />
        <EmptyState
          ghost="none"
          className="py-24"
          title="Not found"
          action={
            viewer && (
              <Button asChild variant="outline">
                <Link href="/community/people">Find people</Link>
              </Button>
            )
          }
        >
          There is no such year here, or nobody called {username}.
        </EmptyState>
      </HeaderLayout>
    );
  }

  const { user, own, wall } = year;
  const quiet = note(year);
  const path = pageOfYear(user.username, year.year);
  // The message says "my", so it is there for your own year.
  const shared = own ? await loadPublic(username, asked) : null;
  const share = own ? (
    <ShareOwn
      path={path}
      username={user.username}
      year={year.year}
      card={pictureAddress(shared, 'card')}
      picture={pictureAddress(shared, 'picture')}
      hidden={year.hidden}
    />
  ) : (
    <ShareButton path={path} title={`${user.username}’s ${year.year}`} />
  );

  return (
    <HeaderLayout>
      <Header titleComponent={own ? 'Your year' : `${user.username}’s year`} />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-12 p-4 lg:p-6">
        {wall.length === 0 ? (
          <div className="flex flex-col items-center gap-4">
            <EmptyState
              className="pt-16"
              title={`Nothing from ${year.year} yet`}
              action={
                <Button asChild variant="outline">
                  <Link href={`/@${user.username}`}>{own ? 'Your profile' : `${user.username}’s profile`}</Link>
                </Button>
              }
            >
              {own
                ? `What you complete with a date in ${year.year} shows here.`
                : `There is nothing completed in ${year.year} that ${user.username} shares with ${year.friend ? 'you' : 'everyone'}.`}
            </EmptyState>
            <Neighbours year={year} />
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-4 pt-2 lg:pt-6">
              <Hero year={year} />
              {share}
              {quiet && <p className="text-center text-small text-fg-tertiary">{quiet}</p>}
            </div>
            <Best best={year.best} />
            {/* A year of one or two titles has no shape to draw. */}
            {wall.length > 2 && <Months months={year.months} />}
            <FirstAndLast first={year.first} last={year.last} />
            <Genres genres={year.genres} />
            <Compared year={year} />
            <People year={year} />
            <Longest longest={year.longest} />
            <Again again={year.again} />
            <Rating year={year} />
            <Review review={year.review} username={user.username} />
            <Common common={year.common} username={user.username} />
            <Wall wall={wall} />
            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-line-faint py-6">
              <Neighbours year={year} />
              {share}
            </div>
          </>
        )}
      </div>
    </HeaderLayout>
  );
};

export default Page;
