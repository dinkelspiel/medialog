import * as React from 'react';
import * as TogglePrimitive from '@radix-ui/react-toggle';

import { cn } from '@/lib/utils';

/** A chip that is on or off. The coral icon and the deeper fill say it is on. */
const Toggle = ({
  className,
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root>) => (
  <TogglePrimitive.Root
    className={cn(
      'inline-flex h-8.25 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-small font-medium text-fg-secondary hover:bg-overlay hover:text-fg disabled:pointer-events-none disabled:text-fg-disabled data-[state=on]:border-line-strong data-[state=on]:bg-overlay-strong data-[state=on]:text-fg pointer-coarse:h-10 [&_svg]:size-4 [&_svg]:shrink-0 data-[state=on]:[&_svg]:text-accent-fg',
      className
    )}
    {...props}
  />
);

export { Toggle };
