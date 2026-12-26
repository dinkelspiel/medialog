import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';

import { cn } from '@/lib/utils';

const Label = ({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) => (
  <LabelPrimitive.Root
    className={cn(
      'text-small font-medium text-fg-secondary peer-disabled:text-fg-disabled',
      className
    )}
    {...props}
  />
);

export { Label };
