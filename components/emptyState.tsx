import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

/**
 * What a list says when there is nothing in it. `ghost` hints at what would be there: posters or rows. Say "nothing yet"
 * and how to begin when the list is empty, "nothing matches" when a filter hides it.
 */
const EmptyState = ({
  title,
  children,
  action,
  ghost = 'posters',
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  ghost?: 'posters' | 'rows' | 'none';
  className?: string;
}) => (
  <div
    className={cn(
      'flex flex-col items-center gap-1 px-4 py-12 text-center',
      className
    )}
  >
    {ghost === 'posters' && (
      <div aria-hidden className="mb-5 flex items-end gap-2">
        <div className="aspect-2/3 w-12 origin-bottom-right -rotate-6 rounded-poster bg-overlay" />
        <div className="aspect-2/3 w-14 rounded-poster bg-overlay-strong" />
        <div className="aspect-2/3 w-12 origin-bottom-left rotate-6 rounded-poster bg-overlay" />
      </div>
    )}
    {ghost === 'rows' && (
      <div aria-hidden className="mb-5 flex w-48 flex-col gap-2.5">
        {['w-28', 'w-20', 'w-24'].map((width, idx) => (
          <div
            key={width}
            className={cn('flex items-center gap-2.5', idx === 2 && 'opacity-50')}
          >
            <div className="h-7 w-5 rounded-tag bg-overlay-strong" />
            <div className={cn('h-2 rounded-full bg-overlay-strong', width)} />
          </div>
        ))}
      </div>
    )}
    <p className="text-body font-medium">{title}</p>
    {children && (
      <p className="max-w-80 text-body text-pretty text-fg-secondary">
        {children}
      </p>
    )}
    {action && <div className="mt-4 flex gap-2">{action}</div>}
  </div>
);

export default EmptyState;
