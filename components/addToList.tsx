'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { cn } from '@/lib/utils';
import { api } from '@/trpc/react';
import { Check, ExternalLink, LoaderCircle, Plus } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEmbedded } from './embedded';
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
import { useLibraryChanged } from './useLibraryChanged';

/** Your lists, with a check at those that have the title. The field finds a list, or names a new one. */
const AddToList = ({ entryId, children }: { entryId: number; children: ReactNode }) => {
  const authUser = useAuthUser();
  const embedded = useEmbedded();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const command = useRef<HTMLDivElement>(null);
  const utils = api.useUtils();
  const changed = useLibraryChanged();

  const lists = api.list.mine.useQuery({ entryId }, { enabled: open && !!authUser });
  const done = (message: string) => {
    toast.success(message);
    void utils.list.mine.invalidate();
    changed();
  };
  const onError = (error: { message: string }) => void toast.error(`The list wasn’t changed: ${error.message}`);
  const add = api.list.addEntry.useMutation({ onError });
  const remove = api.list.removeEntry.useMutation({ onError });
  const create = api.list.create.useMutation({
    onSuccess: list => {
      done(`Added to ${list.name}`);
      setText('');
    },
    onError,
  });
  if (!authUser) return null;

  const pending = add.isPending ? add.variables.listId : remove.isPending ? remove.variables.listId : undefined;
  const toggle = (list: { id: number; name: string; has: boolean }) => {
    if (pending !== undefined) return;
    const change = list.has ? remove : add;
    change.mutate({ listId: list.id, entryId }, { onSuccess: () => done(list.has ? `Removed from ${list.name}` : `Added to ${list.name}`) });
  };

  const name = text.trim();
  const shown = (lists.data ?? []).filter(list => list.name.toLowerCase().includes(name.toLowerCase()));
  const isNew = name !== '' && !(lists.data ?? []).some(list => list.name.toLowerCase() === name.toLowerCase());

  return (
    <Popover
      open={open}
      onOpenChange={value => {
        setOpen(value);
        setText('');
      }}
      // Traps focus and lets the list scroll when this is opened from inside a dialog.
      modal
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" aria-label="Add to list" className="w-64 overflow-hidden p-0">
        <Command ref={command} label="Your lists" shouldFilter={false} className="outline-none">
          <CommandInput
            placeholder={lists.data?.length ? 'Find or name a list' : 'Name your first list'}
            value={text}
            maxLength={191}
            onValueChange={setText}
            className="pointer-coarse:h-11 pointer-coarse:text-[16px]"
          />
          <CommandList className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-3rem))]">
            {lists.isPending && (
              <p role="status" className="px-3 py-4 text-center text-small text-fg-secondary">Loading…</p>
            )}
            {lists.isError && (
              <p className="px-3 py-4 text-center text-small text-danger">Your lists couldn’t be loaded</p>
            )}
            {lists.isSuccess && shown.length === 0 && !isNew && (
              <p className="px-3 py-4 text-center text-small text-fg-secondary">
                No lists yet. Type a name to make one.
              </p>
            )}
            {shown.length > 0 && (
              <CommandGroup>
                {shown.map(list => (
                  <div className="flex items-center gap-1" key={list.id}>
                    <CommandItem value={String(list.id)} onSelect={() => toggle(list)} className="min-w-0 flex-1">
                      {pending === list.id ? (
                        <LoaderCircle className="animate-spin" />
                      ) : (
                        <Check className={cn('text-accent-fg', !list.has && 'invisible')} />
                      )}
                      <span className="truncate">{list.name}</span>
                      {list.has && <span className="sr-only">, on this list</span>}
                    </CommandItem>
                    <Button asChild variant="ghost" size="icon-sm" className="pointer-coarse:size-11">
                      <Link
                        href={`/@${authUser.username}/lists/${list.id}`}
                        aria-label={`Open ${list.name}`}
                        title="Open list"
                        {...(embedded && { target: '_blank', rel: 'noopener' })}
                        // Otherwise Enter picks the highlighted row instead of following the link.
                        onKeyDown={e => {
                          if (e.key === 'Enter') e.stopPropagation();
                        }}
                      >
                        <ExternalLink />
                      </Link>
                    </Button>
                  </div>
                ))}
              </CommandGroup>
            )}
            {isNew && lists.isSuccess && (
              <>
                {shown.length > 0 && <CommandSeparator alwaysRender />}
                <CommandGroup>
                  <CommandItem
                    value="new-list"
                    disabled={create.isPending}
                    onSelect={() => create.mutate({ name, entryId })}
                    className="font-medium"
                  >
                    <Plus className="text-accent-fg" />
                    <span className="truncate">New list “{name}”</span>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default AddToList;
