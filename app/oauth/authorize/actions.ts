'use server';

import { validateSessionToken } from '@/server/auth/validateSession';
import { createAuthorizationCode } from '@/server/oauth';
import { redirect } from 'next/navigation';
import { backTo, checkClient, pickParams, requestError } from './request';

// Allow or Deny on the consent card. Everything is checked again here: the form fields are only hints.
export async function decide(formData: FormData) {
  const raw: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === 'string') raw[k] = v;
  const params = pickParams(raw);
  const checked = await checkClient(params);
  if ('error' in checked) throw new Error(checked.error);
  const problem = requestError(params);
  if (problem) redirect(backTo(checked.redirectUri, { error: problem, state: params.state }));

  const user = await validateSessionToken();
  if (!user) {
    const qs = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string')
    );
    redirect(`/auth/login?redirect=${encodeURIComponent(`/oauth/authorize?${qs}`)}`);
  }

  if (raw.decision !== 'allow') {
    redirect(backTo(checked.redirectUri, { error: 'access_denied', state: params.state }));
  }

  const code = await createAuthorizationCode({
    clientId: checked.client.id,
    userId: user.id,
    redirectUri: checked.redirectUri,
    codeChallenge: params.code_challenge,
    codeChallengeMethod: params.code_challenge ? (params.code_challenge_method ?? 'plain') : null,
  });
  redirect(backTo(checked.redirectUri, { code, state: params.state }));
}
