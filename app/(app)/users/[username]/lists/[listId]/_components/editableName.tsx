'use client';

import { Input } from '@/components/ui/input';
import { UserList } from '@/prisma/generated/browser';
import { useState } from 'react';
import { toast } from 'sonner';

const EditableName = ({ userList }: { userList: UserList }) => {
  const [name, setName] = useState(userList.name);

  const updateName = async () => {
    if (name === userList.name) {
      return;
    }

    const response = await (
      await fetch(`/api/user/lists/${userList.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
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
    <Input
      aria-label="List name"
      value={name}
      onChange={e => setName(e.target.value)}
      onBlur={() => {
        updateName();
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
      // It looks like the title until you are on it.
      className="w-auto min-w-32 max-w-full bg-transparent px-1 text-[length:inherit] font-[inherit] field-sizing-content hover:bg-overlay focus-visible:bg-overlay pointer-coarse:text-[length:inherit]"
    />
  );
};

export default EditableName;
