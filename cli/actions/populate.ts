import { readFileSync } from 'node:fs';
import prisma from '../../server/db';

/** Countries and languages from Wikidata, or from a file with its answer. What is there already stays as it is. */
type Row = Record<string, { value: string } | undefined>;

const ask = async (query: string, file: string | undefined): Promise<Row[]> => {
  const answer = file
    ? JSON.parse(readFileSync(file, 'utf8'))
    : await (await fetch(`https://query.wikidata.org/sparql?query=${encodeURIComponent(query)}`, { headers: { Accept: 'application/sparql-results+json' } })).json();
  return (answer as { results: { bindings: Row[] } }).results.bindings;
};

export const populateCountries = async (options: { file: string | undefined }) => {
  const rows = await ask(
    `SELECT ?countryLabel ?isoCode WHERE {
      ?country wdt:P31 wd:Q3624078. ?country wdt:P297 ?isoCode.
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`,
    options.file
  );
  let added = 0;
  for (const { countryLabel, isoCode } of rows) {
    if (!countryLabel || !isoCode || (await prisma.country.findUnique({ where: { iso_3166_1: isoCode.value } }))) continue;
    await prisma.country.create({ data: { name: countryLabel.value, iso_3166_1: isoCode.value } });
    added++;
  }
  console.log(`${added} countries added`);
  process.exit(0);
};

export const populateLanguages = async (options: { file: string | undefined }) => {
  const rows = await ask(
    `SELECT ?languageLabel ?iso_639_1 ?iso_639_2 WHERE {
      ?language wdt:P31/wdt:P279* wd:Q34770; wdt:P305 ?iso_639_1; wdt:P219 ?iso_639_2.
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`,
    options.file
  );
  let added = 0;
  for (const { languageLabel, iso_639_1, iso_639_2 } of rows) {
    if (!languageLabel || !iso_639_2 || (await prisma.language.findFirst({ where: { iso_639_2: iso_639_2.value } }))) continue;
    await prisma.language.create({ data: { name: languageLabel.value, iso_639_1: iso_639_1?.value.slice(0, 2), iso_639_2: iso_639_2.value } });
    added++;
  }
  console.log(`${added} languages added`);
  process.exit(0);
};
