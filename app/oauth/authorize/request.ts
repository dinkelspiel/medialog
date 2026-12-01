import { findClient, redirectUrisOf } from '@/server/oauth';

export type AuthorizeParams = {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  state?: string;
  scope?: string;
  code_challenge?: string;
  code_challenge_method?: string;
};

const one = (v: unknown) => (typeof v === 'string' ? v : undefined);

export const pickParams = (
  raw: Record<string, string | string[] | undefined>
): AuthorizeParams => ({
  response_type: one(raw.response_type),
  client_id: one(raw.client_id),
  redirect_uri: one(raw.redirect_uri),
  state: one(raw.state),
  scope: one(raw.scope),
  code_challenge: one(raw.code_challenge),
  code_challenge_method: one(raw.code_challenge_method),
});

// The client and its redirect URI, when both check out. Anything else is shown as an error page and never
// redirected to: an unregistered redirect_uri is exactly what an attacker would put there.
export async function checkClient(params: AuthorizeParams) {
  const client = await findClient(params.client_id);
  if (!client) return { error: 'This app isn’t registered with Medialog.' } as const;
  if (!params.redirect_uri || !redirectUrisOf(client).includes(params.redirect_uri)) {
    return { error: 'This app asked to send you back to an address it didn’t register.' } as const;
  }
  return { client, redirectUri: params.redirect_uri } as const;
}

export function backTo(redirectUri: string, values: Record<string, string | undefined>) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(values)) if (v !== undefined) url.searchParams.set(k, v);
  return url.toString();
}

// Problems with the request itself that may be reported back to the (verified) redirect URI.
export function requestError(params: AuthorizeParams) {
  if (params.response_type !== 'code') return 'unsupported_response_type';
  if (params.code_challenge) {
    if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(params.code_challenge)) return 'invalid_request';
    if (!['S256', 'plain', undefined].includes(params.code_challenge_method)) return 'invalid_request';
  }
  return null;
}
