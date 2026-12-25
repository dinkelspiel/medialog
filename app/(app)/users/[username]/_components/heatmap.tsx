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

/** "2026-12-25" as "Dec 25, 2026", in no zone at all. */
const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

/** A square for each day, the newest first. One tab stop; the arrow keys move between the days. */
const Heatmap = ({ days }: { days: { day: string; count: number }[] }) => {
  const [current, setCurrent] = useState(0);

  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const squares = Array.from(event.currentTarget.querySelectorAll('button'));
    const columns = squares.filter(
      square => square.offsetTop === squares[0]!.offsetTop
    ).length;
    const next = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current - columns,
      ArrowDown: current + columns,
      Home: 0,
      End: days.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    squares[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={`Activity on each of the last ${days.length} days`}
      onKeyDown={move}
      className="grid grid-cols-[repeat(auto-fill,12px)] justify-between gap-1 rounded-card border bg-surface-2 p-4"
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
                  'size-3 cursor-default rounded-[3px]',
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
