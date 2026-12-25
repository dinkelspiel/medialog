'use client';

import { add, format } from 'date-fns';
import { Calendar as CalendarIcon } from 'lucide-react';
import { Dispatch, SetStateAction } from 'react';

import { cn } from '@/lib/utils';
import { Calendar } from './calendar';
import { fieldClasses } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { TimePicker } from './time-picker';

export function DateTimePicker({
  date,
  setDate,
  id,
}: {
  date: Date | null;
  setDate: Dispatch<SetStateAction<Date | null>>;
  id?: string;
}) {
  /**
   * carry over the current time when a user clicks a new day
   * instead of resetting to 00:00
   */
  const handleSelect = (newDay: Date | null) => {
    if (!newDay) return;
    if (!date) {
      setDate(newDay);
      return;
    }
    const diff = newDay.getTime() - date.getTime();
    const diffInDays = diff / (1000 * 60 * 60 * 24);
    const newDateFull = add(date, { days: Math.ceil(diffInDays) });
    setDate(newDateFull);
  };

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
          selected={date ? date : undefined}
          defaultMonth={date ? date : undefined}
          onSelect={d => handleSelect(d ? d : null)}
          autoFocus
        />
        <div className="border-t border-line-faint p-3">
          <TimePicker setDate={setDate} date={date} />
        </div>
      </PopoverContent>
    </Popover>
  );
}
