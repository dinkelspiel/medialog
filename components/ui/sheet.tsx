import * as React from 'react';
import * as SheetPrimitive from '@radix-ui/react-dialog';

import { cn } from '@/lib/utils';
import {
  CloseButton,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
  useReturnFocus,
} from './dialog';

/** A panel that floats at the right edge. On phones it comes as close to full width as the 8px around it allow. */
const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;
const SheetPortal = SheetPrimitive.Portal;
const SheetOverlay = DialogOverlay;

const SheetContent = ({
  className,
  close = true,
  children,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  close?: boolean;
}) => (
  <SheetPortal>
    <SheetOverlay />
    <SheetPrimitive.Content
      className={cn(
        'fixed inset-y-2 right-2 z-50 flex w-[calc(100%-1rem)] max-w-96 flex-col gap-5 overflow-y-auto rounded-sheet border bg-surface-3 p-4 shadow-3 data-[state=closed]:animate-panel-out data-[state=open]:animate-panel-in sm:p-5',
        className
      )}
      {...useReturnFocus()}
      {...props}
    >
      {children}
      {close && <CloseButton />}
    </SheetPrimitive.Content>
  </SheetPortal>
);

const SheetHeader = DialogHeader;
const SheetFooter = DialogFooter;
const SheetTitle = DialogTitle;
const SheetDescription = DialogDescription;

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
};
