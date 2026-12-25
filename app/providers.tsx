'use client';

import { createQueryClient } from '@/trpc/query-client';
import { TRPCReactProvider } from '@/trpc/react';
import { isServer, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode } from 'react';

let browserQueryClient: QueryClient | undefined;
const getQueryClient = () => {
  if (isServer) return createQueryClient();
  browserQueryClient ??= createQueryClient();
  return browserQueryClient;
};

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      <TRPCReactProvider>{children}</TRPCReactProvider>
    </QueryClientProvider>
  );
}
