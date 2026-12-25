'use client';

import { Textarea } from '@/components/ui/textarea';
import { UserList } from '@/prisma/generated/browser';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

const EditableDescription = ({ userList }: { userList: UserList }) => {
  const [description, setDescription] = useState(userList.description);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    ref.current.style.height = 'inherit';
    ref.current.style.height = `${ref.current.scrollHeight}px`;
  });

  const updateDescription = async () => {
    if (description === userList.description) {
      return;
    }

    const response = await (
      await fetch(`/api/user/lists/${userList.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          description,
        }),
      })
    ).json();

    if (response.error) {
      toast.error(`The list wasn’t saved: ${response.error}`);
    } else {
      toast.success(response.message);
    }
  };

  return (
    <Textarea
      ref={ref}
      rows={1}
      aria-label="List description"
      placeholder="Add a description"
      value={description}
      onChange={e => setDescription(e.target.value)}
      onBlur={() => {
        updateDescription();
      }}
      className="-mx-3 min-h-0 w-[calc(100%+1.5rem)] resize-none overflow-hidden bg-transparent text-fg-secondary hover:bg-overlay focus-visible:bg-overlay focus-visible:text-fg"
    />
  );
};

export default EditableDescription;
