import prisma from '@/server/db';
import {
  authenticateClient,
  issueTokens,
  sha256,
  verifyPkce,
} from '@/server/oauth';
import { oauthError, oauthJson, readParams } from '@/server/oauthHttp';
import { NextRequest } from 'next/server';

// POST /api/oauth/token: grant_type=authorization_code or refresh_token (RFC 6749 §4.1.3, §6).
export const POST = async (request: NextRequest) => {
  const params = await readParams(request);
  const client = await authenticateClient(request.headers, params);
  if (!client) {
    return oauthError('invalid_client', 'Unknown client or wrong secret', 401);
  }

  if (params.grant_type === 'authorization_code') {
    if (!params.code || !params.redirect_uri) {
      return oauthError('invalid_request', 'code and redirect_uri are required');
    }
    const code = await prisma.oAuthAuthorizationCode.findUnique({
      where: { codeHash: sha256(params.code) },
    });
    if (
      !code ||
      code.clientId !== client.id ||
      code.usedAt ||
      code.expiresAt < new Date() ||
      code.redirectUri !== params.redirect_uri
    ) {
      return oauthError('invalid_grant', 'The code is invalid, used or expired');
    }
    if (code.codeChallenge) {
      if (
        !params.code_verifier ||
        !verifyPkce(params.code_verifier, code.codeChallenge, code.codeChallengeMethod)
      ) {
        return oauthError('invalid_grant', 'code_verifier does not match');
      }
    }
    // Single use: only the request that flips usedAt gets tokens.
    const claimed = await prisma.oAuthAuthorizationCode.updateMany({
      where: { id: code.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) {
      return oauthError('invalid_grant', 'The code was already used');
    }
    return oauthJson(await issueTokens(client.id, code.userId));
  }

  if (params.grant_type === 'refresh_token') {
    if (!params.refresh_token) {
      return oauthError('invalid_request', 'refresh_token is required');
    }
    const row = await prisma.oAuthToken.findUnique({
      where: { refreshTokenHash: sha256(params.refresh_token) },
    });
    if (
      !row ||
      row.clientId !== client.id ||
      row.revokedAt ||
      row.refreshExpiresAt < new Date()
    ) {
      return oauthError('invalid_grant', 'The refresh token is invalid, revoked or expired');
    }
    const revoked = await prisma.oAuthToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count !== 1) {
      return oauthError('invalid_grant', 'The refresh token was already used');
    }
    return oauthJson(await issueTokens(client.id, row.userId));
  }

  return oauthError(
    'unsupported_grant_type',
    'Use authorization_code or refresh_token'
  );
};
