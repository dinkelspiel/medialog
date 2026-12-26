'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { cn } from '@/lib/utils';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { Database, MonitorSmartphone, SunMoon, UserRound, UserRoundCog } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import SectionLabel from '../sectionLabel';
import AccountSection from '../settings/account';
import Appearance from '../settings/appearance';
import Data from '../settings/data';
import Devices from '../settings/devices';
import Profile from '../settings/profile';
import { sidebarRow } from '../sidebar';
import UserAvatar from '../userAvatar';

const sections = [
  { value: 'appearance', name: 'Appearance', icon: SunMoon, Content: Appearance },
  { value: 'profile', name: 'Profile', icon: UserRound, Content: Profile },
  { value: 'account', name: 'Account', icon: UserRoundCog, Content: AccountSection },
  { value: 'devices', name: 'Devices and apps', icon: MonitorSmartphone, Content: Devices },
  { value: 'data', name: 'Your data', icon: Database, Content: Data },
];

/** Where the window has its sidebar, so that the arrow keys follow the way the tabs lie. */
const wide = '(min-width: 1024px)';
const useWide = () =>
  useSyncExternalStore(
    onChange => {
      const query = window.matchMedia(wide);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(wide).matches,
    () => true
  );

const Settings = () => {
  const user = useAuthUser();
  const isWide = useWide();

  return (
    <TabsPrimitive.Root
      defaultValue="appearance"
      orientation={isWide ? 'vertical' : 'horizontal'}
      className="grid min-h-full max-lg:grid-rows-[auto_1fr] lg:h-full lg:grid-cols-[240px_1fr] lg:grid-rows-[minmax(0,1fr)]"
    >
      <aside className="flex flex-col gap-4 border-line-faint bg-surface-0 p-4 max-lg:gap-3 max-lg:border-b lg:border-r lg:p-2">
        <div className="flex items-center gap-2.5 lg:p-2">
          {user && <UserAvatar user={user} className="size-8.5" />}
          <div className="min-w-0 pr-10 lg:pr-0">
            <div className="truncate font-medium">{user?.username}</div>
            <div className="truncate text-small text-fg-secondary">
              {user?.email}
            </div>
          </div>
        </div>
        <div>
          <SectionLabel className="px-2 pb-1.5 max-lg:hidden">General</SectionLabel>
          {/* On phones the rows wrap, so that all five are in sight. */}
          <TabsPrimitive.List aria-label="Settings" className="flex flex-wrap gap-0.5 lg:flex-col">
            {sections.map(({ value, name, icon: Icon }) => (
              <TabsPrimitive.Trigger
                key={value}
                value={value}
                className={cn(
                  sidebarRow,
                  'data-[state=active]:bg-overlay-strong data-[state=active]:text-fg max-lg:w-auto'
                )}
              >
                <Icon /> {name}
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
        </div>
      </aside>

      {/* All stay mounted: what was typed in one is still there after a look at another. */}
      {sections.map(({ value, Content }) => (
        <TabsPrimitive.Content
          key={value}
          value={value}
          forceMount
          className="flex min-w-0 scroll-pt-14 flex-col px-4 pb-4 -outline-offset-2 data-[state=inactive]:hidden lg:overflow-y-auto lg:px-8 lg:pb-8 [&_:is(a,button,input,textarea)]:scroll-mt-16"
        >
          <Content />
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
};

export default Settings;
