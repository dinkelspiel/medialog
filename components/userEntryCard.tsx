import { releaseYear } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { Category } from '@/prisma/generated/enums';
import type { PosterEntry } from '@/server/library/select';
import { getUserTitleFromEntry } from '@/server/api/routers/dashboard_';
import { Repeat2 } from 'lucide-react';
import Image from 'next/image';
import { memo, ReactNode } from 'react';
import { CategoryIcon, categoryNames } from './categoryIcon';
import { hasPicture, pictureOf } from './picture';
import SmallRating from './smallRating';
import { Badge } from './ui/badge';

type CardProps = React.ComponentProps<'button'> & {
  /** `sm` shows only the icon of the type label, for posters under 100px. */
  variant?: 'sm' | 'default';
  /** The picture stands back until it is hovered or focused, for something planned. */
  dimmed?: boolean;
};

/** The label takes its variant by name, so a new category is a type error until it has a colour. */
const labelVariant = {
  Movie: 'poster-movie',
  Book: 'poster-book',
  Series: 'poster-series',
} as const satisfies Record<Category, string>;

/**
 * A poster. With `onClick`, or as the child of a dialog's trigger, it is a button; without, put it in a link or a
 * button of your own. Hover and focus lift it and show the title, the year and the rating. Where nothing hovers, the
 * picture speaks for itself.
 */
const UserEntryCard = ({
  entryTitle,
  backgroundImage,
  category,
  releaseDate,
  rating,
  className,
  customStars,
  hoverCard,
  topRight,
  variant = 'default',
  dimmed,
  onClick,
  ...buttonProps
}: Omit<CardProps, 'children'> & {
  entryTitle: ReactNode;
  backgroundImage: string;
  category: Category;
  releaseDate: Date;
  rating: number | null;
  /** Instead of the stars, for example a count. */
  customStars?: ReactNode;
  /** A control in the top right corner that appears on hover and focus. */
  hoverCard?: ReactNode;
  /** A label that is always in the top right corner. */
  topRight?: ReactNode;
}) => {
  const year = releaseYear(releaseDate);

  return (
    <div
      data-slot="poster"
      className={cn(
        'group/poster relative isolate aspect-2/3 rounded-poster bg-overlay-strong shadow-1 transition-[translate,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-2 has-focus-visible:-translate-y-0.5 has-focus-visible:shadow-2 in-focus-visible:-translate-y-0.5 in-focus-visible:shadow-2',
        className
      )}
    >
      <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
        {/* What you see when there is no picture, or until it has loaded. */}
        <div
          aria-hidden
          className="absolute inset-x-2 bottom-2 top-9 line-clamp-5 text-left text-small text-fg-secondary"
        >
          {entryTitle}
        </div>
        {hasPicture(backgroundImage) && (
          <Image
            src={pictureOf(backgroundImage)}
            alt=""
            fill
            sizes="(max-width: 640px) 33vw, 200px"
            className={cn(
              'object-cover transition-opacity duration-200',
              dimmed &&
                'opacity-55 group-hover/poster:opacity-100 group-has-focus-visible/poster:opacity-100 in-focus-visible:opacity-100'
            )}
            loading="lazy"
          />
        )}
        <div
          data-mode="dark"
          aria-hidden
          className="picture-shade absolute inset-x-0 bottom-0 p-2 pt-8 text-left opacity-0 [--fade:2rem] [--part:100%] transition-opacity duration-200 group-hover/poster:opacity-100 group-has-focus-visible/poster:opacity-100 in-focus-visible:opacity-100"
        >
          <div className="line-clamp-3 text-small font-medium text-on-poster">
            {entryTitle}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-caption text-on-poster-secondary">
            {year}
            {customStars ?? <SmallRating rating={rating} />}
          </div>
        </div>
        <div className="absolute inset-0 rounded-[inherit] border border-poster-line" />
      </div>

      <Badge
        variant={labelVariant[category]}
        className={cn('absolute left-1.5 top-1.5', variant === 'sm' && 'px-1')}
      >
        <CategoryIcon category={category} />
        <span className={cn(variant === 'sm' && 'sr-only')}>
          {categoryNames[category]}
        </span>
      </Badge>

      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="absolute inset-0 rounded-[inherit]"
          {...buttonProps}
        >
          <span className="sr-only">{entryTitle}</span>
        </button>
      ) : (
        <span className="sr-only">{entryTitle}</span>
      )}

      {topRight && (
        <div className="pointer-events-none absolute right-1.5 top-1.5 flex">
          {topRight}
        </div>
      )}
      {hoverCard && (
        <div
          data-mode="dark"
          className="absolute right-1.5 top-1.5 z-10 rounded-row bg-poster-chip text-on-poster opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover/poster:opacity-100 pointer-coarse:opacity-100"
        >
          {hoverCard}
        </div>
      )}
    </div>
  );
};

/** A title of someone's library. `times` stands in the corner when they saw it more than once. */
export const UserEntryCardObject = memo(function UserEntryCardObject({
  userEntry,
  ...props
}: CardProps & {
  userEntry: { rating: number | null; times?: number; entry: PosterEntry };
}) {
  return (
    <UserEntryCard
      entryTitle={getUserTitleFromEntry(userEntry.entry)}
      backgroundImage={userEntry.entry.posterPath}
      releaseDate={userEntry.entry.releaseDate}
      category={userEntry.entry.category}
      rating={userEntry.rating}
      topRight={
        (userEntry.times ?? 1) > 1 && (
          <Badge variant="poster" className="px-1 tabular-nums" title={`Logged ${userEntry.times} times`}>
            <Repeat2 />
            {userEntry.times}
            <span className="sr-only"> times</span>
          </Badge>
        )
      }
      {...props}
    />
  );
});

export default memo(UserEntryCard);
