import { dayOf } from '@/lib/days';
import { genreShift } from '@/lib/genreShift';
import type { SafeUser } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';
import { posterSelect, type PosterEntry } from './library/select';
import { personSelect } from './people';

const DIRECTOR_JOBS = ['Director', 'Series Director'];
const AUTHOR_JOBS = ['Author'];
/** Actors are counted from the top of the cast: nobody is "seen most" for being 80th twice. */
const BILLED = 10;
/** A shorter note than this isn't worth quoting. */
const QUOTABLE = 40;

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/**
 * Somebody's year as one viewer sees it, from what they completed, by the calendar of their own time zone. Every number
 * is made of the entries the viewer may see. Null when there is no such person or no such year.
 */
export const getYear = async (username: string, year: string, viewer: SafeUser) => {
  if (!/^\d{4}$/.test(year)) return null;
  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      ...personSelect, timeZone: true,
      following: { where: { followId: viewer?.id ?? 0, isFollowing: true }, select: { id: true } },
    },
  });
  if (!user) return null;
  const asked = Number(year);
  const today = dayOf(new Date(), user.timeZone);
  const running = asked === Number(today.slice(0, 4));
  if (asked < 1900 || asked > Number(today.slice(0, 4))) return null;
  const own = viewer?.id === user.id;

  // Every year at once: the years beside this one, the average before it and what was seen before are all in here.
  const all = (
    await prisma.userEntry.findMany({
      where: { userId: user.id, status: 'completed', watchedAt: { not: null }, AND: visibleTo(viewer) },
      select: { id: true, entryId: true, rating: true, notes: true, visibility: true, watchedAt: true, entry: { select: { category: true } } },
      orderBy: [{ watchedAt: 'asc' }, { id: 'asc' }],
    })
  ).map(row => ({ ...row, day: dayOf(row.watchedAt!, user.timeZone) }));

  const yearOf = (row: { day: string }) => Number(row.day.slice(0, 4));
  const rows = all.filter(row => yearOf(row) === asked);
  const ids = [...new Set(rows.map(row => row.entryId))];

  const before = all.filter(row => yearOf(row) === asked - 1);

  const [titles, theirs, genresBefore] = await Promise.all([
    prisma.entry.findMany({
      where: { id: { in: ids } },
      select: {
        ...posterSelect(viewer), collectionId: true,
        genres: { select: { genre: { select: { name: true } } } },
        crew: {
          where: { job: { name: { in: [...DIRECTOR_JOBS, ...AUTHOR_JOBS] } } },
          select: { job: { select: { name: true } }, person: { select: { id: true, name: true } } },
        },
        cast: { select: { person: { select: { id: true, name: true } } }, orderBy: { id: 'asc' }, take: BILLED },
      },
    }),
    viewer && !own && ids.length
      ? prisma.userEntry.findMany({
          where: { userId: viewer.id, entryId: { in: ids } },
          select: { entryId: true, status: true, rating: true, watchedAt: true },
          orderBy: [{ watchedAt: 'asc' }, { id: 'asc' }],
        })
      : [],
    prisma.entry.findMany({
      where: { id: { in: [...new Set(before.map(row => row.entryId))] } },
      select: { genres: { select: { genre: { select: { name: true } } } } },
    }),
  ]);
  const byId = new Map(titles.map(title => [title.id, title]));
  const poster = ({ id, category, originalTitle, posterPath, releaseDate, length, translations }: (typeof titles)[number]): PosterEntry => ({
    id, category, originalTitle, posterPath, releaseDate, length, translations,
  });

  const viewings = rows.map(({ id, entryId, rating, day }) => ({ id, rating, day, entry: poster(byId.get(entryId)!) }));
  type Viewing = (typeof viewings)[number];
  /** One a title: the last time of the year, which has the rating that counts. */
  const latest = [...new Map(viewings.map(v => [v.entry.id, v])).values()];

  const of = (category: PosterEntry['category']) => viewings.filter(v => v.entry.category === category);
  const films = of('Movie');
  const seasons = of('Series');
  const books = of('Book');
  const length = (list: Viewing[]) => sum(list.map(v => v.entry.length));
  const unknown = (list: Viewing[]) => list.filter(v => v.entry.length === 0).length;

  const months = Array<number>(12).fill(0);
  for (const { day } of viewings) months[Number(day.slice(5, 7)) - 1]!++;

  const genres = new Map<string, number>();
  for (const id of ids) {
    for (const name of new Set(byId.get(id)!.genres.map(g => g.genre.name))) genres.set(name, (genres.get(name) ?? 0) + 1);
  }

  /** The people in at least two works. The seasons of one show are one work, or its cast would fill every list. */
  const seenMost = (peopleOf: (title: (typeof titles)[number]) => { id: number; name: string }[]) => {
    const people = new Map<number, { name: string; works: Set<string> }>();
    for (const id of ids) {
      const title = byId.get(id)!;
      const work = title.category === 'Series' && title.collectionId ? `show ${title.collectionId}` : `title ${id}`;
      for (const person of peopleOf(title)) {
        const known = people.get(person.id) ?? { name: person.name, works: new Set<string>() };
        known.works.add(work);
        people.set(person.id, known);
      }
    }
    return [...people]
      .map(([id, { name, works }]) => ({ id, name, count: works.size }))
      .filter(person => person.count > 1)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);
  };
  const crew = (jobs: string[]) => (title: (typeof titles)[number]) => title.crew.filter(c => jobs.includes(c.job.name)).map(c => c.person);

  const longest = (list: Viewing[]) => {
    const known = [...new Map(list.filter(v => v.entry.length > 0).map(v => [v.entry.id, v])).values()];
    return known.length > 1 ? known.sort((a, b) => b.entry.length - a.entry.length)[0]! : null;
  };

  const again = latest.flatMap(viewing => {
    const times = all.filter(row => row.entryId === viewing.entry.id && yearOf(row) <= asked).length;
    return times > 1 ? [{ ...viewing, times }] : [];
  });

  const average = (list: { entryId: number; rating: number | null }[]) => {
    const ratings = [...new Map(list.flatMap(r => (r.rating === null ? [] : [[r.entryId, r.rating] as const]))).values()];
    return ratings.length ? { value: sum(ratings) / ratings.length, count: ratings.length } : null;
  };

  // What the viewer is in the middle of isn't quoted to them.
  const midway = new Set(theirs.filter(t => t.status === 'watching' || t.status === 'paused').map(t => t.entryId));
  const review = rows
    .filter(row => row.notes.trim().length >= QUOTABLE && !midway.has(row.entryId))
    .sort((a, b) => b.notes.trim().length - a.notes.trim().length)[0];

  const viewerYear = new Map(
    theirs
      .filter(t => t.status === 'completed' && t.watchedAt && dayOf(t.watchedAt, viewer!.timeZone).startsWith(year))
      .map(t => [t.entryId, t.rating])
  );

  const years = [...new Set(all.map(yearOf))];

  // A year that isn't over is held against the year before up to the same day, or it would look like a poor one.
  const counted = running ? before.filter(row => row.day.slice(5) <= today.slice(5)) : before;
  const countBefore = (category: PosterEntry['category']) => counted.filter(row => row.entry.category === category).length;
  const names = (title: { genres: { genre: { name: string } }[] }) => title.genres.map(g => g.genre.name);

  return {
    year: asked,
    user: { id: user.id, username: user.username, avatar: user.avatar },
    own,
    /** A friend is somebody the owner follows. */
    friend: user.following.length > 0,
    /** For the owner alone: somebody else gets less than this. */
    hidden: own && rows.some(row => row.visibility !== 'public'),
    counts: { films: films.length, seasons: seasons.length, books: books.length },
    minutes: length(films),
    episodes: length(seasons),
    pages: length(books),
    unknown: { films: unknown(films), seasons: unknown(seasons), books: unknown(books) },
    wall: viewings,
    first: viewings.length > 1 ? viewings[0]! : null,
    last: viewings.length > 1 ? viewings.at(-1)! : null,
    best: latest
      .filter(v => v.rating !== null)
      .sort((a, b) => b.rating! - a.rating! || b.day.localeCompare(a.day) || b.id - a.id)
      .slice(0, 5),
    months,
    genres: [...genres].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    directors: seenMost(crew(DIRECTOR_JOBS)),
    authors: seenMost(crew(AUTHOR_JOBS)),
    actors: seenMost(title => title.cast.map(c => c.person)),
    longest: { film: longest(films), book: longest(books) },
    again,
    rating: average(rows),
    ratingBefore: average(before),
    /** Next to the year before, when the viewer may see something in it. */
    compared: before.length
      ? {
          year: asked - 1,
          /** Counted up to today's date only. */
          toDate: running,
          counts: { films: countBefore('Movie'), seasons: countBefore('Series'), books: countBefore('Book') },
          genres: genreShift(titles.map(names), genresBefore.map(names)),
        }
      : null,
    review: review ? { id: review.id, notes: review.notes.trim(), rating: review.rating, entry: poster(byId.get(review.entryId)!) } : null,
    common: latest.flatMap(v => (viewerYear.has(v.entry.id) ? [{ ...v, viewerRating: viewerYear.get(v.entry.id)! }] : [])),
    /** The nearest years on either side that have something in them for this viewer. */
    previous: years.filter(y => y < asked).at(-1) ?? null,
    next: years.find(y => y > asked) ?? null,
  };
};
export type Year = NonNullable<Awaited<ReturnType<typeof getYear>>>;
