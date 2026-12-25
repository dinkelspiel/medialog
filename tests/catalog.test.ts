import { publishDate } from '@/server/catalog/openLibrary';
import { searchTmdb } from '@/server/catalog/search';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { as, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

/** TMDB and Open Library as far as an import asks them. What isn't here answers 404; `down` answers 500. */
const answers = new Map<string, unknown>();
const down = new Set<string>();
const asked: string[] = [];
const film = (data: object = {}) => ({
  id: 10, title: 'The English Name', original_title: '原名', original_language: 'cn', release_date: '2006-10-04', runtime: 151,
  tagline: '', overview: 'About', poster_path: '/p.jpg', backdrop_path: null,
  genres: [{ id: 1, name: 'Drama' }], spoken_languages: [{ iso_639_1: 'cn' }, { iso_639_1: 'xx' }, { iso_639_1: 'en' }],
  production_countries: [{ iso_3166_1: 'HK' }, { iso_3166_1: 'XC' }],
  production_companies: [{ id: 5, name: 'Studio', origin_country: 'HK' }, { id: 6, name: 'Nowhere', origin_country: '' }],
  belongs_to_collection: { id: 77, name: 'Films', poster_path: null, backdrop_path: null },
  credits: {
    cast: [{ id: 100, name: 'Actor', character: 'x'.repeat(300) }, { id: 100, name: 'Actor', character: 'Twin' }],
    crew: [{ id: 101, name: 'Director', department: 'Directing', job: 'Director' }],
  },
  alternative_titles: { titles: [{ iso_3166_1: 'MO', title: 'Other' }] },
  translations: { translations: [{ iso_3166_1: 'SE', iso_639_1: 'sv', data: { title: 'Svenska namnet' } }, { iso_3166_1: 'US', iso_639_1: 'en', data: { title: '' } }] },
  ...data,
});
const season = (n: number, episodes: number, data: object = {}) => ({
  season_number: n, name: `Season ${n}`, air_date: null, overview: '', poster_path: null, episodes: Array(episodes).fill({}),
  credits: { cast: [], crew: [] },
  // Icelandic: the series has no translation in it.
  translations: { translations: [{ iso_3166_1: 'BR', iso_639_1: 'pt', data: { name: '' } }, { iso_3166_1: 'PT', iso_639_1: 'pt', data: { name: '' } }, { iso_3166_1: 'IS', iso_639_1: 'is', data: { name: 'Þáttaröð' } }] },
  ...data,
});
const series = (seasons: number[]) => ({
  id: 20, name: 'Show', original_name: 'Show', original_language: 'en', first_air_date: '2011-04-17', overview: 'Series', poster_path: '/s.jpg', backdrop_path: '/b.jpg',
  seasons: seasons.map(season_number => ({ season_number, name: `Season ${season_number}` })),
  alternative_titles: { results: [] },
  translations: { translations: [{ iso_3166_1: 'BR', iso_639_1: 'pt', data: { name: 'Mostra' } }, { iso_3166_1: 'PT', iso_639_1: 'pt', data: { name: 'Espetáculo' } }] },
});

let user: TestUser, api: Awaited<ReturnType<typeof as>>;
beforeEach(async () => {
  await wipe();
  await prisma.language.deleteMany();
  await prisma.country.deleteMany();
  await prisma.person.deleteMany();
  await prisma.language.createMany({ data: [['eng', 'en'], ['zho', 'zh'], ['swe', 'sv'], ['por', 'pt'], ['isl', 'is'], ['fre', 'fr'], ['fra', 'fr']].map(([iso_639_2, iso_639_1], i) => ({ id: i + 1, name: iso_639_2!, iso_639_1, iso_639_2: iso_639_2! })) });
  await prisma.country.create({ data: { name: 'Sweden', iso_3166_1: 'SE' } });
  user = await makeUser();
  api = await as(user);
  answers.clear();
  down.clear();
  asked.length = 0;
  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input);
    if (url.hostname === '127.0.0.1') throw new Error('no search engine here');
    const path = url.pathname.replace('/3/', '/');
    asked.push(path + url.search);
    if (down.has(url.hostname)) return new Response('', { status: 400 });
    const answer = answers.get(path);
    return answer ? Response.json(answer) : new Response('{}', { status: 404 });
  });
  answers.set('/movie/10', film());
  answers.set('/tv/20', series([0, 1]));
  answers.set('/tv/20/season/0', season(0, 2));
  answers.set('/tv/20/season/1', season(1, 10));
});
afterEach(() => vi.unstubAllGlobals());

describe('importing a film', () => {
  it('from a country, a language and a company that are not known', async () => {
    const { entry } = await api.import.movie({ tmdbId: 10 });
    const stored = await prisma.entry.findUniqueOrThrow({
      where: { id: entry.id },
      include: { originalLanguage: true, productionCountries: { include: { country: true } }, translations: { include: { language: true } }, cast: true, crew: true, watchProviders: true, productionCompanies: true },
    });
    expect(stored).toMatchObject({ originalTitle: '原名', length: 151, backdropPath: '', posterPath: 'https://image.tmdb.org/t/p/original/p.jpg', originalLanguage: { iso_639_1: 'zh' } });
    expect(stored.productionCountries.map(c => c.country.name)).toContain('Hong Kong');
    expect(stored.productionCompanies.length).toBe(1);
    expect(stored.cast.length).toBe(2);
    expect(stored.watchProviders).toEqual([]);
    // The titles of films are under "title". The English one is only where TMDB shows it.
    expect(Object.fromEntries(stored.translations.map(t => [t.language!.iso_639_1, t.name]))).toEqual({ sv: 'Svenska namnet', en: 'The English Name' });
  });

  it('twice at once gives one, and a second time the same', async () => {
    const results = await Promise.all([1, 2, 3].map(() => api.import.movie({ tmdbId: 10 })));
    expect(new Set(results.map(r => r.entry.id)).size).toBe(1);
    await api.import.movie({ tmdbId: 10 });
    expect(await prisma.entry.count()).toBe(1);
    expect(asked.length).toBe(1);
  });

  it('that fails halfway leaves nothing, and says who failed', async () => {
    answers.set('/movie/10', film({ runtime: 99_999_999 }));
    await expect(api.import.movie({ tmdbId: 10 })).rejects.toThrow('couldn’t be imported');
    expect([await prisma.entry.count(), await prisma.entryCast.count()]).toEqual([0, 0]);
    await expect(api.import.movie({ tmdbId: 11 })).rejects.toThrow('TMDB doesn’t have it');
    down.add('api.themoviedb.org');
    await expect(api.import.movie({ tmdbId: 12 })).rejects.toThrow('TMDB can’t be reached');
  });
});

describe('importing a series', () => {
  const seasons = () => prisma.entry.findMany({ where: { category: 'Series' }, include: { translations: { include: { language: true, country: true } } }, orderBy: { foreignId: 'asc' } });

  it('makes an entry a season, each country with its own name', async () => {
    const { entry } = await api.import.series({ tmdbId: 20 });
    expect(entry.originalTitle).toBe('Show: Season 1');
    // A first season without a date has that of the series; specials without one have none.
    expect((await seasons()).map(s => s.releaseDate.toISOString().slice(0, 10))).toEqual(['1970-01-01', '2011-04-17']);
    const names = (await seasons())[1]!.translations.map(t => `${t.language!.iso_639_1}-${t.country!.iso_3166_1} ${t.name}`);
    expect(names.sort()).toEqual(['en-US Show: Season 1', 'pt-BR Mostra: Season 1', 'pt-PT Espetáculo: Season 1']);
  });

  it('again brings new seasons and episodes, and touches nobody’s log', async () => {
    const { entry } = await api.import.series({ tmdbId: 20 });
    const log = await logEntry(user, entry, { progress: 10, rating: 70 });
    answers.set('/tv/20', series([0, 1, 2]));
    answers.set('/tv/20/season/1', season(1, 12, { air_date: '2011-04-18' }));
    answers.set('/tv/20/season/2', season(2, 5));
    const result = await api.import.series({ tmdbId: 20 });
    expect(result).toMatchObject({ isUpdate: true, newSeasons: ['Season 2'], updatedSeasons: ['Season 1'] });
    expect((await seasons()).map(s => s.length)).toEqual([2, 12, 5]);
    expect((await seasons())[1]!.releaseDate.toISOString()).toContain('2011-04-18');
    expect(await prisma.userEntry.findUnique({ where: { id: log.id } })).toMatchObject({ progress: 10, rating: 70, updatedAt: log.updatedAt });
    expect(await api.import.series({ tmdbId: 20 })).toMatchObject({ newSeasons: [], updatedSeasons: [], message: 'Show is up to date' });
  });

  it('of which a season fails keeps what was there', async () => {
    const { entry } = await api.import.series({ tmdbId: 20 });
    await logEntry(user, entry);
    answers.set('/tv/20', series([0, 1, 2]));
    await expect(api.import.series({ tmdbId: 20 })).rejects.toThrow();
    expect((await seasons()).length).toBe(2);
    expect(await prisma.userEntry.count()).toBe(1);
  });
});

describe('importing a book', () => {
  beforeEach(() => {
    answers.set('/works/OL1W.json', { key: '/works/OL1W', title: 'The Work', covers: [-1, 7], authors: [{ author: { key: '/authors/OL9A' } }], description: { value: 'About' } });
    answers.set('/authors/OL9A.json', { name: 'A. Writer' });
    answers.set('/works/OL1W/editions.json', { size: 4, entries: [
      { title: 'Översättningen', languages: [{ key: '/languages/swe' }], publish_date: '1950', number_of_pages: 900 },
      { title: 'The Work', languages: [{ key: '/languages/eng' }], publish_date: 'June 1948', number_of_pages: 200 },
      { title: 'The Work (large print)', languages: [{ key: '/languages/eng' }], publish_date: '0001', number_of_pages: 210 },
      { title: 'Le travail', publish_date: 'nonsense' },
    ] });
  });

  it('takes the title of the work, its first year and an ordinary length', async () => {
    const { entry } = await api.import.book({ olId: 'OL1W' });
    expect(entry).toMatchObject({ originalTitle: 'The Work', length: 210, posterPath: 'https://covers.openlibrary.org/b/id/7-L.jpg', overview: 'About' });
    expect(entry.releaseDate.getUTCFullYear()).toBe(1948);
    const page = await api.entries.getEntryPage({ entryId: entry.id });
    expect(page.makers).toEqual([{ job: 'Author', names: ['A. Writer'] }]);
  });

  it('does without dates, and refuses what is no work', async () => {
    answers.set('/works/OL1W/editions.json', { size: 1, entries: [{ title: 'x' }] });
    expect((await api.import.book({ olId: 'OL1W' })).entry.releaseDate.getTime()).toBe(0);
    await expect(api.import.book({ olId: '../search' })).rejects.toThrow();
    expect([publishDate('1948')?.getUTCFullYear(), publishDate('Jun 1, 1948')?.toISOString().slice(0, 10), publishDate('c1948 by x')?.getUTCFullYear(), publishDate('0001'), publishDate('3000')]).toEqual([1948, '1948-06-01', 1948, null, null]);
  });
});

describe('searching outside', () => {
  it('asks for what was typed, and leaves out people and what is here', async () => {
    await makeEntry({ foreignId: '10' });
    answers.set('/search/multi', { results: [
      { id: 10, media_type: 'movie', title: 'Known', release_date: '2000-01-01' },
      { id: 11, media_type: 'movie', title: 'Tom & Jerry #1', original_title: 'x', release_date: '' },
      { id: 10, media_type: 'tv', name: 'A series with the number of a film', first_air_date: '1999-01-01' },
      { id: 12, media_type: 'person', name: 'Somebody' },
    ] });
    const categories = ['Movie', 'Series'] as ('Movie' | 'Series')[];
    const found = await api.import.search({ source: 'tmdb', query: 'Tom & Jerry #1', categories });
    expect(found.map(f => [f.category, f.title, f.year])).toEqual([['Movie', 'Tom & Jerry #1', null], ['Series', 'A series with the number of a film', 1999]]);
    expect(new URLSearchParams(asked[0]!.split('?')[1]).get('query')).toBe('Tom & Jerry #1');
    expect((await searchTmdb('x', ['Series'])).length).toBe(1);
  });

  it('one source that is down doesn’t take the other along', async () => {
    down.add('openlibrary.org');
    answers.set('/search/multi', { results: [{ id: 11, media_type: 'movie', title: 'Found' }] });
    const categories = ['Movie', 'Book'] as ('Movie' | 'Book')[];
    await expect(api.import.search({ source: 'books', query: 'x', categories })).rejects.toThrow('Open Library can’t be reached');
    expect((await api.import.search({ source: 'tmdb', query: 'x', categories })).length).toBe(1);
  });
});
