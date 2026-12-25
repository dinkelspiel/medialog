// Small colour maths for the theme generator and the contrast report. Colours are [r, g, b] in 0–255.
export type Rgb = [number, number, number];

export const hexToRgb = (hex: string): Rgb => {
  const n = parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const byte = (v: number) =>
  Math.round(Math.min(255, Math.max(0, v)))
    .toString(16)
    .padStart(2, '0');

export const toHex = (rgb: Rgb, alpha = 1) =>
  `#${rgb.map(byte).join('')}${alpha < 1 ? byte(alpha * 255) : ''}`;

/** What `top` at `alpha` looks like on `bottom`. */
export const over = (top: Rgb, alpha: number, bottom: Rgb): Rgb =>
  top.map((v, i) => v * alpha + bottom[i]! * (1 - alpha)) as Rgb;

/** Reads a role's CSS value (#rrggbb or #rrggbbaa) as it appears on `backdrop`. */
export const resolve = (css: string, backdrop: Rgb): Rgb =>
  css.length > 7
    ? over(hexToRgb(css), parseInt(css.slice(7), 16) / 255, backdrop)
    : hexToRgb(css);

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const gamma = (c: number) =>
  255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055);

const luminance = ([r, g, b]: Rgb) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG 2 contrast ratio. */
export const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

export const rgbToOklch = (rgb: Rgb): [l: number, c: number, h: number] => {
  const [r, g, b] = rgb.map(linear) as Rgb;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    Math.hypot(A, B),
    Math.atan2(B, A),
  ];
};

/** Lowers the chroma until the colour fits in sRGB. */
export const oklchToRgb = (L: number, C: number, H: number): Rgb => {
  for (let c = C; ; c -= 0.002) {
    const a = Math.max(c, 0) * Math.cos(H);
    const b = Math.max(c, 0) * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const rgb = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map(gamma) as Rgb;
    if (c <= 0 || rgb.every(v => v >= -0.5 && v <= 255.5)) return rgb;
  }
};

/**
 * The colour of hue `h` and chroma `c` that is closest to the backgrounds in lightness while still reaching `ratio`
 * on all of them: darker than them in light mode, lighter in dark mode.
 */
export const readable = (
  h: number,
  c: number,
  backgrounds: Rgb[],
  ratio: number,
  mode: 'light' | 'dark'
): Rgb => {
  for (let i = 0; i <= 1000; i++) {
    const L = mode === 'light' ? 1 - i / 1000 : i / 1000;
    const rgb = oklchToRgb(L, c, h).map(Math.round) as Rgb;
    const passes = backgrounds.every(
      bg =>
        contrast(rgb, bg) >= ratio &&
        (mode === 'light' ? luminance(rgb) < luminance(bg) : luminance(rgb) > luminance(bg))
    );
    if (passes) return rgb;
  }
  throw new Error(`No readable colour for hue ${h} at ${ratio}:1`);
};
