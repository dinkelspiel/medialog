// pnpm contrast: the contrast of text, icons and controls on the surfaces they are used on, in all themes and both
// modes. Reads the values from styles/themes.css, so it checks what ships. Exits with 1 when something is too faint.
import { readFileSync } from 'node:fs';
import { contrast, over, resolve, Rgb } from './color';
import { MODES, THEMES } from './roles';

const css = readFileSync('styles/themes.css', 'utf8');
const variables = (selector: RegExp) => {
  const body = selector.exec(css)?.[1];
  if (!body) throw new Error(`styles/themes.css has no ${selector}`);
  return Object.fromEntries([...body.matchAll(/--([\w-]+): (#\w+);/g)].map(m => [m[1]!, m[2]!]));
};
const shared = variables(/\n:root \{([^}]*)\}/);

const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];
const rows = new Map<string, { need: number; worst: number; at: string; byMode: Record<string, number> }>();

const check = (label: string, need: number, ratio: number, theme: string, mode: string) => {
  const row = rows.get(label) ?? { need, worst: Infinity, at: '', byMode: {} };
  row.byMode[mode] = Math.min(row.byMode[mode] ?? Infinity, ratio);
  if (ratio < row.worst) Object.assign(row, { worst: ratio, at: `${theme}, ${mode}` });
  rows.set(label, row);
};

const verbose = process.argv.includes('--all');
const perTheme: string[] = [];

for (const theme of THEMES) {
  const own = variables(new RegExp(`\\.theme-${theme} \\{([^}]*)\\}`));
  for (const mode of MODES) {
    const role = (name: string) => {
      const value = own[`${mode[0]}-${name}`] ?? shared[`${mode[0]}-${name}`];
      if (!value) throw new Error(`No role ${name}`);
      return value;
    };
    const surfaces = [0, 1, 2, 3].map(i => resolve(role(`surface-${i}`), WHITE));
    const plus = (overlay: string) => surfaces.map(s => resolve(role(overlay), s));
    const lowest = (name: string, on: Rgb[]) => Math.min(...on.map(bg => contrast(resolve(role(name), bg), bg)));
    const put = (label: string, need: number, value: number) => check(label, need, value, theme, mode);

    const all = [...surfaces, ...plus('overlay'), ...plus('overlay-strong')];
    const body = lowest('fg', all);
    const secondary = lowest('fg-secondary', all);
    const tertiary = lowest('fg-tertiary', [...surfaces, ...plus('overlay')]);
    const button = contrast(resolve(role('on-action'), WHITE), resolve(role('action'), WHITE));
    const quiet = lowest('fg', [...plus('overlay-heavy'), ...surfaces]);
    put('Body text (fg) on every surface, hovered and selected', 4.5, body);
    put('Secondary text on every surface, hovered and selected', 4.5, secondary);
    put('Tertiary text on every surface and hovered', 4.5, tertiary);
    for (const state of ['action', 'action-hover', 'action-active'])
      put(`Coral button label on ${state}`, 4.5, contrast(resolve(role('on-action'), WHITE), resolve(role(state), WHITE)));
    put('Secondary and quiet button label, at rest and pressed', 4.5, quiet);
    put('Coral text and links (accent-fg)', 4.5, lowest('accent-fg', surfaces));
    put('Focus ring next to every surface', 3, lowest('focus', surfaces));
    put('Checkbox, radio and slider outline (line-control)', 3, lowest('line-control', surfaces));
    for (const name of ['danger', 'warning', 'success', 'type-movie', 'type-book', 'type-series', 'status-planning', 'status-watching', 'status-paused', 'status-dnf', 'status-completed', ...Array.from({ length: 8 }, (_, i) => `genre-${i + 1}`)])
      put(`${name} text on its tint and on surfaces`, 4.5, lowest(name, [...surfaces, ...surfaces.map(s => resolve(role(`${name}-tint`), s))]));
    perTheme.push(
      `${theme.padEnd(9)}${mode.padEnd(7)}${[body, secondary, tertiary, button, quiet].map(v => v.toFixed(2).padStart(10)).join('')}`
    );
  }
}

// On pictures: the worst case is a white or a black one.
for (const type of ['movie', 'book', 'series'])
  for (const picture of [WHITE, BLACK]) {
    const label = resolve(shared[`poster-${type}`]!, picture);
    check(`poster-${type} label over any picture`, 4.5, contrast(resolve(shared[`poster-${type}-fg`]!, label), label), 'any', 'light');
  }
const chip = resolve(shared['poster-chip']!, WHITE);
check('Corner control on a poster', 4.5, contrast(over(WHITE, 1, chip), chip), 'any', 'light');

if (verbose) {
  console.log(`${'theme'.padEnd(9)}${'mode'.padEnd(7)}${['body', 'secondary', 'tertiary', 'coral btn', 'quiet btn'].map(h => h.padStart(10)).join('')}`);
  console.log(perTheme.join('\n') + '\n');
}
let failed = 0;
console.log(`${'lowest contrast in 22 themes'.padEnd(62)}  need  light   dark  worst`);
for (const [label, r] of rows) {
  const ok = r.worst >= r.need;
  if (!ok) failed++;
  const col = (m: string) => (r.byMode[m] === undefined ? '-' : r.byMode[m]!.toFixed(2)).padStart(6);
  console.log(`${label.padEnd(62)}  ${r.need.toFixed(1)} ${col('light')} ${col('dark')}  ${r.at}${ok ? '' : '   TOO FAINT'}`);
}
console.log(failed ? `\n${failed} too faint` : '\nEverything passes');
process.exit(failed ? 1 : 0);
