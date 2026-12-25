'use client';

import EditorWindow from '@/components/editor/window';
import { getStatusLabel, statuses } from '@/components/status';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { useLibraryChanged } from '@/components/useLibraryChanged';
import { isOpen, progressText } from '@/lib/library';
import type { EntryPage } from '@/server/entryPage';
import { api } from '@/trpc/react';
import { Bookmark } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

/** Your entry of a title, or the button that makes one. */
const OwnActions = ({ page: { entry, userEntry, times } }: { page: EntryPage }) => {
  const [open, setOpen] = useState(false);
  const changed = useLibraryChanged();
  const add = api.userEntry.create.useMutation({
    onSuccess: ({ message }) => {
      toast.success(message, { action: { label: 'Edit', onClick: () => setOpen(true) } });
      changed();
    },
    onError: error => toast.error(error.message),
  });

  if (!userEntry) {
    return (
      <SubmitButton className="flex-1" isPending={add.isPending} onClick={() => add.mutate({ entryId: entry.id })}>
        <Bookmark /> {entry.category === 'Book' ? 'Want to read' : 'Want to watch'}
      </SubmitButton>
    );
  }

  const { icon: Icon, color } = statuses[userEntry.status];
  return (
    <EditorWindow id={{ entryId: entry.id }} open={open} setOpen={setOpen}>
      <Button className="min-w-0 flex-1" variant="outline">
        <Icon className={`${color}!`} />
        <span className="truncate">
          {isOpen(userEntry.status) && userEntry.progress > 0
            ? progressText(userEntry.progress, entry)
            : `${getStatusLabel(userEntry.status, entry.category)}${times > 1 ? ` ×${times}` : ''}`}
        </span>
      </Button>
    </EditorWindow>
  );
};

export default OwnActions;
