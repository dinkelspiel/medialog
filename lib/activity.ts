import type { ActivityRow } from '@/server/social';
import { numberSuffix } from './numberSuffix';
import { progressUnit } from './library';

export type ActivityGroup = {
  /** The newest row, for its date, its title and its person. */
  row: ActivityRow;
  /** Every row it stands for, so that all of them can be taken back. */
  ids: number[];
  text: string;
  isReview: boolean;
};

/** "completed|2": what somebody's status became, and how many times they had logged the title before. */
const statusOf = (row: ActivityRow) => {
  const [status, before] = row.additionalData.split('|');
  return { status, again: Number(before) > 0 ? Number(before) : 0 };
};

const verbs = { Book: ['read', 'reading'], Movie: ['watch', 'watching'], Series: ['watch', 'watching'] } as const;

const describe = (rows: ActivityRow[]): string => {
  const row = rows[0]!;
  const { category } = row.entry;
  const [verb, doing] = verbs[category];

  if (row.type === 'reviewed') return row.log?.notes ? 'reviewed' : 'rated';
  if (row.type === 'completeReview') {
    const times = Number(row.additionalData) || 0;
    return `completed and ${row.log?.notes ? 'reviewed' : 'rated'}${times ? ` for the ${numberSuffix(times + 1)} time` : ''}`;
  }
  if (row.type === 'progressUpdate') {
    const to = row.progressTo ?? (Number(row.additionalData) || 0);
    const first = rows.at(-1)!;
    const from = first.progressFrom === null ? null : first.progressFrom + 1;
    if (category === 'Series') {
      return from !== null && from < to ? `watched episodes ${from} to ${to} of` : `watched episode ${to} of`;
    }
    return `got to ${progressUnit[category].one} ${to} of`;
  }

  const { status, again } = statusOf(row);
  const time = again ? ` for the ${numberSuffix(again + 1)} time` : '';
  switch (status) {
    case 'planning':
      return `plans to ${verb}${again ? ' again' : ''}`;
    case 'watching':
      return `started ${doing}${time}`;
    case 'paused':
      return `paused ${doing}`;
    case 'dnf':
      return 'did not finish';
    default:
      return `completed${time}`;
  }
};

/** What says most of a day comes first: how it ended beats that it began. */
const weight = (row: ActivityRow) => {
  if (row.type === 'completeReview') return 5;
  if (row.type === 'reviewed') return 4;
  if (row.type === 'progressUpdate') return 1;
  const { status } = statusOf(row);
  return status === 'completed' ? 3 : status === 'watching' ? 0 : 2;
};

/**
 * One line for what somebody did with one title on one day, instead of a row for every tap. Goes over everything that is
 * loaded, so a day that lies on the border of two pages is still one line. `day` puts a date in the reader's own days.
 */
export const groupActivity = (rows: ActivityRow[], day: (date: Date) => string): ActivityGroup[] => {
  const groups = new Map<string, ActivityRow[]>();
  for (const row of rows) {
    const key = `${row.user.id}|${row.log?.id ?? `title-${row.entry.id}`}|${day(row.createdAt)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].map(all => {
    const best = Math.max(...all.map(weight));
    const telling = all.filter(row => weight(row) === best);
    const row = telling[0]!;
    return {
      row: { ...row, createdAt: all[0]!.createdAt },
      ids: all.map(r => r.id),
      text: describe(telling),
      isReview: row.type === 'reviewed' || row.type === 'completeReview',
    };
  });
};
