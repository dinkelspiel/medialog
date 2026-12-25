import { Toaster } from '@/components/ui/sonner';
import { ReactNode } from 'react';
import { MobileNav } from './mobileNav';
import { AppSidebar } from './sidebar';

export const LoggedIn = ({ children }: { children: ReactNode }) => (
  <>
    <AppSidebar />
    <main className="min-w-0 flex-1 pb-14 lg:pb-0">{children}</main>
    <MobileNav />
    <Toaster aboveNavigation />
  </>
);
