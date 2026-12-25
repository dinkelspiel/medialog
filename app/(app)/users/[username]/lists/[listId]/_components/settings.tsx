'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { capitalizeFirst } from '@/lib/capitalizeFirst';
import { UserList, UserListType } from '@/prisma/generated/browser';
import { api } from '@/trpc/react';
import { List, ListOrdered, Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { toast } from 'sonner';

const SettingsView = ({ list }: { list: UserList }) => {
  const [selectedType, setSelectedType] = useState<UserListType>(list.type);
  const router = useRouter();
  const id = useId();
  const setType = api.list.setType.useMutation({
    onSuccess: () => {
      toast.success(`The list is now ${selectedType}`);
      router.refresh();
    },
    onError: error => {
      setSelectedType(list.type);
      toast.error(`The type couldn’t be changed: ${error.message}`);
    },
  });

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="icon" variant="outline" aria-label="List settings">
          <Settings />
        </Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>List settings</DialogTitle>
        </DialogHeader>
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col">
            <label htmlFor={id} className="font-medium">
              Type
            </label>
            <p id={`${id}-hint`} className="text-small text-fg-secondary">
              An ordered list numbers its posters.
            </p>
          </div>
          <Select
            value={selectedType}
            onValueChange={type => {
              setSelectedType(type as UserListType);
              setType.mutate({ type, listId: list.id });
            }}
            disabled={setType.isPending}
          >
            <SelectTrigger
              id={id}
              aria-describedby={`${id}-hint`}
              className="w-40 shrink-0"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(['unordered', 'ordered'] as const).map(type => {
                const Icon = type === 'ordered' ? ListOrdered : List;
                return (
                  <SelectItem key={type} value={type}>
                    <span className="flex items-center gap-2">
                      <Icon className="size-4" /> {capitalizeFirst(type)}
                    </span>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SettingsView;
