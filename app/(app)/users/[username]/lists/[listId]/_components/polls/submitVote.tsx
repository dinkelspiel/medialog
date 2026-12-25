'use client';

import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { UserListPoll } from '@/prisma/generated/browser';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { api } from '@/trpc/react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { useListState } from '../../state';

const SubmitVote = ({
  poll,
  hasVoted,
}: {
  poll: UserListPoll;
  hasVoted: boolean;
}) => {
  const { list } = useListState();

  const [entryId, setEntryId] = useState<string | undefined>(undefined);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const id = useId();

  const submitVote = api.list.submitVote.useMutation({
    onError(error) {
      toast.error(error.message);
    },
    onSuccess() {
      setOpen(false);
      toast.success('Submitted vote');
      router.refresh();
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          className="w-full"
          variant={!hasVoted ? 'default' : 'outline'}
        >
          {!hasVoted ? 'Vote' : 'Change vote'}
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-words">
            Vote in {poll.name}
          </DialogTitle>
        </DialogHeader>
        {list?.entries.length === 0 && (
          <p className="text-fg-secondary">There is nothing to vote for yet.</p>
        )}
        <RadioGroup
          aria-label="Your choice"
          value={entryId ?? ''}
          onValueChange={e => setEntryId(e)}
          className="-mx-2 max-h-[50dvh] gap-0.5 overflow-y-auto p-1"
        >
          {list?.entries.map(e => (
            <label
              key={e.id}
              htmlFor={`${id}-${e.entryId}`}
              className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-row px-2 py-1.5 hover:bg-overlay has-data-[state=checked]:bg-overlay-strong pointer-coarse:min-h-11"
            >
              <RadioGroupItem
                value={e.entryId.toString()}
                id={`${id}-${e.entryId}`}
              />
              <span className="min-w-0 font-medium">
                {getUserTitleFromEntry(e.entry)}
              </span>
              <span className="ml-auto tabular-nums text-fg-tertiary">
                {e.entry.releaseDate.getFullYear()}
              </span>
            </label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <SubmitButton
            isPending={submitVote.isPending}
            disabled={!entryId}
            className="sm:w-auto"
            onClick={() => {
              if (!entryId) return;

              submitVote.mutate({
                pollId: poll.id,
                entryId: parseInt(entryId),
              });
            }}
          >
            Submit vote
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SubmitVote;
