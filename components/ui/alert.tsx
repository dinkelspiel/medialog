import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const alertVariants = cva(
  'grid w-full grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-card p-3 text-body [&>svg]:row-span-2 [&>svg]:mt-0.5 [&>svg]:size-4 [&>:not(svg)]:col-start-2',
  {
    variants: {
      variant: {
        default: 'bg-overlay text-fg [&>svg]:text-fg-secondary',
        destructive: 'bg-danger-tint text-fg [&>svg]:text-danger',
        warning: 'bg-warning-tint text-fg [&>svg]:text-warning',
        success: 'bg-success-tint text-fg [&>svg]:text-success',
      },
    },
    defaultVariants: { variant: 'default' },
  }
);

const Alert = ({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) => (
  <div
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
);

const AlertTitle = ({ className, ...props }: React.ComponentProps<'p'>) => (
  <p className={cn('font-medium', className)} {...props} />
);

const AlertDescription = ({
  className,
  ...props
}: React.ComponentProps<'div'>) => (
  <div className={cn('text-small text-fg-secondary', className)} {...props} />
);

export { Alert, AlertTitle, AlertDescription };
