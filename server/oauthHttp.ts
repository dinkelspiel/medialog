import { NextRequest } from 'next/server';

// Form-encoded (the OAuth default) or JSON request bodies as a flat string map.
export async function readParams(request: NextRequest) {
  const type = request.headers.get('content-type') ?? '';
  const out: Record<string, string> = {};
  try {
    if (type.includes('application/json')) {
      const body = await request.json();
      if (body && typeof body === 'object') {
        for (const [k, v] of Object.entries(body)) {
          if (typeof v === 'string' || typeof v === 'number') out[k] = String(v);
        }
      }
    } else {
      const form = new URLSearchParams(await request.text());
      for (const [k, v] of form) out[k] = v;
    }
  } catch {
    // an unreadable body is an empty one; the caller reports what's missing
  }
  return out;
}

const NO_STORE = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };

export const oauthError = (
  error: string,
  description: string,
  status = 400
) =>
  Response.json(
    { error, error_description: description },
    {
      status,
      headers:
        status === 401
          ? { ...NO_STORE, 'WWW-Authenticate': 'Basic realm="medialog"' }
          : NO_STORE,
    }
  );

export const oauthJson = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: NO_STORE });
