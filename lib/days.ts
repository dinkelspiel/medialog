/** Days as people have them: by the calendar of their own time zone. A day is written "2026-12-25". */

/** For an account that hasn't told us its zone yet. */
export const DEFAULT_TIME_ZONE = process.env.DEFAULT_TIME_ZONE || 'UTC';

export const isTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone.length <= 64;
  } catch {
    return false;
  }
};

const formats = new Map<string, Intl.DateTimeFormat>();
/** The calendar day a moment falls on. */
export const dayOf = (date: Date, timeZone?: string | null): string => {
  const zone = timeZone || DEFAULT_TIME_ZONE;
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formats.set(zone, format);
  }
  return format.format(date);
};

const number = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
/** How many days later `b` is than `a`. Daylight saving doesn't matter: these are days and not hours. */
export const daysBetween = (a: string, b: string) => number(b) - number(a);
export const addDays = (day: string, days: number) =>
  new Date((number(day) + days) * 86_400_000).toISOString().slice(0, 10);

/** The days of whole weeks up to today, the oldest first: `weeks` columns of a calendar that has Monday at the top. */
export const calendarDays = (today: string, weeks: number) => {
  // 1970-01-05 was a Monday.
  const sinceMonday = daysBetween('1970-01-05', today) % 7;
  return Array.from({ length: (weeks - 1) * 7 + sinceMonday + 1 }, (_, i) => addDays(today, i - (weeks - 1) * 7 - sinceMonday));
};

/** Noon on a day in someone's zone: for a date without a time, which then stays that date a few zones away. */
export const noonOf = (day: string, timeZone?: string | null): Date => {
  const utc = Date.parse(`${day}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || DEFAULT_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(utc);
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const shift = daysBetween(day, dayOf(new Date(utc), timeZone)) * 1440 + get('hour') * 60 + get('minute') - 720;
  return new Date(utc - shift * 60_000);
};
