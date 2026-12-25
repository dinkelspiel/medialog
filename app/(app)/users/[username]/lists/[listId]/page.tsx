import { EntryRedirect } from '@/app/(app)/_components/EntryIslandContext';
import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import PosterGrid from '@/components/posterGrid';
import { Card } from '@/components/ui/card';
import UserEntryCard from '@/components/userEntryCard';
import { getDefaultWhereForTranslations } from '@/server/api/routers/dashboard_';
import { validateSessionToken } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import type { Metadata } from 'next';
import Link from 'next/link';
import AddMedia from './_components/addMedia';
import AddWidget from './_components/addWidget';
import TimedChallenges from './_components/challenges/timedChallenges';
import EditableDescription from './_components/editableDescription';
import EditableName from './_components/editableName';
import Polls from './_components/polls/polls';
import PopulateState from './_components/populateState';
import PosterNumber from './_components/posterNumber';
import CompletionProgress from './_components/progress';
import SettingsView from './_components/settings';

export type Props = {
  params: Promise<{ listId: string; username: string }>;
};

export async function generateMetadata(
  { params: _params }: Props
): Promise<Metadata> {
  const params = await _params;
  const list = await prisma.userList.findFirst({
    where: {
      id: Number(params.listId),
      user: {
        username: params.username,
      },
    },
  });
  if (!list) {
    return {
      title: `Invalid list - Medialog`,
    };
  }
  return {
    title: `${list?.name} by @${params.username} - Medialog`,
  };
}

const Missing = ({ title, children }: { title: string; children: string }) => (
  <HeaderLayout>
    <Header titleComponent="List" />
    <EmptyState ghost="none" className="py-24" title={title}>
      {children}
    </EmptyState>
  </HeaderLayout>
);

const Page = async ({ params: _params }: Props) => {
  const params = await _params;
  const authUser = await validateSessionToken();
  const targetUser = await prisma.user.findFirst({
    where: {
      username: params.username,
    },
    select: {
      id: true,
      username: true,
    },
  });

  if (!targetUser) {
    return (
      <Missing title="User not found">
        There is no user with this name.
      </Missing>
    );
  }

  const list = await prisma.userList.findFirst({
    where: {
      id: Number(params.listId),
      userId: targetUser.id,
    },
    include: {
      entries: {
        include: {
          entry: {
            include: {
              translations: getDefaultWhereForTranslations(authUser),
            },
          },
        },
      },
    },
  });

  if (!list) {
    return (
      <Missing title="List not found">
        It may have been removed, or the address is wrong.
      </Missing>
    );
  }

  let completed = 0;

  let userEntries: { id: number; entryId: number; watchedAt: Date | null }[] =
    [];
  if (authUser) {
    userEntries = await prisma.userEntry.findMany({
      where: {
        userId: authUser.id,
        status: 'completed',
        entry: {
          userListEntries: {
            some: {
              listId: list?.id,
            },
          },
        },
      },
      select: {
        id: true,
        entryId: true,
        watchedAt: true,
      },
    });

    completed = userEntries.filter(
      e => userEntries.find(f => f.entryId === e.entryId)!.id === e.id
    ).length;
  }

  const own = !!authUser && authUser.id === targetUser.id;

  return (
    <HeaderLayout>
      <Header
        titleComponent={own ? <EditableName userList={list} /> : list.name}
      />
      <PopulateState list={list} />
      {/* On narrow screens the side column, last in the page, is shown first. */}
      <div className="mx-auto flex w-full max-w-7xl flex-col-reverse gap-8 p-4 lg:p-6 xl:grid xl:grid-cols-[minmax(0,1fr)_280px] xl:items-start">
        <div>
          <PosterGrid>
            {!own &&
              list.entries
                .sort((a, b) => a.order - b.order)
                .map((e, idx) => (
                  <EntryRedirect
                    key={e.id}
                    className="block w-full rounded-poster"
                    entryId={e.entry.id}
                    entrySlug={e.entry.slug}
                  >
                    <UserEntryCard
                      entryTitle={e.entry.originalTitle}
                      backgroundImage={e.entry.posterPath}
                      category={e.entry.category}
                      releaseDate={e.entry.releaseDate}
                      rating={null}
                      topRight={
                        list.type === 'ordered' && (
                          <PosterNumber number={idx + 1} />
                        )
                      }
                      className="in-focus-visible:-translate-y-0.5 in-focus-visible:shadow-2"
                    />
                  </EntryRedirect>
                ))}
            {own && <AddMedia userList={list} />}
          </PosterGrid>
          {!own && list.entries.length === 0 && (
            <EmptyState title="Nothing in this list yet">
              What @{targetUser.username} adds shows here.
            </EmptyState>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-2">
            {own ? (
              <EditableDescription userList={list} />
            ) : (
              list.description && (
                <p className="text-fg-secondary break-words">
                  {list.description}
                </p>
              )
            )}
            <p className="text-small text-fg-tertiary">
              A list by{' '}
              <Link
                href={`/@${targetUser.username}`}
                className="rounded-tag text-accent-fg underline underline-offset-4"
              >
                @{targetUser.username}
              </Link>
            </p>
          </div>

          {authUser && (
            <Card className="flex flex-col gap-3 sm:p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">You’ve completed</h2>
                <span className="text-small tabular-nums text-fg-secondary">
                  {list.entries.length > 0
                    ? ((completed / list.entries.length) * 100).toFixed(0)
                    : 0}
                  %
                </span>
              </div>
              <CompletionProgress
                done={completed}
                total={list.entries.length}
              />
            </Card>
          )}
          <TimedChallenges list={list} userEntries={userEntries} />
          <Polls list={list} />
          {authUser && authUser.id === list.userId && (
            <div className="flex gap-2">
              <AddWidget list={list} />
              <SettingsView list={list} />
            </div>
          )}
        </div>
      </div>
    </HeaderLayout>
  );
};

export default Page;
