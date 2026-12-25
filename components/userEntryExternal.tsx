'use client';
import { ExtendedUserEntry } from '@/app/(app)/dashboard/state';
import { Dispatch, SetStateAction, useState } from 'react';
import ContainedModifyUserEntry from './containedModifyUserEntry';

/** The editor for an entry that was just logged, opened from outside the page that shows it. */
const ExternalUserEntry = ({
  userEntry,
  openOverride,
}: {
  userEntry: ExtendedUserEntry;
  openOverride?: [
    open: boolean,
    setOpen: Dispatch<SetStateAction<boolean>>,
  ];
}) => {
  const ownState = useState(false);
  const [open, setOpen] = openOverride ?? ownState;

  return (
    <ContainedModifyUserEntry
      open={open}
      setOpen={setOpen}
      id={{ userEntryId: userEntry.id }}
    />
  );
};

export default ExternalUserEntry;
