import { Header } from '@/components/header';
import EntryView from '@/components/entry/view';
import EmptyState from '@/components/emptyState';
import HeaderLayout from '@/components/layouts/header';
import { hasPicture, pictureOf } from '@/components/picture';
import { releaseYear } from '@/lib/dates';
import { entryIdOf, entryPath } from '@/lib/library';
import { validateSessionToken } from '@/server/auth/validateSession';
import prisma from '@/server/db';
import { getEntryPage } from '@/server/entryPage';
import { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { cache } from 'react';

type Props = { params: Promise<{ entry: string }> };

const load = cache(async (param: string) => {
  const id = entryIdOf(param);
  return id === null ? null : getEntryPage(id, await validateSessionToken());
});

/** The card of a shared link. Whoever makes one isn't signed in, and there is nobody's name in it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load(decodeURIComponent((await params).entry));
  if (!page) return { title: 'Title not found | Medialog' };
  const { entry } = page;
  const year = releaseYear(entry.releaseDate);
  const title = `${entry.title}${year ? ` (${year})` : ''}`;
  const description = entry.overview.slice(0, 200) || 'Films, series and books, logged with friends.';
  return {
    title: `${title} | Medialog`,
    description,
    // Search engines would keep what people wrote here after they took it back.
    robots: { index: false },
    openGraph: {
      title,
      description,
      siteName: 'Medialog',
      type: 'website',
      images: hasPicture(entry.posterPath) ? [pictureOf(entry.posterPath)] : undefined,
    },
  };
}

const Page = async ({ params }: Props) => {
  const param = decodeURIComponent((await params).entry);
  const page = await load(param);

  if (page) {
    const address = entryPath(page.entry, page.entry.title);
    return (
      <HeaderLayout>
        <Header titleComponent={page.entry.title} />
        <div className="mx-auto w-full max-w-7xl lg:p-6">
          <EntryView page={page} className="overflow-hidden bg-surface-2 lg:rounded-sheet lg:border" />
        </div>
        <link rel="canonical" href={address} />
      </HeaderLayout>
    );
  }

  // Addresses from before December 2026 had only the words.
  const old = entryIdOf(param) === null ? await prisma.entry.findFirst({ where: { slug: param, NOT: { slug: '' } }, select: { id: true } }) : null;
  if (old) permanentRedirect(entryPath(old));

  return (
    <HeaderLayout>
      <Header titleComponent="Title" />
      <EmptyState ghost="none" className="py-24" title="Title not found">
        It may have been removed, or the address is wrong.
      </EmptyState>
    </HeaderLayout>
  );
};

export default Page;
