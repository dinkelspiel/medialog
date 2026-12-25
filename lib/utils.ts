import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The names styles/globals.css adds, so that `text-small text-fg` keeps both and `rounded-row rounded-card` keeps one.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'h1', 'h2', 'h3', 'h4', 'lead', 'body', 'small', 'caption'],
      radius: ['tag', 'row', 'poster', 'field', 'control-sm', 'control', 'control-lg', 'card', 'sheet'],
      shadow: ['raised', '1', '2', '3'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
