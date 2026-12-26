import type { Category } from '@/prisma/generated/enums';
import prisma from '@/server/db';
import { inTurn } from './fetch';

/** People, genres, companies, countries and languages that titles share. Each is looked up in one go and made if new. */

/** What a VARCHAR(191) holds. */
export const short = (text: string | null | undefined) => (text ?? '').slice(0, 191);

const unique = <T>(items: T[], key: (item: T) => string) => [...new Map(items.map(item => [key(item), item])).values()];

type PersonData = { id: number | string; name: string; gender?: number; profile_path?: string | null };
export const personIds = inTurn('people', async (people: PersonData[]) => {
  const wanted = unique(people, p => String(p.id));
  const where = { foreignId: { in: wanted.map(p => String(p.id)) } };
  const known = new Set((await prisma.person.findMany({ where, select: { foreignId: true } })).map(p => p.foreignId));
  const missing = wanted.filter(p => !known.has(String(p.id)));
  if (missing.length) {
    await prisma.person.createMany({
      data: missing.map(p => ({ foreignId: String(p.id), name: short(p.name), gender: p.gender ?? 0, profilePath: p.profile_path ? short(p.profile_path) : null })),
    });
  }
  return new Map((await prisma.person.findMany({ where, select: { id: true, foreignId: true }, orderBy: { id: 'desc' } })).map(p => [p.foreignId, p.id]));
});

export const genreIds = inTurn('genres', async (genres: { id: number; name: string }[]) => {
  const ids: number[] = [];
  for (const { id, name } of genres) {
    const known = await prisma.genre.findFirst({ where: { foreignId: String(id) }, select: { id: true } });
    ids.push((known ?? (await prisma.genre.create({ data: { foreignId: String(id), name: short(name) } }))).id);
  }
  return ids;
});

/** Names of things that are the same when their name is: jobs and departments. */
const named = inTurn('names', async (table: 'job' | 'department', names: string[]) => {
  const ids = new Map<string, number>();
  const db = prisma[table] as typeof prisma.job;
  for (const name of new Set(names)) {
    const known = await db.findFirst({ where: { name: short(name) }, select: { id: true } });
    ids.set(name, (known ?? (await db.create({ data: { name: short(name) } }))).id);
  }
  return ids;
});
export const jobIds = (names: string[]) => named('job', names);
export const departmentIds = (names: string[]) => named('department', names);

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', style: 'short' });
/** The country of a code. The table only had 196 of them: one that is new is added with its name. */
export const countryIds = inTurn('countries', async (codes: string[]) => {
  const wanted = [...new Set(codes.filter(code => /^[A-Z]{2}$/.test(code)))];
  const rows = await prisma.country.findMany({ where: { iso_3166_1: { in: wanted } }, select: { id: true, iso_3166_1: true } });
  const ids = new Map(rows.map(c => [c.iso_3166_1, c.id]));
  for (const code of wanted) {
    if (ids.has(code)) continue;
    let name = code;
    try {
      name = regionNames.of(code) ?? code;
    } catch {
      // A code TMDB made up.
    }
    if (await prisma.country.findUnique({ where: { name } })) name = `${name} (${code})`;
    ids.set(code, (await prisma.country.create({ data: { iso_3166_1: code, name } })).id);
  }
  return ids;
});

/** Codes of TMDB's own, or withdrawn ones. */
const sameLanguage: Record<string, string> = { cn: 'zh', sh: 'sr', mo: 'ro', iw: 'he', in: 'id' };

/** Languages by their code of two letters (TMDB) or three (Open Library). One that isn't known is left out. */
export const languageIds = async (codes: (string | null | undefined)[]) => {
  const wanted = [...new Set(codes.filter((code): code is string => !!code))];
  const rows = await prisma.language.findMany({
    where: { OR: [{ iso_639_1: { in: wanted.map(c => sameLanguage[c] ?? c) } }, { iso_639_2: { in: wanted } }] },
    // Some are in the table twice (fre and fra). The first is the one that translations have.
    orderBy: { id: 'desc' },
    select: { id: true, iso_639_1: true, iso_639_2: true },
  });
  const ids = new Map<string, number>();
  for (const row of rows) {
    ids.set(row.iso_639_2, row.id);
    if (row.iso_639_1) ids.set(row.iso_639_1, row.id);
  }
  for (const code of wanted) {
    const same = sameLanguage[code] && ids.get(sameLanguage[code]!);
    if (same) ids.set(code, same);
  }
  return ids;
};

export const originalLanguage = async (code: string | null | undefined) => {
  const ids = await languageIds([code, 'en']);
  const id = (code && ids.get(code)) || ids.get('en') || (await prisma.language.findFirst({ select: { id: true } }))?.id;
  if (!id) throw new Error('The Language table is empty: run `pnpm cli populate:languages` first');
  return id;
};

export const companyIds = inTurn('companies', async (companies: { id: number; name: string; logo_path?: string | null; origin_country?: string }[]) => {
  const ids: number[] = [];
  const countries = await countryIds(companies.map(c => c.origin_country ?? ''));
  for (const company of unique(companies, c => String(c.id))) {
    const known = await prisma.company.findFirst({ where: { foreignId: String(company.id) }, select: { id: true } });
    const countryId = countries.get(company.origin_country ?? '');
    if (known) ids.push(known.id);
    // A company without a country can't be stored, and isn't worth failing for.
    else if (countryId) {
      ids.push((await prisma.company.create({ data: { foreignId: String(company.id), name: short(company.name), logo: short(company.logo_path), countryId } })).id);
    }
  }
  return ids;
});

export const tmdbImage = (path: string | null | undefined) => (path ? `https://image.tmdb.org/t/p/original${path}` : '');

export const collectionId = inTurn('collections', async (category: Category, data: { id: number; name: string; poster_path?: string | null; backdrop_path?: string | null }) => {
  const values = { name: short(data.name), posterPath: tmdbImage(data.poster_path), backdropPath: tmdbImage(data.backdrop_path) };
  const known = await prisma.collection.findFirst({ where: { foreignId: String(data.id), category }, select: { id: true } });
  if (known) {
    await prisma.collection.update({ where: { id: known.id }, data: values });
    return { id: known.id, created: false };
  }
  const { id } = await prisma.collection.create({ data: { ...values, foreignId: String(data.id), category } });
  return { id, created: true };
});
