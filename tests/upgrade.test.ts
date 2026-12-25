import { entryFor, makeKeys, upgradeData } from '@/cli/actions/upgrade';
import { beforeEach, expect, it, vi } from 'vitest';
import { logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

let user: TestUser;
const at = (day: number) => new Date(Date.UTC(2024, 0, day));
beforeEach(async () => {
  await wipe();
  user = await makeUser();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

it('empties ratings of 0 and changes nothing else, however often it runs', async () => {
  const zero = await logEntry(user, await makeEntry(), { rating: 0, updatedAt: at(1), notes: 'kept' });
  const one = await logEntry(user, await makeEntry(), { rating: 1, updatedAt: at(1) });
  await upgradeData();
  await upgradeData();
  expect(await prisma.userEntry.findUnique({ where: { id: zero.id } })).toEqual({ ...zero, rating: null });
  expect(await prisma.userEntry.findUnique({ where: { id: one.id } })).toEqual(one);
});

it('links activity to the time it belongs to, and leaves alone what has none', async () => {
  const entry = await makeEntry(), gone = await makeEntry();
  const first = await logEntry(user, entry, { createdAt: at(5) });
  const second = await logEntry(user, entry, { createdAt: at(10) });
  const row = (entryId: number, day: number) =>
    prisma.userActivity.create({ data: { userId: user.id, entryId, type: 'statusUpdate', additionalData: 'completed|0', createdAt: at(day), updatedAt: at(day) } });
  const rows = [await row(entry.id, 1), await row(entry.id, 6), await row(entry.id, 11), await row(gone.id, 1)];
  await upgradeData();
  const after = await prisma.userActivity.findMany({ orderBy: { id: 'asc' } });
  expect(after.map(a => a.userEntryId)).toEqual([first.id, first.id, second.id, null]);
  expect(after.map(({ userEntryId, ...a }) => a)).toEqual(rows.map(({ userEntryId, ...a }) => a));
});

it('never links to a more public time than there is', () => {
  const entries = [
    { id: 1, createdAt: at(1), visibility: 'public' as const },
    { id: 2, createdAt: at(5), visibility: 'private' as const },
    { id: 3, createdAt: at(9), visibility: 'friends' as const },
  ];
  expect(entryFor({ createdAt: at(10) }, entries).id).toBe(2);
});

it('has the keys that `db push` makes', async () => {
  const said: string[] = [];
  vi.spyOn(console, 'log').mockImplementation(text => void said.push(text));
  await makeKeys();
  expect(said).toEqual(Array.from({ length: 3 }, () => expect.stringContaining('there already')));
});
