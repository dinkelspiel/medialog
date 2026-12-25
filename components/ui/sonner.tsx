'use client';

import { cn } from '@/lib/utils';
import {
  CircleAlert,
  CircleCheck,
  Info,
  LoaderCircle,
  TriangleAlert,
} from 'lucide-react';
import { Toaster as Sonner } from 'sonner';

/**
 * Toasts are dark in both modes, like menus. They render inside this element, so they get the theme from <html> and the
 * mode from here. Every layout uses this one instead of sonner's own.
 */
export const Toaster = ({
  aboveNavigation = false,
}: {
  /** For pages with the bottom bar, which is there below 1024px. */
  aboveNavigation?: boolean;
}) => (
  <div
    data-mode="dark"
    className={cn(
      'contents',
      aboveNavigation
        ? '[--toast-bottom:4.5rem] lg:[--toast-bottom:1.5rem]'
        : '[--toast-bottom:1rem] sm:[--toast-bottom:1.5rem]'
    )}
  >
    <Sonner
      theme="dark"
      position="bottom-right"
      gap={8}
      offset={{ right: 24, bottom: 'var(--toast-bottom)' }}
      mobileOffset={{ left: 16, right: 16, bottom: 'var(--toast-bottom)' }}
      icons={{
        success: <CircleCheck className="size-4 text-success" />,
        error: <CircleAlert className="size-4 text-danger" />,
        warning: <TriangleAlert className="size-4 text-warning" />,
        info: <Info className="size-4 text-fg-secondary" />,
        loading: (
          <LoaderCircle className="size-4 animate-spin text-fg-secondary" />
        ),
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            // An open window takes the pointer from everything beside it. Not from these.
            'pointer-events-auto flex w-full items-center gap-3 rounded-card border bg-surface-menu px-4 font-sans py-3 text-body text-fg shadow-3 sm:w-90',
          content: 'min-w-0 grow',
          icon: 'relative flex size-4 shrink-0 items-center justify-center',
          title: 'font-medium',
          description: 'text-small text-fg-secondary',
          actionButton:
            'shrink-0 rounded-row bg-overlay-strong px-2.5 py-1 text-small font-medium hover:bg-overlay-heavy',
          cancelButton:
            'shrink-0 rounded-row px-2.5 py-1 text-small font-medium text-fg-secondary hover:bg-overlay hover:text-fg',
        },
      }}
    />
  </div>
);
