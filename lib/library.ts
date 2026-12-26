import type { Category, UserEntryStatus } from '@/prisma/generated/enums';

type Time = { id: number; status: UserEntryStatus; watchedAt: Date | null; createdAt: Date };

/** When an entry counts from: the day something was finished, or was put in the library. */
const when = (entry: Time) =>
  (entry.status === 'completed' || entry.status === 'dnf' ? entry.watchedAt : null) ?? entry.createdAt;

/** Newest first. An old viewing that is logged or imported today is still an old one. */
export const byTime = (a: Time, b: Time) =>
  when(b).getTime() - when(a).getTime() || b.id - a.id;

/**
 * Of all the times somebody watched or read a title, the one that counts: its rating, its progress, its status. The same
 * everywhere: on a poster, in the editor, for a connected app.
 */
export const currentEntry = <T extends Time>(entries: T[]): T | undefined =>
  [...entries].sort(byTime)[0];

export const isOpen = (status: UserEntryStatus) => status === 'watching' || status === 'paused';

/** What progress counts, by kind. */
export const progressUnit: Record<Category, { one: string; many: string; label: string }> = {
  Book: { one: 'page', many: 'pages', label: 'Page' },
  Series: { one: 'episode', many: 'episodes', label: 'Episode' },
  Movie: { one: 'minute', many: 'minutes', label: 'Minute' },
};

/** "Episode 4 of 12". */
export const progressText = (progress: number, entry: { category: Category; length: number }) =>
  `${progressUnit[entry.category].label} ${progress}${entry.length > 0 ? ` of ${entry.length}` : ''}`;

export const slugOf = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '');

/** The address of a title. The number finds it; the words are for people. */
export const entryPath = (entry: { id: number }, title?: string) => {
  const slug = title ? slugOf(title) : '';
  return `/entry/${entry.id}${slug && `-${slug}`}`;
};
export const entryIdOf = (param: string) => {
  const id = /^(\d+)(?:-|$)/.exec(param)?.[1];
  return id ? Number(id) : null;
};
