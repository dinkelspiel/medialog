import prisma from '@/server/db';
import { inParallel, openLibrary, SourceError, tmdb } from '@/server/catalog/fetch';
import { publishDate } from '@/server/catalog/openLibrary';
import { tmdbImage } from '@/server/catalog/reference';
import { releaseYear } from '@/lib/dates';
import type { Candidate, Match, Title } from './rows';

/**
 * Which title a line of a file means. Only what is certain is taken: the same name and year, or the same name and
 * author, and only one of them. Everything else is put to the person. Nothing is written or imported here.
 */

/** Names as they are compared: capitals, curly quotes, kinds of dashes and double spaces don't count. */
const plain = (name: string) =>
  name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
const same = (a: string | undefined, b: string) => !!a && plain(a) === plain(b);

/** "J.R.R. Tolkien", "J. R. R. Tolkien". */
const person = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const byAuthor = (names: string[], author: string) => names.some(name => person(name) === person(author));

const settle = (key: string, certain: Candidate[], others: Candidate[] = []): Match => {
  if (certain.length === 1) return { key, status: 'found', match: certain[0]! };
  const seen = new Set<string>();
  const candidates = [...certain, ...others].filter(c => !seen.has(c.foreignId) && !!seen.add(c.foreignId)).slice(0, 3);
  return { key, status: 'notFound', candidates };
};

const localFilms = async (name: string, year: number): Promise<Candidate[]> => {
  const entries = await prisma.entry.findMany({
    where: {
      category: 'Movie',
      releaseDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) },
      OR: [{ originalTitle: name }, { translations: { some: { name, language: { iso_639_1: 'en' } } } }],
    },
    include: { translations: { where: { language: { iso_639_1: 'en' } }, select: { name: true } } },
    take: 10,
  });
  return entries
    .filter(e => /^\d+$/.test(e.foreignId) && (same(e.originalTitle, name) || e.translations.some(t => same(t.name, name))))
    .map(e => ({
      category: 'Movie', foreignId: e.foreignId, author: '', posterPath: e.posterPath,
      title: e.translations[0]?.name || e.originalTitle, year: releaseYear(e.releaseDate),
    }));
};

type Hit = { id: number; title?: string; original_title?: string; release_date?: string; poster_path?: string | null };

const searchFilms = async (query: string, year?: number) =>
  (await tmdb<{ results: Hit[] }>('search/movie', { query, include_adult: 'false', ...(year && { year: String(year) }) }, 8000)).results;

const yearOf = (hit: Hit) => Number(hit.release_date?.slice(0, 4)) || null;

const filmCandidate = (hit: Hit): Candidate => ({
  category: 'Movie', foreignId: String(hit.id), author: '', year: yearOf(hit),
  title: hit.title ?? hit.original_title ?? '', posterPath: tmdbImage(hit.poster_path),
});

const matchFilm = async ({ key, title, year }: Title): Promise<Match> => {
  if (year !== null) {
    const here = await localFilms(title, year);
    if (here.length) return settle(key, here);
  }
  const named = (hit: Hit) => same(hit.title, title) || same(hit.original_title, title);
  const ofThatYear = year === null ? [] : await searchFilms(title, year);
  const exact = ofThatYear.filter(hit => yearOf(hit) === year && named(hit));
  if (exact.length) return settle(key, exact.map(filmCandidate), ofThatYear.map(filmCandidate));

  // Festivals and late releases put a film a year apart. Then the name itself has to be the same, and one film only.
  const near =
    year === null
      ? []
      : (await Promise.all([year - 1, year + 1].map(y => searchFilms(title, y).then(hits => hits.filter(hit => yearOf(hit) === y && same(hit.title, title)))))).flat();
  const unique = [...new Map(near.map(hit => [hit.id, hit])).values()];
  if (unique.length === 1) return settle(key, unique.map(filmCandidate));

  const all = [...unique, ...ofThatYear, ...(await searchFilms(title))];
  const off = (hit: Hit) => (year === null ? 0 : Math.abs((yearOf(hit) ?? 0) - year));
  // The same name first, then the nearest year; TMDB's own order breaks the rest.
  all.sort((a, b) => Number(named(b)) - Number(named(a)) || off(a) - off(b));
  return settle(key, [], all.map(filmCandidate));
};

/** Goodreads writes the series into the title: "The Two Towers (The Lord of the Rings, #2)". */
export const withoutSeries = (title: string) => title.replace(/\s*\([^()]*#[^()]*\)\s*$/, '').trim() || title;

const cover = (id: number | undefined) => (id && id > 0 ? `https://covers.openlibrary.org/b/id/${id}-L.jpg` : '');

const localBooks = async (name: string, author: string): Promise<Candidate[]> => {
  const entries = await prisma.entry.findMany({
    where: { category: 'Book', OR: [{ originalTitle: name }, { alternativeTitles: { some: { title: name } } }] },
    include: { crew: { where: { job: { name: 'Author' } }, include: { person: true } } },
    take: 10,
  });
  return entries
    .filter(e => /^OL\d+W$/.test(e.foreignId) && byAuthor(e.crew.map(c => c.person.name), author))
    .map(e => ({
      category: 'Book', foreignId: e.foreignId, posterPath: e.posterPath, author: e.crew[0]!.person.name,
      title: e.originalTitle, year: releaseYear(e.releaseDate),
    }));
};

type Edition = { title?: string; works?: { key: string }[]; covers?: number[]; publish_date?: string };

/** The work that an ISBN is an edition of. */
const byIsbn = async (isbn: string, book: Title): Promise<Candidate | null> => {
  let edition: Edition;
  try {
    edition = await openLibrary<Edition>(`isbn/${isbn}.json`, {}, 15_000);
  } catch (error) {
    if (error instanceof SourceError && error.status === 404) return null;
    throw error;
  }
  const foreignId = edition.works?.[0]?.key.split('/').at(-1);
  if (!foreignId || !/^OL\d+W$/.test(foreignId)) return null;
  return {
    category: 'Book', foreignId, author: book.author, posterPath: cover(edition.covers?.[0]),
    title: edition.title ?? book.title,
    year: book.year ?? publishDate(edition.publish_date)?.getUTCFullYear() ?? null,
  };
};

type Doc = { key: string; title: string; author_name?: string[]; first_publish_year?: number; cover_i?: number };
const fields = 'key,title,author_name,first_publish_year,cover_i';

const bookCandidate = (doc: Doc): Candidate => ({
  category: 'Book', foreignId: doc.key.split('/').at(-1)!, title: doc.title, author: doc.author_name?.[0] ?? '',
  year: doc.first_publish_year ?? null, posterPath: cover(doc.cover_i),
});

const matchBook = async (book: Title): Promise<Match> => {
  const name = withoutSeries(book.title);
  const here = await localBooks(name, book.author);
  if (here.length) return settle(book.key, here);

  for (const isbn of book.isbns) {
    const found = await byIsbn(isbn, book);
    if (found) return settle(book.key, [found]);
  }

  const search = async (params: Record<string, string>) =>
    (await openLibrary<{ docs: Doc[] }>('search.json', { ...params, fields, limit: '10' }, 15_000)).docs.filter(doc => /\/OL\d+W$/.test(doc.key));
  const docs = await search({ title: name, author: book.author });
  const certain = docs.filter(doc => same(doc.title, name) && byAuthor(doc.author_name ?? [], book.author));
  // Nothing at all: a subtitle is often what is in the way. What this finds is only offered.
  const others = docs.length ? docs : await search({ q: `${name.split(':')[0]} ${book.author}` });
  return settle(book.key, certain.map(bookCandidate), others.map(bookCandidate));
};

export const matchTitles = (titles: Title[]): Promise<Match[]> =>
  inParallel(titles, 3, async title => {
    try {
      return await (title.kind === 'film' ? matchFilm(title) : matchBook(title));
    } catch (error) {
      if (error instanceof SourceError) return { key: title.key, status: 'unreachable' };
      throw error;
    }
  });
