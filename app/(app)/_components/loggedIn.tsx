'use client';

import { Toaster } from '@/components/ui/sonner';
import { api } from '@/trpc/react';
import { useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { useAuthUser } from './AuthUserContext';
import { MobileNav } from './mobileNav';
import { AppSidebar } from './sidebar';

/** An account from before there were time zones gets the browser's, once. After that every sign-in says it. */
const useTimeZone = () => {
  const user = useAuthUser();
  const router = useRouter();
  const { mutate } = api.settings.setTimeZone.useMutation({ onSuccess: () => router.refresh() });
  const isMissing = !!user && !user.timeZone;
  useEffect(() => {
    if (isMissing) mutate({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }, [isMissing, mutate]);
};

export const LoggedIn = ({ children }: { children: ReactNode }) => {
  useTimeZone();
  return (
    <>
      <AppSidebar />
      <main className="min-w-0 flex-1 pb-14 lg:pb-0">{children}</main>
      <MobileNav />
      <Toaster aboveNavigation />
    </>
  );
};
