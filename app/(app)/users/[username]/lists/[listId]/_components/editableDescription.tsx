'use client';

import { Textarea } from '@/components/ui/textarea';
import { api } from '@/trpc/react';
import { useState } from 'react';
import { toast } from 'sonner';

const EditableDescription = ({ list }: { list: { id: number; description: string } }) => {
  const [description, setDescription] = useState(list.description);
  const [saved, setSaved] = useState(list.description);
  const update = api.list.update.useMutation({
    onSuccess: (_, sent) => {
      setSaved(sent.description?.trim() ?? saved);
      toast.success('Description saved');
    },
    onError: error => toast.error(`The description wasn’t saved: ${error.message}`),
  });

  return (
    <Textarea
      rows={1}
      aria-label="List description"
      placeholder="Add a description"
      value={description}
      maxLength={256}
      onChange={e => setDescription(e.target.value)}
      onBlur={() => description.trim() !== saved && update.mutate({ listId: list.id, description })}
      className="-mx-3 min-h-0 w-[calc(100%+1.5rem)] resize-none bg-transparent text-fg-secondary field-sizing-content hover:bg-overlay focus-visible:bg-overlay focus-visible:text-fg"
    />
  );
};

export default EditableDescription;
