import type { Category } from '@/prisma/generated/enums';
import prisma from '@/server/db';
import { openLibrary, tmdb } from './fetch';
import { tmdbImage } from './reference';

/** Something that can be imported. */
export type Found = { title: string; category: Category; year: number | null; author: string; foreignId: string; posterPath: string };

type TmdbHit = {
  id: number; media_type?: string; title?: string; name?: string; original_title?: string; original_name?: string;
  release_date?: string; first_air_date?: string; poster_path?: string | null;
};
type Book = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };

const yearOf = (date: string | undefined) => (date ? Number(date.slice(0, 4)) || null : null);

export const searchTmdb = async (query: string, categories: Category[]): Promise<Found[]> => {
  const { results } = await tmdb<{ results: TmdbHit[] }>('search/multi', { query, include_adult: 'false', page: '1' }, 8000);
  return results
    .filter(hit => hit.media_type === 'movie' || hit.media_type === 'tv')
    .map(hit => ({
      title: hit.title ?? hit.name ?? hit.original_title ?? hit.original_name ?? '',
      category: hit.media_type === 'tv' ? ('Series' as const) : ('Movie' as const),
      year: yearOf(hit.release_date ?? hit.first_air_date),
      author: '',
      foreignId: String(hit.id),
      posterPath: tmdbImage(hit.poster_path),
    }))
    .filter(hit => categories.includes(hit.category));
};

export const searchBooks = async (query: string, limit: number): Promise<Found[]> => {
  const { docs } = await openLibrary<{ docs: Book[] }>('search.json', { q: query, limit: String(limit), fields: 'key,title,author_name,first_publish_year,cover_i' }, 15_000);
  return docs.map(book => ({
    title: book.title,
    category: 'Book' as const,
    year: book.first_publish_year ?? null,
    author: book.author_name?.[0] ?? '',
    foreignId: book.key.split('/').at(-1)!,
    posterPath: book.cover_i ? `https://covers.openlibrary.org/b/id/${book.cover_i}-L.jpg` : '',
  }));
};

/** Leaves out what Medialog has: those are found by its own search. */
export const withoutKnown = async (found: Found[]): Promise<Found[]> => {
  const of = (category: Category) => found.filter(f => f.category === category).map(f => f.foreignId);
  const [entries, collections] = await Promise.all([
    prisma.entry.findMany({
      where: { OR: [{ category: 'Movie', foreignId: { in: of('Movie') } }, { category: 'Book', foreignId: { in: of('Book') } }] },
      select: { category: true, foreignId: true },
    }),
    prisma.collection.findMany({ where: { category: 'Series', foreignId: { in: of('Series') }, entries: { some: {} } }, select: { category: true, foreignId: true } }),
  ]);
  const known = new Set([...entries, ...collections].map(e => `${e.category}:${e.foreignId}`));
  return found.filter(f => !known.has(`${f.category}:${f.foreignId}`));
};
