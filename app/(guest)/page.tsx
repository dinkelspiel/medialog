import Logo from '@/components/icons/logo';
import { Poster } from '@/components/picture';
import SectionLabel from '@/components/sectionLabel';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { UserEntryCardObject } from '@/components/userEntryCard';
import dashboardDark from '@/public/dashboard-dark.png';
import dashboardLight from '@/public/dashboard.png';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import prisma from '@/server/db';
import { Entry } from '@/prisma/generated/browser';
import { ChevronRight, Plus } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { ExtendedUserEntry } from '../(app)/dashboard/state';
import Header from './header';

// Imported, not named by path, so a new picture gets a new address and no browser keeps showing the old one.
const pictures = [
  { src: dashboardLight, className: 'dark:hidden' },
  { src: dashboardDark, className: 'hidden dark:block' },
];

const footerLink =
  'rounded-tag text-body text-fg underline-offset-4 hover:underline pointer-coarse:py-2';

const Page = async () => {
  const authUser = await validateSessionToken();

  const getEnglishTitles = async (entryId: number) => {
    return await prisma.entryTranslation.findMany({
      where: {
        entryId: parseInt(entryId.toString()),
        language: {
          iso_639_1: 'en',
        },
      },
    });
  };

  const randomMovie = (
    (await prisma.$queryRawUnsafe(
      `SELECT * FROM Entry WHERE category = "Movie" ORDER BY RAND() LIMIT 1;`
    )) as Entry[]
  )[0] as Entry | undefined;

  const movieTitles = randomMovie ? await getEnglishTitles(randomMovie.id) : [];

  const randomSeries = (
    (await prisma.$queryRawUnsafe(
      `SELECT * FROM Entry WHERE category = "Series" ORDER BY RAND() LIMIT 1;`
    )) as Entry[]
  )[0] as Entry | undefined;

  const seriesTitles = randomSeries ? await getEnglishTitles(randomSeries.id) : [];

  const randomBook = (
    (await prisma.$queryRawUnsafe(
      `SELECT * FROM Entry WHERE category = "Book" ORDER BY RAND() LIMIT 1;`
    )) as Entry[]
  )[0] as Entry | undefined;
  const bookTitles = randomBook ? await getEnglishTitles(randomBook.id) : [];

  // The same three, in the shape the posters and the rows below take.
  const picks = [
    { entry: randomMovie, translations: movieTitles },
    { entry: randomBook, translations: bookTitles },
    { entry: randomSeries, translations: seriesTitles },
  ].flatMap(({ entry, translations }) =>
    entry
      ? [{ entry: { ...entry, translations } } as ExtendedUserEntry]
      : []
  );

  return (
    <div className="min-h-dvh bg-surface-0">
      <Header />
      <main>
        {/* `action`, not `accent`: white small text needs the deeper coral. */}
        <section className="overflow-hidden rounded-b-[36px] bg-action pt-28 text-on-action md:pt-36">
          <div className="mx-auto grid w-full max-w-360 gap-6 px-6 lg:grid-cols-[3fr_2fr] lg:items-end lg:gap-12 lg:px-12">
            <h1 className="text-display font-normal text-balance">
              <i>Your</i> website for rating movies, books and TV shows
            </h1>
            <div className="flex flex-col items-start gap-6 lg:pb-1">
              <p className="max-w-md text-lead text-pretty">
                Log what you watch and read, rate it, and keep it in lists.
              </p>
              <div data-mode="light">
                <Button asChild size="lg" variant="outline">
                  <Link href={authUser ? '/dashboard' : '/auth/login'}>
                    {authUser ? 'Go to app' : 'Get started'} <ChevronRight />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
          {/* The picture runs out of the lower edge. On phones it is larger than its frame, past the sidebar. */}
          <div className="mx-auto mt-10 w-full max-w-360 px-4 md:mt-14 lg:px-12">
            <div className="relative aspect-4/5 overflow-hidden rounded-t-sheet bg-surface-1 shadow-3 sm:aspect-16/10 lg:aspect-2880/1320">
              {pictures.map(({ src, className }) => (
                <Image
                  key={src.src}
                  src={src}
                  alt="The Medialog dashboard: a library of posters for films, series and books"
                  fill
                  sizes="(max-width: 639px) 800px, (max-width: 1440px) 100vw, 1344px"
                  fetchPriority="high"
                  className={`object-cover object-[31%_0] sm:object-left-top ${className}`}
                />
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-312 px-4 py-16 md:px-6 md:py-24">
          <h2 className="max-w-2xl px-2 text-h2 font-normal text-balance md:px-0">
            Medialog is a platform where you can rate and review{' '}
            <span className="text-accent-fg">movies</span>,{' '}
            <span className="text-accent-fg">books</span> and{' '}
            <span className="text-accent-fg">TV shows</span>, all in one place
          </h2>
          <div className="mt-10 grid gap-5 md:mt-16 lg:grid-cols-2">
            <Card className="flex flex-col gap-8 bg-surface-1 sm:p-7">
              <div className="flex flex-col gap-2">
                <h3 className="text-h4 font-semibold">
                  Rate all your media in one place
                </h3>
                <CardDescription className="max-w-sm text-body">
                  No need to split up your book clubs and movie nights over
                  multiple sites! Everything can be done right here.
                </CardDescription>
              </div>
              <div className="mt-auto grid grid-cols-3 gap-3 sm:gap-4">
                {picks.map(userEntry => (
                  <UserEntryCardObject
                    key={userEntry.entry.id}
                    userEntry={userEntry}
                  />
                ))}
              </div>
            </Card>
            <Card className="flex flex-col gap-8 overflow-hidden bg-surface-1 pb-0 sm:p-7 sm:pb-0">
              <div className="flex flex-col gap-2">
                <h3 className="text-h4 font-semibold">
                  Keep all your entries in orderly lists
                </h3>
                <CardDescription className="max-w-sm text-body">
                  Create unlimited lists to house and organize all your favorite
                  media.
                </CardDescription>
              </div>
              {/* A picture of a list, made of the posters beside it, so it is hidden from screen readers. */}
              <div aria-hidden className="mt-auto flex flex-col gap-2">
                {picks.map((userEntry, i) => (
                  <div
                    key={userEntry.entry.id}
                    className="flex items-center gap-3 rounded-poster border bg-surface-2 p-3 shadow-raised"
                  >
                    <span className="w-4 shrink-0 text-center font-mono text-small text-fg-tertiary tabular-nums">
                      {i + 1}
                    </span>
                    <Poster
                      entry={userEntry.entry}
                      sizes="40px"
                      className="w-10 rounded-tag"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-body font-medium">
                        {getUserTitleFromEntry(userEntry.entry)}
                      </div>
                      {/* A date that was never set is stored as the first moment of 1970. */}
                      {userEntry.entry.releaseDate.getTime() !== 0 && (
                        <div className="font-mono text-caption text-fg-tertiary">
                          {userEntry.entry.releaseDate.getFullYear()}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <div className="flex h-14 items-center justify-center gap-2 rounded-t-poster border border-b-0 border-dashed border-line-strong text-small text-fg-secondary">
                  <Plus className="size-4" /> Add
                </div>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <footer className="border-t border-line-faint">
        <div className="mx-auto flex w-full max-w-360 flex-col gap-10 px-6 py-12 md:flex-row md:justify-between lg:px-12">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 text-h4 font-semibold">
              <Logo aria-hidden className="size-9 rounded-control-sm" /> Medialog
            </div>
            <p className="text-small text-fg-tertiary">
              © 2024. All rights reserved.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-6 sm:gap-x-16">
            <div className="flex flex-col items-start gap-3">
              <SectionLabel>Developer</SectionLabel>
              <Link
                className={footerLink}
                href="https://github.com/dinkelspiel/medialog"
              >
                GitHub
              </Link>
            </div>
            <div className="flex flex-col items-start gap-3">
              <SectionLabel>Legal</SectionLabel>
              <a href="mailto:mail@keii.dev" className={footerLink}>
                Mail me (mail@keii.dev)
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Page;
