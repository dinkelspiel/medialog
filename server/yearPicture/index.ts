import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { hasPicture } from '@/components/picture';
import prisma from '@/server/db';
import type { Year } from '@/server/year';
import { type Drawing, draw, drawCard } from './draw';
import { writable } from './fonts';
import { posterOf, postersWithin } from './posters';

/**
 * `picture` is the tall one that people share themselves, `card` the wide one that chat apps show under the address of the
 * page. Another look needs another number: pictures that were made before are then made again.
 */
const KINDS = {
  picture: { look: [4], titles: 5, /** Without any poster. */ bare: 3, draw: (drawing: Drawing) => draw(drawing) },
  card: { look: ['card', 1], titles: 4, bare: 2, draw: (drawing: Drawing) => drawCard(drawing) },
};
export type Kind = keyof typeof KINDS;
export const isKind = (value: string): value is Kind => Object.hasOwn(KINDS, value);
/** How long a picture waits for its posters. */
const PATIENCE = 2500;
/** So many more posters are asked for, for the place of one that doesn't come. */
const SPARE = 3;

export const pageOfYear = (username: string, year: number) => `/@${username}/year/${year}`;

/** What the pictures are made of. Only ever made from a year as a visitor sees it: `getYear(…, null)`. */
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
      .slice(0, KINDS.picture.titles + SPARE)
      .map(entry => ({ names: names(entry), posterPath: hasPicture(entry.posterPath) ? entry.posterPath : '' })),
  };
};
const keyOf = (kind: Kind, value: unknown) => createHash('sha256').update(JSON.stringify([...KINDS[kind].look, value])).digest('hex').slice(0, 16);

/** Where a picture is, or null when there is nothing in the public part of the year. It changes when the picture does. */
export const pictureAddress = (year: Year | null, kind: Kind) =>
  year && year.wall.length > 0
    ? `/api/year/${encodeURIComponent(year.user.username)}/${year.year}/${kind}.png?v=${keyOf(kind, contentOf(year))}`
    : null;

type Made = { png: Buffer; /** With every poster it could have. */ complete: boolean };
const kept = new Map<string, Made & { until: number }>();
const KEEP = 60;
const DAY = 24 * 60 * 60 * 1000;
const underWay = new Map<string, Promise<Made>>();

/** So many are drawn at the same time, and so many more may wait for their turn. */
const AT_ONCE = 4, LINE = 20;
let drawing = 0;
const line: (() => void)[] = [];
const inTurn = async <T>(work: () => Promise<T>): Promise<T> => {
  if (drawing >= AT_ONCE) await new Promise<void>(go => line.push(go));
  else drawing++;
  try {
    return await work();
  } finally {
    // The place goes to the next in line.
    const next = line.shift();
    if (next) next();
    else drawing--;
  }
};

const make = async (kind: Kind, content: ReturnType<typeof contentOf>, address: string): Promise<Made> => {
  const { titles: most, bare, draw } = KINDS[kind];
  const [{ posters, waiting }, avatar] = await Promise.all([
    postersWithin(content.titles.map(t => t.posterPath), PATIENCE),
    content.user.avatar ? prisma.userAvatar.findUnique({ where: { userId: content.user.id }, select: { image: true } }) : null,
  ]);
  const titles = content.titles.map((title, i) => ({ title: writable(title.names), poster: posters[i]! }));
  // A title whose poster didn't come gives its place to the next one that has one.
  const chosen = titles.filter(t => t.poster).slice(0, most);
  // With no poster at all, a few wide cards say more than many narrow ones.
  const rest = titles.filter(t => !t.poster).slice(0, (chosen.length ? most : bare) - chosen.length);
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
  return { png: await inTurn(() => draw(drawing)), complete: !waiting };
};

export class Busy extends Error {}

/**
 * A picture of a year that isn't empty, for the site at `host`. `mayDraw` is asked before one is drawn and not when it is
 * here already; without its leave there is none.
 */
export const yearPicture = async (year: Year, kind: Kind, host: string, mayDraw: () => boolean): Promise<Made> => {
  const content = contentOf(year);
  // The card doesn't say its address, so there is one of it for however the site is reached.
  const address = kind === 'card' ? '' : `${host}${pageOfYear(year.user.username, year.year)}`;
  const key = keyOf(kind, [content, address]);
  // Before what is here: that is then one without a poster, which is being made again.
  const coming = underWay.get(key);
  if (coming) return coming;
  const known = kept.get(key);
  if (known && known.until > Date.now()) {
    // Those that are asked for stay.
    kept.delete(key);
    kept.set(key, known);
    return known;
  }
  if (line.length >= LINE || !mayDraw()) throw new Busy();

  const drawIt = () => {
    const making = make(kind, content, address)
      .then(made => {
        kept.set(key, { ...made, until: Date.now() + (made.complete ? DAY : 30_000) });
        if (kept.size > KEEP) kept.delete(kept.keys().next().value!);
        return made;
      })
      .finally(() => underWay.delete(key));
    underWay.set(key, making);
    return making;
  };
  const made = await drawIt();
  // A chat app asks for the card once and remembers it. So one that went without a poster is made again when that is
  // here, without waiting for somebody to ask.
  if (!made.complete && kind === 'card') {
    void Promise.all(content.titles.map(t => posterOf(t.posterPath)))
      .then(() => underWay.get(key) ?? drawIt())
      .catch(error => console.error('A card could not be made again', error));
  }
  return made;
};
