import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';

import { cn } from '@/lib/utils';

export const sliderRoot =
  'relative flex h-5 w-full touch-none select-none items-center data-disabled:pointer-events-none data-disabled:opacity-50';

export const SliderTrack = () => (
  <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-overlay-heavy">
    <SliderPrimitive.Range className="absolute h-full bg-accent" />
  </SliderPrimitive.Track>
);

// White in both modes, like the mark in a checkbox, with an outline that shows it on a white panel.
export const sliderThumb =
  'block size-4.5 cursor-grab rounded-full border border-line-control bg-on-action shadow-1 touch-target hover:ring-4 hover:ring-accent-tint active:cursor-grabbing active:ring-6 active:ring-accent-tint';

const Slider = ({
  className,
  'aria-label': label,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) => (
  <SliderPrimitive.Root className={cn(sliderRoot, className)} {...props}>
    <SliderTrack />
    <SliderPrimitive.Thumb aria-label={label} className={sliderThumb} />
  </SliderPrimitive.Root>
);

export { Slider };
