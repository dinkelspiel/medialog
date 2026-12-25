'use client';

import Error from '@/components/error';
import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { DateTimePicker } from '@/components/ui/date-time-picker';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/trpc/react';
import { Clock, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useId, useState } from 'react';
import { toast } from 'sonner';

type Challenge = { id: number; name: string; from: Date; to: Date };

/** Makes a challenge for a list, or changes the one it is given: a name and two dates. */
const TimedChallengeForm = ({ listId, challenge }: { listId: number; challenge?: Challenge }) => {
  const id = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(challenge?.name ?? '');
  const [from, setFrom] = useState<Date | null>(challenge?.from ?? null);
  const [to, setTo] = useState<Date | null>(challenge?.to ?? null);
  const [missing, setMissing] = useState(false);

  const done = (message: string) => () => {
    toast.success(message);
    setOpen(false);
    router.refresh();
  };
  const create = api.list.createChallengeTimed.useMutation({ onSuccess: done('Challenge created') });
  const edit = api.list.editChallengeTimed.useMutation({ onSuccess: done('Challenge saved') });
  const remove = api.list.deleteChallengeTimed.useMutation({ onSuccess: done('Challenge deleted') });
  const error = missing ? 'Choose both a start and an end date.' : (create.error ?? edit.error ?? remove.error)?.message;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setMissing(!from || !to);
    if (!from || !to) return;
    if (challenge) edit.mutate({ challengeId: challenge.id, name, from, to });
    else create.mutate({ listId, name, from, to });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {challenge ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${challenge.name}`}><Pencil /></Button>
        ) : (
          <Button variant="outline" className="flex-1"><Clock /> Add a challenge</Button>
        )}
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle className="break-words">{challenge ? `Edit ${challenge.name}` : 'Add a challenge'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>Name</Label>
            <Input id={`${id}-name`} required maxLength={191} placeholder="All of it before March" value={name} onChange={e => setName(e.target.value)} />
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
            {challenge && (
              <SubmitButton
                variant="destructive"
                type="button"
                isPending={remove.isPending}
                onClick={() => remove.mutate({ challengeId: challenge.id })}
                className="sm:mr-auto sm:w-auto"
              >
                Delete challenge
              </SubmitButton>
            )}
            <SubmitButton type="submit" isPending={create.isPending || edit.isPending} className="sm:w-auto">
              {challenge ? 'Save' : 'Add challenge'}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default TimedChallengeForm;
