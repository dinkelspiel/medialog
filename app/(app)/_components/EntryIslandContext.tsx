'use client';

import { useEmbedded } from '@/components/embedded';
import { IslandDialog } from '@/components/islands/islands';
import { entryPath } from '@/lib/library';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  MouseEvent,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const EntryWindow = dynamic(() => import('@/components/entry/window'));

type Island = { id: number; depth: number } | null;
const islandOf = (state: unknown): Island =>
  (state as { island?: Island } | null)?.island ?? null;

const EntryIslandContext = createContext<{
  open: (entryId: number, title?: string) => void;
  /** Shows what changed on the page behind the window, once the window is closed. */
  refresh: () => void;
  isOpen: boolean;
} | null>(null);

/**
 * A title opens in a window over the page. Its address is in the address bar and in the history, so Back closes the
 * window, a reload or a copied link opens the title's own page, and a title opened from a title can be gone back from.
 */
export function EntryIslandProvider({ children }: { children: ReactNode }) {
  const [island, setIsland] = useState<Island>(null);
  const router = useRouter();
  const path = usePathname();
  const changed = useRef(false);
  const isMounted = useRef(false);

  const open = useCallback((id: number, title?: string) => {
    const current = islandOf(window.history.state);
    if (current?.id === id) return;
    const depth = (current?.depth ?? 0) + 1;
    const next = { id, depth };
    // Next keeps what it needs in the state, and moves its own idea of the address along.
    window.history.pushState({ ...window.history.state, island: next }, '', entryPath({ id }, title));
    setIsland(next);
  }, []);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => setIsland(islandOf(event.state));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // A link in the window leads to another page, whose place in the history has no window. A reload keeps the state of the
  // title's address, but it is the title's own page that comes back, without a window over it.
  useEffect(() => {
    const { state } = window.history;
    if (isMounted.current) {
      setIsland(islandOf(state));
    } else {
      isMounted.current = true;
      if (islandOf(state)) window.history.replaceState({ ...state, island: null }, '');
    }
  }, [path]);

  const isOpen = island !== null;
  useEffect(() => {
    if (isOpen || !changed.current) return;
    changed.current = false;
    router.refresh();
  }, [isOpen, router]);

  const refresh = useCallback(() => {
    // With the window open the address is the title's, and Next would put its page behind the window.
    if (islandOf(window.history.state)) changed.current = true;
    else router.refresh();
  }, [router]);

  const value = useMemo(() => ({ open, refresh, isOpen }), [open, refresh, isOpen]);

  return (
    <EntryIslandContext.Provider value={value}>
      {children}
      <IslandDialog
        open={isOpen}
        setOpen={next => {
          if (!next && island) window.history.go(-island.depth);
        }}
        title="Title"
        overPicture
        className="lg:max-w-270"
      >
        {island && <EntryWindow key={island.id} entryId={island.id} />}
      </IslandDialog>
    </EntryIslandContext.Provider>
  );
}

export const useEntryIsland = () => useContext(EntryIslandContext);

/** Fetches the page again after a change, now or when the window over it closes. */
export const useRefreshPage = () => {
  const island = useContext(EntryIslandContext);
  const router = useRouter();
  return island?.refresh ?? router.refresh;
};

/** A link to a title. For someone who is signed in it opens in its window; with Ctrl, a middle click or for a visitor it is any link. */
export const EntryLink = ({
  entryId,
  title,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Link>, 'href' | 'title'> & {
  entryId: number;
  title?: string;
}) => {
  const island = useEntryIsland();
  const embedded = useEmbedded();
  const path = usePathname() ?? '';
  // On a title's own page the next one takes its place, as links do.
  const inWindow = island && (island.isOpen || !path.startsWith('/entry/'));

  return (
    <Link
      prefetch={false}
      {...props}
      href={entryPath({ id: entryId }, title)}
      {...(embedded && { target: '_blank', rel: 'noopener' })}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        props.onClick?.(event);
        if (!inWindow || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        island.open(entryId, title);
      }}
    >
      {children}
    </Link>
  );
};
