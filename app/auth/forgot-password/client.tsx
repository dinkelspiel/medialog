'use client';

import ErrorMessage from '@/components/error';
import CenteredLayout from '@/components/layouts/centered';
import SubmitButton from '@/components/submitButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/trpc/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

const Client = ({ id, username }: { id: string; username: string }) => {
  const router = useRouter();
  const apiForgotPassword = api.auth.forgotPassword.useMutation({
    onSuccess() {
      router.push('/auth/login');
    },
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const passwordError = (
    apiForgotPassword.error?.data?.zodError?.fieldErrors as
      | { password?: string[] }
      | undefined
  )?.password?.[0];
  const message = passwordError ?? apiForgotPassword.error?.message;
  const mismatch = message === "Passwords don't match";

  return (
    <CenteredLayout
      title={
        <span className="wrap-anywhere">
          Reset password for {username}
        </span>
      }
      description="Choose a new password for your account."
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={e => {
          e.preventDefault();
          apiForgotPassword.mutate({
            password,
            confirmPassword,
            forgotPasswordId: id,
          });
        }}
      >
        {message && !mismatch && (
          <ErrorMessage title="Couldn’t reset your password">
            {message === 'Invalid forgot password'
              ? 'This reset link is no longer valid. Ask for a new one.'
              : message}
          </ErrorMessage>
        )}
        {/* Tells password managers which account the new password belongs to. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={username}
          readOnly
          hidden
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            aria-invalid={mismatch || undefined}
            aria-describedby={mismatch ? 'confirmPassword-error' : undefined}
          />
          {mismatch && (
            <p
              id="confirmPassword-error"
              role="alert"
              className="text-small text-danger"
            >
              Passwords don’t match
            </p>
          )}
        </div>
        <SubmitButton
          size="lg"
          className="mt-2"
          isPending={apiForgotPassword.isPending}
        >
          Reset password
        </SubmitButton>
      </form>
    </CenteredLayout>
  );
};

export default Client;
