'use client';

import { cn } from '@/lib/utils';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** One row in a sidebar or a phone's menu: 32px, or 44px under a finger. */
export const sidebarRow =
  'flex h-8 w-full shrink-0 cursor-pointer select-none items-center gap-2.5 whitespace-nowrap rounded-row px-2 text-body font-medium text-fg-secondary -outline-offset-2 hover:bg-overlay hover:text-fg active:bg-overlay-strong aria-[current=page]:bg-overlay-strong aria-[current=page]:text-fg pointer-coarse:h-11 [&_svg]:size-4 [&_svg]:shrink-0';

export const SidebarButton = ({
  href,
  active: activePath,
  className,
  ...props
}: React.ComponentProps<typeof Link> & {
  href: string;
  /** The row is selected on every path that starts with this. Without it: with `href`. */
  active?: string;
}) => {
  const path = usePathname() ?? '';

  return (
    <Link
      href={href}
      aria-current={path.startsWith(activePath ?? href) ? 'page' : undefined}
      className={cn(sidebarRow, className)}
      {...props}
    />
  );
};
