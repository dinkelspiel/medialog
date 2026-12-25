'use client';

import { api } from '@/trpc/react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import SectionLabel from '../sectionLabel';
import SubmitButton from '../submitButton';
import { Badge } from '../ui/badge';
import { Account, Section, WithAccount } from './parts';
import { deviceName } from './userAgent';

const day = (date: Date) => format(date, 'MMM d, yyyy');
const row = 'flex items-center justify-between gap-3 border-b border-line-faint py-3 last:border-b-0';

const Sessions = ({ sessions }: { sessions: Account['sessions'] }) => {
  const utils = api.useUtils();
  const options = (message: string) => ({
    onSuccess: async () => {
      await utils.account.get.invalidate();
      toast.success(message);
    },
    onError: (error: { message: string }) => toast.error(`Signing out failed: ${error.message}`),
  });
  const end = api.account.endSession.useMutation(options('Device signed out'));
  const endOthers = api.account.endOtherSessions.useMutation(options('All other devices signed out'));
  const others = sessions.filter(session => !session.current);

  return (
    <div className="py-4">
      <SectionLabel>Signed in</SectionLabel>
      <ul>
        {[...sessions.filter(session => session.current), ...others].map(session => (
          <li key={session.id} className={row}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2">
                <span className="font-medium">{deviceName(session.userAgent)}</span>
                {session.current && <Badge>This device</Badge>}
              </div>
              <div className="text-small text-fg-secondary">
                Signed in {day(session.createdAt)}
              </div>
            </div>
            {!session.current && (
              <SubmitButton
                variant="outline"
                size="sm"
                className="w-auto"
                aria-label={`Sign out ${deviceName(session.userAgent)}, signed in ${day(session.createdAt)}`}
                isPending={end.isPending && end.variables?.id === session.id}
                disabled={endOthers.isPending}
                onClick={() => end.mutate({ id: session.id })}
              >
                Sign out
              </SubmitButton>
            )}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <SubmitButton
          variant="destructive"
          className="mt-2 w-auto"
          isPending={endOthers.isPending}
          onClick={() => endOthers.mutate()}
        >
          Sign out all other devices
        </SubmitButton>
      )}
    </div>
  );
};

const Apps = ({ apps }: { apps: Account['apps'] }) => {
  const utils = api.useUtils();
  const disconnect = api.account.disconnectApp.useMutation({
    onSuccess: async () => {
      await utils.account.get.invalidate();
      toast.success('App disconnected');
    },
    onError: error => toast.error(`The app wasn’t disconnected: ${error.message}`),
  });

  return (
    <div className="border-t border-line py-4">
      <SectionLabel>Connected apps</SectionLabel>
      {apps.length === 0 ? (
        <p className="pt-2 text-small text-fg-secondary">
          No apps can reach your account.
        </p>
      ) : (
        <ul>
          {apps.map(app => (
            <li key={app.clientId} className={row}>
              <div className="min-w-0">
                <div className="truncate font-medium">{app.name}</div>
                <div className="text-small text-fg-secondary">
                  {app.lastUsedAt ? `Last used ${day(app.lastUsedAt)}` : 'Not used yet'}
                </div>
              </div>
              <SubmitButton
                variant="outline"
                size="sm"
                className="w-auto"
                aria-label={`Disconnect ${app.name}`}
                isPending={disconnect.isPending && disconnect.variables?.clientId === app.clientId}
                onClick={() => disconnect.mutate({ clientId: app.clientId })}
              >
                Disconnect
              </SubmitButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const Devices = () => (
  <Section title="Devices and apps">
    <WithAccount>
      {account => (
        <>
          <Sessions sessions={account.sessions} />
          <Apps apps={account.apps} />
        </>
      )}
    </WithAccount>
  </Section>
);

export default Devices;
