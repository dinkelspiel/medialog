'use client';

import { Input } from '@/components/ui/input';
import { api } from '@/trpc/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

const EditableName = ({ list }: { list: { id: number; name: string } }) => {
  const [name, setName] = useState(list.name);
  const router = useRouter();
  const update = api.list.update.useMutation({
    onSuccess: () => {
      toast.success('Name saved');
      router.refresh();
    },
    onError: error => {
      setName(list.name);
      toast.error(`The name wasn’t saved: ${error.message}`);
    },
  });

  return (
    <Input
      aria-label="List name"
      value={name}
      maxLength={191}
      onChange={e => setName(e.target.value)}
      onBlur={() => name.trim() !== list.name && update.mutate({ listId: list.id, name })}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      // It looks like the title until you are on it.
      className="w-auto min-w-32 max-w-full bg-transparent px-1 text-[length:inherit] font-[inherit] field-sizing-content hover:bg-overlay focus-visible:bg-overlay pointer-coarse:text-[length:inherit]"
    />
  );
};

export default EditableName;
