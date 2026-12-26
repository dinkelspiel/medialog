'use client';

import AddLog from '@/components/addLog';
import { Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthUser } from './AuthUserContext';
import { navigation } from './sidebar';

/** The bottom bar below 1024px, where there is no sidebar. */
export const MobileNav = () => {
  const user = useAuthUser();
  const path = usePathname() ?? '';
  if (!user) return null;

  const [home, discover, community] = navigation;
  const profile = {
    href: `/@${user.username}`,
    active: `/@${user.username}`,
    label: 'Profile',
    icon: UserRound,
  };

  const item = ({ href, active, label, icon: Icon }: typeof profile) => (
    <Link
      key={href}
      href={href}
      aria-current={path === active || path.startsWith(`${active}/`) ? 'page' : undefined}
      className="group flex flex-col items-center justify-center gap-0.5 rounded-poster text-caption font-medium text-fg-secondary -outline-offset-2 aria-[current=page]:text-fg"
    >
      <Icon className="size-5 group-aria-[current=page]:text-accent-fg" />
      {label}
    </Link>
  );

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-5 border-t border-line-faint bg-surface-0 px-1 lg:hidden"
    >
      {item(home!)}
      {item(discover!)}
      <AddLog>
        <button
          type="button"
          aria-label="Log media"
          className="m-auto flex size-10 items-center justify-center rounded-full bg-action text-on-action shadow-1 active:bg-action-active"
        >
          <Plus className="size-5" />
        </button>
      </AddLog>
      {item(community!)}
      {item(profile)}
    </nav>
  );
};
