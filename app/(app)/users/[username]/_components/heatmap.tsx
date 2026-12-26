'use client';

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { KeyboardEvent, useState } from 'react';

const shade = (count: number) => {
  if (count === 0) return 'bg-overlay';
  if (count === 1) return 'bg-success-solid/35';
  if (count === 2) return 'bg-success-solid/55';
  if (count < 5) return 'bg-success-solid/78';
  return 'bg-success-solid';
};

/** "2026-12-25" as "Fri, Dec 25, 2026", in no zone at all. */
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

/** What fits on a phone: half a year. */
const PHONE_WEEKS = 26;

/**
 * A calendar with a column for each week, Monday at the top, and this week at the right: the oldest day is top left, and
 * the days of this week that are still to come are left out. One tab stop; the arrow keys move between the days.
 */
const Heatmap = ({ days }: { days: { day: string; count: number }[] }) => {
  const [current, setCurrent] = useState(days.length - 1);
  const weeks = Math.ceil(days.length / 7);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const squares = Array.from(event.currentTarget.querySelectorAll('button'));
    const next = {
      ArrowLeft: current - 7,
      ArrowRight: current + 7,
      ArrowUp: current - 1,
      ArrowDown: current + 1,
      // On a phone the first ones aren't there.
      Home: squares.findIndex(square => square.offsetParent !== null),
      End: days.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    squares[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={`Activity on each day of the last ${weeks} weeks`}
      onKeyDown={move}
      className="grid auto-cols-fr grid-flow-col grid-rows-7 gap-[3px] rounded-card border bg-surface-2 p-4"
    >
      {days.map((day, idx) => {
        const label = `${dayLabel(day.day)}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`;
        return (
          <Tooltip key={day.day}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={label}
                tabIndex={idx === current ? 0 : -1}
                onFocus={() => setCurrent(idx)}
                className={cn(
                  'aspect-square w-full cursor-default rounded-[3px]',
                  idx < (weeks - PHONE_WEEKS) * 7 && 'max-sm:hidden',
                  shade(day.count)
                )}
              />
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
};

export default Heatmap;
