'use client';

import { useRefreshPage } from '@/app/(app)/_components/EntryIslandContext';
import { api } from '@/trpc/react';
import { useCallback } from 'react';
import { useEmbedded } from './embedded';

/** After something was logged or changed: everything that shows it is fetched again, on this page and on the next. */
export const useLibraryChanged = () => {
  const utils = api.useUtils();
  const refreshPage = useRefreshPage();
  const embedded = useEmbedded();
  return useCallback(() => {
    // An embedded editor has nothing around it, and its page can only be opened once.
    if (embedded) return;
    void utils.dashboard.invalidate();
    void utils.entries.invalidate();
    void utils.community.invalidate();
    void utils.social.invalidate();
    refreshPage();
  }, [embedded, refreshPage, utils]);
};
