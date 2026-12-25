/** TMDB files series under two genres at once, and films under each. Apart, moving from films to series is no other taste. */
const JOINED: Record<string, string[]> = {
  'Action & Adventure': ['Action', 'Adventure'],
  'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'],
  'War & Politics': ['War', 'Politics'],
};
/** Fewer titles than this say more about chance than about taste. */
export const ENOUGH = 10;
/**
 * From here two years are the same taste. Two random halves of one real year with ten titles each overlap by 0.78, and
 * nine times out of ten by 0.66 or more.
 */
const SAME = 0.65;
/** What a genre has to win or lose to be named, as a part of the titles. */
const NAMED = 0.05;
const ROWS = 5;

const tally = (titles: string[][]) => {
  const counts = new Map<string, number>();
  for (const genres of titles) {
    for (const name of new Set(genres.flatMap(genre => JOINED[genre] ?? [genre]))) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return counts;
};

/**
 * The genres of two years next to each other, each title given as its genres: the same taste, or a switch-up. Null when
 * either year has too few titles to tell.
 */
export const genreShift = (nowTitles: string[][], beforeTitles: string[][]) => {
  const now = nowTitles.filter(genres => genres.length > 0);
  const before = beforeTitles.filter(genres => genres.length > 0);
  if (now.length < ENOUGH || before.length < ENOUGH) return null;

  const counts = { now: tally(now), before: tally(before) };
  const total = (map: Map<string, number>) => [...map.values()].reduce((a, b) => a + b, 0);
  const totals = { now: total(counts.now), before: total(counts.before) };
  /** `now` and `before` are the part of that year's titles that have the genre. */
  const rows = [...new Set([...counts.now.keys(), ...counts.before.keys()])]
    .map(name => ({ name, now: (counts.now.get(name) ?? 0) / now.length, before: (counts.before.get(name) ?? 0) / before.length }))
    .sort((a, b) => b.now - a.now || b.before - a.before || a.name.localeCompare(b.name));
  const overlap = rows.reduce(
    (sum, { name }) => sum + Math.min((counts.now.get(name) ?? 0) / totals.now, (counts.before.get(name) ?? 0) / totals.before),
    0
  );

  if (overlap >= SAME) {
    const topBefore = [...rows].sort((a, b) => b.before - a.before || b.now - a.now).slice(0, 3);
    return {
      same: true as const,
      /** At the top of both years. */
      both: rows.slice(0, 3).filter(row => topBefore.includes(row)).map(row => row.name),
      rows: rows.slice(0, ROWS),
    };
  }
  const change = (row: (typeof rows)[number]) => row.now - row.before;
  const moved = [...rows].sort((a, b) => Math.abs(change(b)) - Math.abs(change(a)) || a.name.localeCompare(b.name));
  return {
    same: false as const,
    more: moved.filter(row => change(row) >= NAMED).slice(0, 2).map(row => row.name),
    less: moved.filter(row => change(row) <= -NAMED).slice(0, 2).map(row => row.name),
    /** What changed most, from what grew to what shrank. */
    rows: moved.slice(0, ROWS).sort((a, b) => change(b) - change(a)),
  };
};
export type GenreShift = NonNullable<ReturnType<typeof genreShift>>;
