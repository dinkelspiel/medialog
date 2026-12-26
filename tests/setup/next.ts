import { vi } from 'vitest';

/** The request that server components, actions and route handlers see. Set with `asRequest` in tests/helpers. */
export const current: { headers: Headers; cookies: Map<string, string> } = {
  headers: new Headers(),
  cookies: new Map(),
};
(globalThis as Record<string, unknown>).__request = current;

export class Redirected extends Error {
  constructor(public to: string) {
    super(`redirected to ${to}`);
  }
}

vi.mock('next/headers', () => {
  const request = () =>
    (globalThis as unknown as { __request: typeof current }).__request;
  return {
    headers: async () => request().headers,
    cookies: async () => ({
      get: (name: string) => {
        const value = request().cookies.get(name);
        return value === undefined ? undefined : { name, value };
      },
      has: (name: string) => request().cookies.has(name),
      set: (name: string, value: string) => void request().cookies.set(name, value),
      delete: (name: string) => void request().cookies.delete(name),
    }),
  };
});

vi.mock('next/cache', () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  unstable_cache: (fn: unknown) => fn,
}));

vi.mock('next/navigation', async original => ({
  ...(await original<object>()),
  redirect: (to: string) => {
    throw new Redirected(to);
  },
  notFound: () => {
    throw new Error('not found');
  },
}));

// React's cache() lasts for one request on the server. Here it would never forget.
vi.mock('react', async original => ({
  ...(await original<object>()),
  cache: (fn: unknown) => fn,
}));
