'use client';

import EntryClient from '@/components/islands/entry/client';
import { IslandDialog } from '@/components/islands/islands';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import { useEmbedded } from '@/components/embedded';
import {
  createContext,
  ReactNode,
  useContext,
  useState,
} from 'react';

const EntryIslandContext = createContext<{
  storedUrl: string | null;
  entryId: number | null;
  entrySlug: string | null;
  setEntry: (id: number | null, slug: string | null) => void;
  open: boolean;
  setOpen: (
    open: boolean,
    entryId: number | null,
    entrySlug: string | null
  ) => void;
} | null>(null);

export function EntryIslandProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [entryId, setEntryId] = useState<number | null>(null);
  const [entrySlug, setEntrySlug] = useState<string | null>(null);
  const [open, setOpenValue] = useState(false);
  const [storedUrl, setStoredUrl] = useState('');

  const setOpen = (
    open_: boolean,
    entryId_: number | null,
    entrySlug: string | null
  ) => {
    setEntryId(entryId_);
    setEntrySlug(entrySlug);
    setOpenValue(open_);
    if (open_) {
      setStoredUrl(window.location.pathname);
      window.history.pushState({}, '', `/entry/${entrySlug}`);
    } else {
      window.history.pushState({}, '', storedUrl);
    }
  };

  return (
    <EntryIslandContext.Provider
      value={{
        storedUrl,
        entrySlug,
        entryId,
        setEntry(id, slug) {
          setEntryId(id);
          setEntrySlug(slug);
        },
        open,
        setOpen,
      }}
    >
      {children}
    </EntryIslandContext.Provider>
  );
}

export function useEntryIsland() {
  const context = useContext(EntryIslandContext);
  if (!context) {
    return null;
  }
  return context;
}

export const EntryIsland = () => {
  const entryIsland = useEntryIsland();
  if (!entryIsland) return;

  return (
    <IslandDialog
      open={entryIsland.open}
      setOpen={open => entryIsland.setOpen(open, null, null)}
      title="Entry"
      overPicture
      className="lg:max-w-270"
    >
      <EntryClient />
    </IslandDialog>
  );
};

/** Opens an entry in its window. For a visitor it is a link. */
export const EntryRedirect = ({
  entryId,
  entrySlug,
  children,
  className,
}: {
  entryId: number;
  entrySlug: string;
  children: ReactNode;
  className?: string;
}) => {
  const entryIsland = useEntryIsland();
  const embedded = useEmbedded();
  if (!entryIsland) {
    // Inside another site's iframe (/embed/*) the entry page opens in a tab of its own.
    return (
      <Link
        href={`/entry/${entrySlug}`}
        className={className}
        {...(embedded && { target: '_blank', rel: 'noopener' })}
      >
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      className={cn('text-left', className)}
      onClick={() => {
        entryIsland.setOpen(true, entryId, entrySlug);
      }}
    >
      {children}
    </button>
  );
};
