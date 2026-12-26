import { validateSessionToken } from '@/server/auth/validateSession';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import People from './people';

export const metadata: Metadata = { title: 'Find people | Medialog' };

const Page = async () => {
  if (!(await validateSessionToken())) redirect('/auth/login?redirect=/community/people');
  await api.social.people.prefetch({ query: '' });
  return (
    <HydrateClient>
      <People />
    </HydrateClient>
  );
};

export default Page;
