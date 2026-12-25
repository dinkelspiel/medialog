import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import EmptyState from '@/components/emptyState';
import StyleHeader from '@/components/styleHeader';
import { Button } from '@/components/ui/button';
import UserEntryCard from '@/components/userEntryCard';
import { Entry, EntryTranslation } from '@/prisma/generated/browser';
import { SafeUser, validateSessionToken } from '@/server/auth/validateSession';
import Link from 'next/link';
import { ServerEntryTitleForUser } from './serverUserEntryTitle';

const Showcase = async ({
  title,
  emptyTitle,
  emptyHint,
  offerLibrary,
  profileUser,
  userEntries,
}: {
  title: string;
  emptyTitle: string;
  /** How to begin, for the owner of the profile. */
  emptyHint: string;
  /** Give the owner a button to their media. */
  offerLibrary: boolean;
  profileUser: NonNullable<SafeUser>;
  userEntries: {
    rating: number | null;
    entry: Entry & {
      translations: EntryTranslation[];
    };
  }[];
}) => {
  const authUser = await validateSessionToken();
  const own = authUser !== null && profileUser.id === authUser?.id;

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>{title}</StyleHeader>
      {userEntries.length > 0 ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
          {userEntries.slice(0, 4).map(userEntry => (
            <EntryRedirect
              key={userEntry.entry.id}
              // Three fit on a phone.
              className="block w-full rounded-poster max-sm:nth-4:hidden"
              entryId={userEntry.entry.id}
              entrySlug={userEntry.entry.slug}
            >
              <UserEntryCard
                entryTitle={
                  <ServerEntryTitleForUser entryId={userEntry.entry.id} />
                }
                backgroundImage={userEntry.entry.posterPath}
                releaseDate={userEntry.entry.releaseDate}
                rating={userEntry.rating}
                category={userEntry.entry.category}
                className="in-focus-visible:-translate-y-0.5 in-focus-visible:shadow-2"
              />
            </EntryRedirect>
          ))}
        </div>
      ) : (
        <EmptyState
          className="py-6"
          title={emptyTitle}
          action={
            own &&
            offerLibrary && (
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard">Go to your media</Link>
              </Button>
            )
          }
        >
          {own ? emptyHint : null}
        </EmptyState>
      )}
    </section>
  );
};

export default Showcase;
