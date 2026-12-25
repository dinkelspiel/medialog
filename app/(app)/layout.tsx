import BaseLayout from '@/components/layouts/base';
import SidebarLayout from '@/components/layouts/sidebar';
import { validateSessionToken } from '@/server/auth/validateSession';
import { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { AuthUserProvider } from './_components/AuthUserContext';
import { LoggedIn } from './_components/loggedIn';
import { TooltipProvider } from '@/components/ui/tooltip';
import { api, HydrateClient } from '@/trpc/server';
import { EntryIslandProvider } from './_components/EntryIslandContext';

const Layout = async ({ children }: { children: ReactNode }) => {
  const user = await validateSessionToken();

  if (user) {
    // The switches of the sidebar and the bell come with the page.
    await Promise.all([api.settings.getMediaTypeFilters.prefetch(), api.social.unread.prefetch()]);
    return (
      <AuthUserProvider user={user}>
        <TooltipProvider>
          <SidebarLayout>
            <EntryIslandProvider>
              <HydrateClient>
                <LoggedIn>{children}</LoggedIn>
              </HydrateClient>
            </EntryIslandProvider>
          </SidebarLayout>
        </TooltipProvider>
      </AuthUserProvider>
    );
  } else {
    return (
      <BaseLayout>
        <TooltipProvider>
          <AuthUserProvider user={null}>
            <main>{children}</main>
            <Toaster />
          </AuthUserProvider>
        </TooltipProvider>
      </BaseLayout>
    );
  }
};

export default Layout;
