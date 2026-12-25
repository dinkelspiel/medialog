import { ReactNode, useEffect, useState } from 'react';
import EditorWindow, { EditorSkeleton } from './editorWindow';
import Error from './error';
import { DialogTitle } from './ui/dialog';
import ModifyUserEntry from './modifyUserEntry';
import { api, RouterOutputs } from '@/trpc/react';
import { useRouter } from 'next/navigation';

const ContainedModifyUserEntry = ({
  children,
  id,
  open: controlledOpen,
  setOpen: controlledSetOpen,
}: {
  children?: ReactNode;
  id: { userEntryId: number } | { entryId: number };
  open?: boolean;
  setOpen?: (value: boolean) => void;
}) => {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const router = useRouter();

  const isControlled =
    controlledOpen !== undefined && controlledSetOpen !== undefined;

  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? controlledSetOpen : setUncontrolledOpen;

  const utils = api.useUtils();
  const userEntryQuery = api.userEntry.get.useQuery(
    {
      id,
    },
    {
      enabled: open,
    }
  );
  const [userEntry, setUserEntry] = useState<
    RouterOutputs['userEntry']['get'] | null
  >(null);
  useEffect(() => {
    setUserEntry(userEntryQuery.data ? userEntryQuery.data : null);
  }, [userEntryQuery.data]);

  const entryId =
    !!id && 'entryId' in id ? id.entryId : userEntryQuery.data?.entryId;

  const userLists = api.userList.getListsByUser.useQuery();
  const userListsWithEntry = api.userList.getListsWithEntryByUser.useQuery(
    {
      entryId: entryId ?? 0,
    },
    {
      enabled: !!entryId && open,
    }
  );

  return (
    <EditorWindow open={open} setOpen={setOpen} trigger={children}>
      {userEntry && userLists.data && userListsWithEntry.data ? (
        <ModifyUserEntry
          userEntry={userEntry}
          setOpen={setOpen}
          setUserEntry={userEntry => setUserEntry(userEntry)}
          removeUserEntry={async () => {
            utils.entries.getEntryPage.invalidate();
            utils.entries.search.invalidate();
            utils.dashboard.invalidate();
            router.refresh();
          }}
          userLists={userLists.data}
          userListsWithEntry={userListsWithEntry.data}
          refetchUserLists={async () => {
            utils.userList.getListsByUser.invalidate();
            utils.userList.getListsWithEntryByUser.invalidate();
          }}
        />
      ) : userEntryQuery.isError ? (
        // Only when there is nothing to show: a later refetch that fails must not take away what is being written.
        <div className="p-4 pt-14 sm:p-5 sm:pt-14">
          <DialogTitle className="sr-only">Entry</DialogTitle>
          <Error title="This entry couldn’t be loaded">
            {userEntryQuery.error.message}
          </Error>
        </div>
      ) : (
        <EditorSkeleton />
      )}
    </EditorWindow>
  );
};

export default ContainedModifyUserEntry;
