'use client';

import { cn } from '@/lib/utils';
import { ReactNode } from 'react';
import { CloseButton, Dialog, DialogContent, DialogTitle } from '../ui/dialog';

/** A page in a window over the current page: an entry, the settings. Fills a phone; `className` sizes it from there. */
export const IslandDialog = ({
  open,
  setOpen,
  children,
  title,
  overPicture = false,
  className,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  children: ReactNode;
  title: string;
  /** There is a picture under the cross. */
  overPicture?: boolean;
  className?: string;
}) => (
  <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent
      className={cn(
        'flex h-dvh max-h-none w-full max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-surface-2 p-0 sm:p-0 lg:h-auto lg:max-h-[calc(100dvh-4rem)] lg:w-[calc(100%-4rem)] lg:rounded-sheet lg:border',
        className
      )}
      close={false}
      aria-describedby={undefined}
    >
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {children}
      </div>
      <CloseButton
        className={cn(
          overPicture &&
            'bg-poster-chip text-on-poster hover:bg-poster-chip hover:text-on-poster'
        )}
      />
    </DialogContent>
  </Dialog>
);
