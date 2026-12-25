import ErrorMessage from '@/components/error';
import CenteredLayout from '@/components/layouts/centered';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { validateSessionToken } from '@/server/auth/validateSession';
import { Library, ListChecks, Star } from 'lucide-react';
import { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { decide } from './actions';
import Decision from './decision';
import { backTo, checkClient, pickParams, requestError } from './request';

export const metadata: Metadata = { title: 'Connect an app · Medialog' };

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) => {
  const params = pickParams(await searchParams);
  const checked = await checkClient(params);

  if ('error' in checked) {
    return (
      <CenteredLayout title="Can’t connect this app">
        <ErrorMessage title={checked.error}>
          Nothing was shared. Go back to the app and try again, or tell whoever
          made it.
        </ErrorMessage>
        <Button asChild size="lg" variant="outline">
          <Link href="/">Go to Medialog</Link>
        </Button>
      </CenteredLayout>
    );
  }

  const problem = requestError(params);
  if (problem) redirect(backTo(checked.redirectUri, { error: problem, state: params.state }));

  const user = await validateSessionToken();
  if (!user) {
    const qs = new URLSearchParams(
      Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string')
    );
    redirect(`/auth/login?redirect=${encodeURIComponent(`/oauth/authorize?${qs}`)}`);
  }

  const name = checked.client.name;
  const can = [
    { icon: Library, text: 'See your library: what you watch, your progress, ratings and notes' },
    { icon: ListChecks, text: 'Add titles and update their watch status and progress' },
    { icon: Star, text: 'Save ratings and notes for you' },
  ];

  return (
    <CenteredLayout
      title={
        <span className="wrap-anywhere">
          {name} wants to connect to your Medialog account
        </span>
      }
      description={
        <span className="inline-flex max-w-full items-center gap-2">
          Signed in as
          <Avatar aria-hidden className="size-5 text-caption">
            <AvatarFallback>{user.username[0]?.toUpperCase()}</AvatarFallback>
          </Avatar>
          <span className="truncate font-medium text-fg">@{user.username}</span>
        </span>
      }
    >
      <form action={decide} className="flex flex-col gap-6">
        {Object.entries(params).map(([k, v]) =>
          typeof v === 'string' ? <input key={k} type="hidden" name={k} value={v} /> : null
        )}
        <div className="rounded-card border bg-surface-2 p-4 sm:p-5">
          <h2 className="text-body font-medium wrap-anywhere">
            {name} will be able to:
          </h2>
          <ul className="mt-4 flex flex-col gap-3">
            {can.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3 text-body text-fg-secondary">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-poster bg-accent-tint text-accent-fg">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span className="self-center text-pretty">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <Decision />
        <p className="text-center text-small text-pretty text-fg-tertiary wrap-anywhere">
          You can disconnect {name} at any time, in Settings under Devices and apps.
        </p>
      </form>
    </CenteredLayout>
  );
};

export default Page;
