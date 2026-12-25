import prisma from '../server/db';
import { rebuildIndex } from '../server/meilisearch';
import { sha256 } from '../server/oauth';
import { oauthClient } from './environment';

const main = async () => {
  const english = await prisma.language.create({ data: { name: 'English', iso_639_1: 'en', iso_639_2: 'eng' } });
  const genre = await prisma.genre.create({ data: { name: 'Drama', foreignId: '18' } });
  const show = await prisma.collection.create({ data: { name: 'Lighthouse', foreignId: '9001', posterPath: '', backdropPath: '', category: 'Series' } });
  const title = (originalTitle: string, category: 'Movie' | 'Series' | 'Book', foreignId: string, length: number, date: string, collectionId?: number) =>
    prisma.entry.create({
      data: {
        originalTitle, category, foreignId, length, collectionId, releaseDate: new Date(date), originalLanguageId: english.id,
        posterPath: '', backdropPath: '', tagline: 'A tagline', overview: `What ${originalTitle} is about.`,
        translations: { create: { languageId: english.id, name: originalTitle, overview: `What ${originalTitle} is about.`, homepage: '', tagline: '' } },
        genres: { create: { genreId: genre.id } },
      },
    });
  await title('The Quiet Harbour', 'Movie', '9101', 118, '2019-03-01');
  await title('Harbour & Sea #2', 'Movie', '9102', 95, '2021-06-01');
  await title('Lighthouse: Season 1', 'Series', '1', 3, '2020-01-01', show.id);
  await title('Lighthouse: Season 2', 'Series', '2', 4, '2022-01-01', show.id);
  await title('A Book of Tides', 'Book', 'OL9W', 240, '1987-01-01');
  await prisma.oAuthClient.create({ data: { clientId: oauthClient.id, clientSecretHash: sha256(oauthClient.secret), name: 'Lilin', redirectUris: oauthClient.redirect } });
  await rebuildIndex(() => {});
  process.exit(0);
};
main().catch(error => {
  console.error(error);
  process.exit(1);
});
