'use client';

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
  /** Where the bottom bar of the phone layout is on the page. */
  aboveNavigation?: boolean;
}) => (
  <div data-mode="dark" className="contents">
    <Sonner
      theme="dark"
      position="bottom-right"
      gap={8}
      mobileOffset={{ left: 16, right: 16, bottom: aboveNavigation ? 72 : 16 }}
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
            'flex w-full items-center gap-3 rounded-card border bg-surface-menu px-4 font-sans py-3 text-body text-fg shadow-3 sm:w-90',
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
