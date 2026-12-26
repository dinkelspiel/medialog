import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex h-5 w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-tag px-1.5 text-caption font-medium [&_svg]:size-3 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-overlay-strong text-fg-secondary',
        accent: 'bg-accent-tint text-accent-fg',
        danger: 'bg-danger-tint text-danger',
        warning: 'bg-warning-tint text-warning',
        success: 'bg-success-tint text-success',
        movie: 'bg-type-movie-tint text-type-movie',
        book: 'bg-type-book-tint text-type-book',
        series: 'bg-type-series-tint text-type-series',
        // On a poster: the same in both modes, since the picture is.
        'poster-movie': 'bg-poster-movie text-poster-movie-fg',
        'poster-book': 'bg-poster-book text-poster-book-fg',
        'poster-series': 'bg-poster-series text-poster-series-fg',
        poster: 'bg-poster-chip text-on-poster',
      },
    },
    defaultVariants: { variant: 'default' },
  }
);

export type BadgeProps = React.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants>;

const Badge = ({ className, variant, ...props }: BadgeProps) => (
  <span className={cn(badgeVariants({ variant }), className)} {...props} />
);

export { Badge, badgeVariants };
