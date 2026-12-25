import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { as, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

let owner: TestUser, other: TestUser, api: Awaited<ReturnType<typeof as>>, titles: { id: number }[], listId: number;
beforeAll(async () => {
  await wipe();
  owner = await makeUser();
  other = await makeUser();
  api = await as(owner);
  titles = [];
  for (let i = 0; i < 4; i++) titles.push(await makeEntry());
});
beforeEach(async () => {
  listId = (await api.list.create({ name: ' Best ', entryId: titles[0]!.id })).id;
  for (const title of titles.slice(1)) await api.list.addEntry({ listId, entryId: title.id });
});
const order = async () =>
  (await prisma.userListEntry.findMany({ where: { listId }, orderBy: { order: 'asc' } })).map(e => [titles.findIndex(t => t.id === e.entryId), e.order]);

describe('a list', () => {
  it('takes every move, the first place included', async () => {
    expect(await order()).toEqual([[0, 0], [1, 1], [2, 2], [3, 3]]);
    // Every move there is, one after the other, against a plain array.
    let model = [0, 1, 2, 3];
    for (let from = 0; from < 4; from++) {
      for (let to = 0; to < 4; to++) {
        const title = model[from]!;
        await api.list.moveEntry({ listId, entryId: titles[title]!.id, to });
        model = model.filter(t => t !== title);
        model.splice(to, 0, title);
        expect(await order()).toEqual(model.map((t, i) => [t, i]));
      }
    }
  });

  it('adding twice keeps the title and its place; removing closes the gap', async () => {
    await api.list.addEntry({ listId, entryId: titles[1]!.id });
    expect((await order()).length).toBe(4);
    await api.list.removeEntry({ listId, entryId: titles[1]!.id });
    await api.list.removeEntry({ listId, entryId: titles[1]!.id });
    expect(await order()).toEqual([[0, 0], [2, 1], [3, 2]]);
    await api.list.addEntry({ listId, entryId: titles[1]!.id });
    expect(await order()).toEqual([[0, 0], [2, 1], [3, 2], [1, 3]]);
  });

  it('can lose its description, not its name', async () => {
    await api.list.update({ listId, description: 'about' });
    await api.list.update({ listId, description: '' });
    expect(await prisma.userList.findUnique({ where: { id: listId } })).toMatchObject({ name: 'Best', description: '' });
    await expect(api.list.update({ listId, name: ' ' })).rejects.toThrow('name');
    await expect(api.list.update({ listId, description: 'x'.repeat(257) })).rejects.toThrow('256');
  });

  it('is its owner’s to change', async () => {
    const stranger = await as(other);
    const attempts = [
      stranger.list.update({ listId, name: 'x' }), stranger.list.delete({ listId }),
      stranger.list.addEntry({ listId, entryId: titles[0]!.id }), stranger.list.removeEntry({ listId, entryId: titles[0]!.id }),
      stranger.list.moveEntry({ listId, entryId: titles[0]!.id, to: 2 }),
      stranger.list.createChallengeTimed({ listId, name: 'x', from: new Date(), to: new Date() }),
    ];
    for (const attempt of await Promise.allSettled(attempts)) expect(attempt.status).toBe('rejected');
    expect((await order()).length).toBe(4);
    expect(await stranger.list.mine({})).toEqual([]);
    await api.list.delete({ listId });
    expect(await prisma.userListEntry.count({ where: { listId } })).toBe(0);
  });

  it('has challenges with a beginning before their end', async () => {
    const from = new Date('2025-01-01'), to = new Date('2025-02-01');
    await expect(api.list.createChallengeTimed({ listId, name: 'x', from: to, to: from })).rejects.toThrow('before');
    await api.list.createChallengeTimed({ listId, name: 'x', from, to });
    const challenge = await prisma.userListChallengeTimed.findFirstOrThrow({ where: { listId } });
    await expect((await as(other)).list.editChallengeTimed({ challengeId: challenge.id, name: 'y', from, to })).rejects.toThrow('no such');
    await expect((await as(other)).list.deleteChallengeTimed({ challengeId: challenge.id })).rejects.toThrow('no such');
    await api.list.deleteChallengeTimed({ challengeId: challenge.id });
  });
});
