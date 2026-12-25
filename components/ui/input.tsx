import * as React from 'react';

import { cn } from '@/lib/utils';

/** Shared by the input, the textarea and the select's trigger: filled, without a border, deeper when focused. */
export const fieldClasses =
  'w-full rounded-field bg-overlay px-3 text-body text-fg -outline-offset-2 hover:bg-overlay-strong focus-visible:bg-overlay-strong disabled:pointer-events-none disabled:text-fg-disabled aria-invalid:bg-danger-tint';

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
