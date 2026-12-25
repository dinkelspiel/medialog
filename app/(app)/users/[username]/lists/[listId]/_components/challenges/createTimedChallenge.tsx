'use client';

import { api } from '@/trpc/react';
import { ReactNode, RefObject, useState } from 'react';
import { toast } from 'sonner';
import { useListState } from '../../state';
import ModifyTimedChallenge from './modifyTimedChallenge';

const CreateTimedChallenge = ({
  returnFocus,
}: {
  returnFocus: RefObject<HTMLButtonElement | null>;
}) => {
  const { createTimedChallengeOpen, setCreateTimedChallengeOpen, list } =
    useListState();
  const [error, setError] = useState<ReactNode | undefined>(undefined);

  const createChallengeTimed = api.list.createChallengeTimed.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Created Timed Challenge');
      setCreateTimedChallengeOpen(false);
    },
  });
  if (!list) return;

  return (
    <ModifyTimedChallenge
      title="Add timed challenge"
      submit="Add challenge"
      isSaving={createChallengeTimed.isPending}
      open={createTimedChallengeOpen}
      setOpen={open => setCreateTimedChallengeOpen(open)}
      setError={error => setError(error)}
      error={error}
      returnFocus={returnFocus}
      onSubmit={(name, from, to) => {
        createChallengeTimed.mutate({
          listId: list.id,
          name,
          from: from.toISOString(),
          to: to.toISOString(),
        });
      }}
    />
  );
};

export default CreateTimedChallenge;
