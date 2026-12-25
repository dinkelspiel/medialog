import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import { Poster } from '@/components/picture';
import SectionLabel from '@/components/sectionLabel';
import UserEntryCard from '@/components/userEntryCard';
import { cn } from '@/lib/utils';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import type { PosterEntry } from '@/server/library/select';
import { ReactNode } from 'react';

/** A poster that opens its title. */
export const Card = ({ entry, rating, variant }: { entry: PosterEntry; rating: number | null; variant?: 'sm' }) => {
  const title = getUserTitleFromEntry(entry);
  return (
    <EntryLink entryId={entry.id} title={title} className="block w-full rounded-poster">
      <UserEntryCard
        entryTitle={title}
        backgroundImage={entry.posterPath}
        releaseDate={entry.releaseDate}
        category={entry.category}
        rating={rating}
        variant={variant}
      />
    </EntryLink>
  );
};

/** One title with something to say about it: the poster small, the words beside it. */
export const Fact = ({ label, entry, children, className }: { label: string; entry: PosterEntry; children?: ReactNode; className?: string }) => {
  const title = getUserTitleFromEntry(entry);
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <SectionLabel>{label}</SectionLabel>
      <EntryLink entryId={entry.id} title={title} className="-m-2 flex items-center gap-3 rounded-card p-2 hover:bg-overlay">
        <Poster entry={entry} sizes="72px" className="w-18 shadow-1" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="line-clamp-2 text-lead font-medium">{title}</span>
          <span className="text-small text-fg-secondary">{children}</span>
        </span>
      </EntryLink>
    </div>
  );
};
