'use client';

import ErrorMessage from '@/components/error';
import CenteredLayout from '@/components/layouts/centered';
import SubmitButton from '@/components/submitButton';
import { Input, InputProps } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/trpc/react';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

/** A labelled field with what is wrong with it underneath. */
const Field = ({
  id,
  label,
  error,
  ...props
}: InputProps & { id: string; label: string; error?: string }) => (
  <div className="flex flex-col gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      name={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      {...props}
    />
    {error && (
      <p id={`${id}-error`} role="alert" className="text-small text-danger">
        {error}
      </p>
    )}
  </div>
);

const SignUpForm = ({ redirectTo }: { redirectTo: string | null }) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const signUp = api.auth.signUp.useMutation({
    onSuccess(data) {
      // Whoever used this tab before may have been signed out from elsewhere, with their answers still in it.
      queryClient.clear();
      toast.success(data.message);
      router.push(redirectTo ?? '/dashboard');
      router.refresh();
    },
  });
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // What the server's checks say about each field. Zod's own words for email and password are unreadable.
  const fields = signUp.error?.data?.zodError?.fieldErrors as
    | Partial<Record<'username' | 'email' | 'password', string[]>>
    | undefined;
  const errors = {
    username: fields?.username?.join('. '),
    email: fields?.email && 'Enter a valid email address',
    password: fields?.password && 'Password must be at least 8 characters long',
  };

  return (
    <CenteredLayout
      title="Sign up for Medialog"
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
          signUp.mutate({
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            username,
            email,
            password,
          });
        }}
      >
        {signUp.error && !fields && (
          <ErrorMessage title="Couldn’t create your account">
            {signUp.error.message ===
            'User already exists with same email or username'
              ? 'An account with that email or username already exists. Use others, or log in.'
              : signUp.error.message}
          </ErrorMessage>
        )}
        <Field
          id="username"
          label="Username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={e => setUsername(e.target.value)}
          error={errors.username}
        />
        <Field
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          error={errors.email}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          error={errors.password}
        />
        <SubmitButton size="lg" className="mt-2" isPending={signUp.isPending}>
          Create my account
        </SubmitButton>
      </form>
      <p className="text-center text-small text-fg-secondary">
        Already have an account?{' '}
        <Link
          href={
            redirectTo
              ? `/auth/login?redirect=${encodeURIComponent(redirectTo)}`
              : '/auth/login'
          }
          className="rounded-tag text-accent-fg underline underline-offset-4"
        >
          Log in
        </Link>
      </p>
    </CenteredLayout>
  );
};

export default SignUpForm;
