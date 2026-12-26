import { importSeries, refreshMovie } from '../../server/catalog/tmdb';
import prisma from '../../server/db';
import { rebuildIndex } from '../../server/meilisearch';

/** Films and series without a translation, which older versions left out, again from TMDB. */
export const refreshCatalog = async (options: { all?: boolean }) => {
  const where = options.all ? {} : { translations: { none: {} } };
  const films = await prisma.entry.findMany({ where: { ...where, category: 'Movie' }, select: { id: true, foreignId: true, originalTitle: true } });
  const series = await prisma.collection.findMany({
    where: { category: 'Series', entries: { some: where } },
    select: { foreignId: true, name: true },
  });
  console.log(`${films.length} films and ${series.length} series`);
  let failed = 0;
  const attempt = async (name: string, work: () => Promise<unknown>) => {
    try {
      await work();
      console.log(`  ${name}`);
    } catch (error) {
      failed++;
      console.log(`  ${name}: ${error instanceof Error ? error.message : error}`);
    }
  };
  for (const film of films) await attempt(film.originalTitle, () => refreshMovie(film));
  for (const { foreignId, name } of series) await attempt(name, () => importSeries(Number(foreignId)));
  console.log(failed ? `${failed} failed; the rest is up to date` : 'Done');
  process.exit(failed ? 1 : 0);
};

export const indexCatalog = async () => {
  await rebuildIndex((done, all) => console.log(`${done} of ${all}`));
  process.exit(0);
};
