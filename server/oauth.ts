import crypto from 'node:crypto';
import prisma from '@/server/db';
import { safeUserSelect } from '@/server/auth/validateSession';
import { generateToken } from '@/lib/generateToken';

// OAuth2 for apps that connect to a Medialog account (authorization code grant, optional PKCE S256).
// Every code, token and embed ticket is random (crypto.randomBytes) and only its sha256 is stored.

export const OAUTH_SCOPE = 'library';
export const CODE_TTL_MS = 10 * 60 * 1000;
export const ACCESS_TTL_MS = 30 * 24 * 3600 * 1000;
export const REFRESH_TTL_MS = 365 * 24 * 3600 * 1000;
export const EMBED_TICKET_TTL_MS = 2 * 60 * 1000;
export const EMBED_SESSION_TTL_MS = 12 * 3600 * 1000;

export const randomToken = (bytes = 32) =>
  crypto.randomBytes(bytes).toString('base64url');

export const sha256 = (value: string) =>
  crypto.createHash('sha256').update(value).digest('hex');

export const safeEqual = (a: string, b: string) => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

export const redirectUrisOf = (client: { redirectUris: string }) =>
  client.redirectUris
    .split('\n')
    .map(u => u.trim())
    .filter(Boolean);

export const findClient = (clientId: string | null | undefined) =>
  clientId
    ? prisma.oAuthClient.findUnique({ where: { clientId } })
    : Promise.resolve(null);

// A client authenticating itself (token and revoke endpoints): HTTP Basic or client_id + client_secret in the body.
export async function authenticateClient(
  headers: Headers,
  params: Record<string, string | undefined>
) {
  let id = params.client_id;
  let secret = params.client_secret;
  const auth = headers.get('authorization') ?? '';
  if (/^basic\s+/i.test(auth)) {
    try {
      const decoded = Buffer.from(auth.replace(/^basic\s+/i, ''), 'base64').toString('utf8');
      const i = decoded.indexOf(':');
      if (i > 0) {
        id = decodeURIComponent(decoded.slice(0, i));
        secret = decodeURIComponent(decoded.slice(i + 1));
      }
    } catch {
      return null;
    }
  }
  if (!id || !secret) return null;
  const client = await findClient(id);
  if (!client || !safeEqual(sha256(secret), client.clientSecretHash)) return null;
  return client;
}

// PKCE: only S256 (and plain, which the spec still allows) are understood.
export function verifyPkce(
  verifier: string,
  challenge: string,
  method: string | null
) {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  if ((method ?? 'plain') === 'plain') return safeEqual(verifier, challenge);
  if (method !== 'S256') return false;
  return safeEqual(
    crypto.createHash('sha256').update(verifier).digest('base64url'),
    challenge
  );
}

export async function createAuthorizationCode(opts: {
  clientId: number;
  userId: number;
  redirectUri: string;
  codeChallenge?: string | null;
  codeChallengeMethod?: string | null;
}) {
  const code = randomToken();
  await prisma.oAuthAuthorizationCode.create({
    data: {
      codeHash: sha256(code),
      clientId: opts.clientId,
      userId: opts.userId,
      redirectUri: opts.redirectUri,
      scope: OAUTH_SCOPE,
      codeChallenge: opts.codeChallenge || null,
      codeChallengeMethod: opts.codeChallenge
        ? opts.codeChallengeMethod || 'plain'
        : null,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
  });
  return code;
}

export async function issueTokens(clientId: number, userId: number) {
  const accessToken = randomToken();
  const refreshToken = randomToken();
  const now = Date.now();
  await prisma.oAuthToken.create({
    data: {
      accessTokenHash: sha256(accessToken),
      refreshTokenHash: sha256(refreshToken),
      clientId,
      userId,
      scope: OAUTH_SCOPE,
      accessExpiresAt: new Date(now + ACCESS_TTL_MS),
      refreshExpiresAt: new Date(now + REFRESH_TTL_MS),
    },
  });
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true },
  });
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: Math.floor(ACCESS_TTL_MS / 1000),
    refresh_token: refreshToken,
    scope: OAUTH_SCOPE,
    user,
  };
}

// The user behind a Bearer OAuth access token, or null (unknown, revoked or expired).
export async function userFromAccessToken(token: string) {
  if (!token) return null;
  const row = await prisma.oAuthToken.findUnique({
    where: { accessTokenHash: sha256(token) },
    include: { user: { select: safeUserSelect() }, client: true },
  });
  if (!row || row.revokedAt || row.accessExpiresAt < new Date()) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await prisma.oAuthToken
      .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
      .catch(() => {});
  }
  return { user: row.user, client: row.client, tokenId: row.id };
}

export const bearerOf = (headers?: Headers | null) => {
  const m = /^bearer\s+(\S+)$/i.exec(headers?.get('authorization') ?? '');
  return m ? m[1]! : null;
};

// An embedded view's own session: a normal Session row (shown with the others), short-lived, used as a Bearer token.
export const createEmbedSession = (opts: { userId: number; clientName: string; ipAddress: string }) =>
  prisma.session.create({
    data: {
      userId: opts.userId,
      token: generateToken(64),
      expiry: new Date(Date.now() + EMBED_SESSION_TTL_MS),
      ipAddress: opts.ipAddress,
      userAgent: `Embedded in ${opts.clientName}`.slice(0, 190),
    },
  });
