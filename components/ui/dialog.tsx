import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { buttonVariants } from './button';

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) => (
  <DialogPrimitive.Overlay
    className={cn(
      'fixed inset-0 z-50 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in',
      className
    )}
    {...props}
  />
);

/** For a control that lies on a picture. */
export const onPicture =
  'picture-focus bg-poster-chip text-on-poster hover:bg-poster-chip hover:text-on-poster active:bg-poster-chip';

/** The cross in the corner of a dialog or sheet. */
const CloseButton = ({
  className,
  overPicture = false,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close> & { overPicture?: boolean }) => (
  <DialogPrimitive.Close
    className={cn(
      buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
      'absolute right-3.5 top-3.5 z-20',
      overPicture && onPicture,
      className
    )}
    {...props}
  >
    <X />
    <span className="sr-only">Close</span>
  </DialogPrimitive.Close>
);

/**
 * Focus goes back to what had it when the window opened. Radix does this only for a dialog with a trigger of its own, and
 * many of ours are opened by a poster or a menu.
 */
export const useReturnFocus = () => {
  const opener = React.useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement;
    },
    onCloseAutoFocus: (event: Event) => {
      if (opener.current instanceof HTMLElement && opener.current.isConnected) {
        event.preventDefault();
        opener.current.focus();
      }
    },
    // A message, with its Undo, can be pressed over a window without closing it.
    onInteractOutside: (event: Event) => {
      const at = (event as CustomEvent<{ originalEvent: Event }>).detail.originalEvent.target;
      if (at instanceof Element && at.closest('[data-sonner-toaster]')) event.preventDefault();
    },
  };
};

const DialogContent = ({
  className,
  children,
  close = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  close?: boolean;
}) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      className={cn(
        'fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-120 -translate-1/2 gap-5 overflow-y-auto rounded-card border bg-surface-3 p-4 shadow-3 data-[state=closed]:animate-pop-out data-[state=open]:animate-pop-in sm:p-5',
        className
      )}
      {...useReturnFocus()}
      {...props}
    >
      {children}
      {close && <CloseButton />}
    </DialogPrimitive.Content>
  </DialogPortal>
);

/** Leaves room for the cross at the right. */
const DialogHeader = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div className={cn('flex flex-col gap-1 pr-10', className)} {...props} />
);

const DialogFooter = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    className={cn(
      'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
      className
    )}
    {...props}
  />
);

const DialogTitle = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) => (
  <DialogPrimitive.Title
    className={cn('text-h4 font-semibold', className)}
    {...props}
  />
);

const DialogDescription = ({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) => (
  <DialogPrimitive.Description
    className={cn('text-body text-fg-secondary', className)}
    {...props}
  />
);

export {
  CloseButton,
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
