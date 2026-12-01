import prisma from '@/server/db';
import { authenticateClient, sha256 } from '@/server/oauth';
import { oauthError, oauthJson, readParams } from '@/server/oauthHttp';
import { NextRequest } from 'next/server';

// POST /api/oauth/revoke (RFC 7009): token=<access or refresh token>. Always 200 for an authenticated client.
export const POST = async (request: NextRequest) => {
  const params = await readParams(request);
  const client = await authenticateClient(request.headers, params);
  if (!client) {
    return oauthError('invalid_client', 'Unknown client or wrong secret', 401);
  }
  if (params.token) {
    const hash = sha256(params.token);
    await prisma.oAuthToken.updateMany({
      where: {
        clientId: client.id,
        revokedAt: null,
        OR: [{ accessTokenHash: hash }, { refreshTokenHash: hash }],
      },
      data: { revokedAt: new Date() },
    });
  }
  return oauthJson({});
};
