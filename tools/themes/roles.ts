// The one place that decides what every colour role is, in every theme and both modes. `pnpm themes` writes the result
// to styles/themes.css; `pnpm contrast` checks it. DESIGN.md explains the roles.
//
// The structure (four surfaces, three text levels, translucent borders and overlays, accents with a tint) and many of
// the values are adapted from skiff-ui, MIT, see THIRD_PARTY_NOTICES.md.
import { colors } from '../../lib/colors';
import { hexToRgb, oklchToRgb, over, readable, resolve, rgbToOklch, Rgb, toHex } from './color';

export type Mode = 'light' | 'dark';
export type Roles = Record<string, string>;
export const MODES: Mode[] = ['light', 'dark'];
export const THEMES = Object.keys(colors);

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

// ── Neutrals: these differ per theme ────────────────────────────────────────────────────────────────────────────────

const OVERLAY = {
  light: { overlay: 0.045, strong: 0.08, heavy: 0.12 },
  dark: { overlay: 0.06, strong: 0.09, heavy: 0.14 },
};

export const neutralRoles = (theme: string, mode: Mode): Roles => {
  const palette = colors[theme]!;
  const [, darkChroma] = rgbToOklch(hexToRgb(palette[900]!));
  // The hue people know the theme by. The dark end of the warm palettes is brown for all of them.
  const [, , hue] = rgbToOklch(hexToRgb(palette[500]!));
  // Enough tint to recognise the theme in the dark, never so much that posters sit in coloured light.
  const chroma = darkChroma < 0.0005 ? 0 : Math.min(0.034, darkChroma * 0.42);

  // Dark surfaces have the lightness of Skiff's #141414, #1a1a1a, #1f1f1f and #242424.
  const surfaces: Rgb[] =
    mode === 'light'
      ? [hexToRgb(palette[100]!), hexToRgb(palette[50]!), WHITE, WHITE]
      : [0.191, 0.218, 0.239, 0.261].map(L => oklchToRgb(L, chroma, hue).map(Math.round) as Rgb);

  // What borders, overlays and shadows are made of: the theme's darkest tone, or a near-white with its hue.
  const ink = mode === 'light' ? hexToRgb(palette[950]!) : oklchToRgb(0.985, chroma * 0.4, hue);
  const alpha = OVERLAY[mode];
  const hovered = surfaces.map(s => over(ink, alpha.overlay, s));
  const selected = surfaces.map(s => over(ink, alpha.strong, s));

  // Text is solid, not translucent like Skiff's: lucide icons overlap their own strokes, which shows through.
  const textChroma = mode === 'light' ? Math.min(0.07, darkChroma * 0.6) : chroma * 0.8;
  const text = (ratio: number, on: Rgb[]) => toHex(readable(hue, textChroma, on, ratio, mode));

  return {
    'surface-0': toHex(surfaces[0]!),
    'surface-1': toHex(surfaces[1]!),
    'surface-2': toHex(surfaces[2]!),
    'surface-3': toHex(surfaces[3]!),
    // What stands out on surface-3 itself, or on a track: the tab slider, the selected status.
    'surface-raised': toHex(mode === 'light' ? WHITE : oklchToRgb(0.34, chroma, hue)),
    // Menus, tooltips and toasts: dark in both modes, and lighter than a dark dialog they open over.
    'surface-menu': toHex(oklchToRgb(0.31, chroma, hue)),
    fg: toHex(mode === 'light' ? ink : oklchToRgb(0.97, chroma * 0.4, hue)),
    'fg-secondary': text(5.8, [...surfaces, ...hovered, ...selected]),
    'fg-tertiary': text(4.55, [...surfaces, ...hovered, ...selected]),
    'fg-disabled': text(2.2, surfaces),
    // Strong on every surface and next to a coral button, and never mistaken for an error.
    focus: toHex(mode === 'light' ? ink : oklchToRgb(0.97, chroma * 0.4, hue)),
    'line-faint': toHex(ink, mode === 'light' ? 0.05 : 0.055),
    line: toHex(ink, mode === 'light' ? 0.09 : 0.09),
    'line-strong': toHex(ink, mode === 'light' ? 0.14 : 0.16),
    'line-control': text(3.05, [...surfaces, ...hovered]),
    overlay: toHex(ink, alpha.overlay),
    'overlay-strong': toHex(ink, alpha.strong),
    'overlay-heavy': toHex(ink, alpha.heavy),
    scrim: mode === 'light' ? toHex(ink, 0.36) : toHex(BLACK, 0.62),
    shade: (mode === 'light' ? ink : BLACK).map(Math.round).join(' '),
  };
};

// ── Colours with a meaning: the same in every theme, readable on the surfaces of all of them ────────────────────────

// At rest, hovered and selected.
const everySurface = (mode: Mode) =>
  THEMES.flatMap(theme => {
    const roles = neutralRoles(theme, mode);
    const surfaces = [0, 1, 2, 3].map(i => hexToRgb(roles[`surface-${i}`]!));
    return ['overlay', 'overlay-strong'].reduce(
      (all, overlay) => [...all, ...surfaces.map(s => resolve(roles[overlay]!, s))],
      surfaces
    );
  });

// Hue and chroma (OKLCH, degrees) of each colour family.
const HUES = {
  coral: [34, 0.17],
  // A little pink, to stay apart from the coral.
  red: [10, 0.2],
  orange: [52, 0.16],
  amber: [78, 0.14],
  lime: [125, 0.16],
  green: [152, 0.15],
  teal: [195, 0.11],
  blue: [250, 0.16],
  violet: [292, 0.18],
  pink: [350, 0.17],
} satisfies Record<string, [number, number]>;
type Hue = keyof typeof HUES;

// Which family each meaning uses. Movie blue, Book amber and Tv green are Medialog's own.
const MEANINGS: Record<string, Hue> = {
  danger: 'red',
  warning: 'orange',
  success: 'green',
  'type-movie': 'blue',
  'type-book': 'amber',
  'type-series': 'green',
  'status-planning': 'amber',
  'status-watching': 'blue',
  'status-paused': 'orange',
  'status-dnf': 'red',
  'status-completed': 'green',
  'genre-1': 'red',
  'genre-2': 'orange',
  'genre-3': 'lime',
  'genre-4': 'green',
  'genre-5': 'teal',
  'genre-6': 'blue',
  'genre-7': 'violet',
  'genre-8': 'pink',
};

const hsl = (h: number, s: number, l: number): Rgb => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
};
const CORAL = hsl(11, 0.72, 0.57);

export const sharedRoles = (mode: Mode): Roles => {
  const surfaces = everySurface(mode);
  const radians = (deg: number) => (deg * Math.PI) / 180;
  const tintAlpha = mode === 'light' ? 0.13 : 0.17;

  // A colour for text and icons, and a translucent tint of it to put behind them.
  const pair = (name: string, family: Hue): Roles => {
    const [h, c] = HUES[family];
    const solid = oklchToRgb(mode === 'light' ? 0.64 : 0.72, c, radians(h));
    const tinted = surfaces.map(s => over(solid, tintAlpha, s));
    const fg = readable(radians(h), mode === 'light' ? c : c * 0.75, [...surfaces, ...tinted], 4.65, mode);
    return {
      [name]: toHex(fg),
      [`${name}-tint`]: toHex(solid, tintAlpha),
      [`${name}-solid`]: toHex(solid),
    };
  };

  const coral = pair('accent-fg', 'coral');
  return {
    // Coral. `accent` is the original shade, for shapes; `accent-fg` is for text; `action` is the button.
    accent: toHex(CORAL),
    'accent-fg': coral['accent-fg']!,
    'accent-tint': toHex(CORAL, mode === 'light' ? 0.12 : 0.18),
    'accent-track': toHex(CORAL, mode === 'light' ? 0.2 : 0.26),
    action: toHex(hsl(11, 0.72, 0.47)),
    'action-hover': toHex(hsl(11, 0.72, 0.43)),
    'action-active': toHex(hsl(11, 0.72, 0.38)),
    'on-action': toHex(WHITE),
    ...Object.entries(MEANINGS).reduce((all, [name, hue]) => ({ ...all, ...pair(name, hue) }), {}),
  };
};

// ── On a poster or backdrop: pictures don't change with the mode, so neither do these ───────────────────────────────

const posterLabel = (family: Hue) => {
  const [h, c] = HUES[family];
  const r = (h * Math.PI) / 180;
  const alpha = 0.86;
  const fill = oklchToRgb(0.3, c * 0.5, r);
  // Readable even on a white poster.
  const worst = [over(fill, alpha, WHITE), over(fill, alpha, BLACK)];
  return { fill: toHex(fill, alpha), fg: toHex(readable(r, c * 0.62, worst, 6, 'dark')) };
};

export const posterRoles = (): Roles => {
  const [movie, book, series] = [posterLabel('blue'), posterLabel('amber'), posterLabel('green')];
  return {
    'on-poster': toHex(WHITE),
    'on-poster-secondary': toHex(WHITE, 0.78),
    'poster-shade': toHex([10, 10, 10], 0.88),
    'poster-line': toHex(WHITE, 0.14),
    'poster-movie': movie.fill,
    'poster-movie-fg': movie.fg,
    'poster-book': book.fill,
    'poster-book-fg': book.fg,
    'poster-series': series.fill,
    'poster-series-fg': series.fg,
    // The small round control in a poster's corner (in library, order in a list, remove).
    'poster-chip': toHex([20, 20, 20], 0.86),
  };
};

export const resolveOn = (roles: Roles, name: string, backdrop: Rgb) => resolve(roles[name]!, backdrop);
