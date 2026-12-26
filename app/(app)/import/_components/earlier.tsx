'use client';

import { useZone } from '@/app/(app)/_components/AuthUserContext';
import StyleHeader from '@/components/styleHeader';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useLibraryChanged } from '@/components/useLibraryChanged';
import { formatDay } from '@/lib/dates';
import { api, RouterOutputs } from '@/trpc/react';
import { useState } from 'react';
import { toast } from 'sonner';

export const sourceNames: Record<string, string> = { letterboxd: 'Letterboxd', goodreads: 'Goodreads' };

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type Undone = RouterOutputs['transfer']['undo'];
export const undoneText = ({ removed, emptied, kept }: Undone) =>
  [
    `${count(removed, 'entry', 'entries')} removed.`,
    emptied && `${count(emptied, 'title')} back on your watchlist.`,
    kept && `${kept} kept because ${kept === 1 ? 'it was' : 'they were'} changed since.`,
  ]
    .filter(Boolean)
    .join(' ');

/** Undo, after saying what goes. */
export const UndoButton = ({
  importId,
  label,
  onUndone,
  ...props
}: {
  importId: number;
  label: string;
  onUndone?: (result: Undone) => void;
} & React.ComponentProps<typeof Button>) => {
  const [open, setOpen] = useState(false);
  const utils = api.useUtils();
  const libraryChanged = useLibraryChanged();
  const undo = api.transfer.undo.useMutation({
    onSuccess: result => {
      setOpen(false);
      void utils.transfer.imports.invalidate();
      libraryChanged();
      if (onUndone) onUndone(result);
      else toast.success('Import undone', { description: undoneText(result) });
    },
    onError: error => toast.error('The import couldn’t be undone', { description: error.message }),
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button {...props}>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undo this import?</DialogTitle>
          <DialogDescription>
            The entries it added are removed, with their ratings, dates and reviews. Entries you have changed since, or
            that someone liked or commented on, stay.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <SubmitButton
            variant="destructive"
            className="sm:w-auto"
            isPending={undo.isPending}
            onClick={() => undo.mutate({ importId })}
          >
            Undo import
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const EarlierImports = () => {
  const zone = useZone();
  const { data } = api.transfer.imports.useQuery();
  if (!data?.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <StyleHeader>Earlier imports</StyleHeader>
      <ul className="flex flex-col">
        {data.map(item => (
          <li key={item.id} className="flex min-h-14 items-center gap-3 border-b border-line-faint py-2 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{sourceNames[item.source] ?? item.source}</p>
              <p className="text-small text-fg-secondary">
                <span className="font-mono">{formatDay(item.createdAt, zone)}</span> | {count(item.entries, 'entry', 'entries')}
              </p>
            </div>
            <UndoButton
              importId={item.id}
              label="Undo"
              variant="outline"
              size="sm"
              aria-label={`Undo the ${sourceNames[item.source] ?? item.source} import of ${formatDay(item.createdAt, zone)}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
};

export default EarlierImports;
