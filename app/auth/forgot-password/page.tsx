import { findResetLink } from '@/server/auth/resetLink';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Client from './client';

export const metadata: Metadata = {
  title: 'Reset password · Medialog',
  // The address of this page is the secret: it isn't sent to the next page.
  referrer: 'no-referrer',
};

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) => {
  const link = await findResetLink((await searchParams).id);

  if (!link) {
    return redirect('/');
  }

  return <Client id={link.id} username={link.user.username} />;
};

export default Page;
