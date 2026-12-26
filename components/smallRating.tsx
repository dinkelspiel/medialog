import { cn } from '@/lib/utils';

/** Whole and half stars for a rating of 1 to 100. The lowest still shows half a star: none would look like no rating. */
const starsOf = (rating: number) => {
  const stars = rating / 20;
  const whole = Math.floor(stars);
  const fraction = stars - whole;
  if (fraction > 0.7) return whole + 1;
  return whole + (fraction >= 0.3 || whole === 0 ? 0.5 : 0);
};

/**
 * Five places, always: coral up to the rating, faint after it. Without a rating it shows nothing. It is one element cut
 * out in the shape of stars, since a page has hundreds of these; the size of the text is that of a star.
 */
const SmallRating = ({
  rating,
  className,
}: {
  rating: number | null | undefined;
  className?: string;
}) => {
  if (rating === null || rating === undefined) return null;
  const filled = `${(rating > 0 ? starsOf(rating) : 0) * 20}%`;

  return (
    <span
      role="img"
      aria-label={`${(rating / 20).toFixed(1)} out of 5`}
      className={cn('five-stars shrink-0 text-[14px]', className)}
      style={{ backgroundImage: `linear-gradient(to right, var(--accent) ${filled}, var(--overlay-heavy) ${filled})` }}
    />
  );
};

export default SmallRating;
