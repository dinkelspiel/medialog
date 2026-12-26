'use client';

import SubmitButton from '@/components/submitButton';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/trpc/react';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

/** Makes an empty list and goes to it. */
const NewList = ({ username }: { username: string }) => {
  const [name, setName] = useState('');
  const router = useRouter();
  const create = api.list.create.useMutation({
    onSuccess: list => router.push(`/@${username}/lists/${list.id}`),
    onError: error => toast.error(error.message),
  });
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm"><Plus /> New list</Button>
      </DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>New list</DialogTitle></DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={event => {
            event.preventDefault();
            create.mutate({ name });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="list-name">Name</Label>
            <Input id="list-name" required maxLength={191} placeholder="To watch in the summer" value={name} onChange={event => setName(event.target.value)} />
          </div>
          <DialogFooter>
            <SubmitButton type="submit" className="sm:w-auto" disabled={!name.trim()} isPending={create.isPending || create.isSuccess}>Create</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default NewList;
