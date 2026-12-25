'use client';

import Error from '@/components/error';
import SubmitButton from '@/components/submitButton';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ReactNode, RefObject, useId, useState } from 'react';
import { useListState } from '../state';

export type DateRangeFormProps = {
  open: boolean;
  setOpen: (open: boolean) => void;
  onSubmit: (name: string, from: Date, to: Date) => void;
  onDelete?: () => void;
  setError: (open: ReactNode | undefined) => void;
  error: ReactNode | undefined;
  trigger?: ReactNode;
  defaults?: { name: string; from: Date; to: Date };
  title: string;
  submit: string;
  isSaving: boolean;
  isDeleting?: boolean;
  /** Where focus goes on closing, for a window without a trigger of its own. */
  returnFocus?: RefObject<HTMLButtonElement | null>;
};

/** The window that creates and edits a poll or a challenge: a name and two dates. */
const DateRangeForm = ({
  open,
  setOpen,
  onSubmit,
  onDelete,
  error,
  setError,
  trigger,
  defaults,
  title,
  submit,
  isSaving,
  isDeleting = false,
  returnFocus,
  kind,
}: DateRangeFormProps & { kind: 'poll' | 'challenge' }) => {
  const { list } = useListState();
  const id = useId();

  const [name, setName] = useState(defaults ? defaults.name : '');
  const [from, setFrom] = useState<Date | null>(
    defaults ? defaults.from : null
  );
  const [to, setTo] = useState<Date | null>(defaults ? defaults.to : null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        aria-describedby={undefined}
        {...(returnFocus && {
          onCloseAutoFocus: (event: Event) => {
            event.preventDefault();
            returnFocus.current?.focus();
          },
        })}
      >
        <DialogHeader>
          <DialogTitle className="break-words">{title}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={e => {
            e.preventDefault();

            if (!list) return;

            if (!from || !to) {
              setError('Choose both a start and an end date.');
              return;
            }

            onSubmit(name, from, to);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>Name</Label>
            <Input
              id={`${id}-name`}
              required
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-from`}>From</Label>
              <DateTimePicker id={`${id}-from`} date={from} setDate={setFrom} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-to`}>To</Label>
              <DateTimePicker id={`${id}-to`} date={to} setDate={setTo} />
            </div>
          </div>

          {error && <Error title={error} />}

          <DialogFooter className="pt-1">
            {onDelete && (
              <SubmitButton
                variant="destructive"
                type="button"
                isPending={isDeleting}
                onClick={onDelete}
                className="sm:mr-auto sm:w-auto"
              >
                Delete {kind}
              </SubmitButton>
            )}
            <SubmitButton
              type="submit"
              isPending={isSaving}
              className="sm:w-auto"
            >
              {submit}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DateRangeForm;
