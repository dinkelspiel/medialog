'use client';

import ErrorMessage from '@/components/error';
import CenteredLayout from '@/components/layouts/centered';
import SubmitButton from '@/components/submitButton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/trpc/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

const LoginForm = ({ redirectTo }: { redirectTo: string | null }) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const login = api.auth.login.useMutation({
    onSuccess(data) {
      // Whoever used this tab before may have been signed out from elsewhere, with their answers still in it.
      queryClient.clear();
      toast.success(data.message);
      router.push(redirectTo ?? '/dashboard');
      router.refresh();
    },
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // The server says the same for a wrong email and a wrong password, so both fields are marked.
  const wrong = login.error?.data?.code === 'BAD_REQUEST';

  return (
    <CenteredLayout
      title="Log in to Medialog"
      description={
        <>
          Welcome to <i>your</i> website for rating movies, books and TV shows
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={e => {
          e.preventDefault();
          login.mutate({
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            email,
            password,
          });
        }}
      >
        {login.error && (
          <div id="login-error">
            <ErrorMessage title="Couldn’t log in">
              {wrong
                ? 'Invalid email or password. Check both and try again.'
                : login.error.message}
            </ErrorMessage>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? 'login-error' : undefined}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            aria-invalid={wrong || undefined}
            aria-describedby={wrong ? 'login-error' : undefined}
          />
        </div>
        <SubmitButton size="lg" className="mt-2" isPending={login.isPending}>
          Log in
        </SubmitButton>
      </form>
      <p className="text-center text-small text-fg-secondary">
        Forgot your password?{' '}
        <a
          href="mailto:mail@keii.dev?subject=Medialog%20password"
          className="rounded-tag text-accent-fg underline underline-offset-4"
        >
          Ask for a link
        </a>
      </p>
      <p className="-mt-3 text-center text-small text-fg-secondary">
        Don’t have an account?{' '}
        <Link
          href={
            redirectTo
              ? `/auth/sign-up?redirect=${encodeURIComponent(redirectTo)}`
              : '/auth/sign-up'
          }
          className="rounded-tag text-accent-fg underline underline-offset-4"
        >
          Sign up
        </Link>
      </p>
    </CenteredLayout>
  );
};

export default LoginForm;
