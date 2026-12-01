import Logo from '@/components/icons/logo';
import { Button } from '@/components/ui/button';
import { validateSessionToken } from '@/server/auth/validateSession';
import { Check, Library, ListChecks, Star } from 'lucide-react';
import { redirect } from 'next/navigation';
import { decide } from './actions';
import { backTo, checkClient, pickParams, requestError } from './request';

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) => {
  const params = pickParams(await searchParams);
  const checked = await checkClient(params);

  if ('error' in checked) {
    return (
      <main className="grid h-dvh w-full items-center justify-center bg-base-100">
        <div className="grid w-[350px] gap-4">
          <Logo className="mb-2" />
          <h3 className="text-[22px] font-bold leading-7 tracking-[-0.02em]">
            Can’t connect this app
          </h3>
          <p className="text-sm text-base-500">{checked.error}</p>
        </div>
      </main>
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
    <main className="grid min-h-dvh w-full items-center justify-center bg-base-100 p-4">
      <form action={decide} className="grid w-full max-w-[380px] gap-8">
        {Object.entries(params).map(([k, v]) =>
          typeof v === 'string' ? <input key={k} type="hidden" name={k} value={v} /> : null
        )}
        <div className="grid gap-2">
          <Logo className="mb-2" />
          <h3 className="text-[22px] font-bold leading-7 tracking-[-0.02em]">
            {name} wants to connect to your Medialog account
          </h3>
          <p className="text-sm text-base-500">
            Signed in as <span className="font-medium text-base-900">@{user.username}</span>
          </p>
        </div>
        <div className="grid gap-3 rounded-xl border border-base-200 bg-base-50 p-4">
          <p className="text-sm font-medium text-base-900">{name} will be able to:</p>
          {can.map(({ icon: Icon, text }) => (
            <div key={text} className="flex items-start gap-3 text-sm text-base-600">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-base-200 text-base-600">
                <Icon className="size-3.5" />
              </div>
              <span className="pt-1">{text}</span>
            </div>
          ))}
        </div>
        <div className="grid gap-2">
          <Button type="submit" name="decision" value="allow" size="sm" className="w-full">
            <Check className="size-4" /> Allow
          </Button>
          <Button type="submit" name="decision" value="deny" size="sm" variant="outline" className="w-full">
            Deny
          </Button>
          <p className="text-xs text-base-400">
            You can disconnect {name} at any time from {name} itself.
          </p>
        </div>
      </form>
    </main>
  );
};

export default Page;
