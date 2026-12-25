import prisma from '@/server/db';

export const dynamic = 'force-dynamic';

/** Whether Medialog can do its work: for Docker, and for whoever looks after the server. */
export const GET = async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
};
