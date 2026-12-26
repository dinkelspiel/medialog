'use client';

import { ReactNode } from 'react';
import { useMediaQuery } from 'usehooks-ts';
import {
  CloseButton,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import { Drawer, DrawerContent, DrawerTrigger } from '../ui/drawer';
import { Skeleton } from '../ui/skeleton';

/**
 * The window around the entry editor (`ModifyUserEntry`): a dialog, or a sheet from the bottom of a phone. It never gets
 * taller than the screen; the editor scrolls inside it.
 */
const EditorWindow = ({
  open,
  setOpen,
  trigger,
  children,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** An element that opens the window. */
  trigger?: ReactNode;
  children: ReactNode;
}) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        <DialogContent
          close={false}
          aria-describedby={undefined}
          className="flex h-[min(46rem,calc(100dvh-2rem))] max-w-180 flex-col gap-0 overflow-clip rounded-sheet p-0 sm:p-0"
        >
          {children}
          <CloseButton overPicture />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} handleOnly>
      {trigger && <DrawerTrigger asChild>{trigger}</DrawerTrigger>}
      {/* Clipped and not hidden: what is hidden can still be scrolled by focus, and stays so, without a way back. */}
      <DrawerContent
        aria-describedby={undefined}
        className="h-[calc(100dvh-2.5rem)] overflow-clip"
      >
        {children}
      </DrawerContent>
    </Drawer>
  );
};

/** What the window around the editor asks before it closes. */
export type EditorHandle = { isDirty: () => boolean; save: () => Promise<unknown>; discard: () => void };

/** Stands where the editor will be while its entry loads. */
export const EditorSkeleton = () => (
  <div className="flex min-h-0 flex-1 flex-col">
    <DialogTitle className="sr-only">Loading…</DialogTitle>
    <div className="flex h-44 shrink-0 items-end gap-4 bg-overlay p-4 sm:p-5">
      <Skeleton className="h-33 w-22 rounded-poster" />
      <div className="flex flex-1 flex-col gap-2 pb-2">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-3.5 w-3/4" />
      </div>
    </div>
    <div className="flex flex-col gap-3 p-4 sm:p-5">
      <Skeleton className="h-8.75 rounded-field" />
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-11 rounded-field" />
      ))}
    </div>
  </div>
);

export default EditorWindow;
