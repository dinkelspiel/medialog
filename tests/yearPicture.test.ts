import { rm } from 'node:fs/promises';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateMetadata } from '@/app/(app)/users/[username]/year/[year]/page';
import { GET } from '@/app/api/year/[username]/[year]/[file]/route';
import { getYear } from '@/server/year';
import { pictureAddress } from '@/server/yearPicture';
import { draw, drawCard, type Drawing } from '@/server/yearPicture/draw';
import { writable } from '@/server/yearPicture/fonts';
import { placeOf } from '@/server/yearPicture/posters';
import { asRequest, everythingIn, headersOf, logEntry, makeEntry, makeUser, prisma, TestUser, wipe } from './helpers';

/** Everything that was drawn, and the real pictures of it. */
const drawn: Drawing[] = [], cards: Drawing[] = [];
vi.mock('@/server/yearPicture/draw', async original => {
  const real = await original<typeof import('@/server/yearPicture/draw')>();
  return {
    ...real,
    draw: (drawing: Drawing) => (drawn.push(drawing), real.draw(drawing)),
    drawCard: (drawing: Drawing) => (cards.push(drawing), real.drawCard(drawing)),
  };
});

let address = 0;
const ask = (file: string) => async (viewer: { id: number } | null, name: string, year: string, extra: Record<string, string> = {}) =>
  GET(new Request('http://internal:3000/', { headers: await headersOf(viewer, { host: 'medialog.test', 'x-forwarded-proto': 'https', 'x-forwarded-for': `10.0.0.${++address}`, ...extra }) }), {
    params: Promise.resolve({ username: name, year, file }),
  });
const picture = ask('picture.png'), card = ask('card.png');
const bytes = async (answer: Response) => Buffer.from(await answer.arrayBuffer());

/** What is asked of other sites. No test may reach a real one. */
const asked: string[] = [];
let answer: (url: string) => Promise<Response>;
const posters: string[] = [];
const poster = (name: string) => {
  const url = `https://image.tmdb.org/t/p/original/test-${process.pid}-${name}.jpg`;
  posters.push(url.replace('original', 'w500'));
  return url;
};
let art: Buffer<ArrayBuffer>;
beforeAll(async () => {
  await wipe();
  art = Buffer.from(await sharp({ create: { width: 500, height: 750, channels: 3, background: '#2266cc' } }).jpeg().toBuffer());
});
beforeEach(() => {
  asked.length = drawn.length = cards.length = 0;
  answer = async () => new Response(new Uint8Array(art), { headers: { 'content-type': 'image/jpeg' } });
  vi.stubGlobal('fetch', async (url: string | URL | Request) => {
    asked.push(String(url));
    return answer(String(url));
  });
});
afterEach(() => vi.unstubAllGlobals());
afterAll(() => Promise.all(posters.map(url => rm(placeOf(url), { force: true }))));

const genre = async (entryId: number, name: string) => {
  const { id } = (await prisma.genre.findFirst({ where: { name } })) ?? (await prisma.genre.create({ data: { name, foreignId: name } }));
  await prisma.entryGenre.create({ data: { entryId, genreId: id } });
};
const on = (day: string) => ({ watchedAt: new Date(`${day}T12:00:00Z`) });

describe('the picture of a year', () => {
  let owner: TestUser;
  beforeAll(async () => {
    owner = await makeUser('owner');
    // The hidden ones are better, longer and more.
    for (const [visibility, count, rating, length] of [['public', 2, 60, 100], ['friends', 3, 90, 5000], ['private', 4, 100, 9000]] as const) {
      for (let i = 0; i < count; i++) {
        const entry = await makeEntry({ originalTitle: `${visibility} film ${i}`, length, posterPath: poster(`${visibility}-${i}`) });
        await genre(entry.id, `${visibility} genre`);
        await logEntry(owner, entry, { visibility, rating, notes: `${visibility} words`, ...on('2024-03-01') });
      }
    }
    for (const visibility of ['friends', 'private'] as const) {
      await logEntry(owner, await makeEntry({ originalTitle: `${visibility} season`, category: 'Series', length: 10 }), { visibility, ...on('2024-04-01') });
      await logEntry(owner, await makeEntry({ originalTitle: `${visibility} book`, category: 'Book', length: 300 }), { visibility, ...on('2024-05-01') });
    }
    // A year with nothing for everyone.
    await logEntry(owner, await makeEntry({ originalTitle: 'secret' }), { visibility: 'private', ...on('2023-05-01') });
  });

  it('has nothing in it that isn’t public, also when its owner asks', async () => {
    const friend = await makeUser('friend');
    await prisma.userFollow.create({ data: { userId: owner.id, followId: friend.id, isFollowing: true } });
    const made: Buffer[] = [];
    // A host of its own for each, so that each is drawn and none is a copy.
    for (const [i, viewer] of [owner, friend, null].entries()) {
      const result = await picture(viewer, 'owner', '2024', { host: `m${i}.test` });
      expect(result.status).toBe(200);
      expect(result.headers.get('content-type')).toBe('image/png');
      made.push(await bytes(result));
    }
    expect(drawn).toHaveLength(3);
    for (const drawing of drawn) {
      expect(drawing).toMatchObject({
        counts: { films: 2, seasons: 0, books: 0 }, minutes: 200, episodes: 0, pages: 0, genres: ['public genre'], top: [{ category: 'Movie', rating: 60 }, { category: 'Movie', rating: 60 }],
      });
      expect(drawing.titles.map(t => t.title).sort()).toEqual(['public film 0', 'public film 1']);
      expect(everythingIn(drawing)).not.toMatch(/friends|private/);
    }
    // Nor was a poster of the others asked for.
    expect(asked.filter(url => /friends|private/.test(url))).toEqual([]);
    expect(asked).toHaveLength(2);
    expect(await sharp(made[0]).metadata()).toMatchObject({ format: 'png', width: 1080, height: 1350 });

    // The very same picture, whoever asks at one address.
    const [first, second] = [await picture(owner, 'owner', '2024'), await picture(null, 'owner', '2024')];
    expect((await bytes(first)).equals(await bytes(second))).toBe(true);
  });

  it('changes when something is made private, and its address with it', async () => {
    const before = pictureAddress(await getYear('owner', '2024', null), 'picture')!;
    const log = await prisma.userEntry.findFirstOrThrow({ where: { userId: owner.id, entry: { originalTitle: 'public film 1' } } });
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'private' } });
    drawn.length = 0;
    await picture(owner, 'owner', '2024');
    expect(drawn[0]).toMatchObject({ counts: { films: 1 }, titles: [{ title: 'public film 0' }] });
    expect(pictureAddress(await getYear('owner', '2024', null), 'picture')).not.toBe(before);
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'public' } });
    expect(pictureAddress(await getYear('owner', '2024', null), 'picture')).toBe(before);
  });

  it('isn’t there for a year without anything public, nor for no year or nobody', async () => {
    for (const viewer of [owner, null]) {
      for (const [name, year] of [['owner', '2023'], ['owner', '2019'], ['owner', 'x'], ['nobody', '2024']]) {
        expect((await picture(viewer, name!, year!)).status).toBe(404);
      }
    }
    expect(pictureAddress(await getYear('owner', '2023', null), 'picture')).toBeNull();
    expect(drawn).toEqual([]);
  });

  it('nor has the card of the address, which is another picture', async () => {
    for (const viewer of [owner, null]) {
      const result = await card(viewer, 'owner', '2024');
      expect([result.status, result.headers.get('content-type')]).toEqual([200, 'image/png']);
      const png = await bytes(result);
      expect(await sharp(png).metadata()).toMatchObject({ format: 'png', width: 1200, height: 630 });
      expect(png.length).toBeLessThan(600_000);
    }
    // Drawn for the first, and there for the second.
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ username: 'owner', year: 2024, counts: { films: 2, seasons: 0, books: 0 } });
    expect(cards[0]!.titles.map(t => t.title).sort()).toEqual(['public film 0', 'public film 1']);
    expect(everythingIn(cards[0])).not.toMatch(/friends|private/);
    expect(asked.filter(url => /friends|private/.test(url))).toEqual([]);

    const before = await bytes(await card(null, 'owner', '2024'));
    const log = await prisma.userEntry.findFirstOrThrow({ where: { userId: owner.id, entry: { originalTitle: 'public film 1' } } });
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'friends' } });
    expect((await bytes(await card(owner, 'owner', '2024'))).equals(before)).toBe(false);
    expect(cards[1]).toMatchObject({ counts: { films: 1 }, titles: [{ title: 'public film 0' }] });
    await prisma.userEntry.update({ where: { id: log.id }, data: { visibility: 'public' } });

    for (const viewer of [owner, null]) expect((await card(viewer, 'owner', '2023')).status).toBe(404);
    expect((await ask('other.png')(null, 'owner', '2024')).status).toBe(404);
    expect((await ask('card')(null, 'owner', '2024')).status).toBe(404);
  });

  it('is said in the page, in full, and only with something to show', async () => {
    const said = async (year: string) => {
      await asRequest(owner, { host: 'medialog.test', 'x-forwarded-proto': 'https' });
      return generateMetadata({ params: Promise.resolve({ username: 'owner', year }) });
    };
    const images = [{ url: expect.stringMatching(/^https:\/\/medialog\.test\/api\/year\/owner\/2024\/card\.png\?v=[0-9a-f]+$/), width: 1200, height: 630, type: 'image/png' }];
    expect(await said('2024')).toMatchObject({ openGraph: { images }, twitter: { card: 'summary_large_image', images } });
    const empty = await said('2023');
    expect(empty.openGraph).not.toHaveProperty('images');
    expect(empty).not.toHaveProperty('twitter');
  });
});

describe('drawing', () => {
  const plain: Drawing = {
    username: 'somebody', avatar: null, year: 2024, counts: { films: 1, seasons: 0, books: 0 }, minutes: 0, episodes: 0, pages: 0,
    genres: [], top: [], titles: [{ title: '', poster: null }], address: 'medialog.test/@somebody/year/2024',
  };

  it('writes Japanese, Chinese and Korean without asking anybody for a font', async () => {
    const blank = await draw(plain);
    for (const title of ['千と千尋の神隠し', '霸王别姬', '花樣年華', '기생충', 'Амели']) {
      expect(writable([title])).toBe(title);
      const written = await draw({ ...plain, titles: [{ title, poster: null }] });
      expect(written.equals(blank)).toBe(false);
    }
    expect(asked).toEqual([]);
  });

  it('is light enough for a chat, and its flat parts stay flat', async () => {
    const noise = await sharp({ create: { width: 500, height: 750, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).jpeg({ quality: 90 }).toBuffer();
    const top = Array.from({ length: 5 }, () => ({ title: 'x', category: 'Movie' as const, rating: 80 }));
    const heavy = await draw({ ...plain, minutes: 600, genres: ['Drama'], top, titles: Array.from({ length: 5 }, () => ({ title: 'x', poster: noise })) });
    expect(heavy.length).toBeLessThan(600_000);
    expect(await sharp(heavy).metadata()).toMatchObject({ isPalette: true, width: 1080, height: 1350 });
    // A piece of the background beside the year, and the empty edge of the white part.
    for (const [place, colour] of [[{ left: 30, top: 140, width: 150, height: 120 }, [206, 65, 34]], [{ left: 4, top: 900, width: 34, height: 300 }, [255, 255, 255]]] as const) {
      const { channels } = await sharp(await sharp(heavy).extract(place).png().toBuffer()).stats();
      expect(channels.slice(0, 3).map(c => [c.min, c.max])).toEqual(colour.map(value => [value, value]));
    }
  });

  it('takes another name for a title in letters it doesn’t have, or leaves those out', async () => {
    expect(writable(['مدرسة', 'The School'])).toBe('The School');
    expect(writable(['', 'Up 🎈'])).toBe('Up');
    expect(writable(['🎈'])).toBe('');
    // What slips through stays blank, and still nobody is asked.
    await draw({ ...plain, top: [{ title: 'مدرسة 🎈 ™ ©', category: 'Book', rating: 80 }], titles: [{ title: '🎈', poster: null }] });
    expect(asked).toEqual([]);
  });

  it('gives the place of a poster that isn’t there to the next one, and else to the title', async () => {
    const user = await makeUser('few');
    for (let i = 0; i < 7; i++) {
      await logEntry(user, await makeEntry({ originalTitle: `film ${i}`, posterPath: poster(`few-${i}`) }), { rating: 100 - i, ...on('2022-01-01') });
    }
    answer = async url => (/few-[13]\./.test(url) ? new Response('gone', { status: 404 }) : new Response(new Uint8Array(art)));
    const result = await picture(null, 'few', '2022');
    expect(result.headers.get('cache-control')).toBe('public, max-age=300');
    expect(drawn[0]!.titles.map(t => t.title)).toEqual(['film 0', 'film 2', 'film 4', 'film 6', 'film 5']);

    answer = async () => new Response('gone', { status: 404 });
    const nothing = await makeUser('nothing');
    await logEntry(nothing, await makeEntry({ originalTitle: 'no poster', posterPath: poster('nothing') }), on('2022-01-01'));
    expect((await picture(null, 'nothing', '2022')).status).toBe(200);
    expect(drawn[1]!.titles).toEqual([{ title: 'no poster', poster: null }]);
  });

  it('doesn’t wait long for a poster, and has it the next time', async () => {
    const user = await makeUser('slow');
    await logEntry(user, await makeEntry({ originalTitle: 'slow film', posterPath: poster('slow') }), on('2021-01-01'));
    let arrive = () => {};
    const arrives = new Promise<void>(done => (arrive = done));
    answer = async () => {
      await arrives;
      return new Response(new Uint8Array(art));
    };
    const begun = Date.now();
    const result = await picture(null, 'slow', '2021');
    expect(Date.now() - begun).toBeLessThan(5000);
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(drawn[0]!.titles[0]!.poster).toBeNull();
    arrive();
    await vi.waitFor(async () => expect(await sharp(placeOf(posters.at(-1)!)).metadata()).toMatchObject({ width: 500 }));
    // Another address, since the first picture is kept for half a minute.
    await picture(null, 'slow', '2021', { host: 'other.test' });
    expect(drawn[1]!.titles[0]!.poster).not.toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('lets a crowd wait for its turn, and turns nobody away', async () => {
    const hosts = Array.from({ length: 12 }, (_, i) => `crowd${i}.test`);
    const crowd = await Promise.all(hosts.map(host => picture(null, 'owner', '2024', { host })));
    expect(crowd.map(a => a.status)).toEqual(hosts.map(() => 200));
    expect(drawn).toHaveLength(12);
  }, 60_000);

  it('makes a card that went without a poster again by itself, for the next who asks', async () => {
    const user = await makeUser('late');
    await logEntry(user, await makeEntry({ originalTitle: 'late film', posterPath: poster('late') }), on('2021-01-01'));
    let arrive = () => {};
    const arrives = new Promise<void>(done => (arrive = done));
    answer = async () => {
      await arrives;
      return new Response(new Uint8Array(art));
    };
    expect((await card(null, 'late', '2021')).headers.get('cache-control')).toBe('no-store');
    expect(cards.map(c => c.titles[0]!.poster !== null)).toEqual([false]);
    arrive();
    await vi.waitFor(() => expect(cards.map(c => c.titles[0]!.poster !== null)).toEqual([false, true]), { timeout: 5000 });
    expect((await card(null, 'late', '2021')).headers.get('cache-control')).toBe('public, max-age=300');
    expect(cards).toHaveLength(2);
  });

  it('keeps the name, the year and Medialog in the middle of a card, however long the name', async () => {
    // Without posters, what differs between two cards is what is written on them.
    const at = async (more: Partial<Drawing>) => sharp(await drawCard({ ...plain, titles: [{ title: 'x', poster: null }, { title: 'x', poster: null }], ...more })).removeAlpha().raw().toBuffer();
    const base = await at({ username: 'a', year: 2000 });
    for (const more of [{ username: 'W'.repeat(25) }, { username: 'a_rather_long_username_42' }, { year: 2024 }, { counts: { films: 1234, seasons: 2345, books: 3456 } }]) {
      const other = await at({ username: 'a', year: 2000, ...more });
      const columns = new Set<number>();
      for (let i = 0; i < base.length; i += 3) if (Math.abs(base[i + 1]! - other[i + 1]!) > 8) columns.add((i / 3) % 1200);
      expect(columns.size).toBeGreaterThan(20);
      expect([Math.min(...columns) >= 285, Math.max(...columns) < 915], JSON.stringify(more)).toEqual([true, true]);
    }
  });

  it('draws one at a time for all who ask, keeps it, and not for ever more from one address', async () => {
    const many = await Promise.all([1, 2, 3].map(() => picture(null, 'owner', '2024', { host: 'at-once.test' })));
    expect(many.map(a => a.status)).toEqual([200, 200, 200]);
    expect(drawn).toHaveLength(1);
    const from = { 'x-forwarded-for': '7.7.7.7' };
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) statuses.push((await picture(null, 'nothing', '2022', { ...from, host: `h${i}.test` })).status);
    expect(statuses).toEqual([...Array(30).fill(200), 429]);
    // The same limit for both kinds.
    expect((await card(null, 'nothing', '2022', from)).status).toBe(429);
    // Those that are made already are there for everyone.
    expect((await picture(null, 'owner', '2024', { ...from, host: 'at-once.test' })).status).toBe(200);
  }, 60_000);
});
