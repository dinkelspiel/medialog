import { cn } from '@/lib/utils';
import Image from 'next/image';

type Pictures = { posterPath: string; backdropPath: string };

/** Some imports stored an address with "null" where TMDB's file name should be, or without Open Library's number. */
export const hasPicture = (path: string) =>
  path !== '' && !path.endsWith('/null') && !path.endsWith('/-L.jpg');

/** TMDB's originals are up to 850 kB, which the server would fetch only to make them small. It has them smaller. */
export const pictureOf = (path: string, width: 'w500' | 'w1280' = 'w500') =>
  path.replace('/t/p/original/', `/t/p/${width}/`);

/** The poster of a title at a fixed width, next to its name. In a grid, use `UserEntryCard`. */
export const Poster = ({
  entry,
  sizes = '220px',
  className,
}: {
  entry: Pick<Pictures, 'posterPath'>;
  sizes?: string;
  className?: string;
}) => (
  <div
    className={cn(
      'relative aspect-2/3 shrink-0 overflow-hidden rounded-poster bg-surface-3 layer-overlay-strong',
      className
    )}
  >
    {hasPicture(entry.posterPath) && (
      <Image
        src={pictureOf(entry.posterPath)}
        alt=""
        fill
        sizes={sizes}
        className="object-cover"
      />
    )}
  </div>
);

/** Fills the header it is in. A book has no backdrop, so its cover stands in for one, out of focus. */
export const Backdrop = ({
  entry,
  sizes,
}: {
  entry: Pictures;
  sizes: string;
}) => {
  if (hasPicture(entry.backdropPath)) {
    return (
      <Image
        src={pictureOf(entry.backdropPath, 'w1280')}
        alt=""
        fill
        sizes={sizes}
        className="-z-20 object-cover object-[50%_25%]"
      />
    );
  }
  if (!hasPicture(entry.posterPath)) return null;
  return (
    <Image
      src={pictureOf(entry.posterPath)}
      alt=""
      fill
      sizes="220px"
      className="-z-20 scale-125 object-cover blur-2xl brightness-50"
    />
  );
};
