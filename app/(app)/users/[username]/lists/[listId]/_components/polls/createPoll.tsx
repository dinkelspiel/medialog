'use client';

import { api } from '@/trpc/react';
import { ReactNode, RefObject, useState } from 'react';
import { toast } from 'sonner';
import { useListState } from '../../state';
import ModifyPoll from './modifyPoll';

const CreatePoll = ({
  returnFocus,
}: {
  returnFocus: RefObject<HTMLButtonElement | null>;
}) => {
  const { createPollOpen, setCreatePollOpen, list } = useListState();
  const [error, setError] = useState<ReactNode | undefined>(undefined);

  const createPoll = api.list.createPoll.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Created Poll');
      setCreatePollOpen(false);
    },
  });
  if (!list) return;

  return (
    <ModifyPoll
      title="Add poll"
      submit="Add poll"
      isSaving={createPoll.isPending}
      open={createPollOpen}
      setOpen={open => setCreatePollOpen(open)}
      setError={error => setError(error)}
      error={error}
      returnFocus={returnFocus}
      onSubmit={(name, from, to) => {
        createPoll.mutate({
          listId: list.id,
          name,
          from: from.toISOString(),
          to: to.toISOString(),
        });
      }}
    />
  );
};

export default CreatePoll;
