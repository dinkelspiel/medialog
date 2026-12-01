// Only same-site relative paths may be used as a post-login redirect ("/oauth/authorize?..."), never "//evil" or "/\evil".
export const safeRedirect = (value: string | null | undefined) =>
  value &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !value.startsWith('/\\')
    ? value
    : null;
