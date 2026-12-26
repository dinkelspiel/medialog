import SectionLabel from '@/components/sectionLabel';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DualRangeSlider } from '@/components/ui/dual-range-slider';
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
import { ArrowDownWideNarrow, Search, SlidersHorizontal } from 'lucide-react';
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';

export type DiscoverSort = 'az' | 'rating';
export type DiscoverLibraryStatus = 'all' | 'in-library' | 'not-in-library';

const sortings: Record<DiscoverSort, string> = {
  rating: 'Highest rated',
  az: 'Title',
};

const libraryStatuses: Record<DiscoverLibraryStatus, string> = {
  all: 'All',
  'in-library': 'In my library',
  'not-in-library': 'Not in my library',
};

const isMac = () => navigator.platform.toLowerCase().includes('mac');
const never = () => () => {};

/** Search, sort and filters for discover. They look and are named like the dashboard's. */
export const DiscoverFilters = ({
  sort,
  setSort,
  query,
  setQuery,
  libraryStatus,
  setLibraryStatus,
  ratingRange,
  setRatingRange,
}: {
  sort: DiscoverSort;
  setSort: (sort: DiscoverSort) => void;
  query: string;
  setQuery: (query: string) => void;
  libraryStatus: DiscoverLibraryStatus;
  setLibraryStatus: (status: DiscoverLibraryStatus) => void;
  ratingRange: [number, number];
  setRatingRange: (range: [number, number]) => void;
}) => {
  const id = useId();
  const mac = useSyncExternalStore(never, isMac, () => false);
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

  const [lowest, highest] = ratingRange;
  const isFiltered = libraryStatus !== 'all' || lowest !== 0 || highest !== 100;

  return (
    <div className="flex w-full items-center gap-2">
      <div className="relative flex-1 lg:w-80 lg:flex-none">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary" />
        <Input
          ref={searchTitleRef}
          type="search"
          aria-label="Search by title"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="pl-8.5 lg:pr-16"
          placeholder="Search by title"
        />
        {!query && (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 font-mono text-caption text-fg-tertiary lg:block">
            {mac ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={!!query}>
            <ArrowDownWideNarrow />
            Sort
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>Sort by</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={sort}
            onValueChange={value => setSort(value as DiscoverSort)}
          >
            {(Object.keys(sortings) as DiscoverSort[]).map(value => (
              <DropdownMenuRadioItem key={value} value={value}>
                {sortings[value]}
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
            <SheetDescription>Show only some of the entries.</SheetDescription>
          </SheetHeader>

          <div className="flex flex-col gap-2">
            <SectionLabel id={`${id}-library`}>Library</SectionLabel>
            <RadioGroup
              aria-labelledby={`${id}-library`}
              className="-mx-2 gap-0.5"
              value={libraryStatus}
              onValueChange={value =>
                setLibraryStatus(value as DiscoverLibraryStatus)
              }
            >
              {(Object.keys(libraryStatuses) as DiscoverLibraryStatus[]).map(
                value => (
                  <label
                    key={value}
                    className="flex h-9 cursor-pointer items-center gap-2.5 rounded-row px-2 font-medium text-fg-secondary hover:bg-overlay has-data-[state=checked]:text-fg pointer-coarse:h-11"
                  >
                    <RadioGroupItem value={value} />
                    {libraryStatuses[value]}
                  </label>
                )
              )}
            </RadioGroup>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <SectionLabel>Rating</SectionLabel>
              <span className="text-small tabular-nums text-fg-secondary">
                {lowest / 20} – {highest / 20}
              </span>
            </div>
            <DualRangeSlider
              aria-label="rating"
              max={100}
              value={ratingRange}
              onValueChange={value =>
                setRatingRange(value as [number, number])
              }
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
