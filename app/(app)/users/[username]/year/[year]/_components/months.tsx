import StyleHeader from '@/components/styleHeader';
import { cn } from '@/lib/utils';
import { amount } from './words';

const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A bar for each month with its number on it, and the busiest one said in words. */
const Months = ({ months }: { months: number[] }) => {
  const tallest = Math.max(...months);
  const busiest = names.filter((_, idx) => months[idx] === tallest);

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Month by month</StyleHeader>
      {/* One month, or two that are level, can be called the busiest. More than that is just an even year. */}
      {busiest.length <= 2 && (
        <p className="text-lead text-pretty text-fg-secondary">
          {busiest.join(' and ')} {busiest.length === 1 ? 'was the busiest' : 'were the busiest'}, with {amount(tallest, 'title', 'titles')}
          {busiest.length === 2 ? ' each' : ''}.
        </p>
      )}
      <ol className="flex items-stretch gap-1 sm:gap-2">
        {months.map((count, idx) => (
          <li key={names[idx]} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="sr-only">
              {names[idx]}: {count}
            </span>
            <div aria-hidden className="flex h-36 w-full flex-col items-center justify-end gap-1 border-b border-line-faint">
              <span className={cn('text-small tabular-nums', count === 0 ? 'text-fg-tertiary' : count === tallest ? 'font-semibold' : 'text-fg-secondary')}>
                {count}
              </span>
              {/* The number takes its own room above the highest bar. */}
              <div className="w-full max-w-10 rounded-t-[3px] bg-accent" style={{ height: `${(count / tallest) * 7}rem` }} />
            </div>
            <span aria-hidden className="font-mono text-caption text-fg-tertiary">
              <span className="sm:hidden">{names[idx]![0]}</span>
              <span className="max-sm:hidden">{names[idx]!.slice(0, 3)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};

export default Months;
