import type { UserEntryVisibility } from '../../prisma/generated/enums';
import { Prisma } from '../../prisma/generated/client';
import prisma from '../../server/db';

/**
 * The upgrade of December 2026. `upgrade:before` runs before `prisma db push`, `upgrade` after it, and again once the new
 * version has taken over. Both can run as often as you like. Plain SQL, because Prisma would also move `updatedAt`, which
 * libraries are sorted by and which connected apps read.
 */
const keys = [
  { name: 'UserFollow_userId_followId_key', table: 'UserFollow', columns: ['userId', 'followId'] },
  { name: 'UserListEntry_listId_entryId_key', table: 'UserListEntry', columns: ['listId', 'entryId'] },
  { name: 'Session_token_key', table: 'Session', columns: ['token'] },
];

/** With the unique keys there, under the names Prisma gives them, `db push` has nothing to warn about. */
export const makeKeys = async () => {
  for (const { name, table, columns } of keys) {
    const there = await prisma.$queryRaw<unknown[]>`
      SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ${table} AND index_name = ${name} LIMIT 1`;
    if (there.length) {
      console.log(`${name}: there already`);
      continue;
    }
    const list = Prisma.raw(columns.map(column => `\`${column}\``).join(', '));
    const on = Prisma.raw(`\`${table}\``);
    const doubles = await prisma.$queryRaw<unknown[]>(Prisma.sql`SELECT 1 FROM ${on} GROUP BY ${list} HAVING COUNT(*) > 1`);
    if (doubles.length) throw new Error(`${table} has ${doubles.length} rows more than once by ${columns.join(' and ')}. Nothing was changed; look at them first.`);
    await prisma.$executeRaw(Prisma.sql`CREATE UNIQUE INDEX ${Prisma.raw(`\`${name}\``)} ON ${on} (${list})`);
    console.log(`${name}: made`);
  }
};

const secrecy: Record<UserEntryVisibility, number> = { public: 0, friends: 1, private: 2 };
type Row = { id: number; createdAt: Date };
type Candidate = Row & { visibility: UserEntryVisibility };

/**
 * The entry that an activity was done with: of the times someone had a title, the last that was there by then. When those
 * times aren't for the same people, the most private one, so that nothing comes out that was hidden.
 */
export const entryFor = (activity: { createdAt: Date }, entries: Candidate[]): Candidate => {
  if (new Set(entries.map(e => e.visibility)).size > 1) {
    return [...entries].sort((a, b) => secrecy[b.visibility] - secrecy[a.visibility] || a.id - b.id)[0]!;
  }
  const sorted = [...entries].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id);
  return sorted.filter(e => e.createdAt <= activity.createdAt).at(-1) ?? sorted[0]!;
};

export const upgradeData = async () => {
  const [{ noted } = { noted: 0n }] = await prisma.$queryRaw<{ noted: bigint }[]>`
    SELECT COUNT(*) AS noted FROM UserEntry WHERE rating = 0 AND notes <> ''`;
  const zeros = await prisma.$executeRaw`UPDATE UserEntry SET rating = NULL WHERE rating = 0`;
  console.log(`Ratings of 0 that are empty now: ${zeros} (${noted} of them with a note)`);

  const activity = await prisma.userActivity.findMany({
    where: { userEntryId: null },
    select: { id: true, userId: true, entryId: true, createdAt: true },
  });
  const entries = await prisma.userEntry.findMany({ select: { id: true, userId: true, entryId: true, createdAt: true, visibility: true } });
  const byTitle = new Map<string, Candidate[]>();
  for (const entry of entries) {
    const key = `${entry.userId}|${entry.entryId}`;
    byTitle.set(key, [...(byTitle.get(key) ?? []), entry]);
  }
  let linked = 0;
  for (const row of activity) {
    const candidates = byTitle.get(`${row.userId}|${row.entryId}`);
    if (!candidates) continue;
    linked += await prisma.$executeRaw`UPDATE UserActivity SET userEntryId = ${entryFor(row, candidates).id} WHERE id = ${row.id} AND userEntryId IS NULL`;
  }
  console.log(`Activity linked to its entry: ${linked}`);
  console.log(`Activity of titles that aren't in the library any more, for its owner alone: ${activity.length - linked}`);

  // The bell starts empty, instead of with every follow since 2023.
  const bells = await prisma.$executeRaw`UPDATE User SET notificationsSeenAt = NOW(3) WHERE notificationsSeenAt IS NULL`;
  console.log(`Bells that start today: ${bells}`);
};

const run = (work: () => Promise<void>) => async () => {
  try {
    await work();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
};
export const upgradeBefore = run(makeKeys);
export const upgrade = run(upgradeData);
