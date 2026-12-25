import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';

import { cn } from '@/lib/utils';

const RadioGroup = ({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) => (
  <RadioGroupPrimitive.Root
    className={cn('grid gap-2', className)}
    {...props}
  />
);

const RadioGroupItem = ({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) => (
  <RadioGroupPrimitive.Item
    className={cn(
      'peer flex size-4 shrink-0 items-center justify-center rounded-full border border-line-control touch-target hover:bg-overlay disabled:border-line disabled:bg-overlay data-[state=checked]:border-transparent data-[state=checked]:bg-action',
      className
    )}
    {...props}
  >
    <RadioGroupPrimitive.Indicator className="size-1.5 rounded-full bg-on-action" />
  </RadioGroupPrimitive.Item>
);

export { RadioGroup, RadioGroupItem };
