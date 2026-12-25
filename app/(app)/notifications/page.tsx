import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { NotificationList } from '@/components/social/notifications';
import { validateSessionToken } from '@/server/auth/validateSession';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = { title: 'Notifications · Medialog' };

const Page = async () => {
  if (!(await validateSessionToken())) redirect('/auth/login?redirect=/notifications');
  return (
    <HeaderLayout>
      <Header titleComponent="Notifications" />
      <div className="mx-auto w-full max-w-170 px-2 py-4 lg:py-6">
        <NotificationList />
      </div>
    </HeaderLayout>
  );
};

export default Page;
