'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { cn } from '@/lib/utils';
import { UserList } from '@/prisma/generated/browser';
import { Check, ExternalLink, LoaderCircle, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from './ui/command';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

const AddToList = ({
  entryId,
  userLists,
  userListsWithEntry,
  onSuccess,
  children,
}: {
  entryId: number;
  userLists: UserList[];
  userListsWithEntry: UserList[];
  onSuccess?: () => Promise<void>;
  children: ReactNode;
}) => {
  const authUser = useAuthUser();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [pendingList, setPendingList] = useState<number>();
  const command = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const createNewList = async () => {
    const response = await (
      await fetch(`/api/user/lists`, {
        method: 'POST',
        body: JSON.stringify({
          initialEntryId: entryId,
        }),
      })
    ).json();

    if (response.error) {
      toast.error(`Error when creating list: ${response.error}`);
    } else if (onSuccess) {
      onSuccess().then(() => toast.success(response.message));
    } else {
      router.refresh();
      toast.success(response.message);
    }
  };

  const addEntryToList = async (userList: UserList) => {
    setPendingList(userList.id);
    try {
      const response = await (
        await fetch(`/api/user/lists/${userList.id}/entries`, {
          method: 'POST',
          body: JSON.stringify({
            entryId: entryId,
          }),
        })
      ).json();

      if (response.error) {
        toast.error(`Error when adding entry to list: ${response.error}`);
      } else if (onSuccess) {
        onSuccess().then(() => {
          setOpen(false);
          toast.success(response.message);
        });
      } else {
        router.refresh();
        setOpen(false);
        toast.success(response.message);
      }
    } finally {
      setPendingList(undefined);
    }
  };
  if (!authUser) return;

  const shownLists = userLists.filter(list =>
    list.name.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <Popover
      open={open}
      onOpenChange={value => {
        setOpen(value);
        setFilter('');
      }}
      // Traps focus and lets the list scroll when this is opened from inside a dialog.
      modal
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label="Add to list"
        className="w-64 overflow-hidden p-0"
        onOpenAutoFocus={event => {
          // Without a filter the list itself takes the arrow keys.
          if (userLists.length === 0) {
            event.preventDefault();
            command.current?.focus();
          }
        }}
      >
        <Command
          ref={command}
          label="Your lists"
          shouldFilter={false}
          // With no list to highlight, Enter should still do something.
          defaultValue={userLists.length === 0 ? 'new-list' : undefined}
          className="outline-none"
        >
          {userLists.length > 0 && (
            <CommandInput
              placeholder="Find a list"
              value={filter}
              onValueChange={setFilter}
              className="pointer-coarse:h-11 pointer-coarse:text-[16px]"
            />
          )}
          <CommandList className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-3rem))] scroll-pb-11">
            {shownLists.length === 0 ? (
              <p className="px-3 py-4 text-center text-small text-fg-secondary">
                {userLists.length === 0 ? 'No lists yet' : 'No list matches'}
              </p>
            ) : (
              <CommandGroup>
                {shownLists.map(list => {
                  const isOnList = userListsWithEntry.some(
                    e => e.id === list.id
                  );
                  const isPending = pendingList === list.id;
                  return (
                    <div className="flex items-center gap-1" key={list.id}>
                      <CommandItem
                        value={String(list.id)}
                        onSelect={() => {
                          if (pendingList === undefined) addEntryToList(list);
                        }}
                        className="min-w-0 flex-1"
                      >
                        {isPending ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <Check
                            className={cn(
                              'text-accent-fg',
                              !isOnList && 'invisible'
                            )}
                          />
                        )}
                        <span className="truncate">{list.name}</span>
                        {isOnList && (
                          <span className="sr-only">, on this list</span>
                        )}
                      </CommandItem>
                      <Button
                        asChild
                        variant="ghost"
                        size="icon-sm"
                        className="pointer-coarse:size-11"
                      >
                        <Link
                          href={`/@${authUser.username}/lists/${list.id}`}
                          aria-label={`Open ${list.name}`}
                          title="Open list"
                          // Otherwise Enter picks the highlighted row instead of following the link.
                          onKeyDown={e => {
                            if (e.key === 'Enter') e.stopPropagation();
                          }}
                        >
                          <ExternalLink />
                        </Link>
                      </Button>
                    </div>
                  );
                })}
              </CommandGroup>
            )}
            {/* Inside the list, or the arrow keys can't reach it. */}
            <div className="sticky bottom-0 bg-surface-3">
              <CommandSeparator alwaysRender />
              <CommandGroup>
                <CommandItem
                  value="new-list"
                  onSelect={() => {
                    setOpen(false);
                    createNewList();
                  }}
                  className="font-medium"
                >
                  <Plus className="text-accent-fg" />
                  New list
                </CommandItem>
              </CommandGroup>
            </div>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default AddToList;
