import * as React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';

import { cn } from '@/lib/utils';

const Progress = ({
  className,
  value,
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root>) => (
  <ProgressPrimitive.Root
    value={value}
    className={cn(
      'relative h-1 w-full overflow-hidden rounded-full bg-accent-track',
      className
    )}
    {...props}
  >
    <ProgressPrimitive.Indicator
      className="size-full rounded-full bg-accent transition-transform duration-250 ease-out"
      style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
    />
  </ProgressPrimitive.Root>
);

export { Progress };
