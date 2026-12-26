import prisma from '@/server/db';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import 'server-only';

/** Signs the browser out, and ends the session itself: whoever copied the cookie is out too. */
export const endSession = async () => {
  const jar = await cookies();
  const token = jar.get('mlSessionToken')?.value;
  if (token) await prisma.session.deleteMany({ where: { token } });
  jar.delete('mlSessionToken');
  revalidatePath('/dashboard');
};
