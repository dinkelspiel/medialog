import satori from 'satori';
import sharp from 'sharp';
import { amount, number, stars } from '@/app/(app)/users/[username]/year/[year]/_components/words';
import { fonts } from './fonts';

export const SIZE = { width: 1080, height: 1350 };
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
  best: { title: string; rating: number } | null;
  /** The best first. Without a picture, the title stands on the tile. */
  titles: { title: string; poster: Buffer | null }[];
  /** The page it is about, without "https://". */
  address: string;
};

// The roles of DESIGN.md that a file can't look up: `action` and the neutrals of the light mode.
const coral = '#ce4122', ink = '#0a0a0a', secondary = '#545454', line = '#e8e8e8';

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

/** Beside the title on a card without a poster. */
const PAD = 22;
/** Letters as large as the longest word allows, so that none is broken in two. */
const wholeWords = (title: string, width: number) =>
  Math.max(24, Math.min(38, width / (Math.max(...title.split(' ').map(word => (/[\u2e80-\uffff]/.test(word) ? 1 : word.length)), 1) * 0.68)));

/** The posters held like a hand of cards, the best in the middle and in front, as at the top of the page. */
const Fan = ({ titles }: { titles: Drawing['titles'] }) => {
  const hand = titles.reduce<typeof titles>((cards, title, idx) => (idx % 2 ? [title, ...cards] : [...cards, title]), []);
  const middle = (hand.length - 1) / 2;
  const width = { 1: 284, 2: 280, 3: 276, 4: 262 }[hand.length] ?? 256;
  const step = { 1: 0, 2: 252, 3: 242, 4: 216 }[hand.length] ?? 184;
  const height = width * 1.5;
  /** What a neighbour covers of a card, on the side of the middle: no letters go there. */
  const covered = width - step;
  // The middle ones are drawn last, on top of their neighbours.
  const order = hand.map((title, idx) => ({ title, away: idx - middle })).sort((a, b) => Math.abs(b.away) - Math.abs(a.away));
  return (
    <div style={{ display: 'flex', position: 'relative', width: '100%', height: height + 30 }}>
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

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', width: '100%', alignItems: 'center', borderTop: `2px solid ${line}`, padding: '14px 0', fontSize: 37 }}>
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

const Picture = ({ username, avatar, year, counts, minutes, episodes, pages, genres, best, titles, address }: Drawing) => {
  const big = [
    { count: counts.films, one: 'film', many: 'films' },
    { count: counts.seasons, one: 'season', many: 'seasons' },
    { count: counts.books, one: 'book', many: 'books' },
  ].filter(n => n.count > 0);
  const time = [
    minutes >= 60 && `${amount(Math.round(minutes / 60), 'hour', 'hours')} of film`,
    episodes > 0 && amount(episodes, 'episode', 'episodes'),
    pages > 0 && amount(pages, 'page', 'pages'),
  ].filter(part => part !== false);
  const possessive = `${username}’s`;

  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between', ...SIZE,
        boxSizing: 'border-box', padding: '48px 60px 40px', backgroundColor: coral, color: '#ffffff', fontFamily: 'Geist, Noto', fontWeight: 500,
      }}
    >
      <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 44, fontWeight: 600, letterSpacing: '-0.03em' }}>
          <Logo size={62} /> Medialog
        </div>
        <div style={{ display: 'flex', fontSize: 38 }}>Year in review</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, fontSize: Math.min(68, 1500 / possessive.length), letterSpacing: '-0.03em' }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          {avatar && <img src={jpeg(avatar)} width={72} height={72} style={{ borderRadius: 36 }} />}
          {possessive}
        </div>
        <div style={{ display: 'flex', fontSize: 280, fontWeight: 300, lineHeight: 0.86, letterSpacing: '-0.06em' }}>{year}</div>
      </div>

      <div style={{ display: 'flex', width: SIZE.width, marginTop: -14, marginBottom: -92 }}><Fan titles={titles} /></div>

      <div style={{ display: 'flex', flexDirection: 'column', width: '100%', borderRadius: 40, backgroundColor: '#ffffff', boxSizing: 'border-box', padding: '88px 44px 8px', boxShadow: '0 18px 44px rgba(60, 14, 4, 0.28)' }}>
        <div style={{ display: 'flex', width: '100%', justifyContent: 'space-around', paddingBottom: 16 }}>
          {big.map(({ count, one, many }) => (
            <div key={one} style={{ display: 'flex', alignItems: 'baseline', gap: 14, color: ink }}>
              <div style={{ display: 'flex', fontSize: 92, fontWeight: 500, letterSpacing: '-0.05em', lineHeight: 1.1 }}>{number(count)}</div>
              <div style={{ display: 'flex', fontSize: 38, color: secondary }}>{count === 1 ? one : many}</div>
            </div>
          ))}
        </div>
        {time.length > 0 && <Row label="In all"><div style={oneLine(time.join(', '), 726)}>{time.join(', ')}</div></Row>}
        {genres.length > 0 && <Row label="Mostly"><div style={oneLine(fitting(genres, 42), 726)}>{fitting(genres, 42)}</div></Row>}
        {best && (
          <Row label="Best">
            <div style={oneLine(best.title, 600)}>{best.title}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 18 }}><Star size={36} />{stars(best.rating)}</div>
          </Row>
        )}
      </div>

      <div style={{ display: 'flex', fontSize: Math.min(38, 1700 / address.length) }}>{address}</div>
    </div>
  );
};

/** The PNG. The heavy part, from lines to pixels, is sharp's and doesn't hold up the server. */
export const draw = async (drawing: Drawing): Promise<Buffer> => {
  const svg = await satori(<Picture {...drawing} />, {
    ...SIZE,
    fonts: fonts().fonts,
    // Asked for characters no font here has. `writable` has taken those out; were one left, it stays blank.
    loadAdditionalAsset: async () => [],
  });
  const { data, info } = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const full = await sharp(data, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
  if (full.length <= LIGHT) return full;
  // A palette makes it a quarter of the size. With less effort than this, its dots spill over the white and the coral.
  return sharp(data, { raw: info }).png({ palette: true, quality: 100, effort: 6, dither: 0.5 }).toBuffer();
};
