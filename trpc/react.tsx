"use client";
import {
  httpBatchLink,
  httpBatchStreamLink,
  loggerLink,
  splitLink,
} from '@trpc/client';
import { createTRPCReact } from '@trpc/react-query';
import { type inferRouterInputs, type inferRouterOutputs } from '@trpc/server';
import { useState } from 'react';
import SuperJSON from 'superjson';

import { type AppRouter } from '@/server/api/root';
import { useQueryClient } from '@tanstack/react-query';

export const api = createTRPCReact<AppRouter>();

// Embedded views (/embed/*) live in another site's iframe, where Medialog's cookie isn't sent: they hand their
// short embed session token here and every tRPC call carries it as a Bearer token instead.
let authToken: string | null = null;
export const setTRPCAuthToken = (token: string | null) => {
  authToken = token;
};

/**
 * Inference helper for inputs.
 *
 * @example type HelloInput = RouterInputs['example']['hello']
 */
export type RouterInputs = inferRouterInputs<AppRouter>;

/**
 * Inference helper for outputs.
 *
 * @example type HelloOutput = RouterOutputs['example']['hello']
 */
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  // Expect a QueryClientProvider to exist above this provider (we'll add it in app/providers)
  const queryClient = useQueryClient();

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        // Only while developing: it prints what was sent, and that may be a password.
        loggerLink({ enabled: () => process.env.NODE_ENV === 'development' }),
        splitLink({
          condition(op) {
            // These set the session cookie, and a streamed answer has sent its headers before they can.
            return op.path.startsWith('auth.') || op.path.startsWith('account.');
          },
          true: httpBatchLink({
            transformer: SuperJSON,
            url: getBaseUrl() + '/api/trpc',
            headers() {
              const headers = new Headers();
              headers.set('x-trpc-source', 'react-no-stream');
              if (authToken) headers.set('authorization', `Bearer ${authToken}`);
              return headers;
            },
          }),
          false: httpBatchStreamLink({
            transformer: SuperJSON,
            url: getBaseUrl() + '/api/trpc',
            headers() {
              const headers = new Headers();
              headers.set('x-trpc-source', 'react-stream');
              if (authToken) headers.set('authorization', `Bearer ${authToken}`);
              return headers;
            },
          }),
        }),
      ],
    })
  );

  return (
    <api.Provider client={trpcClient} queryClient={queryClient}>
      {props.children}
    </api.Provider>
  );
}

function getBaseUrl() {
  if (typeof window !== 'undefined') return window.location.origin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
