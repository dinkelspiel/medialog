'use client';

import { api, RouterOutputs } from '@/trpc/react';
import { useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { toast } from 'sonner';
import { useLibraryChanged } from '../useLibraryChanged';

export type OwnEntry = NonNullable<RouterOutputs['userEntry']['get']>;

/**
 * Changes an entry: on the screen at once, back again when it fails, and everywhere else when it is saved. A change of
 * status or progress can be taken back from its message.
 */
export const useEntryChange = (onUpdated?: (entry: OwnEntry) => void) => {
  const queryClient = useQueryClient();
  const changed = useLibraryChanged();
  // An entry can be open by its own number and by its title's: both are the same query with another input.
  const queries = { queryKey: getQueryKey(api.userEntry.get) };
  const patch = (userEntryId: number, changes: Partial<OwnEntry>) =>
    queryClient.setQueriesData<OwnEntry | null>(queries, old => (old?.id === userEntryId ? { ...old, ...changes } : old));
  const show = (entry: OwnEntry) => {
    patch(entry.id, entry);
    onUpdated?.(entry);
    changed();
  };
  const restore = api.userEntry.restore.useMutation({
    onSuccess: ({ userEntry }) => {
      show(userEntry);
      toast.success('Taken back', { id: 'entry-saved', action: undefined });
    },
    onError: error => toast.error(error.message, { id: 'entry-saved', action: undefined }),
  });
  const update = api.userEntry.update.useMutation({
    onMutate: async ({ userEntryId, ...changes }) => {
      await queryClient.cancelQueries(queries);
      const previous = queryClient.getQueriesData<OwnEntry | null>(queries).map(([, data]) => data).find(data => data?.id === userEntryId);
      patch(userEntryId, Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)));
      return { previous };
    },
    onError: (error, { userEntryId }, context) => {
      if (context?.previous) patch(userEntryId, context.previous);
      toast.error(`It wasn’t saved: ${error.message}`);
    },
    onSuccess: ({ userEntry, before, changed: didChange }, input) => {
      show(userEntry);
      if (!didChange) return;
      // Not when something was written or rated with it: taking that back would lose it.
      const moved =
        (input.status !== undefined || input.progress !== undefined) &&
        input.rating === undefined && input.notes === undefined && input.watchedAt === undefined;
      const finished = userEntry.status === 'completed' && before.status !== 'completed';
      toast.success(finished ? 'Completed' : 'Saved', {
        id: 'entry-saved',
        // Said also when there is none: a message that takes the place of another keeps the button of that one.
        action: moved
          ? {
              label: 'Undo',
              onClick: event => {
                // It would close, and take the answer that comes in its place with it.
                event.preventDefault();
                restore.mutate({ userEntryId: userEntry.id, before });
              },
            }
          : undefined,
      });
    },
  });
  return update;
};
