import { beforeEach, describe, expect, it } from 'vitest';
import { as, everythingIn, follow, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

let author: TestUser, reader: TestUser, third: TestUser, log: { id: number };
beforeEach(async () => {
  await wipe();
  [author, reader, third] = [await makeUser('author'), await makeUser('reader'), await makeUser('third')];
  await follow(author, reader);
  log = await logEntry(author, await makeEntry({ originalTitle: 'The film' }), { notes: 'my review', visibility: 'friends' });
});
const bell = async (user: TestUser) => (await as(user)).social.notifications();

describe('likes and comments', () => {
  it('are told to whom they are for, and only while they may see it', async () => {
    const { social } = await as(reader);
    await Promise.all([1, 2].map(() => social.like({ userEntryId: log.id, liked: true }).catch(() => {})));
    await social.comment({ userEntryId: log.id, body: ' nice ' });
    const told = await bell(author);
    let { items } = told;
    expect(items.map(i => [i.kind, i.person.username, i.body]).sort()).toEqual([['comment', 'reader', 'nice'], ['like', 'reader', null]]);
    expect(told.unread).toBe(2);
    await (await as(author)).social.markSeen({ at: items[0]!.at });
    expect(await (await as(author)).social.unread()).toBe(0);

    // The author answers: the reader hears of it.
    await (await as(author)).social.comment({ userEntryId: log.id, body: 'thanks' });
    ({ items } = await bell(reader));
    expect(items.map(i => i.kind)).toEqual(['follow', 'comment'].sort());
    // Then makes it private. Its title and what was said are gone from the reader's bell.
    await (await as(author)).userEntry.update({ userEntryId: log.id, visibility: 'private' });
    expect(everythingIn(await bell(reader))).not.toContain('The film');
    await expect(social.comments({ userEntryId: log.id })).rejects.toThrow('any more');
    await expect(social.comment({ userEntryId: log.id, body: 'x' })).rejects.toThrow('any more');
    // What they wrote and liked they can still take back.
    const mine = await prisma.userEntryComment.findFirstOrThrow({ where: { userId: reader.id } });
    await social.removeComment({ id: mine.id });
    await social.like({ userEntryId: log.id, liked: false });
    expect(await prisma.userEntryLike.count()).toBe(0);
  });

  it('a comment is removed by its writer or by whose log it is', async () => {
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'public' } });
    const comment = async () => (await (await as(reader)).social.comment({ userEntryId: log.id, body: 'x' })).id;
    const id = await comment();
    await expect((await as(third)).social.removeComment({ id })).rejects.toThrow('gone');
    expect((await (await as(third)).social.comments({ userEntryId: log.id })).map(c => c.removable)).toEqual([false]);
    await (await as(author)).social.removeComment({ id });
    await (await as(reader)).social.removeComment({ id: await comment() });
    await expect((await as(reader)).social.comment({ userEntryId: log.id, body: '  ' })).rejects.toThrow('Write something');
  });

  it('counts on the page of a title are for people with an account', async () => {
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'public' } });
    await (await as(reader)).social.like({ userEntryId: log.id, liked: true });
    const { entryId } = await prisma.userEntry.findUniqueOrThrow({ where: { id: log.id } });
    expect((await (await as(reader)).entries.getEntryPage({ entryId })).reviews[0]).toMatchObject({ likes: 1, liked: true });
    expect((await (await as(null)).entries.getEntryPage({ entryId })).reviews[0]).toMatchObject({ likes: 0, liked: false });
  });
});

describe('finding people', () => {
  it('by a part of their name, without yourself', async () => {
    const people = async (query: string) => (await (await as(reader)).social.people({ query })).map(p => p.username).sort();
    expect(await people('')).toEqual(['author', 'third']);
    expect(await people('AUTH')).toEqual(['author']);
    expect(await people('%')).toEqual([]);
  });

  it('the feed of the people you follow has theirs and yours', async () => {
    for (const user of [author, reader, third]) {
      const { userEntry } = await as(user);
      const { userEntry: { id } } = await userEntry.create({ entryId: (await makeEntry()).id });
      await userEntry.update({ userEntryId: id, status: 'watching' });
    }
    await follow(reader, third);
    const names = async (following: boolean) =>
      (await (await as(reader)).community.getFeed({ categories: ['Movie'], following })).activity.map(a => a.user.username).sort();
    expect(await names(true)).toEqual(['reader', 'third']);
    expect(await names(false)).toEqual(['author', 'reader', 'third']);
  });
});
