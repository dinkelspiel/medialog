'use client';

import AddLog from '@/components/addLog';
import { onPicture } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import UserEntryCard from '@/components/userEntryCard';
import { cn } from '@/lib/utils';
import { Entry, UserList, UserListEntry } from '@/prisma/generated/browser';
import {
  ArrowLeft,
  ArrowRight,
  EllipsisVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import PosterNumber from './posterNumber';

const AddMedia = ({
  userList: userListDefault,
}: {
  userList: UserList & { entries: (UserListEntry & { entry: Entry })[] };
}) => {
  const [userList, setUserList] = useState(userListDefault);
  const router = useRouter();

  const addEntryToList = async (entryId: number) => {
    const response = await (
      await fetch(`/api/user/lists/${userList.id}/entries`, {
        method: 'POST',
        body: JSON.stringify({
          entryId,
        }),
      })
    ).json();

    if (response.error) {
      toast.error(`Error when adding entry to list: ${response.error}`);
    } else {
      toast.success(response.message);
      router.refresh();
    }
  };

  const moveEntry = async (entryId: number, order: number) => {
    setUserList({
      ...userList,
      entries: [
        ...userList.entries.filter(e => e.id !== entryId),
        {
          ...userList.entries.find(e => e.id === entryId)!,
          order:
            order > userList.entries.find(e => e.id === entryId)!.order
              ? order + 0.5
              : order - 0.5,
        },
      ],
    });

    const response = await (
      await fetch(`/api/user/lists/${userList.id}/entries/${entryId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          order,
        }),
      })
    ).json();

    if (response.error) {
      toast.error(`Error when moving list entry: ${response.error}`);
    } else {
      toast.success(response.message);
      router.refresh();
    }
  };

  const ordered = userList.type === 'ordered';

  return (
    <>
      {userList.entries
        .sort((a, b) => a.order - b.order)
        .map((e, idx) => (
          <UserEntryCard
            key={e.id}
            entryTitle={e.entry.originalTitle}
            backgroundImage={e.entry.posterPath}
            category={e.entry.category}
            releaseDate={e.entry.releaseDate}
            rating={null}
            topRight={ordered && <PosterNumber number={idx + 1} />}
            hoverCard={
              // The menu's button lies over the number and repeats it, so it stays in sight.
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    'flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-row px-1 text-caption font-medium tabular-nums touch-target',
                    onPicture
                  )}
                  aria-label={`Change ${e.entry.originalTitle}${ordered ? `, number ${idx + 1}` : ''}`}
                >
                  {ordered && idx + 1}
                  <EllipsisVertical className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => moveEntry(e.id, e.order - 1)}
                  >
                    <ArrowLeft /> Move earlier
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => moveEntry(e.id, e.order + 1)}
                  >
                    <ArrowRight /> Move later
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => addEntryToList(e.entryId)}
                  >
                    <Trash2 /> Remove from list
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            }
          />
        ))}
      <AddLog
        override={{
          title: `Add to ${userList.name}`,
          addAction: addEntryToList,
        }}
      >
        <button
          type="button"
          className="flex aspect-2/3 w-full flex-col items-center justify-center gap-2 rounded-poster border border-dashed border-line-strong font-medium text-fg-secondary hover:bg-overlay hover:text-fg active:bg-overlay-strong"
        >
          <Plus className="size-5" />
          <span>
            Add<span className="sr-only"> media</span>
          </span>
        </button>
      </AddLog>
    </>
  );
};

export default AddMedia;
