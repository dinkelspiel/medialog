import type { Entry, Prisma } from '@/prisma/generated/client';
import prisma from '@/server/db';
import { indexEntries } from '@/server/meilisearch';
import { inParallel, once, tmdb } from './fetch';
import {
  collectionId, companyIds, countryIds, departmentIds, genreIds, jobIds, languageIds, originalLanguage, personIds,
  short, tmdbImage,
} from './reference';

type Translation = {
  iso_3166_1: string;
  iso_639_1: string;
  // Films say title, series and seasons say name.
  data: { title?: string; name?: string; overview?: string; homepage?: string; tagline?: string };
};
type Credits = {
  cast?: { id: number; name: string; gender?: number; profile_path?: string | null; character?: string }[];
  crew?: { id: number; name: string; gender?: number; profile_path?: string | null; department: string; job: string }[];
};
type Shared = {
  id: number;
  overview?: string | null;
  tagline?: string | null;
  poster_path?: string | null;
  backdrop_path?: string | null;
  original_language?: string;
  genres?: { id: number; name: string }[];
  production_companies?: { id: number; name: string; logo_path?: string | null; origin_country?: string }[];
  production_countries?: { iso_3166_1: string }[];
  spoken_languages?: { iso_639_1: string }[];
  translations?: { translations?: Translation[] };
};
type AlternativeTitle = { iso_3166_1: string; title: string };
type TmdbMovie = Shared & {
  title: string;
  original_title: string;
  release_date?: string | null;
  runtime?: number | null;
  belongs_to_collection?: { id: number; name: string; poster_path?: string | null; backdrop_path?: string | null } | null;
  credits?: Credits;
  alternative_titles?: { titles?: AlternativeTitle[] };
};
type TmdbSeries = Shared & {
  name: string;
  original_name: string;
  first_air_date?: string | null;
  alternative_titles?: { results?: AlternativeTitle[] };
  seasons?: { season_number: number; name: string }[];
};
type TmdbSeason = {
  season_number: number;
  name: string;
  overview?: string | null;
  poster_path?: string | null;
  air_date?: string | null;
  episodes?: unknown[];
  credits?: Credits;
  translations?: { translations?: Translation[] };
};

/** The column can't be empty. The very first moment of 1970 stands for "not known", and is never shown (see lib/dates). */
export const releaseDateOf = (...dates: (string | null | undefined)[]) => {
  for (const date of dates) {
    const parsed = date ? new Date(date) : null;
    if (parsed && !Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date(0);
};

type Title = { name: string; overview: string; homepage: string; tagline: string; country: string; language: string };
type Titles = { translations: Title[]; alternatives: { title: string; country: string }[] };

/** Everything around a title, in a few statements. People and countries exist already when the title is written. */
const relationsOf = async (data: Shared, credits: Credits | undefined, titles: Titles) => {
  const cast = credits?.cast ?? [];
  const crew = credits?.crew ?? [];
  const [people, jobs, departments, genres, companies, countries, languages] = await Promise.all([
    personIds([...cast, ...crew]),
    jobIds(crew.map(c => c.job)),
    departmentIds(crew.map(c => c.department)),
    genreIds(data.genres ?? []),
    companyIds(data.production_companies ?? []),
    countryIds([
      ...(data.production_countries ?? []).map(c => c.iso_3166_1),
      ...titles.translations.map(t => t.country),
      ...titles.alternatives.map(t => t.country),
    ]),
    languageIds([...(data.spoken_languages ?? []).map(l => l.iso_639_1), ...titles.translations.map(t => t.language)]),
  ]);
  return async (tx: Prisma.TransactionClient, entryId: number) => {
    await tx.entryGenre.createMany({ data: genres.map(genreId => ({ entryId, genreId })) });
    await tx.entryCast.createMany({
      data: cast.map(c => ({ entryId, personId: people.get(String(c.id))!, character: short(c.character) })),
    });
    await tx.entryCrew.createMany({
      data: crew.map(c => ({ entryId, personId: people.get(String(c.id))!, jobId: jobs.get(c.job)!, departmentId: departments.get(c.department)! })),
    });
    await tx.entryProductionCompany.createMany({ data: companies.map(companyId => ({ entryId, companyId })) });
    await tx.entryProductionCountry.createMany({
      data: (data.production_countries ?? []).flatMap(c => countries.get(c.iso_3166_1) ?? []).map(countryId => ({ entryId, countryId })),
    });
    await tx.entrySpokenLanguage.createMany({
      data: [...new Set((data.spoken_languages ?? []).flatMap(l => languages.get(l.iso_639_1) ?? []))].map(languageId => ({ entryId, languageId })),
    });
    await writeTitles(tx, entryId, titles, countries, languages);
  };
};

const writeTitles = async (tx: Prisma.TransactionClient, entryId: number, titles: Titles, countries: Map<string, number>, languages: Map<string, number>) => {
  await tx.entryAlternativeTitle.createMany({
    data: titles.alternatives.map(t => ({ entryId, countryId: countries.get(t.country) ?? null, title: short(t.title) })),
  });
  await tx.entryTranslation.createMany({
    data: titles.translations.flatMap(({ country, language, name, ...text }) => {
      const languageId = languages.get(language);
      return languageId ? [{ entryId, countryId: countries.get(country) ?? null, languageId, name: short(name), ...text }] : [];
    }),
  });
};

const retitle = async (entryId: number, titles: Titles) => {
  const [countries, languages] = await Promise.all([
    countryIds([...titles.translations.map(t => t.country), ...titles.alternatives.map(t => t.country)]),
    languageIds(titles.translations.map(t => t.language)),
  ]);
  await prisma.$transaction(async tx => {
    await tx.entryTranslation.deleteMany({ where: { entryId } });
    await tx.entryAlternativeTitle.deleteMany({ where: { entryId } });
    await writeTitles(tx, entryId, titles, countries, languages);
  });
};

const text = (t: Translation) => ({
  overview: t.data.overview ?? '',
  homepage: t.data.homepage ?? '',
  tagline: t.data.tagline ?? '',
  country: t.iso_3166_1,
  language: t.iso_639_1,
});

/** TMDB leaves the English title out of the translations when it is the one it shows anyway. */
const withEnglish = (titles: Title[], english: Omit<Title, 'country' | 'language'>): Title[] =>
  titles.some(t => t.language === 'en') || !english.name ? titles : [{ ...english, country: 'US', language: 'en' }, ...titles];

const movieTitles = (data: TmdbMovie): Titles => ({
  translations: withEnglish(
    (data.translations?.translations ?? []).flatMap(t => (t.data.title ? [{ ...text(t), name: t.data.title }] : [])),
    { name: data.title, overview: data.overview ?? '', homepage: '', tagline: data.tagline ?? '' }
  ),
  alternatives: (data.alternative_titles?.titles ?? []).map(t => ({ title: t.title, country: t.iso_3166_1 })),
});

const movieValues = (data: TmdbMovie) => ({
  originalTitle: short(data.original_title),
  posterPath: tmdbImage(data.poster_path),
  backdropPath: tmdbImage(data.backdrop_path),
  tagline: data.tagline ?? '',
  overview: data.overview ?? '',
  releaseDate: releaseDateOf(data.release_date),
  length: data.runtime ?? 0,
});

const fetchMovie = (tmdbId: number) =>
  tmdb<TmdbMovie>(`movie/${tmdbId}`, { append_to_response: 'credits,alternative_titles,translations' });

const TIMEOUT = { timeout: 60_000, maxWait: 20_000 };

/** A film from TMDB, or the one that is here already. */
export const importMovie = (tmdbId: number): Promise<{ entry: Entry; created: boolean }> =>
  once(`movie:${tmdbId}`, async () => {
    const where = { foreignId: String(tmdbId), category: 'Movie' as const };
    const known = await prisma.entry.findFirst({ where });
    if (known) return { entry: known, created: false };

    const data = await fetchMovie(tmdbId);
    const collection = data.belongs_to_collection ? await collectionId('Movie', data.belongs_to_collection) : null;
    const originalLanguageId = await originalLanguage(data.original_language);
    const relate = await relationsOf(data, data.credits, movieTitles(data));
    const entry = await prisma.$transaction(async tx => {
      const entry = await tx.entry.create({
        data: { ...where, ...movieValues(data), collectionId: collection?.id, originalLanguageId },
      });
      await relate(tx, entry.id);
      return entry;
    }, TIMEOUT);
    await indexEntries([entry.id]);
    return { entry, created: true };
  });

/** What changed at TMDB since it was imported, and its titles in other languages. */
export const refreshMovie = async (entry: { id: number; foreignId: string }) => {
  const data = await fetchMovie(Number(entry.foreignId));
  await prisma.entry.update({ where: { id: entry.id }, data: movieValues(data) });
  await retitle(entry.id, movieTitles(data));
  await indexEntries([entry.id]);
};

/** "Frieren: Season 1", in each language that the season or the series has a name in. */
const seasonTitles = (series: TmdbSeries, season: TmdbSeason): Titles => {
  const ofSeries = series.translations?.translations ?? [];
  const nameFor = (t: Translation) =>
    ofSeries.find(s => s.iso_639_1 === t.iso_639_1 && s.iso_3166_1 === t.iso_3166_1 && s.data.name)?.data.name ??
    ofSeries.find(s => s.iso_639_1 === t.iso_639_1 && s.data.name)?.data.name ??
    // The English name is left out when it is the one TMDB shows anyway.
    (t.iso_639_1 === 'en' ? series.name : undefined);
  const join = (series: string, season: string) =>
    season === series || season.includes(series) ? season : `${series}: ${season}`;
  const number = season.season_number > 0 ? `Season ${season.season_number}` : 'Specials';

  return {
    translations: withEnglish(
      (season.translations?.translations ?? []).flatMap(t => {
        const name = nameFor(t);
        return name ? [{ ...text(t), name: join(name, t.data.name || number) }] : [];
      }),
      { name: join(series.name, season.name || number), overview: season.overview || series.overview || '', homepage: '', tagline: series.tagline ?? '' }
    ),
    alternatives: (series.alternative_titles?.results ?? []).map(t => ({ title: `${t.title}: ${season.name}`, country: t.iso_3166_1 })),
  };
};

export type SeriesResult = { name: string; entry: Entry | null; isUpdate: boolean; newSeasons: string[]; updatedSeasons: string[] };

/** A series from TMDB, one entry per season. Seasons that are here already get what changed; people's logs stay. */
export const importSeries = (tmdbId: number): Promise<SeriesResult> =>
  once(`series:${tmdbId}`, async () => {
    const series = await tmdb<TmdbSeries>(`tv/${tmdbId}`, { append_to_response: 'alternative_titles,translations' });
    const seasons = await inParallel(series.seasons ?? [], 5, ({ season_number }) =>
      tmdb<TmdbSeason>(`tv/${tmdbId}/season/${season_number}`, { append_to_response: 'credits,translations' })
    );
    const collection = await collectionId('Series', { ...series, name: series.original_name });
    const known = new Map(
      (await prisma.entry.findMany({ where: { category: 'Series', collectionId: collection.id }, include: { _count: { select: { translations: true } } } })).map(e => [e.foreignId, e])
    );
    const result: SeriesResult = { name: series.original_name, entry: null, isUpdate: known.size > 0, newSeasons: [], updatedSeasons: [] };
    const originalLanguageId = await originalLanguage(series.original_language);
    const touched: number[] = [];

    for (const season of seasons) {
      const values = {
        length: season.episodes?.length ?? 0,
        overview: season.overview || series.overview || '',
        tagline: series.tagline ?? '',
        posterPath: tmdbImage(season.poster_path ?? series.poster_path),
        backdropPath: tmdbImage(series.backdrop_path),
        releaseDate: releaseDateOf(season.air_date, season.season_number === 1 ? series.first_air_date : null),
      };
      const titles = seasonTitles(series, season);
      const existing = known.get(String(season.season_number));
      let entry: Entry;
      if (existing) {
        const { _count, ...old } = existing;
        const differs = (Object.keys(values) as (keyof typeof values)[]).some(k => String(old[k]) !== String(values[k]));
        entry = differs ? await prisma.entry.update({ where: { id: old.id }, data: values }) : old;
        if (_count.translations === 0) await retitle(old.id, titles);
        if (differs || _count.translations === 0) touched.push(old.id);
        if (old.length !== values.length) result.updatedSeasons.push(season.name);
      } else {
        const relate = await relationsOf(series, season.credits, titles);
        entry = await prisma.$transaction(async tx => {
          const entry = await tx.entry.create({
            data: {
              ...values, originalLanguageId, category: 'Series', collectionId: collection.id,
              foreignId: String(season.season_number), originalTitle: short(`${series.original_name}: ${season.name}`),
            },
          });
          await relate(tx, entry.id);
          return entry;
        }, TIMEOUT);
        touched.push(entry.id);
        result.newSeasons.push(season.name);
      }
      // The first season stands for the series; without one, whichever comes first.
      if (season.season_number === 1 || !result.entry) result.entry = entry;
    }
    await indexEntries(touched);
    return result;
  });
