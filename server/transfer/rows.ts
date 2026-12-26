import { MAX_NOTES } from '@/server/library';
import z from 'zod';

/** What the browser sends: the titles of a file to be looked up, and then the rows to be logged. */

/** A calendar day, "2024-02-29". */
export const day = z
  .string()
  .regex(/^(18|19|20)\d\d-\d\d-\d\d$/)
  .refine(d => {
    const date = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(d);
  });

export const titleSchema = z.object({
  key: z.string().max(1000),
  kind: z.enum(['film', 'book']),
  title: z.string().min(1).max(500),
  year: z.number().int().nullable(),
  author: z.string().max(300),
  isbns: z.array(z.string().regex(/^(\d{9}[\dX]|\d{13})$/)).max(2),
});
export type Title = z.infer<typeof titleSchema>;

export const targetSchema = z.discriminatedUnion('category', [
  z.object({ category: z.literal('Movie'), foreignId: z.string().regex(/^\d{1,10}$/) }),
  z.object({ category: z.literal('Book'), foreignId: z.string().regex(/^OL\d{1,12}W$/) }),
]);
export type Target = z.infer<typeof targetSchema>;

const status = z.enum(['planning', 'watching', 'paused', 'dnf', 'completed']);

export const previewRowSchema = z.object({ target: targetSchema, status, day: day.nullable() });
export type PreviewRow = z.infer<typeof previewRowSchema>;

export const rowSchema = previewRowSchema.extend({
  rating: z.number().int().min(1).max(100).nullable(),
  notes: z.string().max(MAX_NOTES),
});
export type Row = z.infer<typeof rowSchema>;

export const sourceSchema = z.enum(['letterboxd', 'goodreads']);
export const visibilitySchema = z.enum(['public', 'friends', 'private']);

export type Candidate = Target & { title: string; year: number | null; author: string; posterPath: string };
export type Match =
  | { key: string; status: 'found'; match: Candidate }
  | { key: string; status: 'notFound'; candidates: Candidate[] }
  /** TMDB or Open Library didn't answer: worth another try. */
  | { key: string; status: 'unreachable' };
