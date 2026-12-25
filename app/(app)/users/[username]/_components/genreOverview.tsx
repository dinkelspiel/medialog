import StyleHeader from '@/components/styleHeader';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { validateSessionToken } from '@/server/auth/validateSession';
import { visibleTo } from '@/server/auth/visibility';
import prisma from '@/server/db';

const colors = [
  'bg-genre-1-solid',
  'bg-genre-2-solid',
  'bg-genre-3-solid',
  'bg-genre-4-solid',
  'bg-genre-5-solid',
  'bg-genre-6-solid',
  'bg-genre-7-solid',
  'bg-genre-8-solid',
];

type Genre = { genre: string | undefined; count: number };

const Legend = ({
  genres,
  total,
  from = 0,
}: {
  genres: Genre[];
  total: number;
  /** Where these start among all genres, so each keeps the colour it has in the bar. */
  from?: number;
}) => (
  <ul className="flex flex-col gap-1">
    {genres.map((result, idx) => (
      <li key={result.genre} className="flex items-center gap-2 text-small">
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-full',
            colors[(from + idx) % colors.length]
          )}
        />
        <span className="min-w-0 flex-1 truncate">{result.genre}</span>
        <span className="tabular-nums text-fg-tertiary">
          {result.count} {result.count === 1 ? 'entry' : 'entries'}
        </span>
        <span className="w-9 text-right tabular-nums text-fg-secondary">
          {Math.round((result.count / total) * 100)}%
        </span>
      </li>
    ))}
  </ul>
);

const GenreOverview = async ({ profileUser }: { profileUser: { id: number } }) => {
  const authUser = await validateSessionToken();
  const topGenres = await prisma.entryGenre.groupBy({
    by: ['genreId'],
    where: {
      entry: {
        userEntries: {
          some: {
            AND: visibleTo(authUser),
            userId: profileUser.id,
            status: 'completed',
          },
        },
      },
    },
    _count: {
      genreId: true,
    },
    orderBy: {
      _count: {
        genreId: 'desc',
      },
    },
  });

  const results = await Promise.all(
    topGenres.map(async genreGroup => {
      const genre = await prisma.genre.findUnique({
        where: { id: genreGroup.genreId },
      });

      return {
        genre: genre?.name,
        count: genreGroup._count.genreId,
      };
    })
  );

  const totalEntries = results.reduce((sum, genre) => sum + genre.count, 0);
  const shown = 5;

  return (
    <section className="flex flex-col gap-3">
      <StyleHeader>Genres</StyleHeader>
      {results.length === 0 ? (
        <p className="text-small text-fg-secondary">No genres yet.</p>
      ) : (
        <>
          {/* The same numbers stand in the legend. */}
          <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">
            {results.map((result, idx) => (
              <Tooltip key={result.genre}>
                <TooltipTrigger asChild>
                  <div
                    className={cn('min-w-0 basis-0', colors[idx % colors.length])}
                    style={{ flexGrow: result.count }}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {result.genre} ({result.count})
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
          <Legend genres={results.slice(0, shown)} total={totalEntries} />
          {results.length > shown && (
            <details className="group">
              <summary className="w-fit cursor-pointer list-none rounded-tag py-1 text-small font-medium text-fg-secondary touch-target hover:text-fg [&::-webkit-details-marker]:hidden">
                <span className="group-open:hidden">
                  Show all {results.length}
                </span>
                <span className="hidden group-open:inline">Show fewer</span>
              </summary>
              <div className="pt-1">
                <Legend
                  genres={results.slice(shown)}
                  total={totalEntries}
                  from={shown}
                />
              </div>
            </details>
          )}
        </>
      )}
    </section>
  );
};

export default GenreOverview;
