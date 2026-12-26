import { cn } from '@/lib/utils';

/** Give it the size of what it stands for. Hidden from screen readers: say "Loading…" once beside a group of them. */
const Skeleton = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div
    aria-hidden
    className={cn(
      'animate-breathe rounded-row bg-overlay-strong',
      className
    )}
    {...props}
  />
);

export { Skeleton };
