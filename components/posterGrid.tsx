import { cn } from '@/lib/utils';
import { Skeleton } from './ui/skeleton';

/** Columns of 148px and up, never fewer than three. */
const PosterGrid = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    className={cn(
      'mx-auto grid w-full max-w-7xl grid-cols-[repeat(auto-fill,minmax(148px,1fr))] gap-3 max-sm:grid-cols-3 max-sm:gap-2',
      className
    )}
    {...props}
  />
);

/** Put these in the grid while the posters load, also behind the ones already there. */
export const PosterSkeletons = ({ count = 24 }: { count?: number }) => (
  <>
    <span role="status" className="sr-only">
      Loading…
    </span>
    {Array.from({ length: count }, (_, i) => (
      <Skeleton key={i} className="aspect-2/3 rounded-poster" />
    ))}
  </>
);

export default PosterGrid;
