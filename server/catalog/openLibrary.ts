import type { Entry } from '@/prisma/generated/client';
import prisma from '@/server/db';
import { indexEntries } from '@/server/meilisearch';
import { inParallel, once, openLibrary } from './fetch';
import { departmentIds, jobIds, languageIds, originalLanguage, personIds, short } from './reference';

type Key = { key: string };
type Work = {
  key: string;
  title: string;
  description?: string | { value: string };
  covers?: number[];
  first_publish_date?: string;
  authors?: { author?: Key }[];
};
type Edition = { title?: string; languages?: Key[]; number_of_pages?: number; publish_date?: string; covers?: number[] };

const idOf = (key: string) => key.split('/').at(-1)!;

/** "1948", "June 1948", "Jun 1, 1948", "c1948 by …". A year that nobody could have printed in is a misread one. */
export const publishDate = (text: string | undefined): Date | null => {
  const year = /(?<!\d)(1\d{3}|20\d\d)(?!\d)/.exec(text ?? '')?.[1];
  if (!year || Number(year) > new Date().getUTCFullYear() + 2) return null;
  const exact = new Date(`${text!.trim()} UTC`);
  return exact.getUTCFullYear() === Number(year) ? exact : new Date(`${year}-01-01`);
};

const median = (numbers: number[]) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

/** A book from Open Library, or the one that is here already. One entry for all its editions. */
export const importBook = (olId: string): Promise<{ entry: Entry; created: boolean }> =>
  once(`book:${olId}`, async () => {
    const find = (foreignId: string) => prisma.entry.findFirst({ where: { foreignId, category: 'Book' } });
    const known = await find(olId);
    if (known) return { entry: known, created: false };

    const work = await openLibrary<Work>(`works/${olId}.json`);
    // Two works that were joined: the old address leads to the one that is left.
    const foreignId = idOf(work.key);
    const joined = foreignId !== olId ? await find(foreignId) : null;
    if (joined) return { entry: joined, created: false };

    // The first pages say enough. A classic has thousands of editions.
    const first = await openLibrary<{ size: number; entries: Edition[] }>(`works/${foreignId}/editions.json`, { limit: '200' });
    const editions = first.entries ?? [];
    const dated = editions
      .flatMap(edition => {
        const date = publishDate(edition.publish_date);
        return date ? [{ edition, date }] : [];
      })
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const releaseDate = publishDate(work.first_publish_date) ?? dated[0]?.date ?? new Date(0);
    const codes = editions.flatMap(e => (e.languages ?? []).map(l => idOf(l.key)));
    const languages = await languageIds(codes);
    const english = editions.filter(e => e.languages?.some(l => idOf(l.key) === 'eng'));
    const pages = (list: Edition[]) => list.flatMap(e => (e.number_of_pages && e.number_of_pages > 10 ? [e.number_of_pages] : []));
    const cover = [...(work.covers ?? []), ...editions.flatMap(e => e.covers ?? [])].find(id => id > 0);
    const originalLanguageId = await originalLanguage(dated.find(d => d.edition.languages?.length)?.edition.languages?.map(l => idOf(l.key))[0] ?? codes[0] ?? 'eng');

    const authors = (
      await inParallel((work.authors ?? []).flatMap(a => (a.author ? [idOf(a.author.key)] : [])).slice(0, 5), 3, async id => {
        const author = await openLibrary<{ name?: string }>(`authors/${id}.json`).catch(() => null);
        return author?.name ? [{ id, name: author.name }] : [];
      })
    ).flat();
    const [people, jobs, departments] = await Promise.all([personIds(authors), jobIds(['Author']), departmentIds(['Writing'])]);

    const alternatives = new Map<string, { title: string; languageId: number }>();
    for (const edition of editions) {
      const languageId = languages.get(idOf(edition.languages?.[0]?.key ?? 'eng'));
      if (edition.title && languageId && edition.title !== work.title) {
        alternatives.set(`${languageId}|${edition.title.toLowerCase()}`, { title: short(edition.title), languageId });
      }
    }

    const entry = await prisma.$transaction(async tx => {
      const entry = await tx.entry.create({
        data: {
          foreignId, category: 'Book', originalLanguageId, releaseDate,
          originalTitle: short(work.title),
          posterPath: cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : '',
          backdropPath: '', tagline: '',
          overview: (typeof work.description === 'object' ? work.description.value : work.description) ?? '',
          length: Math.min(median(pages(english).length ? pages(english) : pages(editions)), 65_535),
        },
      });
      await tx.entryAlternativeTitle.createMany({ data: [...alternatives.values()].slice(0, 100).map(t => ({ ...t, entryId: entry.id })) });
      await tx.entrySpokenLanguage.createMany({ data: [...new Set(languages.values())].map(languageId => ({ entryId: entry.id, languageId })) });
      await tx.entryCrew.createMany({
        data: authors.map(a => ({ entryId: entry.id, personId: people.get(a.id)!, jobId: jobs.get('Author')!, departmentId: departments.get('Writing')! })),
      });
      return entry;
    });
    await indexEntries([entry.id]);
    return { entry, created: true };
  });
