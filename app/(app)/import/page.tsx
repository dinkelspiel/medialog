import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { validateSessionToken } from '@/server/auth/validateSession';
import { api, HydrateClient } from '@/trpc/server';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Importer from './_components/importer';

export const metadata: Metadata = { title: 'Import and export | Medialog' };

const Page = async () => {
  if (!(await validateSessionToken())) redirect('/auth/login?redirect=/import');
  await Promise.all([api.transfer.imports.prefetch(), api.settings.getDefaultVisibility.prefetch()]);
  return (
    <HeaderLayout>
      <Header titleComponent="Import and export" />
      <HydrateClient>
        <Importer />
      </HydrateClient>
    </HeaderLayout>
  );
};

export default Page;
