import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { Card } from '@/components/ui/card';
import { validateSessionToken } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { posterSelect } from '@/server/library/select';
import type { Metadata } from 'next';
import Link from 'next/link';
import TimedChallenges from './_components/challenges/timedChallenges';
import CreateTimedChallenge from './_components/challenges/createTimedChallenge';
import EditableDescription from './_components/editableDescription';
import EditableName from './_components/editableName';
import ListPosters from './_components/listPosters';
import CompletionProgress from './_components/progress';
import SettingsView from './_components/settings';

export type Props = { params: Promise<{ listId: string; username: string }> };

const find = async ({ params }: Props) => {
  const { listId, username } = await params;
  return { id: Number(listId) || 0, user: { username: decodeURIComponent(username) } };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const list = await prisma.userList.findFirst({ where: await find(props), select: { name: true, user: { select: { username: true } } } });
  return { title: list ? `${list.name} by ${list.user.username} · Medialog` : 'List not found · Medialog', robots: { index: false } };
}

const Page = async (props: Props) => {
  const viewer = await validateSessionToken();
  const list = await prisma.userList.findFirst({
    where: await find(props),
    include: {
      user: { select: { id: true, username: true } },
      entries: { orderBy: [{ order: 'asc' }, { id: 'asc' }], select: { id: true, entry: { select: posterSelect(viewer) } } },
    },
  });

  if (!list) {
    return (
      <HeaderLayout>
        <Header titleComponent="List" />
        <EmptyState ghost="none" className="py-24" title="List not found">
          It may have been removed, or the address is wrong.
        </EmptyState>
      </HeaderLayout>
    );
  }

  const own = viewer?.id === list.userId;
  const done = viewer
    ? (
        await prisma.userEntry.findMany({
          where: { userId: viewer.id, status: 'completed', entryId: { in: list.entries.map(e => e.entry.id) } },
          distinct: ['entryId'],
          select: { entryId: true },
        })
      ).map(e => e.entryId)
    : [];
  const total = list.entries.length;

  return (
    <HeaderLayout>
      <Header titleComponent={own ? <EditableName key={list.name} list={list} /> : list.name} />
      {/* On narrow screens the side column, last in the page, is shown first. */}
      <div className="mx-auto flex w-full max-w-7xl flex-col-reverse gap-8 p-4 lg:p-6 xl:grid xl:grid-cols-[minmax(0,1fr)_280px] xl:items-start">
        <ListPosters list={{ id: list.id, name: list.name, ordered: list.type === 'ordered' }} entries={list.entries.map(e => e.entry)} own={own} done={done} author={list.user.username} />
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            {own ? (
              <EditableDescription key={list.description} list={list} />
            ) : (
              list.description && <p className="text-fg-secondary break-words">{list.description}</p>
            )}
            <p className="text-small text-fg-tertiary">
              A list by{' '}
              <Link href={`/@${list.user.username}`} className="rounded-tag text-accent-fg underline underline-offset-4">
                {list.user.username}
              </Link>
            </p>
          </div>

          {viewer && total > 0 && (
            <Card className="flex flex-col gap-3 sm:p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">You’ve completed</h2>
                <span className="text-small tabular-nums text-fg-secondary">{((done.length / total) * 100).toFixed(0)}%</span>
              </div>
              <CompletionProgress done={done.length} total={total} />
            </Card>
          )}
          <TimedChallenges list={{ id: list.id, userId: list.userId, titles: list.entries.map(e => e.entry.id) }} />
          {own && (
            <div className="flex gap-2">
              <CreateTimedChallenge listId={list.id} />
              <SettingsView list={{ id: list.id, name: list.name, type: list.type }} username={list.user.username} />
            </div>
          )}
        </div>
      </div>
    </HeaderLayout>
  );
};

export default Page;
