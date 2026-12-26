import prisma from '@/server/db';

/** Somebody's picture. Its hash is in the address, so a browser may keep it for good and a new one has a new address. */
export const GET = async (_: Request, { params }: { params: Promise<{ userId: string; file: string }> }) => {
  const { userId, file } = await params;
  const avatar = await prisma.userAvatar.findFirst({ where: { userId: Number(userId) || 0, hash: file.replace(/\.webp$/, '') }, select: { image: true } });
  if (!avatar) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(avatar.image), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
};
