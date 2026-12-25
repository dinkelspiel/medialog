import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

/** A page with a `Header`: the bar, then the content. */
const HeaderLayout = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <div className={cn('flex min-h-full flex-col', className)}>{children}</div>
);

export default HeaderLayout;
