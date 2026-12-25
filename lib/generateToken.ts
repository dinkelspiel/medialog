import { randomInt } from 'node:crypto';

const characters =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** A secret nobody can guess: about 6 bits a character, from the system's random source. */
export const generateToken = (length: number): string =>
  Array.from({ length }, () => characters[randomInt(characters.length)]).join('');
