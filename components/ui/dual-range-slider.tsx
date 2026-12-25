'use client';

import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';

import { cn } from '@/lib/utils';
import { sliderRoot, sliderThumb, SliderTrack } from './slider';

/** A slider with a thumb at each end of a range. `label` shows the value above its thumb. */
const DualRangeSlider = ({
  className,
  label,
  'aria-label': name,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  label?: (value: number | undefined) => React.ReactNode;
}) => {
  const values = props.value ?? [props.min ?? 0, props.max ?? 100];

  return (
    <SliderPrimitive.Root
      className={cn(sliderRoot, label && 'mt-6', className)}
      {...props}
    >
      <SliderTrack />
      {values.map((value, index) => (
        <SliderPrimitive.Thumb
          key={index}
          aria-label={`${index === 0 ? 'Lowest' : 'Highest'} ${name ?? ''}`.trim()}
          className={cn(sliderThumb, 'relative')}
        >
          {label && (
            <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap text-caption tabular-nums text-fg-secondary">
              {label(value)}
            </span>
          )}
        </SliderPrimitive.Thumb>
      ))}
    </SliderPrimitive.Root>
  );
};

export { DualRangeSlider };
