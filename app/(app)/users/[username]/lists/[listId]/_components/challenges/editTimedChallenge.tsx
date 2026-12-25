'use client';

import { Button } from '@/components/ui/button';
import { UserListChallengeTimed } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import { Pencil } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { useListState } from '../../state';
import ModifyTimedChallenge from './modifyTimedChallenge';

const EditTimedChallenge = ({
  challenge,
}: {
  challenge: UserListChallengeTimed;
}) => {
  const [open, setOpen] = useState(false);
  const { list } = useListState();
  const [error, setError] = useState<ReactNode | undefined>(undefined);

  const editChallengeTimed = api.list.editChallengeTimed.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Updated Timed Challenge');
      setOpen(false);
    },
  });

  const deleteChallengeTimed = api.list.deleteChallengeTimed.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Deleted Timed Challenge');
      setOpen(false);
    },
  });
  if (!list) return;

  return (
    <ModifyTimedChallenge
      title={`Edit ${challenge.name}`}
      submit="Save"
      isSaving={editChallengeTimed.isPending}
      isDeleting={deleteChallengeTimed.isPending}
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${challenge.name}`}
        >
          <Pencil />
        </Button>
      }
      open={open}
      setOpen={open => setOpen(open)}
      setError={error => setError(error)}
      error={error}
      defaults={challenge}
      onSubmit={(name, from, to) => {
        editChallengeTimed.mutate({
          challengeId: challenge.id,
          name,
          from: from.toISOString(),
          to: to.toISOString(),
        });
      }}
      onDelete={() =>
        deleteChallengeTimed.mutate({
          challengeId: challenge.id,
        })
      }
    />
  );
};

export default EditTimedChallenge;
