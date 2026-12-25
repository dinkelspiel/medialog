import prisma from '@/server/db';
import { Metadata } from 'next';
import { redirect } from 'next/navigation';
import Client from './client';

export const metadata: Metadata = { title: 'Reset password · Medialog' };

const Page = async ({
  searchParams: _searchParams,
}: {
  searchParams: Promise<{ id: string }>;
}) => {
  const searchParams = await _searchParams;
  const forgotPassword = await prisma.userForgotPassword.findFirst({
    where: {
      id: searchParams.id,
      used: false,
    },
    include: {
      user: true,
    },
  });

  if (!forgotPassword) {
    return redirect('/');
  }

  return <Client forgotPassword={forgotPassword} />;
};

export default Page;
