import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The letters of the picture. All of them come from files in the project: a picture never asks another site for a font,
 * which would be slow, and would tell that site what somebody watched.
 */
const file = (name: string) => readFileSync(path.join(process.cwd(), name));
const geist = (weight: string) => file(`node_modules/geist/dist/fonts/geist-sans/Geist-${weight}.ttf`);

/** Which characters a font has, from its own table of them. */
const charactersOf = (font: Buffer): Set<number> => {
  const found = new Set<number>();
  const tables = font.readUInt16BE(4);
  let cmap = 0;
  for (let i = 0; i < tables; i++) {
    if (font.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') cmap = font.readUInt32BE(20 + i * 16);
  }
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i++) {
    const at = cmap + font.readUInt32BE(cmap + 8 + i * 8);
    const format = font.readUInt16BE(at);
    if (format === 12) {
      for (let g = 0; g < font.readUInt32BE(at + 12); g++) {
        const group = at + 16 + g * 12;
        for (let c = font.readUInt32BE(group); c <= font.readUInt32BE(group + 4); c++) found.add(c);
      }
    } else if (format === 4) {
      const size = font.readUInt16BE(at + 6);
      for (let s = 0; s < size; s += 2) {
        const end = font.readUInt16BE(at + 14 + s);
        const start = font.readUInt16BE(at + 16 + size + s);
        for (let c = start; c <= end && c !== 0xffff; c++) found.add(c);
      }
    }
  }
  return found;
};

const load = () => {
  const medium = geist('Medium');
  // Japanese, Chinese and Korean: what Noto Sans CJK has of the characters in everyday use (see THIRD_PARTY_NOTICES.md).
  const cjk = file('assets/fonts/NotoSansCJK-Medium-subset.otf');
  return {
    known: new Set([...charactersOf(medium), ...charactersOf(cjk)]),
    fonts: [
      { name: 'Geist', data: geist('Light'), weight: 300 as const, style: 'normal' as const },
      { name: 'Geist', data: medium, weight: 500 as const, style: 'normal' as const },
      { name: 'Geist', data: geist('SemiBold'), weight: 600 as const, style: 'normal' as const },
      { name: 'Noto', data: cjk, weight: 500 as const, style: 'normal' as const },
    ],
  };
};
let loaded: ReturnType<typeof load> | undefined;
/** Read once, with the first picture. */
export const fonts = () => (loaded ??= load());

/** The first of these names that can be written in full. Of a name in letters we don't have, what can be. */
export const writable = (names: string[]): string => {
  const { known } = fonts();
  const clean = names.map(name => name.normalize('NFC').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const canWrite = (character: string) => known.has(character.codePointAt(0)!);
  return clean.find(name => [...name].every(canWrite)) ?? clean.map(name => [...name].filter(canWrite).join('').trim()).find(Boolean) ?? '';
};
