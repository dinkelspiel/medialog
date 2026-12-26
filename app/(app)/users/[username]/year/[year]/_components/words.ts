export const number = (n: number) => n.toLocaleString('en-US');
/** "1 film", "1,204 pages". */
export const amount = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`;

/** A day of the year in question, "Mar 4": the year is on the page already. */
export const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });

/** A rating of 1 to 100 as stars out of five, "4.3". */
export const stars = (rating: number) => (rating / 20).toFixed(1);
