'use client';

import { cn } from '@/lib/utils';
import { LoaderCircle } from 'lucide-react';
import { Button, ButtonProps } from './ui/button';

/** A button that shows it is working. Its icon makes way for the spinner, so the width stays. */
const SubmitButton = ({
  children,
  isPending,
  className,
  disabled,
  ...props
}: ButtonProps & { isPending: boolean }) => (
  <Button
    className={cn('w-full', isPending && '[&>svg:not(:first-child)]:hidden', className)}
    disabled={isPending || disabled}
    aria-busy={isPending}
    {...props}
  >
    {isPending && <LoaderCircle className="animate-spin" />}
    {children}
  </Button>
);

export default SubmitButton;
