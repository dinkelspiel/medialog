import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Shared by the input, the textarea and the select's trigger: filled, without a border, deeper when focused. The text is
 * 16px under a finger, or iOS zooms in on it.
 */
export const fieldClasses =
  'w-full rounded-field bg-overlay px-3 text-body text-fg pointer-coarse:text-[16px] -outline-offset-2 hover:bg-overlay-strong focus-visible:bg-overlay-strong disabled:pointer-events-none disabled:text-fg-disabled aria-invalid:bg-danger-tint aria-invalid:placeholder:text-fg-secondary';

export type InputProps = React.ComponentProps<'input'>;

const Input = ({ className, ...props }: InputProps) => (
  <input
    className={cn(
      fieldClasses,
      'h-8.75 file:border-0 file:bg-transparent file:font-medium pointer-coarse:h-10',
      className
    )}
    {...props}
  />
);

export { Input };
