import SectionLabel from '@/components/sectionLabel';
import { statuses } from '@/components/status';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import {
  ArrowDownWideNarrow,
  Dices,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { FilterStyle, useDashboardStore } from '../state';
import { Entry, UserEntry, UserEntryStatus } from '@/prisma/generated/browser';
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { DualRangeSlider } from '@/components/ui/dual-range-slider';

export const shouldBeFiltered = (
  userEntry: UserEntry & { entry: Entry },
  filterState?: {
    filterStatus: string;
    filterRatingRange: [number, number];
  }
) => {
  const state = filterState ?? useDashboardStore.getState();

  if (state.filterStatus !== 'all' && userEntry.status !== state.filterStatus) {
    return true;
  }

  if (
    ((userEntry.rating === null &&
      (state.filterRatingRange[0] !== 0 || state.filterRatingRange[1] !== 100)) ||
      (userEntry.rating !== null &&
        (userEntry.rating > state.filterRatingRange[1] ||
          userEntry.rating < state.filterRatingRange[0]))) &&
    state.filterStatus !== 'planning'
  ) {
    return true;
  }

  return false;
};

const sortings: Record<FilterStyle, string> = {
  'rating-desc': 'Highest rated',
  'rating-asc': 'Lowest rated',
  az: 'Title',
  completed: 'Last completed',
  updated: 'Last updated',
};

const isMac = () => navigator.platform.toLowerCase().includes('mac');
const never = () => () => {};

/** Search, sort and filters for a library: the dashboard's and a watchlist's. */
export const FilterView = ({ className }: { className?: string }) => {
  const {
    userEntries,
    filterStatus,
    setFilterStatus,
    filterTitle,
    setFilterTitle,
    filterStyle,
    setFilterStyle,
    filterRatingRange,
    setFilterRatingRange,
    setSelectedUserEntry,
  } = useDashboardStore();
  const id = useId();
  const mac = useSyncExternalStore(never, isMac, () => false);

  // Shortcut for search

  const searchTitleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((isMac() ? e.metaKey : e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        e.stopPropagation();

        searchTitleRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const [lowest, highest] = filterRatingRange;
  const isFiltered = filterStatus !== 'all' || lowest !== 0 || highest !== 100;
  const availableEntries = userEntries.filter(
    userEntry => !shouldBeFiltered(userEntry)
  );

  return (
    <div className={cn('flex w-full items-center gap-2', className)}>
      <div className="relative flex-1 lg:w-80 lg:flex-none">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" />
        <Input
          ref={searchTitleRef}
          type="search"
          aria-label="Search by title"
          value={filterTitle}
          onChange={e => setFilterTitle(e.target.value)}
          className="pl-8.5 lg:pr-16"
          placeholder="Search by title"
        />
        {!filterTitle && (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 font-mono text-caption text-fg-tertiary lg:block">
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={!!filterTitle}>
            <ArrowDownWideNarrow />
            Sort
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={filterStyle}
            onValueChange={e => setFilterStyle(e as FilterStyle)}
          >
            {(Object.keys(sortings) as FilterStyle[]).map(style => (
              <DropdownMenuRadioItem key={style} value={style}>
                {sortings[style]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <Sheet>
        <SheetTrigger asChild>
          <Button size="sm" variant="outline" className="relative">
            <SlidersHorizontal />
            Filter
            {isFiltered && (
              <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface-1 bg-accent">
                <span className="sr-only">Filters are on</span>
              </span>
            )}
          </Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Filter</SheetTitle>
            <SheetDescription>Show only some of the library.</SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-2">
            <SectionLabel id={`${id}-status`}>Status</SectionLabel>
            <RadioGroup
              aria-labelledby={`${id}-status`}
              className="-mx-2 gap-0.5"
              value={filterStatus}
              onValueChange={e =>
                setFilterStatus(e as UserEntryStatus | undefined)
              }
            >
              {(['all', ...Object.keys(statuses)] as const).map(value => {
                const status =
                  value === 'all' ? undefined : statuses[value as UserEntryStatus];
                return (
                  <label
                    key={value}
                    className="flex h-9 cursor-pointer items-center gap-2.5 rounded-row px-2 font-medium text-fg-secondary hover:bg-overlay has-data-[state=checked]:text-fg pointer-coarse:h-11"
                  >
                    <RadioGroupItem value={value} />
                    {status?.label ?? 'All'}
                    {status && (
                      <status.icon className={cn('ml-auto size-4', status.color)} />
                    )}
                  </label>
                );
              })}
            </RadioGroup>
          </div>

          {/* What is planned has no rating yet. */}
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <SectionLabel>Rating</SectionLabel>
              <span className="text-small tabular-nums text-fg-secondary">
                {lowest / 20} – {highest / 20}
              </span>
            </div>
            <DualRangeSlider
              aria-label="rating"
              disabled={filterStatus === 'planning'}
              max={100}
              value={filterRatingRange}
              onValueChange={value =>
                setFilterRatingRange(value as [number, number])
              }
            />
          </div>

          <Button
            className="mt-auto w-full"
            variant="outline"
            disabled={availableEntries.length === 0}
            onClick={() => {
              const index = Math.floor(Math.random() * availableEntries.length);
              setSelectedUserEntry(availableEntries[index]!.id);
            }}
          >
            <Dices />
            Pick one at random
          </Button>
        </SheetContent>
      </Sheet>
    </div>
  );
};
