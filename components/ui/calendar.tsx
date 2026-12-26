import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

const navButton = cn(
  buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
  'aria-disabled:text-fg-disabled'
);

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: CalendarProps) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-3', className)}
      classNames={{
        months: 'relative flex flex-col gap-4 sm:flex-row',
        month: 'grid gap-2',
        month_caption: 'flex h-7 items-center px-2',
        // Month and year are two native lists that lie, unseen, over their words.
        dropdowns: 'flex gap-2',
        dropdown_root: 'relative rounded-tag hover:bg-overlay has-focus-visible:outline-2 has-focus-visible:outline-focus',
        dropdown: 'absolute inset-0 w-full cursor-pointer opacity-0',
        caption_label: 'inline-flex items-center gap-1 text-body font-medium',
        nav: 'absolute right-0 top-0 flex gap-1',
        button_previous: navButton,
        button_next: navButton,
        month_grid: 'border-collapse',
        weekday: 'size-9 text-caption font-normal text-fg-tertiary',
        day: 'p-0 text-center tabular-nums',
        day_button:
          'inline-flex size-9 items-center justify-center rounded-poster text-body text-inherit hover:bg-overlay in-aria-selected:hover:bg-transparent',
        selected: 'rounded-poster bg-action font-medium text-on-action',
        today: 'not-aria-selected:font-semibold not-aria-selected:text-accent-fg',
        outside: 'not-aria-selected:text-fg-tertiary',
        disabled: 'text-fg-disabled',
        range_middle: 'rounded-none bg-accent-tint text-fg',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        // It says data-mode="single" on itself, which here is a mode of colours, and one that isn't dark.
        Root: ({ rootRef, ...root }) => <div ref={rootRef} {...root} data-mode={undefined} />,
        Chevron: ({ orientation }) => {
          if (orientation === 'left') return <ChevronLeft className="size-4" />;
          if (orientation === 'down') return <ChevronDown className="size-3.5 text-fg-tertiary" />;
          return <ChevronRight className="size-4" />;
        },
      }}
      {...props}
    />
  );
}

export { Calendar };
