import crypto from 'node:crypto';
import prisma from '../../server/db';

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

// Register an app that may connect to Medialog accounts over OAuth2. The secret is shown once and only its hash kept.
export const createOAuthClient = async (options: { name: string; redirectUri: string[] }) => {
  const uris = options.redirectUri.map(u => u.trim()).filter(Boolean);
  for (const uri of uris) {
    try {
      const u = new URL(uri);
      if (!['http:', 'https:'].includes(u.protocol) || u.hash) throw new Error();
    } catch {
      console.error(`Not a usable redirect URI: ${uri}`);
      process.exit(1);
    }
  }
  const clientId = `ml_${crypto.randomBytes(12).toString('hex')}`;
  const clientSecret = crypto.randomBytes(32).toString('base64url');
  await prisma.oAuthClient.create({
    data: { clientId, clientSecretHash: sha256(clientSecret), name: options.name, redirectUris: uris.join('\n') },
  });
  console.log(`Created OAuth client "${options.name}"`);
  console.log(`client_id:     ${clientId}`);
  console.log(`client_secret: ${clientSecret}`);
  console.log('Keep the secret now: it is not stored and cannot be shown again.');
  process.exit(0);
};

export const listOAuthClients = async () => {
  const clients = await prisma.oAuthClient.findMany({
    orderBy: { id: 'asc' },
    include: { _count: { select: { tokens: { where: { revokedAt: null } } } } },
  });
  if (!clients.length) console.log('No OAuth clients.');
  for (const c of clients) {
    console.log(`${c.clientId}  ${c.name}  (${c._count.tokens} active tokens, created ${c.createdAt.toISOString().slice(0, 10)})`);
    for (const uri of c.redirectUris.split('\n').filter(Boolean)) console.log(`    ${uri}`);
  }
  process.exit(0);
};

// Deleting a client signs every account out of it (its tokens, codes and embed tickets go with it).
export const deleteOAuthClient = async (clientId: string) => {
  const deleted = await prisma.oAuthClient.deleteMany({ where: { clientId } });
  console.log(deleted.count ? `Deleted ${clientId}` : `No client ${clientId}`);
  process.exit(deleted.count ? 0 : 1);
};
