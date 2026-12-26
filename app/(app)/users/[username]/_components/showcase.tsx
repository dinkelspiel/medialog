import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import StyleHeader from '@/components/styleHeader';
import UserEntryCard from '@/components/userEntryCard';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { Profile } from '@/server/profile';

/** Four posters under a title. */
const Showcase = ({ title, entries, empty }: { title: string; entries: Profile['favorites']; empty: string }) => (
  <section className="flex flex-col gap-3">
    <StyleHeader>{title}</StyleHeader>
    {entries.length === 0 ? (
      <p className="text-small text-fg-secondary">{empty}</p>
    ) : (
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
        {entries.map(({ id, entry, rating }) => {
          const name = getUserTitleFromEntry(entry);
          return (
            <EntryLink
              key={id}
              entryId={entry.id}
              title={name}
              // Three fit on a phone.
              className="block w-full rounded-poster max-sm:nth-4:hidden"
            >
              <UserEntryCard
                entryTitle={name}
                backgroundImage={entry.posterPath}
                releaseDate={entry.releaseDate}
                rating={rating}
                category={entry.category}
              />
            </EntryLink>
          );
        })}
      </div>
    )}
  </section>
);

export default Showcase;
