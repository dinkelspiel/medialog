'use client';

import { Button } from '@/components/ui/button';
import { UserListPoll } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import { Pencil } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { useListState } from '../../state';
import ModifyPoll from './modifyPoll';

const EditPoll = ({ poll }: { poll: UserListPoll }) => {
  const [open, setOpen] = useState(false);
  const { list } = useListState();
  const [error, setError] = useState<ReactNode | undefined>(undefined);

  const editPoll = api.list.editPoll.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Updated Poll');
      setOpen(false);
    },
  });

  const deletePoll = api.list.deletePoll.useMutation({
    onError(error) {
      setError(error.message);
    },
    onSuccess() {
      toast.success('Deleted Poll');
      setOpen(false);
    },
  });
  if (!list) return;

  return (
    <ModifyPoll
      title={`Edit ${poll.name}`}
      submit="Save"
      isSaving={editPoll.isPending}
      isDeleting={deletePoll.isPending}
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`Edit ${poll.name}`}>
          <Pencil />
        </Button>
      }
      open={open}
      setOpen={open => setOpen(open)}
      setError={error => setError(error)}
      error={error}
      defaults={poll}
      onSubmit={(name, from, to) => {
        editPoll.mutate({
          pollId: poll.id,
          name,
          from: from.toISOString(),
          to: to.toISOString(),
        });
      }}
      onDelete={() =>
        deletePoll.mutate({
          pollId: poll.id,
        })
      }
    />
  );
};

export default EditPoll;
