'use client';

import { cn } from '@/lib/utils';
import type { RouterOutputs } from '@/trpc/react';
import { api } from '@/trpc/react';
import { ReactNode, useId } from 'react';
import ErrorPanel from '../error';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Skeleton } from '../ui/skeleton';

export type Account = RouterOutputs['account']['get'];

export const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <>
    {/* Stays while the rest scrolls, so that nothing slides under the window's cross, which is level with it. */}
    <h2 className="sticky top-0 z-10 -mx-4 flex h-14 shrink-0 items-center bg-surface-2 px-4 text-h4 font-semibold lg:-mx-8 lg:px-8">
      {title}
    </h2>
    {children}
  </>
);

/** Label and description left, control right; one below the other on phones. */
export const Row = ({
  name,
  description,
  labelId,
  children,
}: {
  name: string;
  description: ReactNode;
  labelId?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col justify-between gap-x-6 gap-y-3 border-b border-line-faint py-5 last:border-b-0 sm:flex-row">
    <div className="min-w-0">
      <div id={labelId} className="font-medium">
        {name}
      </div>
      <p className="text-small text-pretty text-fg-secondary">{description}</p>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

export const FieldError = ({ id, children }: { id?: string; children?: string }) =>
  children ? (
    <p id={id} role="alert" className="text-small text-danger">
      {children}
    </p>
  ) : null;

/** A label, the control, and under it what is wrong with it. `children` gets what ties the three together. */
export const Field = ({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: ReactNode;
  children: (props: {
    id: string;
    'aria-invalid': boolean;
    'aria-describedby': string | undefined;
  }) => ReactNode;
}) => {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        'aria-invalid': !!error,
        'aria-describedby': describedBy || undefined,
      })}
      <FieldError id={`${id}-error`}>{error}</FieldError>
      {hint && (
        <div id={`${id}-hint`} className="text-small text-fg-secondary">
          {hint}
        </div>
      )}
    </div>
  );
};

/** What is wrong with one field, when the server's schema refused it. */
export const fieldError = (
  error: { data?: { zodError?: { fieldErrors: Record<string, string[] | undefined> } | null } | null },
  field: string
) => error.data?.zodError?.fieldErrors[field]?.[0];

/** The account, once it is here: a shape while it loads, and a way to try again when it fails. */
export const WithAccount = ({
  children,
}: {
  children: (account: Account) => ReactNode;
}) => {
  const account = api.account.get.useQuery();
  if (account.data) return children(account.data);
  if (account.isError) {
    return (
      <div className="flex flex-col items-start gap-3 py-5">
        <ErrorPanel title="Your account couldn’t be loaded">
          Check your connection and try again.
        </ErrorPanel>
        <Button variant="outline" size="sm" onClick={() => void account.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div aria-busy className={cn('flex flex-col gap-3 py-5')}>
      <span className="sr-only">Loading</span>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-2/3" />
    </div>
  );
};
