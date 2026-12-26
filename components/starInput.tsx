'use client';

import { cn } from '@/lib/utils';
import { Star } from 'lucide-react';
import { KeyboardEvent, useState } from 'react';

/** Half a star is 10 of 100. */
const STEP = 10;

/**
 * Five stars to tap, half a star a step: the left half of a star is the half. The arrow keys go up and down, and pressing
 * the same place again takes the rating away. What was set finer with the slider is shown as it is.
 */
const StarInput = ({
  rating,
  onChange,
  labelledBy,
}: {
  rating: number | null;
  onChange: (rating: number | null) => void;
  labelledBy: string;
}) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const shown = hovered ?? rating ?? 0;

  const onKeyDown = (event: KeyboardEvent) => {
    const current = Math.round((rating ?? 0) / STEP) * STEP;
    const next = {
      ArrowRight: current + STEP, ArrowUp: current + STEP,
      ArrowLeft: current - STEP, ArrowDown: current - STEP,
      Home: 0, End: 100, Delete: 0, Backspace: 0,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(Math.min(Math.max(next, 0), 100) || null);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-labelledby={labelledBy}
      aria-valuemin={0}
      aria-valuemax={5}
      aria-valuenow={(rating ?? 0) / 20}
      aria-valuetext={rating === null ? 'Not rated' : `${(rating / 20).toFixed(1)} out of 5`}
      onKeyDown={onKeyDown}
      onPointerLeave={() => setHovered(null)}
      className="-mx-1 flex w-fit touch-manipulation rounded-tag"
    >
      {Array.from({ length: 5 }, (_, star) => (
        <span key={star} className="relative px-1 py-1.5">
          <Star strokeWidth={0} className="size-7 fill-overlay-heavy pointer-coarse:size-8" />
          <span
            aria-hidden
            className="absolute inset-y-1.5 left-1 overflow-hidden"
            style={{ width: `calc((100% - 0.5rem) * ${Math.min(Math.max(shown / 20 - star, 0), 1)})` }}
          >
            <Star strokeWidth={0} className="size-7 fill-accent pointer-coarse:size-8" />
          </span>
          {[1, 2].map(half => {
            const value = star * 20 + half * STEP;
            return (
              <button
                key={half}
                type="button"
                tabIndex={-1}
                aria-hidden
                data-rating={value}
                className={cn('absolute inset-y-0 w-1/2', half === 1 ? 'left-0' : 'right-0')}
                onPointerEnter={event => event.pointerType === 'mouse' && setHovered(value)}
                onClick={() => {
                  onChange(value === rating ? null : value);
                  setHovered(null);
                }}
              />
            );
          })}
        </span>
      ))}
    </div>
  );
};

export default StarInput;
