import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { hasPicture, pictureOf } from '@/components/picture';

const HOSTS = ['image.tmdb.org', 'covers.openlibrary.org'];
/** Beside the pictures Next has made smaller, so they are kept over an update when those are. */
const FOLDER = path.join(process.cwd(), '.next/cache/year-posters');
/** Open Library sends its covers from archive.org, which can take this long. */
const PATIENCE = 20_000;
const FORGET_AFTER = 10 * 60 * 1000;
const MAX_BYTES = 10_000_000;
export const POSTER = { width: 500, height: 750 };

const underWay = new Map<string, Promise<Buffer | null>>();
/** What didn't work a moment ago isn't asked for again at once. */
const failed = new Map<string, number>();

const download = async (url: string, stored: string): Promise<Buffer | null> => {
  try {
    const answer = await fetch(url, { signal: AbortSignal.timeout(PATIENCE) });
    if (!answer.ok) throw new Error(`${answer.status}`);
    if (Number(answer.headers.get('content-length')) > MAX_BYTES) throw new Error('too large');
    const picture = sharp(Buffer.from(await answer.arrayBuffer()));
    // For a book without a cover, Open Library sends a single pixel.
    if (((await picture.metadata()).width ?? 0) < 50) throw new Error('no picture');
    const poster = await picture.resize({ ...POSTER, fit: 'cover' }).flatten({ background: '#242424' }).jpeg({ quality: 88 }).toBuffer();
    try {
      await mkdir(FOLDER, { recursive: true });
      const half = `${stored}.${process.pid}.part`;
      await writeFile(half, poster);
      await rename(half, stored);
    } catch (error) {
      console.error('A poster could not be kept', error);
    }
    return poster;
  } catch {
    if (failed.size > 5000) failed.clear();
    failed.set(url, Date.now() + FORGET_AFTER);
    return null;
  }
};

/** Where a poster is kept, once it was fetched. */
export const placeOf = (url: string) => path.join(FOLDER, `${createHash('sha256').update(url).digest('hex').slice(0, 32)}.jpg`);

/** A poster as a small JPEG, from here when it was fetched before. Null when there is none, or none now. */
export const posterOf = async (posterPath: string): Promise<Buffer | null> => {
  if (!hasPicture(posterPath)) return null;
  const url = pictureOf(posterPath);
  if (!URL.canParse(url) || !HOSTS.includes(new URL(url).hostname) || !url.startsWith('https:')) return null;
  const stored = placeOf(url);
  const kept = await readFile(stored).catch(() => null);
  if (kept) return kept;
  if ((failed.get(url) ?? 0) > Date.now()) return null;

  const known = underWay.get(url);
  if (known) return known;
  const coming = download(url, stored).finally(() => underWay.delete(url));
  underWay.set(url, coming);
  return coming;
};

/**
 * The posters that are here within `patience`, each at the place of its title. The others go on being fetched, for the
 * next picture; `waiting` says that there are such.
 */
export const postersWithin = async (paths: string[], patience: number) => {
  const found: (Buffer | null)[] = paths.map(() => null);
  let left = paths.length;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(paths.map(async (posterPath, i) => {
      found[i] = await posterOf(posterPath);
      left--;
    })),
    new Promise(done => (timer = setTimeout(done, patience))),
  ]);
  clearTimeout(timer);
  return { posters: [...found], waiting: left > 0 };
};
