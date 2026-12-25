import { EntryLink } from '@/app/(app)/_components/EntryIslandContext';
import EmptyState from '@/components/emptyState';
import { Header } from '@/components/header';
import HeaderLayout from '@/components/layouts/header';
import { Poster } from '@/components/picture';
import SmallRating from '@/components/smallRating';
import { LikeButton } from '@/components/social/likeButton';
import ReviewText from '@/components/social/reviewText';
import { getStatusLabel, statuses } from '@/components/status';
import UserAvatar from '@/components/userAvatar';
import { formatDay, releaseYear } from '@/lib/dates';
import { isOpen, progressText } from '@/lib/library';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { validateSessionToken } from '@/server/auth/validateSession';
import { getLog } from '@/server/social';
import { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import Comments from './comments';

type Props = { params: Promise<{ username: string; logId: string }> };

const load = cache(async (logId: string) => getLog(Number(logId) || 0, await validateSessionToken()));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const log = await load((await params).logId);
  if (!log) return { title: 'Not found · Medialog', robots: { index: false } };
  const title = `${log.user.username} on ${getUserTitleFromEntry(log.entry)}`;
  // A card is made for whoever isn't signed in, so what is in it is public.
  return { title: `${title} · Medialog`, robots: { index: false }, openGraph: { title, description: log.notes.slice(0, 200) || undefined, siteName: 'Medialog' } };
}

/** One thing somebody logged: what they wrote in full, and what others say about it. */
const Page = async ({ params }: Props) => {
  const { username, logId } = await params;
  const [log, viewer] = await Promise.all([load(logId), validateSessionToken()]);

  if (!log) {
    return (
      <HeaderLayout>
        <Header titleComponent="Log" />
        <EmptyState ghost="none" className="py-24" title="Nothing here">
          It was removed, or it isn’t for everyone.
        </EmptyState>
      </HeaderLayout>
    );
  }
  if (decodeURIComponent(username) !== log.user.username) redirect(`/@${log.user.username}/log/${log.id}`);

  const title = getUserTitleFromEntry(log.entry);
  const { icon: Icon, color } = statuses[log.status];

  return (
    <HeaderLayout>
      <Header titleComponent={title} />
      <div className="mx-auto flex w-full max-w-170 flex-col gap-6 p-4 lg:p-6">
        <article className="flex flex-col gap-4">
          <div className="flex gap-4">
            <EntryLink entryId={log.entry.id} title={title} className="h-fit shrink-0 rounded-poster">
              <Poster entry={log.entry} className="w-24 shadow-1 sm:w-28" sizes="112px" />
            </EntryLink>
            <div className="flex min-w-0 flex-col gap-2 self-center">
              <Link href={`/@${log.user.username}`} className="flex w-fit max-w-full items-center gap-2 rounded-tag font-medium hover:underline">
                <UserAvatar user={log.user} className="size-6 text-caption" />
                <span className="truncate">{log.user.username}</span>
              </Link>
              <h1 className="text-h3 font-semibold text-balance">
                <EntryLink entryId={log.entry.id} title={title} className="rounded-tag hover:underline">
                  {title}
                </EntryLink>{' '}
                <span className="font-normal text-fg-tertiary">{releaseYear(log.entry.releaseDate)}</span>
              </h1>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-fg-secondary">
                <span className="flex items-center gap-1.5">
                  <Icon className={`size-4 ${color}`} />
                  {getStatusLabel(log.status, log.entry.category)}
                  {isOpen(log.status) && log.progress > 0 && `, ${progressText(log.progress, log.entry).toLowerCase()}`}
                </span>
                <SmallRating rating={log.rating} className="[&_svg]:size-4" />
                <time className="font-mono text-caption" dateTime={(log.watchedAt ?? log.createdAt).toISOString()}>
                  {formatDay(log.watchedAt ?? log.createdAt, viewer?.timeZone)}
                </time>
              </p>
            </div>
          </div>
          {log.notes && <ReviewText notes={log.notes} midway={log.midway} full className="text-lead" />}
          {viewer ? (
            <div className="-ml-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <LikeButton log={{ id: log.id, likes: log.likes.length, liked: log.likes.some(user => user.id === viewer.id) }} />
              {log.likes.length > 0 && (
                <span className="text-small text-fg-secondary">
                  {log.likes.slice(0, 5).map(user => user.username).join(', ')}
                  {log.likes.length > 5 && ` and ${log.likes.length - 5} more`}
                </span>
              )}
            </div>
          ) : (
            <p className="text-small text-fg-secondary">
              <Link
                href={`/auth/login?redirect=${encodeURIComponent(`/@${log.user.username}/log/${log.id}`)}`}
                className="rounded-tag text-accent-fg underline underline-offset-4"
              >
                Log in
              </Link>{' '}
              to answer.
            </p>
          )}
        </article>
        {viewer && <Comments userEntryId={log.id} />}
      </div>
    </HeaderLayout>
  );
};

export default Page;
