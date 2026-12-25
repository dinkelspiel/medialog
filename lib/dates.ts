/** A title whose release isn't known has the first moment of 1970 in the database, which can't be empty. */
export const releaseYear = (date: Date): number | null => (date.getTime() === 0 || Number.isNaN(date.getTime()) ? null : date.getUTCFullYear());

/**
 * Dates in words. Always in a zone that is given, never in that of whatever machine runs this: a page is made on the
 * server and again in the browser, and the two have to agree. `null` is UTC, which visitors get.
 */
const formats = new Map<string, Intl.DateTimeFormat>();
const formatted = (date: Date, zone: string | null | undefined, options: Intl.DateTimeFormatOptions) => {
  const key = `${zone}|${JSON.stringify(options)}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { ...options, timeZone: zone || 'UTC' });
    formats.set(key, format);
  }
  return format.format(date);
};
/** "Oct 9, 2025" */
export const formatDay = (date: Date, zone: string | null | undefined) => formatted(date, zone, { month: 'short', day: 'numeric', year: 'numeric' });
/** "October 2025" */
export const formatMonth = (date: Date, zone: string | null | undefined) => formatted(date, zone, { month: 'long', year: 'numeric' });
/** "Oct 9, 2025, 21:30" */
export const formatTime = (date: Date, zone: string | null | undefined) =>
  formatted(date, zone, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
