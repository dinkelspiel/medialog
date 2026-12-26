import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-medium disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  {
    variants: {
      variant: {
        default:
          'bg-action text-on-action shadow-1 hover:bg-action-hover active:bg-action-active disabled:bg-overlay disabled:text-fg-disabled disabled:shadow-none',
        outline:
          'border bg-surface-3 text-fg shadow-raised hover:layer-overlay active:layer-overlay-strong data-[state=open]:layer-overlay-strong disabled:text-fg-disabled disabled:shadow-none [&_svg]:text-fg-secondary disabled:[&_svg]:text-fg-disabled',
        ghost:
          'text-fg-secondary hover:bg-overlay hover:text-fg active:bg-overlay-strong data-[state=open]:bg-overlay-strong data-[state=open]:text-fg disabled:text-fg-disabled',
        destructive:
          'bg-danger-tint text-danger hover:layer-overlay active:layer-overlay-strong disabled:bg-overlay disabled:text-fg-disabled',
        link: 'rounded-tag text-accent-fg underline-offset-4 hover:underline disabled:text-fg-disabled',
      },
      size: {
        default: 'h-8.75 rounded-control px-3.5 text-body pointer-coarse:h-10',
        sm: 'h-8.25 rounded-control-sm px-3 text-small pointer-coarse:h-10',
        lg: 'h-10.5 rounded-control-lg px-5 text-lead',
        icon: 'size-8.75 rounded-control-sm pointer-coarse:size-10',
        'icon-sm': 'size-7 rounded-poster touch-target',
      },
    },
    compoundVariants: [
      { variant: 'link', size: ['default', 'sm'], className: 'h-auto px-0 pointer-coarse:h-auto' },
    ],
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

/** A button, or with `asChild` a link that looks like one: `<Button asChild><Link href="…">…</Link></Button>`. */
const Button = ({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) => {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
};

export { Button, buttonVariants };
