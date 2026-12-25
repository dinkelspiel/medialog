import { validateSessionToken } from '@/server/auth/validateSession';
import { api } from '@/trpc/server';
import EntryView from '../entry';

const EntryServer = async ({ entryId }: { entryId: number }) => {
  const entryPage = await api.entries.getEntryPage({ entryId });
  const authUser = await validateSessionToken();
  if (!entryPage) return;

  return (
    <EntryView host={'server'} entryPage={entryPage} authUser={authUser} />
  );
};

export default EntryServer;
