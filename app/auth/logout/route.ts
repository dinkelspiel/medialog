import { endSession } from '@/server/auth/logout';
import { redirect } from 'next/navigation';

export const GET = async () => {
  await endSession();
  redirect('/');
};
