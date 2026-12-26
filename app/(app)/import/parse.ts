import type { Title } from '@/server/transfer/rows';
import { strFromU8, unzipSync } from 'fflate';

/** Reads the files of Letterboxd and Goodreads. All of it happens in the browser. */

export type Source = 'letterboxd' | 'goodreads';
export type FileRow = {
  /** The title this is a time of. */
  key: string;
  status: 'planning' | 'watching' | 'paused' | 'dnf' | 'completed';
  day: string | null;
  rating: number | null;
  notes: string;
};
export type Parsed = { source: Source; titles: Title[]; rows: FileRow[] };
export type TextFile = { name: string; text: string };

const MAX_NOTES = 20_000;
/** An export unpacks to far less; something much larger isn't one. */
const MAX_BYTES = 20_000_000;

/** RFC 4180: quoted fields may hold commas, quotes written twice and line breaks. */
export const parseCsv = (input: string): string[][] => {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      rows.push([...row, field]);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  return rows.filter(r => r.some(cell => cell.trim() !== ''));
};

/** Rows by the names of their columns, in small letters. */
const table = (text: string) => {
  const [head = [], ...rest] = parseCsv(text);
  const columns = head.map(name => name.trim().toLowerCase());
  return {
    columns: new Set(columns),
    records: rest.map(row => new Map(columns.map((name, i) => [name, row[i]?.trim() ?? '']))),
  };
};
type Table = ReturnType<typeof table>;
type Fields = Table['records'][number];

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Reviews come with a little HTML in them. */
export const plainText = (html: string) =>
  html
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>\n?/gi, '\n')
    .replace(/<\/(p|div|blockquote|li)>/gi, '\n')
    .replace(/<\/?(a|b|i|u|s|em|strong|p|div|span|blockquote|ul|ol|li|strike|spoiler|del|code|sup|sub|img|hr|h\d)(\s[^<>]*)?\/?>/gi, '')
    .replace(/&(#x?[\da-f]+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] !== '#') return entities[name.toLowerCase()] ?? whole;
      const code = name[1]?.toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_NOTES);

/** "2024-03-09" or Goodreads' "2024/03/09". Anything else is no day. */
const dayFrom = (text: string | undefined) => {
  const match = /^(\d{4})[-/](\d\d)[-/](\d\d)$/.exec(text ?? '');
  if (!match) return null;
  const day = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) && /^(18|19|20)/.test(day) ? day : null;
};

/** Stars out of five, halves too, as 10 to 100. */
const ratingFrom = (text: string | undefined) => {
  const stars = Number(text);
  return stars > 0 && stars <= 5 ? Math.round(stars * 20) : null;
};
const yearFrom = (text: string | undefined) => (/^\d{4}$/.test(text ?? '') ? Number(text) : null);

const lower = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim();

/** Dated rows first and by day, plans last: the order they are committed in. */
const inOrder = (rows: FileRow[]) => {
  const rank = (row: FileRow) => (row.status === 'planning' ? 2 : row.day ? 0 : 1);
  return rows.sort((a, b) => rank(a) - rank(b) || (a.day ?? '').localeCompare(b.day ?? ''));
};

const joinNotes = (a: string, b: string) => (!a || a === b ? b : !b ? a : `${a}\n\n${b}`.slice(0, MAX_NOTES));

type Kind = 'diary' | 'reviews' | 'ratings' | 'watched' | 'watchlist';

const letterboxdKind = (name: string, { columns }: Table): Kind => {
  const file = name.toLowerCase().split('/').at(-1)!;
  const named = (['watchlist', 'watched', 'diary', 'reviews', 'ratings'] as const).find(kind => file.includes(kind));
  if (named) return named;
  if (columns.has('review')) return 'reviews';
  if (columns.has('watched date')) return 'diary';
  if (columns.has('rating')) return 'ratings';
  throw new Error(`Keep the name of ${file}: Letterboxd’s watched.csv and watchlist.csv look the same inside.`);
};

/**
 * The five files overlap. The diary and the reviews say when; a rating from ratings.csv is used where there is none,
 * watched.csv for what isn't in the diary, and the watchlist for what hasn't been seen at all.
 */
const letterboxd = (files: { kind: Kind; records: Fields[] }[]): Parsed => {
  const titles = new Map<string, Title>();
  const times = new Map<string, FileRow[]>();
  const of = (kind: Kind) => files.filter(f => f.kind === kind).flatMap(f => f.records);
  const each = (kind: Kind, take: (key: string, rows: FileRow[], record: Fields) => void) => {
    for (const record of of(kind)) {
      const name = record.get('name');
      if (!name) continue;
      const year = yearFrom(record.get('year'));
      const key = `film|${lower(name)}|${year ?? ''}`;
      if (!titles.has(key)) titles.set(key, { key, kind: 'film', title: name.slice(0, 500), year, author: '', isbns: [] });
      let rows = times.get(key);
      if (!rows) times.set(key, (rows = []));
      take(key, rows, record);
    }
  };
  const seen = (key: string, day: string | null = null, rating: number | null = null, notes = ''): FileRow => ({
    key, status: 'completed', day, rating, notes,
  });

  each('diary', (key, rows, record) => {
    const day = dayFrom(record.get('watched date'));
    const rating = ratingFrom(record.get('rating'));
    const same = rows.find(r => r.day === day);
    if (same) same.rating = rating ?? same.rating;
    else rows.push(seen(key, day, rating));
  });
  each('reviews', (key, rows, record) => {
    const day = dayFrom(record.get('watched date'));
    const rating = ratingFrom(record.get('rating'));
    const notes = plainText(record.get('review') ?? '');
    // A review without a day belongs to a time that has none yet.
    const same = day ? rows.find(r => r.day === day) : (rows.find(r => !r.notes) ?? rows[0]);
    if (same) {
      same.rating ??= rating;
      same.notes = joinNotes(same.notes, notes);
    } else rows.push(seen(key, day, rating, notes));
  });
  each('ratings', (key, rows, record) => {
    const rating = ratingFrom(record.get('rating'));
    if (!rows.length) rows.push(seen(key, null, rating));
    else if (rows.every(r => r.rating === null)) inOrder(rows.slice()).at(-1)!.rating = rating;
  });
  each('watched', (key, rows) => {
    if (!rows.length) rows.push(seen(key));
  });
  each('watchlist', (key, rows) => {
    if (!rows.length) rows.push({ key, status: 'planning', day: null, rating: null, notes: '' });
  });

  return { source: 'letterboxd', titles: [...titles.values()], rows: inOrder([...times.values()].flat()) };
};

/** `="9780261103573"`, which keeps a spreadsheet from making a number of it. */
const isbnFrom = (text: string | undefined) => {
  const isbn = (text ?? '').replace(/[="\s-]/g, '').toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(isbn) ? isbn : null;
};

const shelves: Record<string, FileRow['status']> = {
  read: 'completed', 'currently-reading': 'watching', 'to-read': 'planning',
  dnf: 'dnf', 'did-not-finish': 'dnf', abandoned: 'dnf', paused: 'paused', 'on-hold': 'paused',
};

const goodreads = (records: Fields[]): Parsed => {
  const titles = new Map<string, Title>();
  const rows = new Map<string, FileRow>();
  for (const record of records) {
    const title = record.get('title');
    if (!title) continue;
    const author = (record.get('author') ?? '').replace(/\s+/g, ' ');
    const isbns = [isbnFrom(record.get('isbn13')), isbnFrom(record.get('isbn'))].filter(isbn => isbn !== null);
    const key = `book|${lower(title)}|${lower(author)}|${isbns[0] ?? ''}`;
    titles.set(key, {
      key, kind: 'book', title: title.slice(0, 500), author: author.slice(0, 300), isbns,
      year: yearFrom(record.get('original publication year')) ?? yearFrom(record.get('year published')),
    });

    const rating = ratingFrom(record.get('my rating'));
    const read = dayFrom(record.get('date read'));
    // A shelf of the person's own says nothing for sure; a date or a rating does.
    const status = shelves[lower(record.get('exclusive shelf') ?? '')] ?? (read || rating ? 'completed' : 'planning');
    const day = status === 'completed' || status === 'dnf' ? read : null;
    const planned = status === 'planning';
    rows.set(`${key}|${status}|${day}`, {
      key, status, day,
      rating: planned ? null : rating,
      notes: plainText(record.get('my review') ?? ''),
    });
  }
  return { source: 'goodreads', titles: [...titles.values()], rows: inOrder([...rows.values()]) };
};

export const readFiles = (files: TextFile[]): Parsed => {
  const tables = files.map(file => ({ name: file.name, ...table(file.text) }));
  const isGoodreads = (t: Table) => t.columns.has('title') && t.columns.has('exclusive shelf');
  const isLetterboxd = (t: Table) => t.columns.has('name') && t.columns.has('year');
  const unknown = tables.find(t => !isGoodreads(t) && !isLetterboxd(t));
  if (unknown) throw new Error(`${unknown.name} isn’t a file that Letterboxd or Goodreads makes.`);
  if (tables.some(isGoodreads) && tables.some(isLetterboxd)) throw new Error('Bring one service at a time.');

  const parsed = tables.some(isGoodreads)
    ? goodreads(tables.flatMap(t => t.records))
    : letterboxd(tables.map(t => ({ kind: letterboxdKind(t.name, t), records: t.records })));
  if (!parsed.rows.length) throw new Error('There is nothing in it to bring over.');
  if (parsed.rows.length > 5000) throw new Error('It has more than 5000 lines, which is more than one import takes.');
  return parsed;
};

const WANTED = /^(diary|reviews|ratings|watched|watchlist)\.csv$/i;

/**
 * The five files out of Letterboxd's ZIP. It has files of the same names in its folders for deleted, orphaned and liked
 * things, so only the outermost ones count.
 */
export const unzip = (bytes: Uint8Array): TextFile[] => {
  const found = Object.entries(
    unzipSync(bytes, {
      filter: ({ name, originalSize }) =>
        WANTED.test(name.split('/').at(-1)!) && !/(^|\/)(deleted|orphaned|likes|lists|__MACOSX)\//i.test(name) && originalSize < MAX_BYTES,
    })
  );
  const depth = (name: string) => name.split('/').length;
  const outermost = Math.min(...found.map(([name]) => depth(name)));
  if (!found.length) throw new Error('There is no diary, reviews, ratings, watched or watchlist file in that ZIP.');
  return found.filter(([name]) => depth(name) === outermost).map(([name, data]) => ({ name, text: strFromU8(data) }));
};

export const readUpload = async (files: File[]): Promise<Parsed> => {
  const texts: TextFile[] = [];
  for (const file of files) {
    if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than any export.`);
    if (/\.zip$/i.test(file.name)) texts.push(...unzip(new Uint8Array(await file.arrayBuffer())));
    else if (/\.csv$/i.test(file.name)) texts.push({ name: file.name, text: await file.text() });
    else throw new Error(`${file.name} is neither a CSV nor a ZIP file.`);
  }
  return readFiles(texts);
};
