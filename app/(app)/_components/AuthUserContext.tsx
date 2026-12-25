'use client';

import { SafeUser } from '@/server/auth/validateSession';
import { createContext, useContext } from 'react';

const AuthUserContext = createContext<SafeUser | null>(null);

export function AuthUserProvider({
  user,
  children,
}: {
  user: SafeUser | null;
  children: React.ReactNode;
}) {
  return (
    <AuthUserContext.Provider value={user}>{children}</AuthUserContext.Provider>
  );
}

/** Where the reader's days begin. The same on the server and in the browser; visitors get UTC. */
export const useZone = () => useContext(AuthUserContext)?.timeZone ?? null;

export function useAuthUser() {
  const context = useContext(AuthUserContext);
  if (!context) {
    return null;
  }
  return context;
}
