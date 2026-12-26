'use client';

import { useAuthUser } from '@/app/(app)/_components/AuthUserContext';
import { capitalizeFirst } from '@/lib/capitalizeFirst';
import { UserEntryVisibility } from '@/prisma/generated/enums';
import { api } from '@/trpc/react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { visibilities } from '../editor/editor';
import SubmitButton from '../submitButton';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Skeleton } from '../ui/skeleton';
import { Account, Field, fieldError, Row, Section, WithAccount } from './parts';

/** A refusal that says what was typed is wrong, which belongs at a field. Anything else is a toast. */
const isRefusal = (error: { data?: { code?: string } | null }) =>
  error.data?.code === 'BAD_REQUEST' || error.data?.code === 'TOO_MANY_REQUESTS';

const Email = ({ account }: { account: Account }) => {
  const utils = api.useUtils();
  const router = useRouter();
  const id = useId();
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const save = api.account.setEmail.useMutation({
    onSuccess: async () => {
      setPassword('');
      setEmail(value => value.trim());
      await utils.account.get.invalidate();
      router.refresh();
      toast.success('Email changed');
    },
    onError: error => {
      const fields = { email: fieldError(error, 'email'), password: fieldError(error, 'password') };
      if (fields.email || fields.password) setErrors(fields);
      else if (!isRefusal(error)) toast.error(`Your email wasn’t changed: ${error.message}`);
      else setErrors(error.message.includes('email') ? { email: error.message } : { password: error.message });
    },
  });

  return (
    <Row name="Email" description="Needs your password." labelId={`${id}-name`}>
      <form
        noValidate
        aria-labelledby={`${id}-name`}
        className="flex w-full flex-col gap-3 sm:w-94"
        onSubmit={event => {
          event.preventDefault();
          if (!password) return setErrors({ password: 'Enter your password' });
          setErrors({});
          save.mutate({ email, password });
        }}
      >
        <Field label="Email address" error={errors.email}>
          {props => (
            <Input {...props} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
          )}
        </Field>
        <Field label="Your password" error={errors.password}>
          {props => (
            <Input {...props} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
          )}
        </Field>
        <SubmitButton
          type="submit"
          className="w-auto self-end"
          isPending={save.isPending}
          disabled={email.trim() === account.email}
        >
          Change email
        </SubmitButton>
      </form>
    </Row>
  );
};

const Password = () => {
  const utils = api.useUtils();
  const user = useAuthUser();
  const id = useId();
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<{ password?: string; newPassword?: string }>({});

  const save = api.account.setPassword.useMutation({
    onSuccess: () => {
      setPassword('');
      setNewPassword('');
      void utils.account.get.invalidate();
      toast.success('Password changed. Your other devices are signed out.');
    },
    onError: error => {
      const fields = { password: fieldError(error, 'password'), newPassword: fieldError(error, 'newPassword') };
      if (fields.password || fields.newPassword) setErrors(fields);
      else if (isRefusal(error)) setErrors({ password: error.message });
      else toast.error(`Your password wasn’t changed: ${error.message}`);
    },
  });

  return (
    <Row name="Password" description="Changing it signs out your other devices. Connected apps stay: see Devices and apps." labelId={`${id}-name`}>
      <form
        noValidate
        aria-labelledby={`${id}-name`}
        className="flex w-full flex-col gap-3 sm:w-94"
        onSubmit={event => {
          event.preventDefault();
          if (!password) return setErrors({ password: 'Enter your password' });
          setErrors({});
          save.mutate({ password, newPassword });
        }}
      >
        {/* For password managers: whose password this is. */}
        <input type="text" name="username" autoComplete="username" value={user?.username ?? ''} readOnly hidden />
        <Field label="Current password" error={errors.password}>
          {props => (
            <Input {...props} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
          )}
        </Field>
        <Field label="New password" error={errors.newPassword} hint="At least 8 characters.">
          {props => (
            <Input {...props} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
          )}
        </Field>
        <SubmitButton type="submit" className="w-auto self-end" isPending={save.isPending} disabled={!newPassword}>
          Change password
        </SubmitButton>
      </form>
    </Row>
  );
};

const Visibility = () => {
  const utils = api.useUtils();
  const id = useId();
  const saved = api.settings.getDefaultVisibility.useQuery();
  const save = api.settings.setDefaultVisibility.useMutation({
    onMutate: async ({ visibility }) => {
      await utils.settings.getDefaultVisibility.cancel();
      const previous = utils.settings.getDefaultVisibility.getData();
      utils.settings.getDefaultVisibility.setData(undefined, visibility);
      return { previous };
    },
    onSuccess: () => toast.success('Saved for what you log from now on'),
    onError: (error, _, context) => {
      utils.settings.getDefaultVisibility.setData(undefined, context?.previous);
      toast.error(`It wasn’t saved: ${error.message}`);
    },
    onSettled: () => utils.settings.getDefaultVisibility.invalidate(),
  });

  return (
    <Row
      name="Who sees new entries"
      description="Doesn’t change what is logged already."
      labelId={`${id}-name`}
    >
      {saved.data ? (
        <RadioGroupPrimitive.Root
          aria-labelledby={`${id}-name`}
          value={saved.data}
          onValueChange={value => save.mutate({ visibility: value as UserEntryVisibility })}
          className="flex w-full flex-col gap-0.5 sm:w-94"
        >
          {Object.values(UserEntryVisibility).map(visibility => {
            const { icon: Icon, description } = visibilities[visibility];
            return (
              <RadioGroupPrimitive.Item
                key={visibility}
                value={visibility}
                className="flex h-9 items-center gap-2.5 rounded-row px-2 text-left -outline-offset-2 hover:bg-overlay data-[state=checked]:bg-overlay-strong pointer-coarse:h-11"
              >
                <Icon className="size-4 shrink-0 text-fg-secondary" />
                <span className="font-medium">{capitalizeFirst(visibility)}</span>
                <span className="min-w-0 flex-1 truncate text-small text-fg-secondary">{description}</span>
                <RadioGroupPrimitive.Indicator>
                  <Check className="size-4 text-accent-fg" />
                </RadioGroupPrimitive.Indicator>
              </RadioGroupPrimitive.Item>
            );
          })}
        </RadioGroupPrimitive.Root>
      ) : saved.isError ? (
        <div className="flex w-full items-center gap-3 sm:w-94">
          <p className="text-small text-danger">This couldn’t be loaded.</p>
          <Button variant="outline" size="sm" onClick={() => void saved.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <Skeleton className="h-28 w-full sm:w-94" />
      )}
    </Row>
  );
};

/** Inside the dialog, so that what was typed is gone once it closes. */
const DeleteForm = () => {
  const user = useAuthUser();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  const remove = api.account.delete.useMutation({
    // A whole new page, so that nothing of the account stays in this browser's memory.
    onSuccess: () => window.location.assign('/'),
    onError: error => {
      if (!isRefusal(error)) toast.error(`Your account wasn’t deleted: ${error.message}`);
      else setErrors(error.message.includes('username') ? { username: error.message } : { password: error.message });
    },
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={event => {
        event.preventDefault();
        if (username !== user?.username) return setErrors({ username: 'Type your username to confirm' });
        if (!password) return setErrors({ password: 'Enter your password' });
        setErrors({});
        remove.mutate({ username, password });
      }}
    >
      <Field label={`Your username, ${user?.username}`} error={errors.username}>
        {props => (
          <Input {...props} autoComplete="off" autoCapitalize="none" spellCheck={false} value={username} onChange={e => setUsername(e.target.value)} />
        )}
      </Field>
      <Field label="Your password" error={errors.password}>
        {props => (
          <Input {...props} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        )}
      </Field>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <SubmitButton
          type="submit"
          variant="destructive"
          className="sm:w-auto"
          isPending={remove.isPending || remove.isSuccess}
        >
          Delete account
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

const DeleteAccount = () => (
  <Row name="Delete account" description="Everything in it goes. This can’t be undone.">
    <div className="flex sm:w-94 sm:justify-end">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="destructive">Delete account</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              Your library with its ratings, notes and progress, your activity, lists, reviews, comments, likes, follows,
              picture and connected apps are deleted. This can’t be undone.
            </DialogDescription>
          </DialogHeader>
          <DeleteForm />
        </DialogContent>
      </Dialog>
    </div>
  </Row>
);

const AccountSection = () => (
  <Section title="Account">
    <WithAccount>
      {account => (
        <>
          <Email account={account} />
          <Password />
          <Visibility />
          <DeleteAccount />
        </>
      )}
    </WithAccount>
  </Section>
);

export default AccountSection;
