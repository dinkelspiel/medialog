import satori from 'satori';
import sharp from 'sharp';
import { amount, number, stars } from '@/app/(app)/users/[username]/year/[year]/_components/words';
import { categoryNames } from '@/components/categoryIcon';
import type { Category } from '@/prisma/generated/enums';
import { fonts } from './fonts';

export const SIZE = { width: 1080, height: 1350 };
/** What chat apps show under a link. */
export const CARD = { width: 1200, height: 630 };
/** Some chat apps leave out the picture of a link above 600 kB. */
const LIGHT = 550_000;

export type Drawing = {
  username: string;
  avatar: Buffer | null;
  year: number;
  counts: { films: number; seasons: number; books: number };
  minutes: number;
  episodes: number;
  pages: number;
  genres: string[];
  /** What was rated best, the highest first. */
  top: { title: string; category: Category; rating: number }[];
  /** The best first. Without a poster, the title stands on the tile. */
  titles: { title: string; poster: Buffer | null }[];
  /** The page it is about, without "https://". */
  address: string;
};

// The roles of DESIGN.md that a file can't look up: `action` and the neutrals of the light mode.
const coral = '#ce4122', ink = '#0a0a0a', secondary = '#545454', tertiary = '#646464', line = '#e8e8e8';
const categoryColour: Record<Category, string> = { Movie: '#035798', Book: '#724e01', Series: '#036330' };

const jpeg = (picture: Buffer) => `data:image/jpeg;base64,${picture.toString('base64')}`;

const Logo = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 64 64">
    <rect width="64" height="64" rx="12" fill="#ffffff" />
    <path d="M18.2283 40H13L17.8261 20H24.462L28.6848 33.2673L32.9076 20H40.5489V35.6436H50V40H35.5217V25.5446L30.8967 40H25.6685L21.8478 25.5446L18.2283 40Z" fill={coral} transform="translate(0.5 2)" />
  </svg>
);

const Star = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <path fill={coral} d="M12 1.6l3.2 6.6 7.2 1-5.2 5.1 1.2 7.2L12 18.1l-6.4 3.4 1.2-7.2L1.6 9.2l7.2-1z" />
  </svg>
);

const countsOf = ({ films, seasons, books }: Drawing['counts']) =>
  [
    { count: films, one: 'film', many: 'films' },
    { count: seasons, one: 'season', many: 'seasons' },
    { count: books, one: 'book', many: 'books' },
  ].filter(n => n.count > 0);

/** Beside the title on a card without a poster. */
const PAD = 22;
/** Letters as large as the longest word allows, so that none is broken in two. */
const wholeWords = (title: string, width: number) =>
  Math.max(24, Math.min(38, width / (Math.max(...title.split(' ').map(word => (/[\u2e80-\uffff]/.test(word) ? 1 : word.length)), 1) * 0.68)));

/** The posters held like a hand of cards, the best in the middle and in front, as at the top of the page. */
const Fan = ({ titles, room }: { titles: Drawing['titles']; /** How high it may be. */ room: number }) => {
  const hand = titles.reduce<typeof titles>((cards, title, idx) => (idx % 2 ? [title, ...cards] : [...cards, title]), []);
  const middle = (hand.length - 1) / 2;
  // As large as there is room for, and all of them within the picture.
  const widest = { 1: 400, 2: 390, 3: 368, 4: 286 }[hand.length] ?? 262;
  const width = Math.min(widest, (room - 40) / 1.5);
  const step = width * ({ 1: 0, 2: 0.9, 3: 0.88, 4: 0.82 }[hand.length] ?? 0.72);
  const height = width * 1.5;
  /** What a neighbour covers of a card, on the side of the middle: no letters go there. */
  const covered = width - step;
  // The middle ones are drawn last, on top of their neighbours.
  const order = hand.map((title, idx) => ({ title, away: idx - middle })).sort((a, b) => Math.abs(b.away) - Math.abs(a.away));
  return (
    <div style={{ display: 'flex', position: 'relative', width: '100%', height: height + 34 }}>
      {order.map(({ title: { title, poster }, away }, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex', position: 'absolute', width, height, borderRadius: 20, overflow: 'hidden', backgroundImage: 'linear-gradient(170deg, #3d3d3d, #161616)',
            left: SIZE.width / 2 - width / 2 + away * step, top: 6 + away ** 2 * 9,
            transform: `rotate(${away * 4.5}deg)`, boxShadow: '0 18px 44px rgba(60, 14, 4, 0.45)',
          }}
        >
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img src={jpeg(poster)} width={width} height={height} style={{ objectFit: 'cover' }} />
          ) : (
            <div style={{ display: 'flex', width: '100%', height: '100%', boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: `24px ${away < 0 ? PAD + covered : PAD}px 24px ${away > 0 ? PAD + covered : PAD}px` }}>
              <Logo size={52} />
              <div style={{ display: 'block', color: '#ffffff', fontSize: wholeWords(title, width - 2 * PAD - (away ? covered : 0)), fontWeight: 500, lineHeight: 1.2, lineClamp: 6, wordBreak: 'break-word' }}>{title}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

/** About how wide a name is, in the size of its letters. Names have only letters of ours, numbers and "_" in them. */
const emsOf = (name: string) =>
  [...name].reduce((sum, letter) => sum + (/[MWmw_]/.test(letter) ? 0.86 : /[A-Z]/.test(letter) ? 0.7 : /[fijlrtI1’]/.test(letter) ? 0.38 : 0.58), 0);

/** Some apps cut a square out of the middle of a card. What has to be read is in here. */
const MIDDLE = CARD.height;
/** Where the white begins, and how much of the middle letters may use. */
const WHITE = 408, TEXT = MIDDLE - 36;

/** One poster beside the middle, or two of which the better one lies in front. */
const Side = ({ titles, side }: { titles: Drawing['titles']; side: -1 | 1 }) => {
  const width = titles.length > 1 ? 198 : 246;
  const height = width * 1.5;
  const places = titles.length > 1 ? [{ from: 76, top: 306, turn: 4 }, { from: 12, top: 26, turn: -5 }] : [{ from: 20, top: 132, turn: -4 }];
  return titles.map((title, idx) => ({ title, ...places[idx]! })).reverse().map(({ title: { title, poster }, from, top, turn }) => (
    <div
      key={top}
      style={{
        display: 'flex', position: 'absolute', width, height, top, left: side < 0 ? from : CARD.width - from - width, borderRadius: 16, overflow: 'hidden',
        transform: `rotate(${-side * turn}deg)`, backgroundImage: 'linear-gradient(170deg, #3d3d3d, #161616)', boxShadow: '0 12px 30px rgba(60, 14, 4, 0.45)',
      }}
    >
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
        <img src={jpeg(poster)} width={width} height={height} style={{ objectFit: 'cover' }} />
      ) : title === '' ? (
        <div style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' }}><Logo size={92} /></div>
      ) : (
        <div style={{ display: 'flex', width: '100%', height: '100%', boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between', padding: PAD }}>
          <Logo size={46} />
          <div style={{ display: 'block', color: '#ffffff', fontSize: wholeWords(title, width - 2 * PAD), fontWeight: 500, lineHeight: 1.2, lineClamp: 5, wordBreak: 'break-word' }}>{title}</div>
        </div>
      )}
    </div>
  ));
};

const Card = ({ username, avatar, year, counts, titles }: Drawing) => {
  const big = countsOf(counts);
  const possessive = `${username}’s`;
  const nameSize = Math.min(62, (TEXT - (avatar ? 74 : 0)) / emsOf(possessive));
  const numberSize = Math.min(104, (TEXT / big.length - 24) / (Math.max(...big.map(({ count }) => number(count).length)) * 0.58));
  // By turns to the left and right. A single title has the back of a card across from it.
  const beside = titles.length > 1 ? titles : [...titles, { title: '', poster: null }];
  const middle = { display: 'flex', position: 'absolute', left: (CARD.width - MIDDLE) / 2, width: MIDDLE } as const;
  return (
    <div style={{ display: 'flex', position: 'relative', ...CARD, backgroundColor: coral, color: '#ffffff', fontFamily: 'Geist, Noto', fontWeight: 500 }}>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: WHITE, width: CARD.width, height: CARD.height - WHITE, backgroundColor: '#ffffff' }} />
      <Side side={-1} titles={beside.filter((_, idx) => idx % 2 === 0)} />
      <Side side={1} titles={beside.filter((_, idx) => idx % 2 === 1)} />

      <div style={{ ...middle, top: 0, height: WHITE, flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box', padding: '32px 0 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em' }}>
          <Logo size={50} /> Medialog
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16, fontSize: Math.max(34, nameSize), lineHeight: 1.1, letterSpacing: '-0.03em' }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            {avatar && <img src={jpeg(avatar)} width={58} height={58} style={{ borderRadius: 29 }} />}
            {/* The longest names in the widest letters take two lines. */}
            <div style={{ display: 'block', maxWidth: TEXT - (avatar ? 74 : 0), textAlign: 'center', wordBreak: 'break-all' }}>{possessive}</div>
          </div>
          <div style={{ display: 'flex', fontSize: 236, fontWeight: 300, lineHeight: 0.9, letterSpacing: '-0.06em' }}>{year}</div>
        </div>
      </div>

      <div style={{ ...middle, top: WHITE, height: CARD.height - WHITE, alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: '0 18px' }}>
        {big.map(({ count, one, many }) => (
          <div key={one} style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', color: ink }}>
            <div style={{ display: 'flex', fontSize: numberSize, fontWeight: 500, letterSpacing: '-0.05em', lineHeight: 1 }}>{number(count)}</div>
            <div style={{ display: 'flex', fontSize: 38, color: secondary }}>{count === 1 ? one : many}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

/** The height of a line on the white part, and of one in the list there. */
const ROW = 60, ITEM = 53;
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', width: '100%', alignItems: 'center', borderTop: `2px solid ${line}`, height: ROW, boxSizing: 'border-box', fontSize: 37 }}>
    <div style={{ display: 'flex', width: 144, flexShrink: 0, color: secondary }}>{label}</div>
    <div style={{ display: 'flex', flex: 1, minWidth: 0, alignItems: 'center', color: ink, fontWeight: 500 }}>{children}</div>
  </div>
);
/** One line, a little smaller when that makes it fit into `width`, and cut off when it doesn't. */
const oneLine = (text: string, width: number) =>
  ({ display: 'block', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', maxWidth: width, fontSize: Math.max(34, Math.min(37, width / (widthOf(text) * 0.49))) }) as const;
/** In letters: a Japanese, Chinese or Korean one is as wide as two. */
const widthOf = (text: string) => [...text].reduce((sum, letter) => sum + (letter.codePointAt(0)! >= 0x2e80 ? 2 : 1), 0);

/** Lines as long as they may be, and no longer: the last genres go before one is cut in half. */
const fitting = (names: string[], characters: number) => {
  const kept = [...names];
  while (kept.length > 1 && kept.join(', ').length > characters) kept.pop();
  return kept.join(', ');
};

const Picture = ({ username, avatar, year, counts, minutes, episodes, pages, genres, top, titles, address }: Drawing) => {
  const big = countsOf(counts);
  const time = [
    minutes >= 60 && `${amount(Math.round(minutes / 60), 'hour', 'hours')} of film`,
    episodes > 0 && amount(episodes, 'episode', 'episodes'),
    pages > 0 && amount(pages, 'page', 'pages'),
  ].filter(part => part !== false);
  const possessive = `${username}’s`;
  const lines = Number(time.length > 0) + Number(genres.length > 0);
  // What a short list leaves over goes to the posters.
  const room = 428 + (2 - lines) * ROW + (top.length ? (5 - top.length) * ITEM : 5 * ITEM + 18);

  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', ...SIZE,
        boxSizing: 'border-box', paddingTop: 34, backgroundColor: coral, color: '#ffffff', fontFamily: 'Geist, Noto', fontWeight: 500,
      }}
    >
      <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', boxSizing: 'border-box', padding: '0 44px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 44, fontWeight: 600, letterSpacing: '-0.03em' }}>
          <Logo size={62} /> Medialog
        </div>
        <div style={{ display: 'flex', fontSize: 38 }}>Year in review</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: -14, fontSize: Math.min(62, 1500 / possessive.length), letterSpacing: '-0.03em' }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          {avatar && <img src={jpeg(avatar)} width={64} height={64} style={{ borderRadius: 32 }} />}
          {possessive}
        </div>
        <div style={{ display: 'flex', fontSize: 214, fontWeight: 300, lineHeight: 0.86, letterSpacing: '-0.06em' }}>{year}</div>
      </div>

      <div style={{ display: 'flex', width: SIZE.width, marginTop: -8, marginBottom: -92 }}><Fan titles={titles} room={room} /></div>

      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', flexGrow: 1, backgroundColor: '#ffffff', boxSizing: 'border-box', padding: '100px 44px 26px' }}>
        <div style={{ display: 'flex', width: '100%', justifyContent: 'space-around', paddingBottom: 8 }}>
          {big.map(({ count, one, many }) => (
            <div key={one} style={{ display: 'flex', alignItems: 'baseline', gap: 14, color: ink }}>
              <div style={{ display: 'flex', fontSize: 84, fontWeight: 500, letterSpacing: '-0.05em', lineHeight: 1 }}>{number(count)}</div>
              <div style={{ display: 'flex', fontSize: 38, color: secondary }}>{count === 1 ? one : many}</div>
            </div>
          ))}
        </div>
        {time.length > 0 && <Row label="In all"><div style={oneLine(time.join(', '), 806)}>{time.join(', ')}</div></Row>}
        {genres.length > 0 && <Row label="Mostly"><div style={oneLine(fitting(genres, 46), 806)}>{fitting(genres, 46)}</div></Row>}
        {top.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', borderTop: `2px solid ${line}`, padding: '8px 0' }}>
            {top.map(({ title, category, rating }, idx) => (
              <div key={idx} style={{ display: 'flex', width: '100%', height: ITEM, alignItems: 'center', fontSize: 36, color: ink }}>
                <div style={{ display: 'flex', width: 46, flexShrink: 0, color: tertiary }}>{idx + 1}</div>
                <div style={{ display: 'flex', flex: 1, minWidth: 0 }}><div style={oneLine(title, 660)}>{title}</div></div>
                <div style={{ display: 'flex', flexShrink: 0, justifyContent: 'flex-end', width: 116, fontSize: 34, color: categoryColour[category] }}>{categoryNames[category]}</div>
                <div style={{ display: 'flex', flexShrink: 0, width: 116, justifyContent: 'flex-end', alignItems: 'center', gap: 8, fontWeight: 600 }}><Star size={34} />{stars(rating)}</div>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', width: '100%', marginTop: 'auto', justifyContent: 'center', color: coral, fontSize: Math.min(38, 1700 / address.length) }}>{address}</div>
      </div>
    </div>
  );
};

/** The PNG. The heavy part, from lines to pixels, is sharp's and doesn't hold up the server. */
const pngOf = async (picture: React.ReactNode, size: { width: number; height: number }): Promise<Buffer> => {
  const svg = await satori(picture, {
    ...size,
    fonts: fonts().fonts,
    // Asked for characters no font here has. `writable` has taken those out; were one left, it stays blank.
    loadAdditionalAsset: async () => [],
  });
  const { data, info } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const full = await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
  if (full.length <= LIGHT) return full;
  // A palette makes it a quarter of the size. With less effort or more dots than this, those spill over the white and the coral.
  return sharp(data, { raw: info }).png({ palette: true, quality: 100, effort: 5, dither: 0.2 }).toBuffer();
};

/** The tall one, to send or to put in a story. */
export const draw = (drawing: Drawing) => pngOf(<Picture {...drawing} />, SIZE);
/** The wide one, which chat apps show under the address of the page. */
export const drawCard = (drawing: Drawing) => pngOf(<Card {...drawing} />, CARD);
