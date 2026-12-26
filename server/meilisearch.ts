import type { Category } from '@/prisma/generated/enums';
import { Meilisearch } from 'meilisearch';
import prisma from './db';
import logger from './logger';

let client: Meilisearch | undefined;
const index = () => {
  client ??= new Meilisearch({ host: process.env.MEILISEARCH_URL ?? 'http://127.0.0.1:7700', apiKey: process.env.MEILISEARCH_MASTER_KEY, timeout: 5000 });
  return client.index<SearchEntry>(process.env.MEILISEARCH_INDEX || 'entries');
};

type SearchEntry = {
  id: number;
  category: Category;
  releaseYear: string;
  titles: string[];
  people: string[];
  genres: string[];
  companies: string[];
};

/** Ids of titles that match, best first. */
export const searchEntryIds = async (query: string, limit: number, categories: Category[]) => {
  if (categories.length === 0) return [];
  const { hits } = await index().search(query, {
    filter: [categories.map(category => `category = "${category}"`).join(' OR ')],
    limit,
    attributesToRetrieve: ['id'],
  });
  return hits.map(hit => hit.id);
};

/**
 * Puts titles in the index, or their new names. A title without its place in the index can still be found by its address
 * and in Discover, so a search engine that is down is logged, and doesn't undo an import. `cli search:index` catches up.
 */
export const indexEntries = async (ids: number[]) => {
  if (ids.length === 0) return;
  try {
    const entries = await prisma.entry.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, category: true, releaseDate: true, originalTitle: true,
        translations: { select: { name: true } },
        alternativeTitles: { select: { title: true } },
        genres: { select: { genre: { select: { name: true } } } },
        productionCompanies: { select: { company: { select: { name: true } } } },
        cast: { select: { person: { select: { name: true } } } },
        crew: { select: { person: { select: { name: true } } } },
      },
    });
    const unique = (names: string[]) => [...new Set(names)];
    await index().addDocuments(
      entries.map(entry => ({
        id: entry.id,
        category: entry.category,
        releaseYear: entry.releaseDate.getTime() === 0 ? '' : String(entry.releaseDate.getUTCFullYear()),
        titles: unique([entry.originalTitle, ...entry.translations.map(t => t.name), ...entry.alternativeTitles.map(t => t.title)]),
        people: unique([...entry.cast, ...entry.crew].map(c => c.person.name)),
        genres: unique(entry.genres.map(g => g.genre.name)),
        companies: unique(entry.productionCompanies.map(c => c.company.name)),
      }))
    );
  } catch (error) {
    logger.error(error, `Titles ${ids.join(', ')} are not in the search index`);
  }
};

/** Makes the index if there is none, and fills it with everything. */
export const rebuildIndex = async (progress: (done: number, all: number) => void) => {
  await index().updateSettings({
    searchableAttributes: ['titles', 'releaseYear', 'people', 'companies', 'genres'],
    filterableAttributes: ['category'],
  }).waitTask();
  const ids = (await prisma.entry.findMany({ select: { id: true } })).map(e => e.id);
  for (let i = 0; i < ids.length; i += 100) {
    await indexEntries(ids.slice(i, i + 100));
    progress(Math.min(i + 100, ids.length), ids.length);
  }
};
