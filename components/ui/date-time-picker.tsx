'use client';

import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Calendar } from './calendar';
import { fieldClasses, Input } from './input';
import { Label } from './label';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

/** A day from a month, and the time beside it. Without a date yet, a day gets the time it is now. */
export function DateTimePicker({
  date,
  setDate,
  id,
}: {
  date: Date | null;
  setDate: (date: Date) => void;
  id: string;
}) {
  const at = (day: Date, hours: number, minutes: number) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
  const { hours, minutes } = { hours: (date ?? new Date()).getHours(), minutes: (date ?? new Date()).getMinutes() };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          className={cn(
            fieldClasses,
            'flex h-8.75 items-center gap-2 tabular-nums data-[state=open]:bg-overlay-strong pointer-coarse:h-10',
            !date && 'text-fg-tertiary'
          )}
        >
          <CalendarIcon className="size-4 shrink-0 text-fg-tertiary" />
          <span className="truncate">
            {date ? format(date, 'MMM d, yyyy, HH:mm') : 'Pick a date'}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(1950, 0)}
          endMonth={new Date(new Date().getFullYear() + 5, 11)}
          selected={date ?? undefined}
          defaultMonth={date ?? undefined}
          onSelect={day => day && setDate(at(day, hours, minutes))}
          autoFocus
        />
        <div className="flex items-center justify-between gap-3 border-t border-line-faint p-3">
          <Label htmlFor={`${id}-time`}>Time</Label>
          <Input
            id={`${id}-time`}
            type="time"
            className="w-auto tabular-nums"
            value={date ? format(date, 'HH:mm') : ''}
            onChange={event => {
              const [h, m] = event.target.value.split(':').map(Number);
              if (h !== undefined && m !== undefined) setDate(at(date ?? new Date(), h, m));
            }}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
