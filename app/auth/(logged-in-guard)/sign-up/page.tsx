import { safeRedirect } from '@/lib/safeRedirect';
import { validateSessionToken } from '@/server/auth/validateSession';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import SignUpForm from './form';

export const metadata: Metadata = { title: 'Sign up · Medialog' };

// Signed in already: straight on to where they were going (?redirect=, same-site paths only) or the dashboard.
const Page = async ({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>;
}) => {
  const raw = (await searchParams).redirect;
  const redirectTo = safeRedirect(typeof raw === 'string' ? raw : null);
  if ((await validateSessionToken()) !== null) {
    redirect(redirectTo ?? '/dashboard');
  }
  return <SignUpForm redirectTo={redirectTo} />;
};

export default Page;
