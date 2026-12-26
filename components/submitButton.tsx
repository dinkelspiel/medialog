'use client';

import { cn } from '@/lib/utils';
import { LoaderCircle } from 'lucide-react';
import { Button, ButtonProps } from './ui/button';

/** A button that shows it is working: a spinner takes the place of the label, which keeps the width and the name. */
const SubmitButton = ({
  children,
  isPending,
  className,
  disabled,
  ...props
}: ButtonProps & { isPending: boolean }) => (
  <Button
    className={cn('relative w-full', className)}
    disabled={isPending || disabled}
    aria-busy={isPending}
    {...props}
  >
    {isPending && <LoaderCircle className="absolute animate-spin text-fg-secondary" />}
    <span
      className={cn(
        'inline-flex items-center justify-center gap-2',
        isPending && 'opacity-0'
      )}
    >
      {children}
    </span>
  </Button>
);

export default SubmitButton;
