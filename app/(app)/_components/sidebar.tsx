'use client';

import AddLog from '@/components/addLog';
import Logo from '@/components/icons/logo';
import SectionLabel from '@/components/sectionLabel';
import { SidebarButton, sidebarRow } from '@/components/sidebar';
import { useMediaTypeFilters } from '@/components/useMediaTypeFilters';
import { cn } from '@/lib/utils';
import * as TogglePrimitive from '@radix-ui/react-toggle';
import {
  Book,
  Check,
  Compass,
  Film,
  Home,
  Plus,
  Tv,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { useAppStore } from '../state';
import { Feedback } from './feedback';

export const navigation = [
  { href: '/dashboard', active: '/dashboard', label: 'Home', icon: Home },
  { href: '/discover', active: '/discover', label: 'Discover', icon: Compass },
  {
    href: '/community/feed',
    active: '/community',
    label: 'Community',
    icon: UsersRound,
  },
];

export const Version = () => (
  <div className="truncate px-2 font-mono text-caption text-fg-tertiary">
    {process.env.GIT_COMMIT
      ? `${process.env.GIT_COMMIT}@${process.env.GIT_BRANCH}`
      : 'dev'}
  </div>
);

/** The app's sidebar, from 1024px. Closed, it has no width and nothing in it can be focused. */
export const AppSidebar = () => {
  const { sidebarOpen } = useAppStore();

  return (
    <aside
      inert={!sidebarOpen}
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 overflow-hidden bg-surface-0 transition-[width] duration-250 ease-out lg:block',
        sidebarOpen ? 'w-60' : 'w-0'
      )}
    >
      <div className="flex h-full w-60 flex-col gap-4 overflow-y-auto border-r border-line-faint p-2">
        <Link
          href="/dashboard"
          className="flex h-9 shrink-0 items-center gap-2.5 rounded-row px-1.5 text-body font-semibold -outline-offset-2"
        >
          <Logo className="size-6 rounded-row" />
          Medialog
        </Link>

        <AddLog>
          <button
            type="button"
            className={cn(
              sidebarRow,
              'h-9 rounded-field bg-surface-3 text-fg shadow-1 outline-offset-2 hover:bg-surface-3 hover:layer-overlay active:layer-overlay-strong'
            )}
          >
            <Plus className="text-accent-fg" />
            Log media
          </button>
        </AddLog>

        <nav className="flex flex-col gap-0.5">
          {navigation.map(({ href, active, label, icon: Icon }) => (
            <SidebarButton key={href} href={href} active={active}>
              <Icon />
              {label}
            </SidebarButton>
          ))}
        </nav>

        <SidebarCategoryFilters />

        <div className="mt-auto flex flex-col gap-1.5 pb-1">
          <Feedback />
          <Version />
        </div>
      </div>
    </aside>
  );
};

const categories = [
  { key: 'movie', label: 'Movies', icon: Film, color: 'text-type-movie' },
  { key: 'book', label: 'Books', icon: Book, color: 'text-type-book' },
  { key: 'series', label: 'TV series', icon: Tv, color: 'text-type-series' },
] as const;

/** Which kinds of media every page shows. */
export const SidebarCategoryFilters = () => {
  const { filters, setFilters } = useMediaTypeFilters();

  return (
    <div className="flex flex-col gap-0.5">
      <SectionLabel className="px-2 pb-1.5">Categories</SectionLabel>
      {categories.map(({ key, label, icon: Icon, color }) => (
        <TogglePrimitive.Root
          key={key}
          className={cn(sidebarRow, filters[key] && 'text-fg')}
          pressed={filters[key]}
          onPressedChange={on => setFilters({ ...filters, [key]: on })}
        >
          <Icon className={filters[key] ? color : 'text-fg-tertiary'} />
          {label}
          {filters[key] && <Check className="ml-auto text-fg-secondary" />}
        </TogglePrimitive.Root>
      ))}
    </div>
  );
};
