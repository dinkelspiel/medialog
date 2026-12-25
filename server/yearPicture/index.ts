import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { hasPicture } from '@/components/picture';
import prisma from '@/server/db';
import type { Year } from '@/server/year';
import { type Drawing, draw } from './draw';
import { writable } from './fonts';
import { postersWithin } from './posters';

/** Another look needs another number: pictures that were made before are then made again. */
const LOOK = 4;
/** How long a picture waits for its posters. */
const PATIENCE = 2500;
const TITLES = 5;
/** So many more posters are asked for, for the place of one that doesn't come. */
const SPARE = 3;

export const pageOfYear = (username: string, year: number) => `/@${username}/year/${year}`;

/** What the picture is made of. Only ever made from a year as a visitor sees it: `getYear(…, null)`. */
const contentOf = (year: Year) => {
  const titles = [...new Map([...year.best, ...[...year.wall].reverse()].map(v => [v.entry.id, v.entry])).values()];
  const names = (entry: (typeof titles)[number]) => [entry.translations[0]?.name ?? '', entry.originalTitle];
  return {
    user: { id: year.user.id, username: year.user.username, avatar: year.user.avatar?.hash ?? null },
    year: year.year,
    counts: year.counts,
    minutes: year.minutes,
    episodes: year.episodes,
    pages: year.pages,
    genres: year.genres.slice(0, 3).map(genre => genre.name),
    top: year.best.map(({ entry, rating }) => ({ names: names(entry), category: entry.category, rating: rating! })),
    titles: [...titles.filter(t => hasPicture(t.posterPath)), ...titles.filter(t => !hasPicture(t.posterPath))]
      .slice(0, TITLES + SPARE)
      .map(entry => ({ names: names(entry), posterPath: hasPicture(entry.posterPath) ? entry.posterPath : '' })),
  };
};
const keyOf = (value: unknown) => createHash('sha256').update(JSON.stringify([LOOK, value])).digest('hex').slice(0, 16);

/** Where the picture is, or null when there is nothing in the public part of the year. It changes when the picture does. */
export const pictureAddress = (year: Year | null) =>
  year && year.wall.length > 0
    ? `/api/year/${encodeURIComponent(year.user.username)}/${year.year}/picture.png?v=${keyOf(contentOf(year))}`
    : null;

type Made = { png: Buffer; /** With every poster it could have. */ complete: boolean };
const kept = new Map<string, Made & { until: number }>();
const KEEP = 60;
const DAY = 24 * 60 * 60 * 1000;
const underWay = new Map<string, Promise<Made>>();

const make = async (content: ReturnType<typeof contentOf>, address: string): Promise<Made> => {
  const [{ posters, waiting }, avatar] = await Promise.all([
    postersWithin(content.titles.map(t => t.posterPath), PATIENCE),
    content.user.avatar ? prisma.userAvatar.findUnique({ where: { userId: content.user.id }, select: { image: true } }) : null,
  ]);
  const titles = content.titles.map((title, i) => ({ title: writable(title.names), poster: posters[i]! }));
  // A title whose poster didn't come gives its place to the next one that has one.
  const chosen = titles.filter(t => t.poster).slice(0, TITLES);
  // With no poster at all, three wide cards say more than five narrow ones.
  const rest = titles.filter(t => !t.poster).slice(0, (chosen.length ? TITLES : 3) - chosen.length);
  const shown = new Set([...chosen, ...rest]);
  const drawing: Drawing = {
    ...content,
    username: content.user.username,
    avatar: avatar && (await sharp(Buffer.from(avatar.image)).resize(144, 144).jpeg({ quality: 90 }).toBuffer().catch(() => null)),
    genres: content.genres.map(name => writable([name])).filter(Boolean),
    top: content.top.map(({ names, ...rated }) => ({ ...rated, title: writable(names) })),
    titles: titles.filter(t => shown.has(t)),
    address,
  };
  return { png: await draw(drawing), complete: !waiting };
};

export class Busy extends Error {}
let drawing = 0;

/**
 * The picture of a year that isn't empty, for the site at `host`. `mayDraw` is asked before one is drawn and not when it
 * is here already; without its leave there is none.
 */
export const yearPicture = async (year: Year, host: string, mayDraw: () => boolean): Promise<Made> => {
  const content = contentOf(year);
  const address = `${host}${pageOfYear(year.user.username, year.year)}`;
  const key = keyOf([content, address]);
  const known = kept.get(key);
  if (known && known.until > Date.now()) {
    // Those that are asked for stay.
    kept.delete(key);
    kept.set(key, known);
    return known;
  }
  const coming = underWay.get(key);
  if (coming) return coming;
  if (drawing >= 4 || !mayDraw()) throw new Busy();

  drawing++;
  const making = make(content, address).finally(() => {
    drawing--;
    underWay.delete(key);
  });
  underWay.set(key, making);
  const made = await making;
  // One that went without a poster is made again soon, when that has arrived.
  kept.set(key, { ...made, until: Date.now() + (made.complete ? DAY : 30_000) });
  if (kept.size > KEEP) kept.delete(kept.keys().next().value!);
  return made;
};
