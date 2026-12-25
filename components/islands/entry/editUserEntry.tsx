'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import EditorWindow from '@/components/editorWindow';
import ModifyUserEntry from '@/components/modifyUserEntry';
import { getStatusLabel, statuses } from '@/components/status';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { AppRouter } from '@/server/api/root';
import { api } from '@/trpc/react';
import { UserEntry } from '@/prisma/generated/browser';
import { inferRouterOutputs } from '@trpc/server';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

const EditUserEntry = ({
  entryPage,
  showAddAction,
  host,
}: {
  host: 'client' | 'server';
  showAddAction: boolean;
  entryPage: inferRouterOutputs<AppRouter>['entries']['getEntryPage'];
}) => {
  const utils = api.useUtils();
  const authUser = useAuthUser();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [userEntry, setUserEntry] = useState<UserEntry | null>(null);
  
  useEffect(() => {
    setUserEntry(entryPage.userEntry);
  }, [entryPage.userEntry]);
  if (!authUser) return;
  
  const addUserEntry = api.userEntry.create.useMutation({
    onSuccess(data) {
      toast.success(data.message);
      if (host === 'server') {
        router.refresh();
        return;
      }

      utils.entries.getEntryPage.invalidate();
    },
    onError(error) {
      toast.error(error.message);
    },
  });

  if (!userEntry && showAddAction) {
    return (
      <SubmitButton
        className="flex-1"
        isPending={addUserEntry.isPending}
        onClick={() => {
          addUserEntry.mutate({ entryId: entryPage.entry.id });
        }}
      >
        Add to watchlist
      </SubmitButton>
    );
  } else if (!userEntry) {
    return;
  }

  const { icon: Icon, color } = statuses[userEntry.status];
  const refresh = async () => {
    if (host === 'server') {
      router.refresh();
      return;
    }
    utils.entries.getEntryPage.invalidate();
  };

  return (
    <EditorWindow
      open={open}
      setOpen={setOpen}
      trigger={
        <Button className="flex-1" variant="outline">
          <Icon className={`${color}!`} />
          {getStatusLabel(userEntry.status, entryPage.entry.category)}
        </Button>
      }
    >
      <ModifyUserEntry
        userEntry={{
          ...userEntry,
          entry: entryPage.entry,
          user: authUser,
        }}
        setOpen={setOpen}
        setUserEntry={setUserEntry}
        removeUserEntry={refresh}
        userLists={entryPage.userListsByUser}
        userListsWithEntry={entryPage.userListsWithEntryByUser}
        refetchUserLists={refresh}
      />
    </EditorWindow>
  );
};

export default EditUserEntry;
