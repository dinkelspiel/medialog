import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

/** The title of a section on a page. `count` stands beside it, `action` at the right. */
const StyleHeader = ({
  children,
  count,
  action,
  className,
}: {
  children?: ReactNode;
  count?: number;
  action?: ReactNode;
  className?: string;
}) => (
  <div className={cn('flex w-full items-center justify-between gap-4', className)}>
    <h2 className="text-h4 font-semibold">
      {children}
      {count !== undefined && (
        <span className="ml-2 font-normal tabular-nums text-fg-tertiary">
          {count}
        </span>
      )}
    </h2>
    {action}
  </div>
);

export default StyleHeader;
