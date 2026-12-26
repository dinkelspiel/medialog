import StyleHeader from '@/components/styleHeader';
import { cn } from '@/lib/utils';

const colors = [
  'bg-genre-1-solid', 'bg-genre-2-solid', 'bg-genre-3-solid', 'bg-genre-4-solid',
  'bg-genre-5-solid', 'bg-genre-6-solid', 'bg-genre-7-solid', 'bg-genre-8-solid',
];
type Genre = { name: string; count: number };
const SHOWN = 5;

const Legend = ({ genres, total, from = 0 }: { genres: Genre[]; total: number; /** Where these start among all, so each keeps its colour. */ from?: number }) => (
  <ul className="flex flex-col gap-1">
    {genres.map(({ name, count }, idx) => (
      <li key={name} className="flex items-center gap-2 text-small">
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', colors[(from + idx) % colors.length])} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="tabular-nums text-fg-tertiary">{count} {count === 1 ? 'title' : 'titles'}</span>
        <span className="w-9 text-right tabular-nums text-fg-secondary">{Math.round((count / total) * 100)}%</span>
      </li>
    ))}
  </ul>
);

/** The genres of what somebody completed: one bar, and what is in it. */
const Genres = ({ genres }: { genres: Genre[] }) => {
  const total = genres.reduce((sum, genre) => sum + genre.count, 0);
  if (total === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Genres</StyleHeader>
      {/* The same numbers stand in the legend. */}
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {genres.map(({ name, count }, idx) => (
          <div key={name} title={`${name} (${count})`} className={cn('min-w-0 basis-0', colors[idx % colors.length])} style={{ flexGrow: count }} />
        ))}
      </div>
      <Legend genres={genres.slice(0, SHOWN)} total={total} />
      {genres.length > SHOWN && (
        <details className="group">
          <summary className="w-fit cursor-pointer list-none rounded-tag py-1 text-small font-medium text-fg-secondary touch-target hover:text-fg [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show all {genres.length}</span>
            <span className="hidden group-open:inline">Show fewer</span>
          </summary>
          <div className="pt-1">
            <Legend genres={genres.slice(SHOWN)} total={total} from={SHOWN} />
          </div>
        </details>
      )}
    </section>
  );
};

export default Genres;
