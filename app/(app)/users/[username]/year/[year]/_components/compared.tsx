import StyleHeader from '@/components/styleHeader';
import { cn } from '@/lib/utils';
import type { GenreShift } from '@/lib/genreShift';
import type { Year } from '@/server/year';
import { number } from './words';

const list = (names: string[]) => new Intl.ListFormat('en-US').format(names);

/** What the genres of both years come to: more of the same, or a switch-up. */
const verdict = (shift: GenreShift, who: string, before: number) => {
  if (shift.same) {
    const top = shift.both.length ? `, with ${list(shift.both)} at the top both years` : '';
    return { title: `The same taste as in ${before}`, text: `${who} watched much the same as the year before${top}.` };
  }
  const { more, less } = shift;
  const text = more.length
    ? `More ${list(more)} than in ${before}${less.length ? `, and less ${list(less)}` : ''}.`
    : less.length
      ? `Less ${list(less)} than in ${before}.`
      : `${who} watched other things than in ${before}.`;
  return { title: 'A big switch-up', text };
};

const Genres = ({ shift, who, now, before }: { shift: GenreShift; who: string; now: string; before: number }) => {
  const { title, text } = verdict(shift, who, before);
  const widest = Math.max(...shift.rows.flatMap(row => [row.now, row.before]));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-h2 text-balance">{title}</h3>
        <p className="text-lead text-pretty text-fg-secondary">{text}</p>
      </div>
      <ul className="flex flex-col gap-3">
        {shift.rows.map(row => (
          <li key={row.name} className="grid gap-x-4 gap-y-1 sm:grid-cols-[9rem_1fr] sm:items-center">
            <span className="truncate font-medium">{row.name}</span>
            <dl className="flex flex-col gap-1">
              {[{ label: now, part: row.now, bar: 'bg-accent' }, { label: String(before), part: row.before, bar: 'bg-fg-disabled' }].map(({ label, part, bar }) => (
                <div key={label} className="flex items-center gap-3 text-small tabular-nums text-fg-secondary">
                  <dt className="w-20 shrink-0 text-fg-tertiary">{label}</dt>
                  <dd className="flex min-w-0 flex-1 items-center gap-2">
                    {/* The longest leaves room for its number. */}
                    <span aria-hidden className={cn('h-1.5 rounded-full', part > 0 && 'min-w-0.5', bar)} style={{ width: `calc((100% - 3rem) * ${part / widest})` }} />
                    {Math.round(part * 100)}%
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <p className="text-small text-fg-tertiary">How much of each year’s films and series is in a genre. One title can be in several.</p>
    </div>
  );
};

/** This year next to the one before it. */
const Compared = ({ year }: { year: Year }) => {
  const { compared, counts, own, user } = year;
  if (!compared) return null;
  const { year: before, toDate, genres } = compared;
  const amounts = [
    { name: 'Films', now: counts.films, then: compared.counts.films },
    { name: 'Seasons', now: counts.seasons, then: compared.counts.seasons },
    { name: 'Books', now: counts.books, then: compared.counts.books },
  ].filter(({ now, then }) => now + then > 0);
  const difference = (now: number, then: number) => {
    const than = toDate ? `by this day in ${before}` : `in ${before}`;
    return now === then ? `as many as ${than}` : `${number(Math.abs(now - then))} ${now > then ? 'more' : 'fewer'} than ${than}`;
  };

  return (
    <section className="flex flex-col gap-6">
      <StyleHeader>Next to {before}</StyleHeader>
      {genres && <Genres shift={genres} who={own ? 'You' : user.username} now={toDate ? `${year.year} so far` : String(year.year)} before={before} />}
      <dl className="flex flex-wrap gap-x-12 gap-y-4">
        {amounts.map(({ name, now, then }) => (
          <div key={name} className="flex flex-col gap-0.5">
            <dt className="text-small text-fg-secondary">{name}</dt>
            <dd className="flex flex-col">
              <span className="text-h2 tabular-nums">{number(now)}</span>
              <span className="text-small tabular-nums text-fg-secondary">{difference(now, then)}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default Compared;
