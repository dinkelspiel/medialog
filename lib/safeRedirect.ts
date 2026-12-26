const ORIGIN = 'https://medialog.invalid';

/**
 * Where to go after signing in: a path on this site ("/oauth/authorize?..."), or null. Read the way a browser reads it,
 * which drops tabs and line breaks and takes "\\" for "/", so "//evil" can't hide in any spelling.
 */
export const safeRedirect = (value: string | null | undefined) => {
  if (!value?.startsWith('/')) return null;
  try {
    const url = new URL(value, ORIGIN);
    return url.origin === ORIGIN && !url.pathname.startsWith('//')
      ? url.pathname + url.search + url.hash
      : null;
  } catch {
    return null;
  }
};
