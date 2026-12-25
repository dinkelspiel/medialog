'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { Feedback } from '@/app/(app)/_components/feedback';
import {
  SidebarCategoryFilters,
  Version,
} from '@/app/(app)/_components/sidebar';
import { useAppStore } from '@/app/(app)/state';
import SettingsView from '@/components/islands/settings';
import { cn } from '@/lib/utils';
import { LogIn, Menu, PanelLeft, Settings } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useState } from 'react';
import { IslandDialog } from './islands/islands';
import { sidebarRow } from './sidebar';
import { Button } from './ui/button';
import { Drawer, DrawerContent, DrawerTitle, DrawerTrigger } from './ui/drawer';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

/**
 * The bar above a page. `children` (search, sort, filters) stand in its middle. On phones they take a line of their own,
 * and that line stays when you scroll while the title goes.
 */
export const Header = ({
  className,
  titleComponent,
  children,
}: {
  className?: string;
  titleComponent: ReactNode;
  children?: ReactNode;
}) => {
  const user = useAuthUser();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { setSidebarOpen, sidebarOpen } = useAppStore();

  return (
    <header
      className={cn(
        'sticky z-20 flex flex-wrap items-center gap-x-2 border-b border-line-faint bg-surface-1 px-4 lg:top-0 lg:h-13 lg:flex-nowrap lg:px-3',
        children ? '-top-13' : 'top-0',
        className
      )}
    >
      <div className="flex h-13 min-w-0 flex-1 items-center gap-1.5">
        {user && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="icon-sm"
                variant="ghost"
                className="hidden lg:flex"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(!sidebarOpen)}
              >
                <PanelLeft />
                <span className="sr-only">Sidebar</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            </TooltipContent>
          </Tooltip>
        )}
        <h1 className="min-w-0 truncate text-lead font-semibold lg:text-body lg:font-medium">
          {titleComponent}
        </h1>
      </div>

      {children && (
        <div className="order-last flex w-full min-w-0 pb-2.5 lg:order-none lg:w-auto lg:pb-0">
          {children}
        </div>
      )}

      <div className="flex items-center justify-end gap-1 lg:flex-1">
        {!user && (
          <Button asChild size="sm">
            <Link href="/auth/login">
              <LogIn /> Sign in
            </Link>
          </Button>
        )}
        {user && (
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="hidden lg:flex"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Settings />
                  <span className="sr-only">Settings</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>Settings</TooltipContent>
            </Tooltip>
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="hidden pl-1.5 text-fg lg:flex"
            >
              <Link href={`/@${user.username}`}>
                <span className="flex size-5.5 items-center justify-center rounded-full bg-accent-tint text-caption font-semibold uppercase text-accent-fg">
                  {user.username[0]}
                </span>
                {user.username}
              </Link>
            </Button>

            <Drawer>
              <DrawerTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="-mr-2 lg:hidden"
                >
                  <Menu />
                  <span className="sr-only">Menu</span>
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerTitle className="sr-only">Menu</DrawerTitle>
                <div className="flex flex-col gap-4 px-2 pb-4 pt-2">
                  <SidebarCategoryFilters />
                  <div className="flex flex-col gap-0.5 border-t border-line-faint pt-3">
                    <button
                      type="button"
                      className={sidebarRow}
                      onClick={() => setSettingsOpen(true)}
                    >
                      <Settings /> Settings
                    </button>
                    <Feedback />
                  </div>
                  <Version />
                </div>
              </DrawerContent>
            </Drawer>
          </>
        )}
      </div>

      <IslandDialog
        open={settingsOpen}
        setOpen={setSettingsOpen}
        title="Settings"
        className="lg:h-150 lg:max-w-220"
      >
        <SettingsView />
      </IslandDialog>
    </header>
  );
};
