import bcrypt from 'bcrypt';
import z from 'zod';

/** bcrypt reads 72 bytes and ignores the rest. */
export const newPassword = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters long' })
  .refine(password => Buffer.byteLength(password) <= 72, {
    message: 'Password must be at most 72 characters long',
  });

export const passwordMatches = (password: string, hash: string) =>
  // Accounts from before the move to Node have PHP's prefix for the same algorithm.
  bcrypt.compare(password, hash.replace(/^\$2y/, '$2a'));
